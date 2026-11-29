(() => {
  const header = document.querySelector(".site-header");
  const links = header.querySelectorAll("nav a");
  const oppositeIndex = Math.floor(Math.random() * links.length);
  const direction = Math.random() < .5 ? -1 : 1;

  links.forEach((link, index) => {
    // Pick both directions once per page so each label feels consistent.
    const sign = index === oppositeIndex ? -direction : direction;
    const angle = sign * (1 + Math.random());
    link.style.setProperty("--nav-hover-angle", `${angle.toFixed(2)}deg`);
  });

  const resumeItem = header.querySelector(".resume-nav-item");
  const resumeTooltip = resumeItem.querySelector(".resume-tooltip");
  const clearTooltipDismissal = () => resumeItem.removeAttribute("data-tooltip-dismissed");
  resumeItem.addEventListener("pointerenter", clearTooltipDismissal);
  resumeItem.addEventListener("focusin", clearTooltipDismissal);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && getComputedStyle(resumeTooltip).visibility === "visible") {
      resumeItem.setAttribute("data-tooltip-dismissed", "");
    }
  });

  function updateHeaderBackground() {
    const progress = Math.min(1, Math.max(0, window.scrollY / 56));
    const opacity = progress * progress * (3 - 2 * progress);
    header.style.setProperty("--header-glass-opacity", opacity);
  }

  const observer = new ResizeObserver(([entry]) => {
    const { height } = entry.contentRect;
    document.documentElement.style.setProperty("--site-header-height", `${height}px`);
  });
  observer.observe(header);
  window.addEventListener("scroll", updateHeaderBackground, { passive: true });
  updateHeaderBackground();
})();
