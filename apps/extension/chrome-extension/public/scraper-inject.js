// Scraper functionality for dynamic injection
// This file will be injected into web pages to perform DOM analysis

// Immediate diagnostic: log that script is executing
// Set a global flag immediately to verify script execution
try {
  window.__scraperScriptLoaded = true;
  window.__scraperScriptLoadTime = Date.now();
} catch (e) {
  console.error("[scraper-inject] Error in initial diagnostic:", e);
}

/**
 * Find potential table structures on the page
 * Based on the scraper-web-extension algorithm
 */
function findTablesOnPage() {
  const bodyArea = document.body.offsetWidth * document.body.offsetHeight;
  const candidates = [];

  // Get all elements on the page
  const allElements = document.querySelectorAll("body *");

  allElements.forEach((element) => {
    if (!(element instanceof HTMLElement)) {
      return;
    }
    const htmlElement = element;
    const area = htmlElement.offsetWidth * htmlElement.offsetHeight;

    // Filter: element must be at least 2% of page area
    if (area < bodyArea * 0.02) {
      return;
    }

    // Analyze children for repetitive patterns
    const analysis = analyzeChildren(element);
    if (analysis.children.length < 3) {
      return; // Need at least 3 repetitive elements
    }

    // Calculate score: area × children²
    const score = area * analysis.children.length * analysis.children.length;

    // Generate CSS selector for this element
    const selector = generateSelector(element);

    candidates.push({
      selector: selector,
      goodClasses: analysis.goodClasses,
      score: score,
      element: element
    });
  });

  // Sort by score (highest first) and return top 5
  return candidates.sort((a, b) => b.score - a.score).slice(0, 5);
}

/**
 * Analyze children of an element to find repetitive patterns
 * Based on CSS class frequency analysis
 */
function analyzeChildren(element) {
  const children = Array.from(element.children);
  const classFrequency = {};
  const classCombos = {};

  // Count class frequencies
  children.forEach((child) => {
    if (
      ["script", "img", "meta", "style", "svg", "path", "rect"].includes(
        child.nodeName.toLowerCase()
      )
    ) {
      return; // Skip non-content elements
    }

    const text = child.textContent?.trim();
    if (!text || text.length === 0) {
      return; // Skip empty elements
    }

    try {
      const classes = (child?.className || "")
        .trim()
        .split(/\s+/)
        .filter((c) => c.length > 0);
      const combo = classes.sort().join(" ");

      // Count class combinations
      classCombos[combo] = (classCombos[combo] || 0) + 1;

      // Count individual classes
      classes.forEach((cls) => {
        classFrequency[cls] = (classFrequency[cls] || 0) + 1;
      });
    } catch (_error) {}
  });

  // Find "good" classes (appearing in >50% of children)
  const goodClasses = Object.keys(classCombos).filter((combo) => {
    return classCombos[combo] >= children.length / 2 - 2;
  });

  // If no good class combinations, try individual classes
  if (goodClasses.length === 0) {
    const individualGoodClasses = Object.keys(classFrequency).filter((cls) => {
      return classFrequency[cls] >= children.length / 2 - 2;
    });
    goodClasses.push(...individualGoodClasses);
  }

  // Filter children that match good classes
  const matchingChildren = children.filter((child) => {
    if (
      ["script", "img", "meta", "style", "svg", "path", "rect"].includes(
        child.tagName.toLowerCase()
      )
    ) {
      return false;
    }
    try {
      const classes = (child?.className?.trim() || "").split(/\s+/);
      return goodClasses.some((goodClass) => {
        const goodClassParts = goodClass.split(" ");
        return goodClassParts.every((part) => classes.includes(part));
      });
    } catch (_error) {
      return false;
    }
  });

  return {
    children: matchingChildren,
    goodClasses: goodClasses
  };
}

/**
 * Generate a CSS selector for an element
 * Based on the scraper-web-extension algorithm
 */
function generateSelector(element) {
  const parts = [];
  let current = element;

  while (
    current &&
    current !== document.body &&
    current !== document.documentElement
  ) {
    let selector = current.tagName.toLowerCase();

    // Add ID if present and not numeric
    if (current.id && !current.id.match(/\d+/g)) {
      selector += `#${escapeCssSelector(current.id)}`;
    }
    if (
      ["script", "img", "meta", "style", "svg", "path", "rect"].includes(
        current.tagName.toLowerCase()
      )
    ) {
      return parts.join(" > ");
    }
    // Add classes if present
    if (current.className) {
      const classes = current.className
        .trim()
        .split(/\s+/)
        .filter((c) => c.length > 0);
      if (classes.length > 0) {
        selector += `.${classes.map((c) => escapeCssSelector(c)).join(".")}`;
      }
    }

    parts.unshift(selector);
    current = current.parentElement;
  }

  return parts.join(" > ");
}

/**
 * Escape special characters in CSS selectors
 */
function escapeCssSelector(className) {
  return className.replace(/[!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~]/g, "\\$&");
}

/**
 * Extract data from a table structure
 * Based on the scraper-web-extension getTableData function
 * @param {string[]} goodClasses - Array of good class names to find rows
 * @param {boolean} skipVisitedCheck - If true, skip the visited check (for initial load)
 */
async function extractTableData(goodClasses, skipVisitedCheck = false) {
  // Rows without a class give the class "" (e.g. plain <tr>); without this
  // filter no selector matches and the direct-children fallback never runs.
  goodClasses = goodClasses.filter((c) => c.trim().length > 0);
  // Always use the highlighted table selector
  const selector = ".tablescraper-selected-table";
  const tableElement = document.querySelector(selector);
  if (!tableElement) {
    console.error(
      "[extractTableData] Table element not found for selector:",
      selector
    );
    throw new Error("Table element not found");
  }

  // Find rows using good classes
  const rows = [];
  if (goodClasses.length > 0) {
    goodClasses.forEach((goodClass) => {
      const classParts = goodClass
        .split(" ")
        .filter((part) => part.trim().length > 0);
      if (classParts.length === 0) {
        return; // Skip empty or whitespace-only class names
      }
      const classSelector = classParts
        .map((part) => `.${escapeCssSelector(part)}`)
        .join("");
      const elements = tableElement.querySelectorAll(classSelector);
      rows.push(...Array.from(elements));
    });
  } else {
    // Fallback: use direct children
    rows.push(...Array.from(tableElement.children));
  }

  // Remove duplicates
  const uniqueRows = Array.from(new Set(rows));

  // Check if content was recently visited to avoid duplicate scraping
  // Skip this check for initial load (extractFirstPage)
  if (!skipVisitedCheck) {
    const pageContent = uniqueRows
      .map((row) => row.textContent?.trim() || "")
      .join("\n");

    const isVisited = await isRecentlyVisited(pageContent);

    if (isVisited) {
      console.warn(
        "[extractTableData] Content already visited, throwing error"
      );
      throw new Error(
        "Table not changed. If the last page was not reached, try to increase crawl delay."
      );
    }
  } else {
  }

  // Extract data from each row
  const rowData = [];

  uniqueRows.forEach((row) => {
    const data = {};
    traverseElement(row, "", data);

    // Only include rows with data
    if (Object.keys(data).length > 0) {
      rowData.push(data);
    }
  });

  // Mark this page content as visited (fire and forget)
  // Only mark as visited if we didn't skip the visited check (i.e., during crawling, not initial load)
  if (!skipVisitedCheck) {
    const pageContent = uniqueRows
      .map((row) => row.textContent?.trim() || "")
      .join("\n");
    markAsVisited(pageContent).catch(() => {
      // Ignore errors in marking as visited
    });
  } else {
  }

  // Process raw data to generate fields and structured data
  return processRawData(rowData);
}

