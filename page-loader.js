(() => {
  const root = document.documentElement;
  if (!root.hasAttribute("data-portfolio-loading")) return;

  const loader = document.querySelector(".site-loader");
  const progress = loader.querySelector(".site-loader-progress");
  const planet = loader.querySelector(".site-loader-planet");
  const motion = matchMedia("(prefers-reduced-motion: no-preference)");
  const hopStep = 25;
  const hopInterval = 850;
  const finalHopInterval = 600;
  const idleHopDelay = 550;
  const idleHopInterval = 1100;
  const idleHopHeight = 11;
  const gravity = 1200;
  const heightPerDistance = Math.tan(Math.PI / 3) / 4;
  // Linear time with quadratic displacement gives constant acceleration in flight.
  const rise = "cubic-bezier(.333333, .666667, .666667, 1)";
  const fall = "cubic-bezier(.333333, 0, .666667, .333333)";
  const planetDecoded = planet.decode();
  const images = document.querySelectorAll(".hero-backdrop img, .post-photo img, .about-script");
  const assets = [planetDecoded, ...Array.from(images, img => img.decode())];
  if (document.fonts) assets.push(document.fonts.ready);

  let completed = 0;
  let loadedPercent = 0;
  let displayedPercent = 0;
  let finished = false;
  let revealedAt;
  let lastHopAt = -Infinity;
  let nextHopTimer;
  let travel;
  let hop;
  loader.addEventListener("cancel", event => event.preventDefault());
  const revealTimer = setTimeout(() => {
    planetDecoded.then(reveal, () => {
      planet.style.visibility = "hidden";
      reveal();
    });
  }, 180);
  document.addEventListener("portfolio-ready", finish, { once: true });

  function reveal() {
    if (finished || loadedPercent === 100) return;
    revealedAt = performance.now();
    loader.showModal();
    renderProgress();
  }

  function finish() {
    if (finished) return;
    finished = true;
    document.removeEventListener("portfolio-ready", finish);
    clearTimeout(revealTimer);
    clearTimeout(nextHopTimer);
    travel?.cancel();
    hop?.cancel();
    if (loader.open) loader.close();
    if (!root.hasAttribute("data-portfolio-loading")) return;
    delete root.dataset.portfolioLoading;
    document.dispatchEvent(new Event("portfolio-ready"));
  }

  function markLoaded() {
    if (finished) return;
    completed++;
    loadedPercent = Math.floor(completed * 100 / assets.length);
    progress.setAttribute("aria-valuenow", loadedPercent);
    renderProgress();
  }

  function renderProgress() {
    if (finished || !loader.open || hop) return;
    clearTimeout(nextHopTimer);

    if (!motion.matches) {
      progress.style.setProperty("--load-progress", `${loadedPercent}%`);
      if (loadedPercent === 100) finish();
      return;
    }
    if (displayedPercent === 100) {
      finish();
      return;
    }

    const allLoaded = loadedPercent === 100;
    const available = loadedPercent - displayedPercent;
    const advance = allLoaded || available >= hopStep;

    const now = performance.now();
    const interval = allLoaded ? finalHopInterval : hopInterval;
    const nextHopAt = advance ? lastHopAt + interval : Math.max(revealedAt + idleHopDelay, lastHopAt + idleHopInterval);
    const wait = nextHopAt - now;
    if (wait > 0) {
      nextHopTimer = setTimeout(renderProgress, wait);
      return;
    }

    // When loading finishes early, cover more ground per jump without raising the arc too far.
    const step = advance ? Math.min(available, allLoaded ? 2 * hopStep : hopStep) : 0;
    jumpTo(displayedPercent + step, now);
  }

  function jumpTo(nextPercent, now) {
    const step = nextPercent - displayedPercent;
    const trackWidth = progress.getBoundingClientRect().width - planet.offsetWidth;
    const distance = trackWidth * step / 100;
    const height = step ? Math.min(24, distance * heightPerDistance) : idleHopHeight;
    const rebound = Math.min(2.4, height * .12);
    const mainDescent = landingTiming(height);
    const reboundDescent = landingTiming(rebound);
    const peak = Math.sqrt(2 * height / gravity);
    const beforeLanding = peak + mainDescent.fallTime;
    const landing = beforeLanding + mainDescent.brakeTime;
    const reboundTakeoff = landing + reboundDescent.brakeTime;
    const reboundPeak = reboundTakeoff + reboundDescent.fallTime;
    const beforeSettling = reboundPeak + reboundDescent.fallTime;
    const duration = beforeSettling + reboundDescent.brakeTime;

    lastHopAt = now;
    if (step) {
      travel = progress.animate([
        { "--load-progress": `${displayedPercent}%` },
        { "--load-progress": `${nextPercent}%` },
      ], landing * 1000);
      progress.style.setProperty("--load-progress", `${nextPercent}%`);
    }

    hop = planet.animate([
      { translate: "0 0", easing: rise },
      { translate: `0 -${height}px`, offset: peak / duration, easing: fall },
      { translate: `0 -${mainDescent.brakeHeight}px`, offset: beforeLanding / duration, easing: rise },
      { translate: "0 0", offset: landing / duration, easing: fall },
      { translate: `0 -${reboundDescent.brakeHeight}px`, offset: reboundTakeoff / duration, easing: rise },
      { translate: `0 -${rebound}px`, offset: reboundPeak / duration, easing: fall },
      { translate: `0 -${reboundDescent.brakeHeight}px`, offset: beforeSettling / duration, easing: rise },
      { translate: "0 0", offset: 1 },
    ], duration * 1000);
    hop.finished.then(() => {
      displayedPercent = nextPercent;
      hop = null;
      renderProgress();
    }, () => {});
  }

  function landingTiming(height) {
    const brakeHeight = Math.min(2.5, height * .35);
    const fallTime = Math.sqrt(2 * (height - brakeHeight) / gravity);
    // Match the falling speed at the start of the last segment, then ease to rest at the ground.
    const brakeTime = 2 * brakeHeight / (gravity * fallTime);
    return { brakeHeight, fallTime, brakeTime };
  }

  Promise.allSettled(assets.map(asset => asset.finally(markLoaded))).then(() => {
    clearTimeout(revealTimer);
    if (!loader.open) finish();
  });
})();
