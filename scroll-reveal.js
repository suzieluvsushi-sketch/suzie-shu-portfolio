(() => {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches || !("IntersectionObserver" in window)) return;

  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || target.dataset.revealState !== "pending") continue;
      observer.unobserve(target);
      if (target.matches(":target")) delete target.dataset.revealState;
      else target.dataset.revealState = "entering";
    }
  }, { rootMargin: "0px 0px -24px 0px" });

  const viewportBottom = document.documentElement.clientHeight;
  for (const element of document.querySelectorAll("[data-scroll-reveal]")) {
    const bounds = element.getBoundingClientRect();
    if (!bounds.height || bounds.top < viewportBottom) continue;

    element.dataset.revealState = "pending";
    observer.observe(element);
  }

  // Focused links and controls should appear immediately for keyboard navigation.
  document.addEventListener("focusin", event => {
    const element = event.target.closest("[data-reveal-state]");
    if (element) {
      observer.unobserve(element);
      delete element.dataset.revealState;
    }
  });

  function finishReveal(event) {
    if (event.animationName === "scroll-reveal") delete event.target.dataset.revealState;
  }

  document.addEventListener("animationend", finishReveal);
  document.addEventListener("animationcancel", finishReveal);
})();