/**
 * Recursively traverse an element to extract all text and attributes
 */
function traverseElement(element, parentPath, rowData, siblingIndex = 0) {
  const tagName = element.tagName.toLowerCase();
  if (
    ["script", "img", "meta", "style", "svg", "path", "rect"].includes(tagName)
  ) {
    return;
  }

  const classes = (element?.className || "")
    .trim()
    .split(/\s+/)
    .filter((c) => c.length > 0);
  const classStr =
    classes.length > 0
      ? `.${classes.map((c) => escapeCssSelector(c)).join(".")}`
      : "";

  // Siblings with the same tag and classes (plain <td>s) need their position
  // in the path, or each one overwrites the last.
  const position = siblingIndex > 0 ? `:${siblingIndex}` : "";
  const path = `${parentPath}/${tagName}${position}${classStr}`;

  // Get direct child elements (excluding non-content elements)
  const childElements = Array.from(element.children || []).filter(
    (child) =>
      !["script", "img", "meta", "style", "svg", "path", "rect"].includes(
        child.tagName.toLowerCase()
      )
  );

  // Check if element has any text-containing child elements
  const hasTextChildren = childElements.some((child) => {
    const childText = (child.textContent || "").trim();
    return childText.length > 0;
  });

  // Extract direct text nodes (text that's not inside child elements)
  const directTextNodes = Array.from(element.childNodes)
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent?.trim() || "")
    .filter((text) => text.length > 0);

  const directText = directTextNodes.join(" ").trim();

  // Only extract textContent if:
  // 1. Element has direct text content (not just from children), OR
  // 2. Element has no text-containing children (leaf node)
  // This prevents parent elements from containing concatenated text from all children
  if (directText.length > 0 || !hasTextChildren) {
    const text = (element.textContent || "").trim();
    if (text && text.length > 0) {
      rowData[path] = text;
    }
  }

  // Extract attributes
  const href = element.getAttribute("href");
  if (href) {
    try {
      // Convert relative URL to absolute URL using the page's base URL
      const absoluteUrl = new URL(href, window.location.href).href;
      rowData[`${path} href`] = absoluteUrl;
    } catch (_e) {
      // If URL parsing fails (e.g., javascript: or malformed), keep original
      rowData[`${path} href`] = href;
    }
  }

  const src = element.getAttribute("src");
  if (src) {
    try {
      // Convert relative URL to absolute URL for images/resources
      const absoluteUrl = new URL(src, window.location.href).href;
      rowData[`${path} src`] = absoluteUrl;
    } catch (_e) {
      // If URL parsing fails, keep original
      rowData[`${path} src`] = src;
    }
  }

  // Recursively process children
  const signature = (child) =>
    `${child.tagName}.${(child.className || "").toString().trim()}`;
  const counts = {};
  childElements.forEach((child) => {
    counts[signature(child)] = (counts[signature(child)] || 0) + 1;
  });
  const seen = {};
  childElements.forEach((child) => {
    const key = signature(child);
    seen[key] = (seen[key] || 0) + 1;
    traverseElement(child, path, rowData, counts[key] > 1 ? seen[key] : 0);
  });
}

/**
 * Process raw extracted data to generate clean fields and structured data
 * Based on xlab's intelligent field name generation algorithm
 */
