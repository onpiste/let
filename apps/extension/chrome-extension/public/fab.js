// Floating Action Button (FAB) Content Script
// Injects a draggable button to toggle the extension side panel
// Auto-snaps to nearest edge (left/right) with smooth spring animation

(() => {
  // Prevent multiple injections, and stay off Runlet's own web app, where the
  // chat is already open (apps/web/index.html marks it).
  if (
    document.getElementById("runlet-fab") ||
    document.querySelector('meta[name="cot-app"]')
  ) {
    return;
  }

  // Constants
  const FAB_SIZE = 56;
  const FAB_SIZE_MOBILE = 48;
  const HIDE_OFFSET = 1 / 3; // Percentage of button to hide when docked (1/3 = 2/3 visible)
  const ANIMATION_DURATION = 400; // ms
  const SPRING_EASING = "cubic-bezier(0.34, 1.56, 0.64, 1)"; // Spring bounce effect

  // Create FAB container
  const fab = document.createElement("div");
  fab.id = "runlet-fab";
  fab.innerHTML = `<img src="${chrome.runtime.getURL("icon-128.png")}" alt="" />`;
  // Named for screen readers and on hover; it opens and closes the panel.
  fab.setAttribute("role", "button");
  fab.setAttribute("aria-label", "Open Runlet");
  fab.title = "Open Runlet";

  // Apply styles - use CSS-only positioning, no JS updates for right alignment
  const styles = `
    #runlet-fab {
      position: fixed;
      bottom: 24px;
      right: 0;
      left: auto;
      width: ${FAB_SIZE}px;
      height: ${FAB_SIZE}px;
      background: transparent;
      padding-right:12px;
      color: white;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: grab;
      z-index: 2147483647;
      transition: transform ${ANIMATION_DURATION}ms ${SPRING_EASING};
      border: none;
      outline: none;
      user-select: none;
      touch-action: none;
    }
    #runlet-fab::before {
      content: '';
      position: absolute;
    }
    #runlet-fab.dragging {
      cursor: grabbing;
      transition: none;
      transform: scale(1.08);
    }
    #runlet-fab.animating {
      transition: left ${ANIMATION_DURATION}ms ${SPRING_EASING}, 
                  right ${ANIMATION_DURATION}ms ${SPRING_EASING},
                  top ${ANIMATION_DURATION}ms ${SPRING_EASING},
                  transform ${ANIMATION_DURATION}ms ${SPRING_EASING};
    }
    #runlet-fab:hover:not(.dragging) {
      transform: scale(1.05);
    }
    #runlet-fab.docked-left {
      transform: translateX(-${FAB_SIZE * HIDE_OFFSET}px);
    }
    #runlet-fab.docked-right {
      transform: translateX(${FAB_SIZE * HIDE_OFFSET}px);
    }
    #runlet-fab.docked-left:hover,
    #runlet-fab.docked-right:hover {
      transform: translateX(0) scale(1.05);
    }
    #runlet-fab.active {
      background: transparent;
      animation: pulse 2s ease-in-out infinite;
    }
    @keyframes pulse {
      0%, 100% {
        opacity: 1;
      }
      50% {
        opacity: 0.8;
      }
    }
    #runlet-fab img {
      width: 28px;
      height: 28px;
      transition: transform 0.2s ease;
      pointer-events: none;
    }
    #runlet-fab.docked-left img,
    #runlet-fab.docked-right img {
      transform: scale(0.9);
    }
    #runlet-fab:hover img {
      transform: scale(1.05);
    }
    @media (max-width: 768px) {
      #runlet-fab {
        bottom: 16px;
        width: ${FAB_SIZE_MOBILE}px;
        height: ${FAB_SIZE_MOBILE}px;
      }
      #runlet-fab img {
        width: 24px;
        height: 24px;
      }
      #runlet-fab.docked-left {
        transform: translateX(-${FAB_SIZE_MOBILE * HIDE_OFFSET}px);
      }
      #runlet-fab.docked-right {
        transform: translateX(${FAB_SIZE_MOBILE * HIDE_OFFSET}px);
      }
    }
  `;

  // Inject styles
  const styleSheet = document.createElement("style");
  styleSheet.textContent = styles;
  document.head.appendChild(styleSheet);

  // State
  let isPanelOpen = false;
  let isDragging = false;
  let hasDragged = false;
  let startX = 0;
  let startY = 0;
  let initialLeft = 0;
  let initialTop = 0;
  let _dockedSide = "right"; // Default to right, 'left' or 'right'
  let hasCustomPosition = false; // Track if user has dragged to custom position

  // Get saved position or use CSS default (right side)
  const savedPosition = localStorage.getItem("cot-fab-position");
  if (savedPosition) {
    try {
      const { left, right, top, docked } = JSON.parse(savedPosition);
      // Only apply saved position if it was explicitly saved
      if (top !== undefined) {
        hasCustomPosition = true;
        fab.style.top = `${top}px`;
        fab.style.bottom = "auto";

        // Use right for right-docked, left for left-docked
        if (docked === "right" && right !== undefined) {
          fab.style.right = `${right}px`;
          fab.style.left = "auto";
        } else if (left !== undefined) {
          fab.style.left = `${left}px`;
          fab.style.right = "auto";
        }
      }
      // Restore docked state
      if (docked) {
        _dockedSide = docked;
        fab.classList.add(`docked-${docked}`);
      }
    } catch (_e) {
      // Use CSS default position (right side)
      fab.classList.add("docked-right");
    }
  } else {
    // No saved position, use CSS default and add docked-right class
    fab.classList.add("docked-right");
  }

  // Snap to nearest edge with animation
  const snapToEdge = () => {
    const rect = fab.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;

    // Always snap to the nearest edge (left or right)
    const distanceToLeft = centerX;
    const distanceToRight = window.innerWidth - centerX;
    const shouldSnapLeft = distanceToLeft < distanceToRight;

    // Calculate snap position (vertical)
    const snapY = Math.max(
      0,
      Math.min(window.innerHeight - rect.height, rect.top)
    );

    // Mark that we now have a custom position
    hasCustomPosition = true;

    // Apply animation
    fab.classList.add("animating");
    fab.style.top = `${snapY}px`;
    fab.style.bottom = "auto";

    // Position data for localStorage
    const positionData = { top: snapY };

    if (shouldSnapLeft) {
      // Snap to left edge - use left: 0
      _dockedSide = "left";
      fab.classList.add("docked-left");
      fab.classList.remove("docked-right");
      fab.style.left = "0px";
      fab.style.right = "auto";
      positionData.left = 0;
      positionData.docked = "left";
    } else {
      // Snap to right edge - use right: 0
      _dockedSide = "right";
      fab.classList.add("docked-right");
      fab.classList.remove("docked-left");
      fab.style.right = "0px";
      fab.style.left = "auto";
      positionData.right = 0;
      positionData.docked = "right";
    }

    // Remove animating class after animation completes
    setTimeout(() => {
      fab.classList.remove("animating");
    }, ANIMATION_DURATION);

    // Save position
    localStorage.setItem("cot-fab-position", JSON.stringify(positionData));
  };

  // Drag start handler
  const onDragStart = (e) => {
    isDragging = true;
    hasDragged = false;
    fab.classList.add("dragging");
    fab.classList.remove("docked-left", "docked-right", "animating");
    _dockedSide = null;

    const clientX = e.type.includes("touch") ? e.touches[0].clientX : e.clientX;
    const clientY = e.type.includes("touch") ? e.touches[0].clientY : e.clientY;

    startX = clientX;
    startY = clientY;

    const rect = fab.getBoundingClientRect();
    initialLeft = rect.left;
    initialTop = rect.top;

    e.preventDefault();
  };

  // Drag move handler
  const onDragMove = (e) => {
    if (!isDragging) {
      return;
    }

    const clientX = e.type.includes("touch") ? e.touches[0].clientX : e.clientX;
    const clientY = e.type.includes("touch") ? e.touches[0].clientY : e.clientY;

    const deltaX = clientX - startX;
    const deltaY = clientY - startY;

    // Consider it a drag if moved more than 5px
    if (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5) {
      hasDragged = true;
    }

    let newLeft = initialLeft + deltaX;
    let newTop = initialTop + deltaY;

    // Constrain to viewport (allow slight overflow for snapping)
    const fabRect = fab.getBoundingClientRect();
    const fabWidth = fabRect.width;
    const fabHeight = fabRect.height;

    newLeft = Math.max(
      -fabWidth * 0.2,
      Math.min(window.innerWidth - fabWidth * 0.8, newLeft)
    );
    newTop = Math.max(0, Math.min(window.innerHeight - fabHeight, newTop));

    fab.style.left = `${newLeft}px`;
    fab.style.top = `${newTop}px`;
    fab.style.right = "auto";
    fab.style.bottom = "auto";

    e.preventDefault();
  };

  // Drag end handler
  const onDragEnd = () => {
    if (!isDragging) {
      return;
    }

    isDragging = false;
    fab.classList.remove("dragging");

    // Snap to nearest edge with animation
    snapToEdge();
  };

  // Mouse events
  fab.addEventListener("mousedown", onDragStart);
  document.addEventListener("mousemove", onDragMove);
  document.addEventListener("mouseup", onDragEnd);

  // Touch events
  fab.addEventListener("touchstart", onDragStart, { passive: false });
  document.addEventListener("touchmove", onDragMove, { passive: false });
  document.addEventListener("touchend", onDragEnd);

  // Click handler - only trigger if not dragged
  fab.addEventListener("click", (e) => {
    if (hasDragged) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    // Optimistically update FAB state for smoother animation
    const willBeOpen = !isPanelOpen;
    isPanelOpen = willBeOpen;
    fab.classList.toggle("active", isPanelOpen);

    // Send message to background to toggle side panel
    chrome.runtime.sendMessage({ type: "TOGGLE_SIDE_PANEL" }, (response) => {
      // Check for runtime errors
      if (chrome.runtime.lastError) {
        return;
      }

      // Update FAB state based on response
      if (response?.success && response.isOpen !== undefined) {
        isPanelOpen = response.isOpen;
        fab.classList.toggle("active", isPanelOpen);
      }
    });
  });

  // Handle window resize - constrain vertical position to viewport
  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      // Only need to constrain vertical position, horizontal handled by CSS (left/right)
      if (hasCustomPosition) {
        const rect = fab.getBoundingClientRect();
        const maxTop = window.innerHeight - rect.height;
        if (rect.top > maxTop) {
          fab.style.top = `${maxTop}px`;
        }
      }
    }, 100);
  });

  // Append to body
  document.body.appendChild(fab);
})();
