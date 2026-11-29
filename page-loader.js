(() => {
  const loader = document.querySelector(".site-loader");
  if (typeof loader.showModal !== "function") return;

  const root = document.documentElement;
  const progress = loader.querySelector(".site-loader-progress");
  const percentage = loader.querySelector(".site-loader-percentage");
  const images = document.querySelectorAll(".hero-backdrop img, .post-photo img, .about-script, .site-loader-planet");
  const assets = Array.from(images, img => img.decode());
  if (document.fonts) assets.push(document.fonts.ready);

  let completed = 0;
  let finished = false;
  root.dataset.portfolioLoading = "";
  loader.addEventListener("cancel", event => event.preventDefault());
  const revealTimer = setTimeout(() => loader.showModal(), 180);
  const timeout = setTimeout(finish, 7000);

  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(revealTimer);
    clearTimeout(timeout);
    if (loader.open) loader.close();
    delete root.dataset.portfolioLoading;
    document.dispatchEvent(new Event("portfolio-ready"));
  }

  function markLoaded() {
    if (finished) return;
    completed++;
    const percent = Math.floor(completed * 100 / assets.length);
    progress.setAttribute("aria-valuenow", percent);
    progress.style.setProperty("--load-progress", `${percent}%`);
    percentage.textContent = `${percent}%`;
  }

  Promise.allSettled(assets.map(asset => asset.finally(markLoaded))).then(() => {
    clearTimeout(revealTimer);
    if (loader.open && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTimeout(finish, 120);
    } else {
      finish();
    }
  });
})();