function processRawData(rawData) {
  if (rawData.length === 0) {
    return { fields: [], data: [] };
  }

  const dataLength = rawData.length;
  const classCache = { "": Infinity };
  const pathFrequency = {};
  const columnPaths = {};
  const columnDataPresence = {};
  const columnWeight = {};

  /**
   * Get CSS selector count with caching for performance
   */
  function getSelectorCount(selector) {
    if (!selector || selector.trim().length === 0) {
      return Infinity; // Empty selector is invalid, return Infinity to skip it
    }
    if (selector in classCache) {
      return classCache[selector];
    }
    classCache[selector] = document.querySelectorAll(
      `.${escapeCssSelector(selector)}`
    ).length;
    return classCache[selector];
  }

  // Step 1: Calculate frequency of each data path
  rawData.forEach((row) => {
    for (const path in row) {
      pathFrequency[path] = (pathFrequency[path] || 0) + 1;
    }
  });

  // Step 2: Generate intelligent column names from paths
  Object.keys(pathFrequency).forEach((path) => {
    let bestClassName = "";
    let minCount = Infinity;

    // Find the most specific (least frequent) class name from the path
    path
      .split(" ")[0]
      .split("/")
      .slice(1)
      .reverse()
      .forEach((segment) => {
        segment
          .split(".")
          .slice(1)
          .forEach((className) => {
            if (minCount < 2 * dataLength) {
              return; // Performance optimization
            }
            // Skip empty class names and the scraper's own highlight classes
            if (
              !className ||
              className.trim().length === 0 ||
              className.startsWith("tablescraper-")
            ) {
              return;
            }
            const count = getSelectorCount(className);
            if (count < minCount) {
              bestClassName = className;
              minCount = count;
            }
          });
      });

    // No usable class (plain cells): name the column after its tag.
    if (!bestClassName) {
      const last = path.split(" ")[0].split("/").pop() || "";
      bestClassName = last.split(".")[0].split(":")[0];
    }

    // Handle attributes (href, src, etc.)
    const attribute = path.split(" ")[1];
    if (attribute && Number.isNaN(Number(attribute))) {
      bestClassName += ` ${attribute}`;
    }

    // Step 3: Handle duplicate column names with sophisticated logic
    const rowPresence = rawData.map((row) => path in row);
    if (bestClassName in columnDataPresence) {
      let suffix = 0;
      let foundSlot = false;

      // Check for data disjoint slots
      columnDataPresence[bestClassName].forEach((presenceArray, index) => {
        if (foundSlot) {
          return;
        }
        let isDisjoint = true;
        presenceArray.forEach((hasData, i) => {
          isDisjoint = isDisjoint && !(rowPresence[i] && hasData);
        });
        if (isDisjoint) {
          suffix = index + 1;
          foundSlot = true;
        }
      });

      if (foundSlot) {
        // Merge data into existing slot
        columnDataPresence[bestClassName][suffix - 1] = columnDataPresence[
          bestClassName
        ][suffix - 1].map((hasData, i) => rowPresence[i] || hasData);
      } else {
        // Create new slot
        columnDataPresence[bestClassName].push(rowPresence);
        suffix = columnDataPresence[bestClassName].length;
      }

      if (suffix > 1) {
        bestClassName += ` ${suffix}`;
      }
    } else {
      columnDataPresence[bestClassName] = [rowPresence];
    }

    // Build column path mappings
    if (!(bestClassName in columnPaths)) {
      columnPaths[bestClassName] = [];
    }
    columnPaths[bestClassName].push(path);

    // Calculate column weight
    columnWeight[bestClassName] =
      (columnWeight[bestClassName] || 0) + pathFrequency[path];
  });

  // Step 4: Filter out irrelevant or duplicate columns
  // Note: deletedFields filtering is handled at agent level, not in inject script
  const uniqueRowData = {};
  let finalFields = Object.keys(columnPaths).filter((fieldName) => {
    const valueFrequency = {};
    const rowValues = [];

    // Collect all values for this field
    rawData.forEach((row) => {
      let value = "";
      // Traverse all paths for this field to find the first one with a value
      for (let i = 0; i < columnPaths[fieldName].length; i++) {
        if (columnPaths[fieldName][i] in row) {
          value = row[columnPaths[fieldName][i]];
          valueFrequency[value] = (valueFrequency[value] || 0) + 1;
          break;
        }
      }
      rowValues.push(value);
    });

    // Filter condition 1: All values are the same (useless column like empty columns)
    if (
      Object.keys(valueFrequency).length > 0 &&
      valueFrequency[Object.keys(valueFrequency)[0]] === dataLength
    ) {
      return false;
    }

    // Filter condition 2: Duplicate column data
    const rowValuesString = JSON.stringify(rowValues);
    if (rowValuesString in uniqueRowData) {
      return false;
    }
    uniqueRowData[rowValuesString] = 1;

    // Filter condition 3: Low data coverage (less than 20%)
    return columnWeight[fieldName] >= 0.2 * dataLength;
  });

  // Step 5: Structure the final data
  let finalData = rawData.map((row) => {
    return finalFields.map((fieldName) => {
      for (let i = 0; i < columnPaths[fieldName].length; i++) {
        if (columnPaths[fieldName][i] in row) {
          return row[columnPaths[fieldName][i]];
        }
      }
      return "";
    });
  });

  // Step 6: Filter out completely empty rows (all cells are empty or whitespace)
  finalData = finalData.filter((row) => {
    // Check if row has any non-empty cells
    return row.some((cell) => {
      const cellStr = String(cell || "").trim();
      return cellStr.length > 0;
    });
  });

  // Step 7: Remove duplicate columns based on actual data content
  // This ensures even if column names differ, identical data columns are removed
  if (finalData.length > 0 && finalFields.length > 0) {
    const columnsToKeep = [];
    const columnSignatures = new Set();

    for (let colIndex = 0; colIndex < finalFields.length; colIndex++) {
      // Generate a signature for this column (normalize values for comparison)
      const columnValues = finalData.map((row) => {
        const val = String(row[colIndex] || "").trim();
        return val.toLowerCase(); // Case-insensitive comparison
      });
      const columnSignature = JSON.stringify(columnValues);

      // Check if this column is identical to any already-kept column
      let isDuplicate = false;
      for (const keptColIndex of columnsToKeep) {
        const keptColumnValues = finalData.map((row) => {
          const val = String(row[keptColIndex] || "").trim();
          return val.toLowerCase();
        });
        const keptSignature = JSON.stringify(keptColumnValues);

        if (columnSignature === keptSignature) {
          isDuplicate = true;
          break;
        }
      }

      // If not duplicate, keep this column
      if (!isDuplicate && !columnSignatures.has(columnSignature)) {
        columnsToKeep.push(colIndex);
        columnSignatures.add(columnSignature);
      }
    }

    // If we filtered out some columns, rebuild finalData and finalFields
    if (columnsToKeep.length < finalFields.length) {
      finalFields = columnsToKeep.map((index) => finalFields[index]);
      finalData = finalData.map((row) =>
        columnsToKeep.map((index) => row[index])
      );
    }
  }

  return {
    fields: finalFields,
    data: finalData
  };
}

/**
 * Start interactive mode for marking next button
 * Based on xlab's sophisticated next button detection
 */
function startNextButtonMarkingMode() {
  return new Promise((resolve) => {
    let isMarking = true;
    window.focus();

    // Add visual feedback styles
    const style = document.createElement("style");
    style.textContent = `
      .tablescraper-hover {
        outline: 2px solid #007bff !important;
        outline-offset: 2px !important;
        background-color: rgba(0, 123, 255, 0.1) !important;
        cursor: pointer !important;
      }
      .tablescraper-next-button {
        outline: 3px solid #28a745 !important;
        outline-offset: 2px !important;
        background-color: rgba(40, 167, 69, 0.2) !important;
      }
    `;
    document.head.appendChild(style);

    // Mouse hover handler with improved targeting
    const addHoverEffect = (e) => {
      if (!isMarking) {
        return;
      }

      const target = e.target;
      if (target && target === e.currentTarget) {
        // Remove previous hover effects
        document.querySelectorAll(".tablescraper-hover").forEach((el) => {
          el.classList.remove("tablescraper-hover");
        });

        // Add hover to current element
        const elementWithSelector = document.querySelector(
          generateSelector(target)
        );
        if (elementWithSelector) {
          elementWithSelector.classList.add("tablescraper-hover");
        }
      }
    };

    // Click handler with improved selection logic
    const handleClick = (e) => {
      if (!isMarking) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const target = e.target;
      if (
        target &&
        target !== document.body &&
        target !== document.documentElement
      ) {
        // Clean up event handlers
        cleanup();

        const selector = generateSelector(target);

        // Mark the selected element
        const selectedElement = document.querySelector(selector);
        if (selectedElement) {
          selectedElement.classList.add("tablescraper-next-button");
        }

        resolve({ selector });
      }
    };

    // Cleanup function
    const cleanup = () => {
      isMarking = false;
      document.querySelectorAll("*").forEach((el) => {
        el.removeEventListener("click", handleClick);
        el.removeEventListener("mouseenter", addHoverEffect);
      });

      if (document.head.contains(style)) {
        document.head.removeChild(style);
      }

      document.querySelectorAll(".tablescraper-hover").forEach((el) => {
        el.classList.remove("tablescraper-hover");
      });
    };

    // Add event listeners to all elements
    document.querySelectorAll("*").forEach((el) => {
      el.addEventListener("click", handleClick);
      el.addEventListener("mouseenter", addHoverEffect);
    });

    // Timeout after 60 seconds (longer than before for better UX)
    setTimeout(() => {
      if (isMarking) {
        cleanup();
        resolve({ selector: "" });
      }
    }, 6000);
  });
}

