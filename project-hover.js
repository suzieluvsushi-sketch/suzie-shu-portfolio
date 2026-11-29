const hoverMotion = window.matchMedia(
  "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
);

for (const card of document.querySelectorAll(".project, .creative-coding-experiment")) {
  card.addEventListener("pointerenter", (event) => {
    if (!hoverMotion.matches || event.pointerType === "touch") return;

    const angle = Math.random() * 4 - 2;
    card.style.setProperty("--hover-rotation", `${angle.toFixed(3)}deg`);
  });
}
