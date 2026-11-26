const ORIGIN_KEY = "cot.origin";
const STATUS_KEY = "cot.status";
const DEFAULT_ORIGIN = "http://localhost:8787";

const api = globalThis.browser ?? globalThis.chrome;
const hasPromiseApi = Boolean(globalThis.browser);
const storageGet = (keys) =>
  hasPromiseApi
    ? api.storage.local.get(keys)
    : new Promise((resolve) => api.storage.local.get(keys, resolve));
const storageSet = (items) =>
  hasPromiseApi
    ? api.storage.local.set(items)
    : new Promise((resolve) => api.storage.local.set(items, resolve));
const sendMessage = (message) =>
  hasPromiseApi
    ? api.runtime.sendMessage(message)
    : new Promise((resolve) => api.runtime.sendMessage(message, resolve));

const originInput = document.getElementById("origin");
const statusText = document.getElementById("status");
const signInButton = document.getElementById("signin");
const signOutButton = document.getElementById("signout");

if (
  originInput instanceof HTMLInputElement &&
  statusText instanceof HTMLParagraphElement &&
  signInButton instanceof HTMLButtonElement &&
  signOutButton instanceof HTMLButtonElement
) {
  const renderStatus = (status) => {
    if (!status || typeof status.message !== "string") {
      statusText.textContent = "Not connected.";
      return;
    }
    statusText.textContent = status.message;
    statusText.dataset.state = status.state;
  };

  const load = async () => {
    const stored = await storageGet([ORIGIN_KEY, STATUS_KEY]);
    const origin =
      typeof stored[ORIGIN_KEY] === "string" && stored[ORIGIN_KEY]
        ? stored[ORIGIN_KEY]
        : DEFAULT_ORIGIN;
    originInput.value = origin;
    renderStatus(stored[STATUS_KEY]);
  };

  const saveOrigin = async () => {
    const origin = originInput.value.trim().replace(/\/$/, "");
    if (!origin) return;
    await storageSet({ [ORIGIN_KEY]: origin });
  };

  signInButton.addEventListener("click", () => {
    void (async () => {
      await saveOrigin();
      statusText.textContent = "Opening Cot sign-in…";
      await sendMessage({ type: "cot.signin" });
    })();
  });

  signOutButton.addEventListener("click", () => {
    void (async () => {
      await sendMessage({ type: "cot.signout" });
    })();
  });

  originInput.addEventListener("change", () => {
    void saveOrigin();
  });

  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[STATUS_KEY]) return;
    renderStatus(changes[STATUS_KEY].newValue);
  });

  void load();
}

const bookmarkForm = document.getElementById("bookmark-form");
const bookmarkTitle = document.getElementById("bookmark-title");
const bookmarkContent = document.getElementById("bookmark-content");
const bookmarkList = document.getElementById("bookmark-list");

if (
  bookmarkForm instanceof HTMLFormElement &&
  bookmarkTitle instanceof HTMLInputElement &&
  bookmarkContent instanceof HTMLTextAreaElement &&
  bookmarkList instanceof HTMLUListElement
) {
  const send = async (message) => {
    const result = await sendMessage(message);
    if (result && typeof result === "object" && "error" in result) {
      throw new Error(String(result.error));
    }
    return result;
  };

  const renderBookmarks = (bookmarks) => {
    bookmarkList.replaceChildren();
    if (bookmarks.length === 0) {
      const empty = document.createElement("li");
      empty.textContent = "No bookmarks yet.";
      bookmarkList.append(empty);
      return;
    }
    for (const bookmark of bookmarks) {
      const item = document.createElement("li");
      const text = document.createElement("div");
      text.className = "bookmark-text";
      const title = document.createElement("strong");
      title.textContent = bookmark.title;
      const content = document.createElement("p");
      content.textContent = bookmark.content;
      text.append(title, content);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.addEventListener("click", () => {
        void (async () => {
          try {
            const next = await send({
              type: "cot.bookmarks.remove",
              id: bookmark.id
            });
            renderBookmarks(Array.isArray(next) ? next : []);
          } catch (error) {
            statusText.textContent = String(error);
          }
        })();
      });

      item.append(text, remove);
      bookmarkList.append(item);
    }
  };

  const loadBookmarks = async () => {
    try {
      const bookmarks = await send({ type: "cot.bookmarks.list" });
      renderBookmarks(Array.isArray(bookmarks) ? bookmarks : []);
    } catch (error) {
      statusText.textContent = String(error);
    }
  };

  bookmarkForm.addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
      try {
        await send({
          type: "cot.bookmarks.add",
          title: bookmarkTitle.value,
          content: bookmarkContent.value
        });
        bookmarkForm.reset();
        await loadBookmarks();
      } catch (error) {
        statusText.textContent = String(error);
      }
    })();
  });

  api.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes["cot.bookmarks"]) void loadBookmarks();
  });

  void loadBookmarks();
}