/**
 * Click next button with enhanced interaction simulation
 * Based on xlab's sophisticated click simulation
 */
function clickNextButton(selector) {
  // Try to find element with progressive selector shortening
  let element = findElementBySelector(selector);

  // If element not found with progressive shortening, try alternative strategies
  if (!element || !(element instanceof HTMLElement)) {
    console.warn(
      "[clickNextButton] Element not found with progressive shortening, trying alternatives"
    );

    // Strategy 1: Try finding by visible text content (common patterns)
    const nextPatterns = [
      "next",
      "next page",
      ">",
      ">>",
      "siguiente",
      "suivant",
      "下一页",
      "次へ"
    ];
    const links = document.querySelectorAll(
      'a, button, [role="button"], .pagination *'
    );

    for (const link of links) {
      const text = (link.textContent || "").trim().toLowerCase();
      const ariaLabel = (link.getAttribute("aria-label") || "").toLowerCase();
      const title = (link.getAttribute("title") || "").toLowerCase();

      for (const pattern of nextPatterns) {
        if (
          text === pattern ||
          text.includes(pattern) ||
          ariaLabel.includes(pattern) ||
          title.includes(pattern)
        ) {
          element = link;
          break;
        }
      }
      if (element) {
        break;
      }
    }
  }

  if (!element || !(element instanceof HTMLElement)) {
    console.error(
      "[clickNextButton] Element not found after all strategies for selector:",
      selector
    );
    return false;
  }

  // Check if element is visible and interactable
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  const isVisible =
    rect.width > 0 &&
    rect.height > 0 &&
    style.display !== "none" &&
    style.visibility !== "hidden" &&
    parseFloat(style.opacity) > 0;

  if (!isVisible) {
    console.warn(
      "[clickNextButton] Element is not visible, scrolling into view"
    );
    // Scroll element into view
    element.scrollIntoView({
      behavior: "instant",
      block: "center",
      inline: "center"
    });
    // Wait a bit for scroll to complete
    setTimeout(() => {
      performClick(element);
    }, 300);
    return true;
  }

  // Mark element as next button
  element.classList.add("tablescraper-next-button");

  // Perform the click
  performClick(element);
  return true;
}

/**
 * Perform the actual click action with multiple strategies
 */
function performClick(element) {
  // Check if element is disabled or has pointer-events: none
  const style = window.getComputedStyle(element);
  const isDisabled =
    element.hasAttribute("disabled") ||
    element.getAttribute("aria-disabled") === "true" ||
    style.pointerEvents === "none" ||
    style.cursor === "not-allowed";

  if (isDisabled) {
    console.warn(
      "[performClick] Element appears to be disabled, attempting to enable"
    );
    // Try to enable it (remove disabled attribute)
    if (element.hasAttribute("disabled")) {
      element.removeAttribute("disabled");
    }
    if (style.pointerEvents === "none") {
      element.style.pointerEvents = "auto";
    }
  }

  // Strategy 1: Scroll into view first if needed
  const rect = element.getBoundingClientRect();
  const viewportHeight =
    window.innerHeight || document.documentElement.clientHeight;
  const viewportWidth =
    window.innerWidth || document.documentElement.clientWidth;

  if (
    rect.top < 0 ||
    rect.bottom > viewportHeight ||
    rect.left < 0 ||
    rect.right > viewportWidth
  ) {
    element.scrollIntoView({
      behavior: "instant",
      block: "center",
      inline: "center"
    });
    // Wait a bit for scroll to complete
    setTimeout(() => {
      continueClick(element);
    }, 100);
    return;
  }

  continueClick(element);
}

/**
 * Continue with the click action after scrolling if needed
 */
