(() => {
  const wechat = document.querySelector(".contact-wechat");
  const qr = document.querySelector("#wechat-qr");
  const card = qr.querySelector(".qr-card-art");
  const motion = matchMedia("(any-hover: hover) and (prefers-reduced-motion: no-preference)");
  const status = document.querySelector("#contact-copy-status");
  let wave;

  function waveCard(event) {
    if (event.pointerType === "touch" || !motion.matches || wave?.playState === "running") return;

    wave = card.animate([
      { rotate: "0deg" },
      { rotate: "-1.2deg", offset: .24 },
      { rotate: ".9deg", offset: .52 },
      { rotate: "-.35deg", offset: .76 },
      { rotate: "0deg" },
    ], { duration: 480, easing: "ease-in-out" });
  }

  wechat.addEventListener("pointerenter", waveCard);
  qr.addEventListener("pointerenter", waveCard);

  for (const button of document.querySelectorAll(".contact-methods [data-copy]")) {
    const tooltip = button.querySelector(".copy-tooltip");
    let feedbackTimer;

    function followPointer(event) {
      if (event.pointerType === "touch") return;
      const bounds = button.getBoundingClientRect();
      tooltip.style.setProperty("--copy-tooltip-left", `${event.clientX - bounds.left}px`);
      tooltip.style.setProperty("--copy-tooltip-bottom", `${bounds.bottom - event.clientY + 11}px`);
    }

    button.addEventListener("pointerenter", followPointer);
    button.addEventListener("pointermove", followPointer);
    button.addEventListener("focus", () => {
      if (!button.matches(":focus-visible")) return;
      tooltip.style.removeProperty("--copy-tooltip-left");
      tooltip.style.removeProperty("--copy-tooltip-bottom");
    });

    button.addEventListener("click", async () => {
      status.textContent = "";
      let copied = false;
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        copied = true;
      } catch {
        // The browser can block writes to the clipboard.
      }

      tooltip.textContent = copied ? "Copied" : "Copy failed";
      status.textContent = copied ? "Copied to clipboard." : "Could not copy to clipboard.";
      button.classList.add("is-copy-feedback");
      clearTimeout(feedbackTimer);
      feedbackTimer = setTimeout(() => {
        button.classList.remove("is-copy-feedback");
        tooltip.textContent = "Copy";
      }, 1400);
    });
  }
})();
