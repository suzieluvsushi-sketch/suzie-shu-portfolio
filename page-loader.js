(() => {
  const loader = document.querySelector(".site-loader");
  if (typeof loader.showModal !== "function") return;

  const root = document.documentElement;
  const progress = loader.querySelector(".site-loader-progress");
  const planet = loader.querySelector(".site-loader-planet");
  const motion = matchMedia("(prefers-reduced-motion: no-preference)");
  const travelDuration = 260;
  const images = document.querySelectorAll(".hero-backdrop img, .post-photo img, .about-script, .site-loader-planet");
  const assets = Array.from(images, img => img.decode());
  if (document.fonts) assets.push(document.fonts.ready);

  let completed = 0;
  let finished = false;
  let hop;
  progress.style.setProperty("--loader-motion-duration", `${travelDuration}ms`);
  root.dataset.portfolioLoading = "";
  loader.addEventListener("cancel", event => event.preventDefault());
  const revealTimer = setTimeout(() => {
    loader.showModal();
    // Establish the empty track before animating to progress made before the dialog opened.
    progress.getBoundingClientRect();
    if (completed) renderProgress();
  }, 180);
  const timeout = setTimeout(finish, 7000);

  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(revealTimer);
    clearTimeout(timeout);
    hop?.cancel();
    if (loader.open) loader.close();
    delete root.dataset.portfolioLoading;
    document.dispatchEvent(new Event("portfolio-ready"));
  }

  function markLoaded() {
    if (finished) return;
    completed++;
    const percent = Math.floor(completed * 100 / assets.length);
    progress.setAttribute("aria-valuenow", percent);
    if (loader.open) renderProgress();
  }

  function renderProgress() {
    progress.style.setProperty("--load-progress", `${progress.getAttribute("aria-valuenow")}%`);
    if (motion.matches && hop?.playState !== "running") {
      hop = planet.animate([
        { translate: "0 0", easing: "ease-out" },
        { translate: "0 -10px", offset: .48, easing: "ease-in" },
        { translate: "0 0" },
      ], travelDuration);
    }
  }

  Promise.allSettled(assets.map(asset => asset.finally(markLoaded))).then(() => {
    clearTimeout(revealTimer);
    if (loader.open && motion.matches) {
      setTimeout(finish, travelDuration + 80);
    } else {
      finish();
    }
  });
})();