function continueClick(element) {
  // Strategy 1: For links, try setting window.location directly (most reliable for navigation)
  if (element.tagName === "A" && element.href) {
    const href = element.href;
    // Check if it's a same-page anchor or external link
    if (
      href &&
      href !== window.location.href &&
      !href.startsWith("#") &&
      !href.startsWith("javascript:")
    ) {
      window.location.href = href;
      return;
    }
  }

  // Strategy 2: Try native click first (most reliable for JavaScript handlers)
  let nativeClickWorked = false;
  try {
    // For Vue/React SPAs: Try clicking on child elements first
    const clickableChildren = element.querySelectorAll(
      'button, a, span, [role="button"]'
    );
    if (clickableChildren.length > 0) {
      clickableChildren[0].click();
    }

    // Focus the element first if it's focusable
    if (element.focus && typeof element.focus === "function") {
      element.focus();
    }

    // Store URL and content hash before click to detect navigation
    const urlBefore = window.location.href;
    const contentBefore = document.body.innerHTML.length;

    // Try multiple click approaches
    element.click();

    // For SPAs, also try clicking at exact coordinates
    setTimeout(() => {
      const rect = element.getBoundingClientRect();
      const x = rect.left + rect.width / 2 + window.scrollX;
      const y = rect.top + rect.height / 2 + window.scrollY;

      // Create a more realistic click event
      const realClickEvent = new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        view: window,
        button: 0,
        buttons: 1,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
        screenX: x,
        screenY: y,
        isTrusted: false // Vue/React might check this, but we can't fake it
      });
      element.dispatchEvent(realClickEvent);
    }, 50);

    // Check if page changed (URL or content)
    setTimeout(() => {
      const contentAfter = document.body.innerHTML.length;
      if (
        window.location.href !== urlBefore ||
        Math.abs(contentAfter - contentBefore) > 1000
      ) {
        nativeClickWorked = true;
      }
    }, 300);
  } catch (error) {
    console.warn("[continueClick] Native click() failed:", error);
  }

  // Strategy 3: Dispatch PointerEvents (more modern, better for SPAs like Vue/React)
  setTimeout(() => {
    if (nativeClickWorked) {
      return;
    }
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;

    // First try PointerEvents (more modern, Vue/React might handle these better)
    const pointerEventSequence = [
      { name: "pointerover", delay: 0 },
      { name: "pointerenter", delay: 5 },
      { name: "pointerdown", delay: 10 },
      { name: "pointerup", delay: 100 }
    ];

    pointerEventSequence.forEach(({ name, delay }) => {
      setTimeout(() => {
        const event = new PointerEvent(name, {
          bubbles: true,
          cancelable: true,
          view: window,
          button: 0,
          buttons: name === "pointerdown" ? 1 : 0,
          clientX: x,
          clientY: y,
          screenX: x + window.screenX,
          screenY: y + window.screenY,
          pointerId: 1,
          pointerType: "mouse",
          isPrimary: true
        });
        element.dispatchEvent(event);
      }, delay);
    });

    // Then follow up with mouse events
    const eventSequence = [
      { name: "mouseenter", delay: 110 },
      { name: "mouseover", delay: 115 },
      { name: "mousedown", delay: 120 },
      { name: "mouseup", delay: 200 },
      { name: "click", delay: 205 }
    ];

    eventSequence.forEach(({ name, delay }) => {
      setTimeout(() => {
        const event = new MouseEvent(name, {
          bubbles: true,
          cancelable: true,
          view: window,
          button: 0,
          buttons: name === "mousedown" ? 1 : 0,
          clientX: x,
          clientY: y,
          screenX: x + window.screenX,
          screenY: y + window.screenY
        });
        element.dispatchEvent(event);
      }, delay);
    });
  }, 100);

  // Strategy 4: If it's a button or link, also try focus and Enter key
  if (
    element.tagName === "BUTTON" ||
    element.tagName === "A" ||
    element.getAttribute("role") === "button"
  ) {
    setTimeout(() => {
      try {
        element.focus();
        const events = ["keydown", "keypress", "keyup"];
        events.forEach((eventType, index) => {
          setTimeout(() => {
            const keyEvent = new KeyboardEvent(eventType, {
              bubbles: true,
              cancelable: true,
              key: "Enter",
              code: "Enter",
              keyCode: 13,
              which: 13
            });
            element.dispatchEvent(keyEvent);
          }, index * 50);
        });
      } catch (error) {
        console.warn("[continueClick] Enter key events failed:", error);
      }
    }, 200);
  }

  // Strategy 5: Last resort - find and click parent clickable elements
  setTimeout(() => {
    let parent = element.parentElement;
    let depth = 0;
    while (parent && depth < 3) {
      if (
        parent.tagName === "A" ||
        parent.tagName === "BUTTON" ||
        parent.getAttribute("role") === "button" ||
        parent.onclick ||
        parent.hasAttribute("onclick")
      ) {
        try {
          parent.click();
          break;
        } catch (error) {
          console.warn("[continueClick] Failed to click parent:", error);
        }
      }
      parent = parent.parentElement;
      depth++;
    }
  }, 400);

  // Strategy 6: SPA URL manipulation - try to detect and navigate to next page URL
  setTimeout(() => {
    const currentUrl = new URL(window.location.href);
    let navigated = false;

    // Try common pagination patterns
    const pageParam =
      currentUrl.searchParams.get("page") || currentUrl.searchParams.get("p");
    if (pageParam) {
      const currentPage = parseInt(pageParam, 10) || 1;
      const nextPage = currentPage + 1;
      currentUrl.searchParams.set("page", nextPage.toString());
      window.location.href = currentUrl.href;
      navigated = true;
    }

    // Try hash-based routing (common in SPAs)
    if (!navigated && window.location.hash) {
      const match = window.location.hash.match(/(\d+)/);
      if (match) {
        const currentPage = parseInt(match[1], 10);
        const nextPage = currentPage + 1;
        const newHash = window.location.hash.replace(
          currentPage.toString(),
          nextPage.toString()
        );
        window.location.hash = newHash;
        navigated = true;
      }
    }

    if (navigated) {
    } else {
    }
  }, 600);
}

/**
 * Find element by selector, trying progressively shorter selectors
 */
function findElementBySelector(selector) {
  while (selector.length > 0) {
    const element = document.querySelector(selector);
    if (element) {
      return element;
    }
    // Try shorter selector by removing the first part
    const parts = selector.split(">");
    if (parts.length > 1) {
      selector = parts.slice(1).join(">").trim();
    } else {
      break;
    }
  }
  return null;
}

/**
 * Simulate complete mouse interaction (mousedown, click, mouseup)
 */
function _simulateMouseInteraction(element) {
  const rect = element.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;

  // Create and dispatch mousedown event
  const mouseDownEvent = new MouseEvent("mousedown", {
    bubbles: true,
    cancelable: true,
    view: window,
    button: 0,
    clientX: x,
    clientY: y
  });
  element.dispatchEvent(mouseDownEvent);

  // Create and dispatch click event
  const clickEvent = new MouseEvent("click", {
    bubbles: true,
    cancelable: true,
    view: window,
    button: 0,
    clientX: x,
    clientY: y
  });
  element.dispatchEvent(clickEvent);

  // Create and dispatch mouseup event
  const mouseUpEvent = new MouseEvent("mouseup", {
    bubbles: true,
    cancelable: true,
    view: window,
    button: 0,
    clientX: x,
    clientY: y
  });
  element.dispatchEvent(mouseUpEvent);

  // Also try native click as fallback
  setTimeout(() => {
    element.click();
  }, 100);
}

/**
 * Scroll element to load more content (for infinite scroll)
 * Based on xlab's scroll detection algorithm
 */
