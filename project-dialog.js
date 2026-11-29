(() => {
  const track = document.querySelector("#work-carousel");
  const dialogs = document.querySelectorAll(".project-dialog");
  const vlightDialog = document.querySelector("#vlight-dialog");
  const vlightScroll = vlightDialog?.querySelector(".project-dialog-scroll");
  const vlightDemos = vlightScroll?.querySelectorAll(".vlight-demo-gif");
  const videoDialog = document.querySelector("#project-video-dialog");
  const video = videoDialog.querySelector("video");
  const neonCase = document.querySelector("#neon-soundwave-case-dialog");
  const neonCaseButton = document.querySelector("#neon-soundwave-case-open");
  const creativeCodingDialog = neonCaseButton.closest(".project-dialog");
  const viviCharacter = vlightScroll?.querySelector(".vlight-vivi-character");
  const viviHand = viviCharacter?.querySelector(".vlight-vivi-hand");
  const allowMotion = matchMedia("(prefers-reduced-motion: no-preference)");
  const demosInView = new Set();
  const resetSwitchers = new Map();
  const caseLoaders = new Map();
  const decodedAssets = new WeakSet();
  const assetLoads = new WeakMap();
  let videoOpener;
  let volumeBeforeOverride;

  function loadingPanel(className, label, retry) {
    const panel = document.createElement("div");
    panel.className = `project-loading ${className}`;
    panel.innerHTML = '<div class="project-loading-content"><span class="project-loading-ring" aria-hidden="true"></span><p role="status"></p><button type="button" hidden>Try again</button></div>';
    panel.querySelector("button").addEventListener("click", retry);
    setLoadingMessage(panel, label);
    return panel;
  }

  function setLoadingMessage(panel, message, failed = false) {
    panel.querySelector("p").textContent = message;
    panel.querySelector("button").hidden = !failed;
    panel.toggleAttribute("data-error", failed);
  }

  function prepareAsset(asset, retry) {
    if (decodedAssets.has(asset)) return;
    const url = new URL(asset.dataset.caseSrc || asset.dataset.caseBackground, document.baseURI);
    if (retry && /^https?:$/.test(url.protocol)) url.searchParams.set("retry", retry);
    const previous = assetLoads.get(asset);
    if (previous?.revision === retry || (previous && !retry)) return previous.promise;

    let image;
    if (asset instanceof HTMLImageElement) {
      image = asset;
      image.loading = "eager";
      image.src = url.href;
    } else {
      image = new Image();
      image.src = url.href;
      if (asset.dataset.caseBackground) {
        asset.style.setProperty("--case-cover-image", `url("${url.href}")`);
      } else {
        asset.setAttribute("href", url.href);
      }
    }
    const load = { revision: retry, promise: image.decode().then(() => {
      if (assetLoads.get(asset) === load) decodedAssets.add(asset);
    }) };
    assetLoads.set(asset, load);
    return load.promise;
  }

  function createCaseLoader(dialog) {
    const scroll = dialog.querySelector(".project-dialog-scroll");
    const caseStudy = scroll.firstElementChild;
    const sections = [...caseStudy.children].flatMap(child => {
      if (child.matches(".vlight-case-chapter, .vlight-vivi-chapter")) {
        return [...child.querySelectorAll(".vlight-case-module")];
      }
      if (!child.matches("img")) return [child];
      const page = document.createElement("figure");
      page.className = "project-case-page";
      page.style.aspectRatio = `${child.width} / ${child.height}`;
      child.replaceWith(page);
      page.append(child);
      return [page];
    });
    const jobs = new Map();
    const panels = new Map();
    let session;
    let observer;
    let attempt = 0;
    const initialPanel = loadingPanel("project-loading-initial", "Loading project…", () => open(true));
    initialPanel.hidden = true;
    dialog.append(initialPanel);

    function load(section, revision = 0) {
      if (jobs.has(section) && (!revision || section.dataset.mediaState !== "error")) return jobs.get(section);
      const assets = [...section.querySelectorAll("[data-case-src]")];
      if (section.dataset.caseBackground) assets.push(section);
      const background = section.parentElement.querySelector(":scope > .vlight-case-background");
      if (background) assets.push(background);

      section.dataset.mediaState = "loading";
      const panel = panels.get(section);
      setLoadingMessage(panel, "Loading section…");
      let timeout;
      const deadline = new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Image loading timed out")), 90000);
      });
      const job = Promise.race([Promise.all(assets.map(asset => prepareAsset(asset, revision))), deadline]).then(() => {
        delete section.dataset.mediaState;
        panel.hidden = true;
        for (const child of section.children) child.inert = false;
        if (section.hasAttribute("data-media-image-group")) section.setAttribute("role", "img");
        section.querySelectorAll(".vlight-demo-gif").forEach(syncVlightDemo);
        return true;
      }, () => {
        section.dataset.mediaState = "error";
        if (section.hasAttribute("data-media-image-group")) section.setAttribute("role", "group");
        setLoadingMessage(panel, "This section couldn’t load.", true);
        return false;
      }).finally(() => clearTimeout(timeout));
      jobs.set(section, job);
      return job;
    }

    for (const section of sections) {
      section.classList.add("project-media-section");
      if (section.getAttribute("role") === "img") section.dataset.mediaImageGroup = "";
      section.dataset.mediaState = "loading";
      for (const child of section.children) child.inert = true;
      const panel = loadingPanel("project-loading-section", "Loading section…", () => {
        scroll.focus({ preventScroll: true });
        load(section, ++attempt);
      });
      section.append(panel);
      panels.set(section, panel);
    }

    async function open(retry = false) {
      const current = session = {};
      observer?.disconnect();
      dialog.dataset.caseLoading = "";
      dialog.removeAttribute("data-case-ready");
      scroll.inert = true;
      scroll.setAttribute("aria-busy", "true");
      initialPanel.hidden = false;
      setLoadingMessage(initialPanel, "Loading project…");
      if (!dialog.open) dialog.showModal();
      if (retry) dialog.querySelector(".project-dialog-close").focus();
      scroll.scrollTop = 0;

      const bottom = scroll.getBoundingClientRect().bottom;
      const firstScreen = sections.filter(section => section.getBoundingClientRect().top < bottom);
      const revision = retry ? ++attempt : 0;
      const loaded = await Promise.all(firstScreen.map(section => load(section, revision)));
      if (session !== current || !dialog.open) return;
      if (loaded.some(result => !result)) {
        setLoadingMessage(initialPanel, "This project couldn’t load.", true);
        return;
      }

      initialPanel.hidden = true;
      delete dialog.dataset.caseLoading;
      scroll.inert = false;
      scroll.removeAttribute("aria-busy");
      dialog.dataset.caseReady = "";
      startCaseMotion(dialog);
      if ("IntersectionObserver" in window) {
        observer = new IntersectionObserver(entries => {
          for (const { target, isIntersecting } of entries) {
            if (!isIntersecting || !dialog.open || session !== current) continue;
            observer.unobserve(target);
            load(target);
          }
        }, { root: scroll, rootMargin: "65% 0px" });
        sections.filter(section => !jobs.has(section)).forEach(section => observer.observe(section));
      } else {
        sections.forEach(section => load(section));
      }
    }

    dialog.addEventListener("close", () => {
      if (dialog.open) return;
      session = undefined;
      observer?.disconnect();
    });
    return open;
  }

  function openCase(dialog) {
    if (!caseLoaders.has(dialog)) caseLoaders.set(dialog, createCaseLoader(dialog));
    caseLoaders.get(dialog)();
  }

  const videoPanel = loadingPanel("project-loading-video", "Loading video…", () => {
    videoDialog.querySelector("form button").focus();
    playVideo();
  });
  videoPanel.hidden = true;
  video.after(videoPanel);

  function playVideo() {
    videoPanel.hidden = false;
    setLoadingMessage(videoPanel, "Loading video…");
    video.src = videoOpener.dataset.videoSrc;
    video.play().catch(() => {}); // Native controls remain available if autoplay is blocked.
  }

  for (const event of ["canplay", "playing", "pause"]) {
    video.addEventListener(event, () => {
      if (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA && !video.error) videoPanel.hidden = true;
    });
  }
  video.addEventListener("waiting", () => {
    if (!videoDialog.open || video.error) return;
    setLoadingMessage(videoPanel, "Loading video…");
    videoPanel.hidden = false;
  });
  video.addEventListener("error", () => {
    if (!videoDialog.open) return;
    setLoadingMessage(videoPanel, "This video couldn’t load.", true);
    videoPanel.hidden = false;
  });

  document.querySelectorAll("[data-video-src]").forEach(playButton => {
    playButton.addEventListener("click", () => {
      const { videoTitle, videoVolume } = playButton.dataset;
      const sharedVolume = volumeBeforeOverride ?? video.volume;
      volumeBeforeOverride = videoVolume === undefined ? undefined : sharedVolume;
      videoOpener = playButton;
      videoDialog.setAttribute("aria-label", videoTitle);
      video.muted = playButton.hasAttribute("data-video-muted");
      video.volume = Number(videoVolume ?? sharedVolume);
      videoDialog.showModal();
      playVideo();
    });
  });

  videoDialog.addEventListener("close", () => {
    if (videoDialog.open) return;
    video.pause();
    videoPanel.hidden = true;
    video.removeAttribute("src");
    video.load();
    if (videoOpener?.closest(".project-dialog")?.open) videoOpener.focus({ preventScroll: true });
    videoOpener = undefined;
  });

  neonCaseButton.addEventListener("click", () => {
    openCase(neonCase);
  });

  neonCase.addEventListener("close", () => {
    if (!neonCase.open && creativeCodingDialog.open) neonCaseButton.focus({ preventScroll: true });
  });

  creativeCodingDialog.addEventListener("close", () => {
    if (!creativeCodingDialog.open && neonCase.open) neonCase.close();
  });

  function syncVlightDemo(demo) {
    if (vlightDialog.open && demosInView.has(demo) && allowMotion.matches && !demo.closest("[data-media-state]")) {
      if (!demo.hasAttribute("src")) demo.src = demo.dataset.src;
    } else {
      demo.classList.remove("is-loaded");
      demo.removeAttribute("src");
    }
  }

  const vlightDemoObserver = vlightDemos?.length && "IntersectionObserver" in window
    ? new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
          if (vlightDialog.open && isIntersecting) demosInView.add(target);
          else demosInView.delete(target);
          syncVlightDemo(target);
        }
      }, { root: vlightScroll })
    : null;
  vlightDemos?.forEach(demo => {
    demo.addEventListener("load", () => {
      if (vlightDialog.open && demosInView.has(demo) && allowMotion.matches && demo.hasAttribute("src")) {
        demo.classList.add("is-loaded");
      }
    });
  });
  allowMotion.addEventListener("change", () => vlightDemos?.forEach(syncVlightDemo));

  viviCharacter?.addEventListener("pointerenter", event => {
    if (event.pointerType === "touch" || !allowMotion.matches) return;

    const wave = viviHand?.getAnimations().find(animation => animation.animationName === "vlight-vivi-wave");
    if (wave?.playState !== "finished") return;

    wave.currentTime = wave.effect.getTiming().delay;
    wave.play();
  });

  const vlightReveals = vlightScroll?.querySelectorAll(
    ".vlight-case-module:not(.vlight-case-module--layered), .vlight-case-layer"
  );
  const layerEntryThreshold = 0.22;
  const starEntryThreshold = 0.75;
  const vlightModuleObserver = vlightReveals?.length && "IntersectionObserver" in window
    ? new IntersectionObserver((entries, observer) => {
        let order = 0;
        for (const { target, isIntersecting, intersectionRatio } of entries) {
          if (!isIntersecting) continue;
          if (target.classList.contains("vlight-case-layer")) {
            const threshold = target.classList.contains("vlight-case-star")
              ? starEntryThreshold
              : layerEntryThreshold;
            if (intersectionRatio < threshold) continue;
          }
          const image = target.firstElementChild;
          image.style.setProperty("--reveal-order", order++);
          image.dataset.open = "true";
          observer.unobserve(target);
        }
      }, { root: vlightScroll, rootMargin: "0px 0px -96px", threshold: [0, layerEntryThreshold, starEntryThreshold] })
    : null;
  let activeDialog;
  let opener;

  document.addEventListener("click", event => {
    const link = event.target.closest("[data-project-dialog]");
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const dialog = document.getElementById(`${link.dataset.projectDialog}-dialog`);
    if (typeof dialog?.showModal !== "function" || dialog.open) return;
    event.preventDefault();
    if (activeDialog?.open) activeDialog.close();
    else opener = link;
    activeDialog = dialog;
    resetSwitchers.get(dialog)();
    openCase(dialog);
  });

  function startCaseMotion(dialog) {
    const stagger = dialog.querySelector(".t-stagger");
    stagger?.classList.remove("is-shown");
    if (stagger) {
      void stagger.offsetHeight;
      stagger.classList.add("is-shown");
    }
    if (dialog.id === "vlight-dialog" && vlightModuleObserver) {
      vlightModuleObserver.disconnect();
      for (const reveal of vlightReveals) {
        reveal.firstElementChild.dataset.open = "false";
        vlightModuleObserver.observe(reveal);
      }
    }
    if (dialog.id === "vlight-dialog") vlightDemos?.forEach(demo => vlightDemoObserver?.observe(demo));
  }

  for (const dialog of dialogs) {
    dialog.addEventListener("close", () => {
      if (!dialog.open && videoDialog.open && dialog.contains(videoOpener)) videoDialog.close();
    });

    const scroll = dialog.querySelector(".project-dialog-scroll");
    const switcher = dialog.querySelector(".project-dialog-switcher");
    if (!switcher) continue;
    let wantsBottom = false;
    let switcherAnimation;

    const resetSwitcher = () => {
      switcherAnimation?.cancel();
      wantsBottom = false;
      dialog.removeAttribute("data-switcher-bottom");
    };
    resetSwitchers.set(dialog, resetSwitcher);

    const updateSwitcher = () => {
      if (!dialog.open) return;
      const maxScroll = scroll.scrollHeight - scroll.clientHeight;
      const remaining = maxScroll - scroll.scrollTop;
      const nearBottom = scroll.scrollTop > 0 && remaining <= Math.min(120, maxScroll / 4);
      if (nearBottom === wantsBottom) return;
      wantsBottom = nearBottom;

      if (!allowMotion.matches) {
        switcherAnimation?.cancel();
        dialog.toggleAttribute("data-switcher-bottom", nearBottom);
        return;
      }

      const opacity = getComputedStyle(switcher).opacity;
      switcherAnimation?.cancel();
      switcherAnimation = switcher.animate([{ opacity }, { opacity: 0 }], {
        duration: 100, easing: "ease-in", fill: "forwards"
      });
      switcherAnimation.onfinish = () => {
        dialog.toggleAttribute("data-switcher-bottom", nearBottom);
        switcherAnimation.cancel();
        switcherAnimation = switcher.animate([
          { opacity: 0, transform: "translateY(8px)" },
          { opacity: 1, transform: "translateY(0)" }
        ], { duration: 220, easing: "cubic-bezier(.22, 1, .36, 1)" });
      };
    };

    scroll.addEventListener("scroll", updateSwitcher, { passive: true });
    const sizeObserver = new ResizeObserver(updateSwitcher);
    sizeObserver.observe(scroll);
    sizeObserver.observe(scroll.firstElementChild);

    dialog.addEventListener("close", () => {
      if (!dialog.open) resetSwitcher();
      if (dialog.id === "vlight-dialog" && !dialog.open) {
        vlightModuleObserver?.disconnect();
        vlightDemoObserver?.disconnect();
        demosInView.clear();
        vlightDemos?.forEach(syncVlightDemo);
      }
      if (dialog !== activeDialog || dialog.open) return;
      const visibleLink = [...track.querySelectorAll(".project:not([inert]) [data-project-dialog]")]
        .find(link => link.dataset.projectDialog === opener?.dataset.projectDialog);
      const focusTarget = opener?.isConnected && !opener.closest("[inert]") ? opener : visibleLink || track;
      activeDialog = undefined;
      opener = undefined;
      focusTarget.focus({ preventScroll: true });
    });
  }
})();
