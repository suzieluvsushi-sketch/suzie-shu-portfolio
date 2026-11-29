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
  let videoOpener;
  let volumeBeforeOverride;

  document.querySelectorAll("[data-video-src]").forEach(playButton => {
    playButton.addEventListener("click", () => {
      const { videoTitle, videoVolume, videoSrc } = playButton.dataset;
      const sharedVolume = volumeBeforeOverride ?? video.volume;
      volumeBeforeOverride = videoVolume === undefined ? undefined : sharedVolume;
      videoOpener = playButton;
      videoDialog.setAttribute("aria-label", videoTitle);
      video.muted = playButton.hasAttribute("data-video-muted");
      video.volume = Number(videoVolume ?? sharedVolume);
      video.src = videoSrc;
      videoDialog.showModal();
      video.play().catch(() => {}); // Native controls remain available if autoplay is blocked.
    });
  });

  videoDialog.addEventListener("close", () => {
    if (videoDialog.open) return;
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (videoOpener?.closest(".project-dialog")?.open) videoOpener.focus({ preventScroll: true });
    videoOpener = undefined;
  });

  neonCaseButton.addEventListener("click", () => {
    neonCase.showModal();
    neonCase.querySelector(".project-dialog-scroll").scrollTop = 0;
  });

  neonCase.addEventListener("close", () => {
    if (!neonCase.open && creativeCodingDialog.open) neonCaseButton.focus({ preventScroll: true });
  });

  creativeCodingDialog.addEventListener("close", () => {
    if (!creativeCodingDialog.open && neonCase.open) neonCase.close();
  });

  function syncVlightDemo(demo) {
    if (vlightDialog.open && demosInView.has(demo) && allowMotion.matches) {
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
    const stagger = dialog.querySelector(".t-stagger");
    stagger?.classList.remove("is-shown");
    resetSwitchers.get(dialog)();
    for (const page of dialog.querySelectorAll(".thunder-guitar-case img[loading=lazy]")) {
      page.loading = "eager";
    }
    dialog.showModal();
    dialog.querySelector(".project-dialog-scroll").scrollTop = 0;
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
  });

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