function scrollElementToLoadContent(selector) {
  return new Promise((resolve, reject) => {
    const targetElement = document.querySelector(selector);

    if (!targetElement) {
      reject(new Error("Target element not found"));
      return;
    }

    let scrollableElement = targetElement;
    let hasNewContent = false;
    let isStuck = false;
    // Fix: Use children.length of the target element, not querySelectorAll
    const initialChildCount = targetElement.children.length;
    let lastScrollTop = 0;

    // Find scrollable parent element
    while (scrollableElement && scrollableElement !== document.body) {
      if (scrollableElement.scrollHeight > scrollableElement.clientHeight) {
        break;
      }
      scrollableElement = scrollableElement.parentElement;
    }

    if (!scrollableElement) {
      scrollableElement = document.documentElement;
    }

    const scrollDown = (amount) => {
      return new Promise((scrollResolve) => {
        const currentScrollTop = scrollableElement.scrollTop;
        scrollableElement.scrollTop = currentScrollTop + amount;

        setTimeout(() => {
          scrollResolve();
        }, 1000);
      });
    };

    const checkForNewContent = async () => {
      await scrollDown(1000);
      // Fix: Check children count of the target element
      const newChildCount = targetElement.children.length;
      hasNewContent = newChildCount > initialChildCount;
      isStuck = scrollableElement.scrollTop === lastScrollTop;
      lastScrollTop = scrollableElement.scrollTop;

      if (!hasNewContent && !isStuck) {
        // Continue scrolling
        setTimeout(checkForNewContent, 500);
      } else {
        resolve();
      }
    };

    // Start the scrolling process
    checkForNewContent();
  });
}

/**
 * Generate SHA-256 hash for content using Web Crypto API
 * Falls back to simple hash if crypto is not available
 */
async function generateContentHash(content) {
  try {
    // Try to use Web Crypto API for SHA-256
    const encoder = new TextEncoder();
    const data = encoder.encode(content);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (_error) {
    // Fallback to simple hash
    return generateSimpleHash(content);
  }
}

/**
 * Generate simple hash for content (fallback when crypto is not available)
 */
function generateSimpleHash(content) {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return hash.toString();
}

/**
 * Mark element as visited using localStorage (persistent across sessions)
 * Based on xlab's implementation
 */
async function markAsVisited(content) {
  try {
    // Initialize visited array if not exists
    if (localStorage.getItem("visited") === null) {
      localStorage.setItem("visited", JSON.stringify([]));
    }

    const visited = JSON.parse(localStorage.getItem("visited") || "[]");
    const hash = await generateContentHash(content);
    visited.push(hash);

    // Keep only last 10 hashes to prevent unlimited growth
    if (visited.length > 10) {
      visited.shift();
    }

    localStorage.setItem("visited", JSON.stringify(visited));
  } catch (error) {
    console.warn("Failed to mark as visited:", error);
  }
}

/**
 * Check if content was recently visited (checks last 2 pages)
 * Based on xlab's implementation
 */
async function isRecentlyVisited(content) {
  try {
    if (localStorage.getItem("visited") === null) {
      return false;
    }

    const visited = JSON.parse(localStorage.getItem("visited") || "[]");
    if (visited.length === 0) {
      return false;
    }

    const hash = await generateContentHash(content);
    const lastHash = visited[visited.length - 1];
    const secondLastHash = visited[visited.length - 2];

    return hash === lastHash || hash === secondLastHash;
  } catch (error) {
    console.warn("Failed to check if visited:", error);
    return false;
  }
}

// Global state for table management (similar to xlab)
let foundTables = [];
let currentTableIndex = 0;
let justClickedNext = false; // Track if we just clicked next button

/**
 * Inject CSS styles for table highlighting
 */
function injectHighlightStyles() {
  if (document.getElementById("tablescraper-highlight-styles")) {
    return; // Styles already injected
  }

  const style = document.createElement("style");
  style.id = "tablescraper-highlight-styles";
  style.textContent = `
    .tablescraper-selected-table {
      outline: 3px solid #3b82f6 !important;
      outline-offset: 2px !important;
      box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.2) !important;
    }
    .tablescraper-selected-row {
      background-color: rgba(59, 130, 246, 0.1) !important;
      outline: 1px solid rgba(59, 130, 246, 0.3) !important;
    }
  `;
  document.head.appendChild(style);
}

/**
 * Get children elements for a table (rows) based on good classes
 */
function getTableChildren(tableElement, goodClasses) {
  goodClasses = goodClasses.filter((c) => c.trim().length > 0);
  const children = [];
  if (goodClasses.length > 0) {
    goodClasses.forEach((goodClass) => {
      const classParts = goodClass
        .split(" ")
        .filter((part) => part.trim().length > 0);
      if (classParts.length === 0) {
        return;
      }
      const classSelector = classParts
        .map((part) => `.${escapeCssSelector(part)}`)
        .join("");
      const elements = tableElement.querySelectorAll(classSelector);
      children.push(...Array.from(elements));
    });
  } else {
    // Fallback: use direct children
    children.push(...Array.from(tableElement.children));
  }
  // Remove duplicates
  return Array.from(new Set(children));
}

/**
 * Highlight the current table
 * Similar to xlab's highlightCurrentTable function
 */
function highlightCurrentTable() {
  if (foundTables.length === 0 || !foundTables[currentTableIndex]) {
    return;
  }

  // Remove previous highlighting
  document.querySelectorAll(".tablescraper-selected-table").forEach((el) => {
    el.classList.remove("tablescraper-selected-table");
  });
  document.querySelectorAll(".tablescraper-selected-row").forEach((el) => {
    el.classList.remove("tablescraper-selected-row");
  });

  // Add current highlighting
  const currentTable = foundTables[currentTableIndex];
  if (currentTable.table && currentTable.table instanceof HTMLElement) {
    currentTable.table.classList.add("tablescraper-selected-table");

    // Highlight rows (children)
    const children = getTableChildren(
      currentTable.table,
      currentTable.goodClasses
    );
    children.forEach((child) => {
      if (child instanceof HTMLElement) {
        child.classList.add("tablescraper-selected-row");
      }
    });
  }
}

/**
 * Clear all table highlighting
 * Similar to xlab's clearTableHighlighting function
 */
function clearTableHighlighting() {
  document.querySelectorAll(".tablescraper-selected-table").forEach((el) => {
    el.classList.remove("tablescraper-selected-table");
  });
  document.querySelectorAll(".tablescraper-selected-row").forEach((el) => {
    el.classList.remove("tablescraper-selected-row");
  });
}

/**
 * Find data tables on page and store them in foundTables array
 * Similar to xlab's findDataTables but uses existing findTablesOnPage
 */
function findDataTables() {
  // Inject highlight styles first
  injectHighlightStyles();

  const tables = findTablesOnPage();
  foundTables = tables.map((table, index) => ({
    table: table.element,
    goodClasses: table.goodClasses,
    selector: table.selector,
    score: table.score,
    tableId: index
  }));
  currentTableIndex = 0;

  // Highlight the first table after finding tables
  if (foundTables.length > 0) {
    highlightCurrentTable();
  }

  return foundTables;
}

/**
 * Start next button detection mode (for message listener compatibility)
 * Uses existing startNextButtonMarkingMode but wraps in callback style
 */
function startNextButtonDetection(callback) {
  startNextButtonMarkingMode()
    .then((result) => {
      callback(result);
    })
    .catch((error) => {
      callback({ error: error.message || "Failed to detect next button" });
    });
}

/**
 * Handle next button - mark or click
 * Similar to xlab's handleNextButton
 */
function handleNextButton(selector, callback, markOnly = false) {
  if (!selector) {
    callback({
      error: markOnly
        ? "Next button not found"
        : "No more next buttons: Finished crawling",
      errorId: markOnly ? "error" : "finished"
    });
    return;
  }

  const element = findElementBySelector(selector);
  if (element && element instanceof HTMLElement) {
    element.classList.add("tablescraper-next-button");

    if (markOnly) {
      callback({});
    } else {
      const clicked = clickNextButton(selector);
      if (clicked) {
        callback({});
      } else {
        callback({
          error: "Failed to click next button",
          errorId: "error"
        });
      }
    }
  } else {
    callback({
      error: markOnly
        ? "Next button not found"
        : "No more next buttons: Finished crawling",
      errorId: markOnly ? "error" : "finished"
    });
  }
}

/**
 * Scroll element to load content (with callback for message listener)
 */
function scrollElementToLoadContentWithCallback(selector, callback) {
  scrollElementToLoadContent(selector)
    .then(() => {
      callback({});
    })
    .catch((error) => {
      callback({ error: error.message || "Failed to scroll" });
    });
}

// Make functions available globally
window.findTablesOnPage = findTablesOnPage;
window.extractTableData = extractTableData;
window.startNextButtonMarkingMode = startNextButtonMarkingMode;
window.clickNextButton = clickNextButton;
window.scrollElementToLoadContent = scrollElementToLoadContent;
window.markAsVisited = markAsVisited;
window.isRecentlyVisited = isRecentlyVisited;
window.highlightCurrentTable = highlightCurrentTable;
window.clearTableHighlighting = clearTableHighlighting;

// Inject highlight styles immediately when script loads
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    injectHighlightStyles();
  });
} else {
  injectHighlightStyles();
}

