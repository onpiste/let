/**
 * YouTube Transcript Fetcher
 *
 * Exposes window.getYouTubeTranscript() - a global function that fetches
 * all transcript/caption segments for the current YouTube video and logs them.
 *
 * Usage (from DevTools console or via chrome.scripting.executeScript):
 *   const result = await window.getYouTubeTranscript();
 *   // result = { title: string, transcript: [[timestamp, text], ...] }
 *
 * Ported from ai-command/youtube-cc-download/content.js
 * Uses 4-method fallback strategy:
 *   1. Caption URL with POT token (fastest)
 *   2. DOM scraping (clicks transcript button)
 *   3. get_transcript YouTube API
 *   4. Direct caption URL without POT (last resort)
 */
(() => {
  // Guard against double-injection
  if (window.__youtubeTranscriptLoaded) {
    return;
  }
  window.__youtubeTranscriptLoaded = true;

  // POT (Proof of Origin Token) extraction - Required for YouTube's anti-bot protection
  const potTokenCache = new Map();

  // CC button selectors for POT extraction
  const CC_BUTTON_SELECTOR_1 =
    "#movie_player > div.ytp-chrome-bottom > div.ytp-chrome-controls > div.ytp-right-controls > button.ytp-subtitles-button.ytp-button";
  const CC_BUTTON_SELECTOR_2 =
    "#movie_player > div.ytp-chrome-bottom > div.ytp-chrome-controls > div.ytp-right-controls > div.ytp-right-controls-left > button.ytp-subtitles-button.ytp-button";

  // --- POT Token Functions ---

  async function getPotToken(videoId = "") {
    try {
      setupPotListener(videoId);
      await new Promise((r) => setTimeout(r, 350));
      return getPotFromCache(videoId) ?? "";
    } catch {
      return "";
    }
  }

  function setupPotListener(videoId = "") {
    const cacheKey = `yt-caption-potoken-${videoId}`;
    try {
      const ccButton =
        document.querySelector(CC_BUTTON_SELECTOR_1) ||
        document.querySelector(CC_BUTTON_SELECTOR_2);
      if (!ccButton) {
        return;
      }

      ccButton.addEventListener(
        "click",
        async () => {
          performance.clearResourceTimings();
          let pot = null;
          // Poll for 500ms (10 attempts x 50ms)
          for (let i = 0; i <= 500; i += 50) {
            await new Promise((r) => setTimeout(r, 50));
            const entry = performance
              .getEntriesByType("resource")
              .filter((e) => e.name.includes("/api/timedtext?"))
              .pop();
            if (entry) {
              pot = new URL(entry.name).searchParams.get("pot");
              if (pot) {
                break;
              }
            }
          }
          if (pot) {
            potTokenCache.set(cacheKey, pot);
          }
        },
        { once: true }
      );

      ccButton.click();
      ccButton.click(); // Click twice to trigger and restore CC state
    } catch {
      return;
    }
  }

  function getPotFromCache(videoId = "") {
    try {
      const cacheKey = `yt-caption-potoken-${videoId}`;
      const cached = potTokenCache.get(cacheKey);
      if (cached) {
        return cached;
      }

      // Fallback: click CC button twice again
      const ccButton =
        document.querySelector(CC_BUTTON_SELECTOR_1) ||
        document.querySelector(CC_BUTTON_SELECTOR_2);
      if (!ccButton) {
        return "";
      }
      ccButton.click();
      ccButton.click();

      return potTokenCache.get(cacheKey) || "";
    } catch {
      return "";
    }
  }

  // --- Caption URL Extraction ---

  function getCaptionBaseUrl() {
    try {
      const scripts = document.querySelectorAll("script");
      for (const script of scripts) {
        const text = script.textContent || "";
        if (text.includes("ytInitialPlayerResponse")) {
          const match = text.match(
            /ytInitialPlayerResponse\s*=\s*(\{.+?\});\s*(?:var|let|const|<\/script>)/s
          );
          if (match) {
            const data = JSON.parse(match[1]);
            const tracks =
              data?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
            if (tracks?.[0]?.baseUrl) {
              return tracks[0].baseUrl;
            }
          }
        }
      }

      // Fallback: try to find captionTracks directly
      for (const script of scripts) {
        const text = script.textContent || "";
        if (text.includes('"baseUrl"') && text.includes("timedtext")) {
          const match = text.match(
            /"baseUrl"\s*:\s*"(https:\/\/www\.youtube\.com\/api\/timedtext[^"]+)"/
          );
          if (match) {
            return match[1].replace(/\\u0026/g, "&");
          }
        }
      }
    } catch (_e) {
      // Ignore errors
    }
    return null;
  }

  // --- DOM Scraping Fallback ---

  function waitForElement(selector, timeout = 3000) {
    return new Promise((resolve) => {
      if (document.querySelector(selector)) {
        return resolve(true);
      }
      const observer = new MutationObserver(() => {
        if (document.querySelector(selector)) {
          observer.disconnect();
          resolve(true);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      setTimeout(() => {
        observer.disconnect();
        resolve(false);
      }, timeout);
    });
  }

  function parseTimestampToMs(ts) {
    const parts = ts.split(":").map(Number);
    if (parts.length === 2) {
      return (parts[0] * 60 + parts[1]) * 1000;
    }
    if (parts.length === 3) {
      return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
    }
    return 0;
  }

  async function scrapeTranscriptFromDOM() {
    const buttonSelectors = [
      'button[aria-label="Show transcript"]',
      '#button[aria-label="Show transcript"]',
      "ytd-video-description-transcript-section-renderer #primary-button button",
      "#primary-button > ytd-button-renderer > yt-button-shape > button"
    ];

    let button = null;
    for (const sel of buttonSelectors) {
      button = document.querySelector(sel);
      if (button) {
        break;
      }
    }
    if (!button) {
      return null;
    }

    button.click();

    const segmentSelector =
      "#segments-container > ytd-transcript-segment-renderer";
    const found = await waitForElement(segmentSelector, 3000);
    if (!found) {
      return null;
    }

    await new Promise((r) => setTimeout(r, 300));

    const segments = document.querySelectorAll(segmentSelector);
    if (!segments.length) {
      return null;
    }

    const transcriptData = [];
    segments.forEach((seg) => {
      const timestamp = seg
        .querySelector("div.segment-timestamp")
        ?.textContent?.trim();
      const text = seg
        .querySelector("yt-formatted-string")
        ?.textContent?.trim();
      if (timestamp && text) {
        transcriptData.push({
          tStartMs: parseTimestampToMs(timestamp),
          segs: [{ utf8: text }]
        });
      }
    });

    return transcriptData.length > 0 ? transcriptData : null;
  }

  // --- Utility Functions ---

  function getClientVersion() {
    const dates = Array.from({ length: 30 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - i);
      return d.toISOString().split("T")[0].replace(/-/g, "");
    });
    return `2.${dates[Math.floor(Math.random() * dates.length)]}.00.00`;
  }

  function msToTimestamp(ms) {
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, "0")}`;
  }

  function extractJsonFromHtml(html, key) {
    const regexes = [
      new RegExp(`window\\["${key}"\\]\\s*=\\s*({[\\s\\S]+?})\\s*;`),
      new RegExp(`var ${key}\\s*=\\s*({[\\s\\S]+?})\\s*;`),
      new RegExp(`${key}\\s*=\\s*({[\\s\\S]+?})\\s*;`)
    ];

    for (const regex of regexes) {
      const match = html.match(regex);
      if (match?.[1]) {
        try {
          return JSON.parse(match[1]);
        } catch (err) {
          console.warn(`Failed to parse ${key}:`, err.message);
        }
      }
    }

    throw new Error(`${key} not found`);
  }

  // --- Transcript Data Formatting ---

  function createTranscriptArray(items, type) {
    // Auto-detect format based on item structure
    if (items.length > 0) {
      const firstItem = items[0];
      if (firstItem?.transcriptSegmentRenderer) {
        return items.map((item) => getSegmentData(item));
      }
      if (firstItem?.segs || firstItem?.tStartMs !== undefined) {
        return items.filter((e) => e.segs).map((e) => getShortsSegmentData(e));
      }
    }
    // Fallback to original type-based logic
    return type === "regular"
      ? items.map((item) => getSegmentData(item))
      : items.filter((e) => e.segs).map((e) => getShortsSegmentData(e));
  }

  function getSegmentData(item) {
    const seg = item?.transcriptSegmentRenderer;
    if (!seg) {
      return ["", ""];
    }
    const timestamp = seg.startTimeText?.simpleText || "";
    const text = seg.snippet?.runs?.map((r) => r.text).join(" ") || "";
    return [timestamp, text];
  }

  function getShortsSegmentData(event) {
    const timestamp = msToTimestamp(event.tStartMs);
    const text = (event.segs || [])
      .map((seg) => seg.utf8)
      .join(" ")
      .replace(/\n/g, " ");
    return [timestamp, text];
  }

  // --- YouTube Data Resolution ---

  async function resolveYouTubeDataFromHtml(html) {
    try {
      const ytData = extractJsonFromHtml(html, "ytInitialData");
      if (ytData) {
        const title =
          ytData?.videoDetails?.title ||
          ytData?.playerOverlays?.playerOverlayRenderer?.videoDetails
            ?.playerOverlayVideoDetailsRenderer?.title?.simpleText ||
          "Untitled";

        const panels = ytData?.engagementPanels || [];
        const hasTranscriptPanel = panels.some(
          (p) =>
            p.engagementPanelSectionListRenderer?.content
              ?.continuationItemRenderer?.continuationEndpoint
              ?.getTranscriptEndpoint
        );

        if (hasTranscriptPanel) {
          return {
            title,
            ytData,
            dataKey: "ytInitialData",
            resolvedType: "regular"
          };
        }
      }
    } catch (e) {
      console.warn("Failed to extract ytInitialData from HTML:", e);
    }

    try {
      const playerData = extractJsonFromHtml(html, "ytInitialPlayerResponse");
      if (playerData) {
        const title =
          playerData?.videoDetails?.title ||
          playerData?.microformat?.playerMicroformatRenderer?.title
            ?.simpleText ||
          "Untitled";
        return {
          title,
          ytData: playerData,
          dataKey: "ytInitialPlayerResponse",
          resolvedType: "shorts"
        };
      }
    } catch (e) {
      console.warn("Failed to extract ytInitialPlayerResponse from HTML:", e);
    }

    throw new Error("Could not extract transcript data from page");
  }

  async function resolveYouTubeData(videoUrl) {
    const dataKey = "ytInitialData";
    let html;
    try {
      html = await fetch(videoUrl).then((res) => res.text());
    } catch (fetchErr) {
      throw new Error(`Failed to fetch video page: ${fetchErr.message}`, {
        cause: fetchErr
      });
    }

    let ytData;
    try {
      ytData = extractJsonFromHtml(html, dataKey);
    } catch (_e) {
      try {
        const fallbackData = extractJsonFromHtml(
          html,
          "ytInitialPlayerResponse"
        );
        return {
          title: fallbackData?.videoDetails?.title || "Untitled",
          ytData: fallbackData,
          dataKey: "ytInitialPlayerResponse",
          resolvedType: "shorts"
        };
      } catch (_fallbackErr) {
        throw new Error(
          "Couldn't access video data. The video may be private, age-restricted, or unavailable.",
          { cause: _fallbackErr }
        );
      }
    }

    const title =
      ytData?.videoDetails?.title ||
      ytData?.playerOverlays?.playerOverlayRenderer?.videoDetails
        ?.playerOverlayVideoDetailsRenderer?.title?.simpleText ||
      "Untitled";

    const panels = ytData?.engagementPanels || [];
    const hasTranscriptPanel = panels.some(
      (p) =>
        p.engagementPanelSectionListRenderer?.content?.continuationItemRenderer
          ?.continuationEndpoint?.getTranscriptEndpoint
    );

    if (!hasTranscriptPanel) {
      try {
        const fallbackData = extractJsonFromHtml(
          html,
          "ytInitialPlayerResponse"
        );
        return {
          title: title || fallbackData?.videoDetails?.title || "Untitled",
          ytData: fallbackData,
          dataKey: "ytInitialPlayerResponse",
          resolvedType: "shorts"
        };
      } catch (_e) {
        throw new Error(
          "This video doesn't have a transcript available. It may be too new or have captions disabled.",
          { cause: _e }
        );
      }
    }

    return { title, ytData, dataKey, resolvedType: "regular" };
  }

  // --- 4-Method Transcript Fetching ---

  async function getTranscriptItems(ytData, dataKey, videoId) {
    // METHOD 1 (Primary): Caption URL with POT token - FAST (from DOM)
    try {
      let baseUrl = getCaptionBaseUrl();

      // Fallback: fetch page if DOM parsing failed
      if (!baseUrl) {
        const html = await fetch(window.location.href).then((r) => r.text());
        const playerData = extractJsonFromHtml(html, "ytInitialPlayerResponse");
        baseUrl =
          playerData?.captions?.playerCaptionsTracklistRenderer
            ?.captionTracks?.[0]?.baseUrl;
      }

      if (baseUrl) {
        const pot = videoId ? await getPotToken(videoId) : "";
        const captionUrl = pot
          ? `${baseUrl}&fmt=json3&pot=${pot}&c=WEB`
          : `${baseUrl}&fmt=json3`;

        const captionRes = await fetch(captionUrl);
        if (captionRes.ok) {
          const captionJson = await captionRes.json();
          if (captionJson.events?.length > 0) {
            return captionJson.events;
          }
        }
      }
    } catch (e) {
      console.warn("[Transcript] Method 1 (Caption URL with POT) failed:", e);
    }

    // METHOD 2 (Fallback): DOM Scraping - click transcript button and scrape
    try {
      const domTranscript = await scrapeTranscriptFromDOM();
      if (domTranscript?.length > 0) {
        return domTranscript;
      }
    } catch (e) {
      console.warn("[Transcript] Method 2 (DOM Scraping) failed:", e);
    }

    // METHOD 3 (Fallback): get_transcript API
    const continuationParams = ytData.engagementPanels?.find(
      (p) =>
        p.engagementPanelSectionListRenderer?.content?.continuationItemRenderer
          ?.continuationEndpoint?.getTranscriptEndpoint
    )?.engagementPanelSectionListRenderer?.content?.continuationItemRenderer
      ?.continuationEndpoint?.getTranscriptEndpoint?.params;

    if (continuationParams) {
      const hl =
        ytData.topbar?.desktopTopbarRenderer?.searchbox?.fusionSearchboxRenderer
          ?.config?.webSearchboxConfig?.requestLanguage || "en";
      const visitorData =
        ytData.responseContext?.webResponseContextExtensionData?.ytConfigData
          ?.visitorData;

      const body = {
        context: {
          client: {
            hl,
            visitorData,
            clientName: "WEB",
            clientVersion: getClientVersion()
          },
          request: { useSsl: true }
        },
        params: continuationParams
      };

      try {
        const res = await fetch(
          "https://www.youtube.com/youtubei/v1/get_transcript?prettyPrint=false",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
          }
        );

        if (res.ok) {
          const json = await res.json();
          const segments =
            json.actions?.[0]?.updateEngagementPanelAction?.content
              ?.transcriptRenderer?.content?.transcriptSearchPanelRenderer?.body
              ?.transcriptSegmentListRenderer?.initialSegments || [];
          if (segments.length > 0) {
            return segments;
          }
        }
      } catch (e) {
        console.warn("[Transcript] Method 3 (get_transcript API) failed:", e);
      }
    }

    // METHOD 4 (Last resort): Direct caption URL without POT (may fail on some videos)
    if (dataKey === "ytInitialPlayerResponse") {
      const baseUrl =
        ytData?.captions?.playerCaptionsTracklistRenderer?.captionTracks?.[0]
          ?.baseUrl;
      if (baseUrl) {
        try {
          const captionUrl = `${baseUrl}&fmt=json3`;
          const json = await fetch(captionUrl).then((res) => {
            if (!res.ok) {
              throw new Error(`Fetch failed with status: ${res.status}`);
            }
            return res.json();
          });
          if (json.events?.length > 0) {
            return json.events;
          }
        } catch (e) {
          console.warn("[Transcript] Method 4 (Direct caption URL) failed:", e);
        }
      }
    }

    throw new Error(
      "No captions found. This video doesn't have subtitles or auto-generated captions."
    );
  }

  // --- Main Entry Point ---

  async function getTranscriptDict(videoUrl) {
    const isShorts = /youtube\.com\/shorts\//.test(videoUrl);
    const videoId = isShorts
      ? videoUrl.split("/shorts/")[1].split(/[/?#&]/)[0]
      : new URLSearchParams(new URL(videoUrl).search).get("v");

    if (isShorts) {
      // For Shorts, fetch the regular watch page HTML directly
      const transformedUrl = `https://www.youtube.com/watch?v=${videoId}`;
      try {
        const res = await fetch(transformedUrl);
        if (!res.ok) {
          throw new Error(`Failed to fetch transformed URL: ${res.status}`);
        }
        const html = await res.text();
        const { title, ytData, dataKey, resolvedType } =
          await resolveYouTubeDataFromHtml(html);
        const segments = await getTranscriptItems(ytData, dataKey, videoId);

        if (!segments.length) {
          return { title, transcript: [] };
        }

        const transcript = createTranscriptArray(segments, resolvedType);
        return { title, transcript };
      } catch (error) {
        console.error("[Transcript] Error with Shorts transcript:", error);
        throw new Error(
          "This Short doesn't have captions. Not all Shorts have auto-generated transcripts.",
          { cause: error }
        );
      }
    }

    // Regular video
    const { title, ytData, dataKey, resolvedType } =
      await resolveYouTubeData(videoUrl);
    const segments = await getTranscriptItems(ytData, dataKey, videoId);

    if (!segments.length) {
      return { title, transcript: [] };
    }

    const transcript = createTranscriptArray(segments, resolvedType);
    return { title, transcript };
  }

  // --- Expose Global Function ---

  /**
   * Fetches all transcript segments for the current YouTube video.
   * @returns {Promise<{title: string, transcript: Array<[string, string]>}>}
   *   title: Video title
   *   transcript: Array of [timestamp, text] pairs
   */
  window.getYouTubeTranscript = async function getYouTubeTranscript() {
    const videoUrl = window.location.href;

    if (
      !videoUrl.includes("youtube.com/watch") &&
      !videoUrl.includes("youtube.com/shorts/")
    ) {
      const msg =
        "Not on a YouTube video page. Navigate to a YouTube video first.";
      console.error(`[Transcript] ${msg}`);
      throw new Error(msg);
    }

    try {
      const result = await getTranscriptDict(videoUrl);
      const { transcript } = result;

      if (transcript.length === 0) {
        console.warn("[Transcript] No transcript segments found.");
      }

      return result;
    } catch (err) {
      console.error("[Transcript] Failed to fetch transcript:", err.message);
      throw err;
    }
  };
})();