/**
 * Wait for page to be stable after an action
 * This monitors DOM mutations to detect when the page has finished updating
 * Based on xlab's network monitoring but using MutationObserver
 */
async function waitForPageStability(options = {}) {
  const { minWaitMs = 1000, maxWaitMs = 20000, networkQuietMs = 500 } = options;

  // Capture initial URL to detect navigation
  const initialUrl = window.location.href;
  const initialContentHash = await generateContentHash(document.body.innerHTML);

  // First, wait for minimum time
  await new Promise((resolve) => setTimeout(resolve, minWaitMs));

  // Then wait for DOM to stabilize
  return new Promise((resolve) => {
    let lastMutationTime = Date.now();
    let checkInterval = null;
    let mutationObserver = null;
    const startTime = Date.now();
    let stableCheckCount = 0;
    const requiredStableChecks = 2; // Require 2 consecutive stable checks

    const cleanup = () => {
      if (checkInterval) {
        clearInterval(checkInterval);
        checkInterval = null;
      }
      if (mutationObserver) {
        mutationObserver.disconnect();
        mutationObserver = null;
      }
    };

    const checkStability = async () => {
      const now = Date.now();
      const timeSinceLastMutation = now - lastMutationTime;
      const elapsed = now - startTime;

      // Check if URL changed (indicates navigation)
      const urlChanged = window.location.href !== initialUrl;
      const currentContentHash = await generateContentHash(
        document.body.innerHTML
      );
      const contentChanged = currentContentHash !== initialContentHash;

      // Log current state for debugging
      if (elapsed % 1000 < 100) {
        // Log roughly every second
      }

      // If exceeded max wait time, resolve anyway
      if (elapsed >= maxWaitMs) {
        cleanup();
        resolve();
        return;
      }

      // If no mutations for networkQuietMs, check if page actually changed
      if (timeSinceLastMutation >= networkQuietMs) {
        stableCheckCount++;

        // If URL changed or content changed, we know something happened
        if (urlChanged) {
          cleanup();
          resolve();
          return;
        }

        // If content changed but URL didn't (AJAX/SPA update), wait a bit more to ensure stable
        if (contentChanged && stableCheckCount >= requiredStableChecks) {
          cleanup();
          resolve();
          return;
        }

        // If nothing changed but we've been stable, might be same page - resolve anyway after longer wait
        if (!contentChanged && stableCheckCount >= requiredStableChecks + 2) {
          // Wait longer for SPAs
          cleanup();
          resolve();
          return;
        }
      } else {
        // Reset stable check count if mutations occurred
        stableCheckCount = 0;
      }
    };

    // Set up mutation observer
    mutationObserver = new MutationObserver(() => {
      lastMutationTime = Date.now();
      stableCheckCount = 0; // Reset when mutations occur
    });

    // Observe DOM changes
    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true
    });

    // Check stability periodically
    checkInterval = setInterval(checkStability, networkQuietMs);
  });
}

// Message listener for communication with side-panel (similar to xlab)
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Handle ping to check if script is loaded
  if (message.action === "ping") {
    sendResponse({ pong: true });
    return false;
  }

  switch (message.action) {
    case "findTables": {
      findDataTables();
      if (foundTables.length === 0) {
        sendResponse({ error: "No tables found on this page" });
        return false;
      }
      // Highlight is already done in findDataTables()
      sendResponse({
        tableId: currentTableIndex,
        tableSelector: foundTables[currentTableIndex].selector,
        goodClasses: foundTables[currentTableIndex].goodClasses,
        href: window.location.href,
        hostname: window.location.hostname
      });
      return true;
    }

    case "nextTable": {
      if (foundTables.length === 0) {
        findDataTables();
      }
      if (foundTables.length === 0) {
        sendResponse({ error: "No tables found on this page" });
        return false;
      }
      currentTableIndex = (currentTableIndex + 1) % foundTables.length;
      // Clear visited state when switching tables
      localStorage.removeItem("visited");
      // Highlight the newly selected table
      highlightCurrentTable();
      sendResponse({
        tableId: currentTableIndex,
        tableSelector: foundTables[currentTableIndex].selector,
        goodClasses: foundTables[currentTableIndex].goodClasses,
        href: window.location.href,
        hostname: window.location.hostname
      });
      return true;
    }

    case "getTableData": {
      // Use async IIFE to handle await
      (async () => {
        try {
          // Directly use the highlighted table selector for simplicity
          // Since we guarantee only one table has the tablescraper-selected-table class
          const selector = ".tablescraper-selected-table";
          let tableElement = document.querySelector(selector);

          // If no selected table found or foundTables is empty, re-find tables (e.g., after page navigation)
          if (!tableElement || foundTables.length === 0) {
            const _found = findDataTables();

            // Wait a bit for DOM to update and highlighting to be applied
            await new Promise((resolve) => setTimeout(resolve, 100));

            // Try to find the table again after re-finding
            tableElement = document.querySelector(selector);
            if (!tableElement) {
              console.error(
                "[scraper-inject] getTableData: No selected table found after re-finding"
              );
              console.error(
                `[scraper-inject] getTableData: foundTables.length=${foundTables.length}, currentTableIndex=${currentTableIndex}`
              );
              if (foundTables.length > 0 && foundTables[currentTableIndex]) {
                console.error(
                  `[scraper-inject] getTableData: Table exists but not highlighted:`,
                  foundTables[currentTableIndex].selector
                );
              }
              sendResponse({ error: "No selected table found" });
              return;
            }
          }

          const goodClasses = foundTables[currentTableIndex]?.goodClasses || [];

          // Check if we should skip visited check (for initial load or right after clicking next)
          // If we just clicked next, clear visited state and skip check to allow extraction even if content is same
          let skipVisitedCheck = message.skipVisitedCheck || false;
          if (justClickedNext) {
            localStorage.removeItem("visited");
            skipVisitedCheck = true; // Skip visited check for this extraction
          }

          extractTableData(goodClasses, skipVisitedCheck)
            .then((data) => {
              // Ensure table is highlighted after extraction
              if (foundTables.length > 0 && foundTables[currentTableIndex]) {
                highlightCurrentTable();
              }
              sendResponse({
                data: data.data,
                fields: data.fields,
                tableSelector: ".tablescraper-selected-table",
                goodClasses: foundTables[currentTableIndex]?.goodClasses || []
              });
            })
            .catch((error) => {
              console.error(
                "[scraper-inject] getTableData: Extraction error:",
                error
              );
              sendResponse({
                error: error.message || "Failed to extract table data",
                errorId: error.message?.includes("not changed")
                  ? "finished"
                  : "error"
              });
            });
        } catch (error) {
          console.error(
            "[scraper-inject] getTableData: Unexpected error:",
            error
          );
          sendResponse({
            error: error.message || "Unexpected error in getTableData",
            errorId: "error"
          });
        }
      })();
      return true; // Keep channel open for async response
    }

    case "getNextButton": {
      startNextButtonDetection(sendResponse);
      return true; // Keep channel open for async response
    }

    case "clickNext": {
      handleNextButton(message.selector, sendResponse, false);
      return true; // Keep channel open for async response
    }

    case "scrollDown": {
      const selector =
        message.selector || foundTables[currentTableIndex]?.selector;
      if (!selector) {
        sendResponse({ error: "No table selector provided" });
        return false;
      }
      scrollElementToLoadContentWithCallback(selector, sendResponse);
      return true; // Keep channel open for async response
    }

    case "markNextButton": {
      handleNextButton(message.selector, sendResponse, true);
      return true; // Keep channel open for async response
    }

    case "clickNextAndWait": {
      // Set flag to indicate we just clicked next
      justClickedNext = true;

      // Capture initial state to detect changes
      const initialUrl = window.location.href;
      const initialScrollY = window.scrollY;
      const initialScrollX = window.scrollX;

      // Clear visited state before clicking to ensure new page content is not marked as visited
      localStorage.removeItem("visited");

      const clicked = clickNextButton(message.selector);

      if (!clicked) {
        justClickedNext = false;
        console.error(
          "[scraper-inject] clickNextAndWait: Failed to click next button"
        );
        sendResponse({
          error: "Failed to click next button",
          errorId: "error"
        });
        return false;
      }

      // Wait a moment for click to register before waiting for stability
      setTimeout(() => {
        // Check if page changed immediately (URL or scroll change)
        const urlChanged = window.location.href !== initialUrl;
        const scrollChanged =
          window.scrollY !== initialScrollY ||
          window.scrollX !== initialScrollX;

        if (urlChanged) {
          // Wait for page to load after navigation
          window.addEventListener(
            "load",
            () => {
              localStorage.removeItem("visited");
              // Reset flag after a delay to allow getTableData to use it (increased to 5s for slower pages)
              setTimeout(() => {
                justClickedNext = false;
              }, 5000);
              sendResponse({ success: true });
            },
            { once: true }
          );
          // Also set a timeout in case load event doesn't fire
          setTimeout(() => {
            localStorage.removeItem("visited");
            setTimeout(() => {
              justClickedNext = false;
            }, 5000);
            sendResponse({ success: true });
          }, 3000);
          return;
        }
        waitForPageStability(message.waitOptions || {})
          .then(() => {
            // Verify that something actually changed
            const finalUrl = window.location.href;
            const urlChanged = finalUrl !== initialUrl;

            // Clear visited state again after page stabilized to ensure next extraction is fresh
            localStorage.removeItem("visited");

            if (!urlChanged && !scrollChanged) {
              console.warn(
                "[scraper-inject] clickNextAndWait: Page stable but no URL/scroll change detected"
              );
            } else {
            }

            // Reset flag after a delay to allow getTableData to use it (increased to 5s for slower pages)
            setTimeout(() => {
              justClickedNext = false;
            }, 5000);
            sendResponse({ success: true });
          })
          .catch((error) => {
            console.error(
              "[scraper-inject] clickNextAndWait: Failed to wait for stability:",
              error
            );
            // Still clear visited even on error
            localStorage.removeItem("visited");
            justClickedNext = false;
            sendResponse({
              error: error.message || "Failed to wait for page stability",
              errorId: "error"
            });
          });
      }, 300); // Increased delay to let click register

      return true; // Keep channel open for async response
    }

    case "scrollDownAndWait": {
      // Scroll and wait for page to stabilize
      scrollElementToLoadContentWithCallback(
        message.selector,
        (scrollResponse) => {
          if (scrollResponse.error) {
            sendResponse(scrollResponse);
            return;
          }

          // Wait for page to stabilize after scroll
          waitForPageStability(message.waitOptions || {})
            .then(() => {
              sendResponse({});
            })
            .catch((error) => {
              sendResponse({
                error: error.message || "Failed to wait for page stability",
                errorId: "error"
              });
            });
        }
      );
      return true; // Keep channel open for async response
    }

    case "clearVisited": {
      // Clear visited state to allow re-scraping the same page
      localStorage.removeItem("visited");
      sendResponse({ success: true });
      return false;
    }

    default:
      sendResponse({});
      return false;
  }
});
