(() => {
  const track = document.querySelector("#work-carousel");
  const allProjects = document.querySelector("#work-all");
  const viewToggle = document.querySelector(".work-view-toggle");
  const toggleLabel = viewToggle.querySelector("span");
  const projectDialogs = [...document.querySelectorAll(".project-dialog")];
  const projects = [...track.children];
  const count = projects.length;
  const startIndex = projects.findIndex(project =>
    project.querySelector(".project-link").dataset.projectDialog === track.dataset.startProject
  );
  const initialShift = 160;
  const cruiseSpeed = 17.6;
  const edgeSpeed = 96;
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = false;
  let inView = false;
  let index = count + Math.max(0, startIndex);
  let pendingIndex;
  let scrollTimer;
  let stepWidth;
  let inset;
  let visibleCount;
  let hoverDirection;
  let touching = false;
  let frame;
  let lastFrameTime;
  let driftPosition;
  let writtenScroll;
  let savedScroll;
  let speed = cruiseSpeed;

  function copyProject(project) {
    const copy = project.cloneNode(true);
    const link = copy.querySelector(".project-link");
    link.setAttribute("aria-label", copy.querySelector("h3").textContent);
    link.removeAttribute("aria-labelledby");
    copy.querySelectorAll("[id]").forEach(element => element.removeAttribute("id"));
    return copy;
  }

  track.prepend(...projects.map(copyProject));
  // The final extra card fills the right edge when advancing across the loop seam.
  track.append(...projects.map(copyProject), copyProject(projects[0]));
  allProjects.append(...projects.map(copyProject));
  viewToggle.hidden = false;
  track.dataset.loop = "";
  track.dataset.initialPosition = "";
  track.tabIndex = 0;
  track.setAttribute("role", "group");
  track.setAttribute("aria-label", "Selected work carousel");
  track.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight Space");
  track.setAttribute("aria-description", "Use Left and Right to browse projects, or Space to pause or resume automatic scrolling.");
  const slides = [...track.children];

  function placeScroll(left) {
    track.scrollLeft = left;
    writtenScroll = track.scrollLeft;
  }

  function slidePosition(slideIndex) {
    return slideIndex * stepWidth - inset;
  }

  function scrollIndex() {
    return Math.round((track.scrollLeft + inset) / stepWidth);
  }

  function updateVisibleSlides() {
    const firstVisible = track.hasAttribute("data-initial-position") ? scrollIndex() : index;
    slides.forEach((slide, slideIndex) => {
      slide.inert = slideIndex < firstVisible || slideIndex >= firstVisible + visibleCount;
    });
  }

  function measure() {
    const width = slides[1].getBoundingClientRect().left - slides[0].getBoundingClientRect().left;
    const styles = getComputedStyle(track);
    const visible = Number(styles.getPropertyValue("--projects-per-view"));
    const newInset = parseFloat(styles.scrollPaddingInlineStart);
    if (!width || (width === stepWidth && visible === visibleCount && newInset === inset)) return;
    stepWidth = width;
    visibleCount = visible;
    inset = newInset;
    pendingIndex = undefined;
    driftPosition = undefined;
    let shift = 0;
    if (track.hasAttribute("data-initial-position")) {
      // Keep the starting project inside the viewport as the grid narrows.
      const maxShift = visibleCount === 1
        ? Math.floor(stepWidth / 2) - 1
        : track.clientWidth - inset - slides[index].getBoundingClientRect().width;
      shift = Math.min(initialShift, maxShift);
    }
    placeScroll(slidePosition(index) - shift);
    updateVisibleSlides();
  }

  function settle() {
    scrollTimer = undefined;
    if (track.hidden || touching) return;
    if (track.hasAttribute("data-initial-position") && track.scrollLeft === writtenScroll) return;
    pendingIndex = undefined;
    const current = scrollIndex();
    delete track.dataset.initialPosition;
    // Duplicate cards make both edges identical to a position in the middle set.
    index = count + (current % count + count) % count;
    placeScroll(slidePosition(index));
    updateVisibleSlides();
  }

  function queueSettle() {
    if (track.hidden) return;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(settle, 150);
  }

  function move(direction) {
    const current = pendingIndex ?? (track.hasAttribute("data-initial-position") ? index : scrollIndex());
    delete track.dataset.initialPosition;
    pendingIndex = Math.max(1, Math.min(slides.length - visibleCount - 1, current + direction));
    writtenScroll = undefined;
    track.scrollTo({
      left: slidePosition(pendingIndex),
      behavior: motionPreference.matches ? "auto" : "smooth",
    });
    queueSettle();
  }

  function scheduleDrift() {
    if (frame === undefined && !track.hidden && !paused && !motionPreference.matches && inView && !document.hidden) {
      frame = requestAnimationFrame(drift);
    }
  }

  function drift(now) {
    frame = undefined;
    if (track.hidden || paused || motionPreference.matches || !inView || document.hidden) {
      lastFrameTime = undefined;
      driftPosition = undefined;
      speed = cruiseSpeed;
      return;
    }

    const elapsed = Math.min(now - (lastFrameTime ?? now), 50);
    lastFrameTime = now;
    if (!stepWidth || scrollTimer || touching || hoverDirection === 0 ||
        track.matches(":focus-visible") || track.querySelector(":focus") ||
        projectDialogs.some(dialog => dialog.open)) {
      driftPosition = undefined;
      speed = cruiseSpeed;
    } else {
      const targetSpeed = hoverDirection === undefined ? cruiseSpeed : hoverDirection * edgeSpeed;
      speed += (targetSpeed - speed) * Math.min(elapsed / 100, 1);
      track.toggleAttribute("data-drifting", true);
      delete track.dataset.initialPosition;

      const loopStart = slidePosition(count);
      const loopWidth = count * stepWidth;
      const next = (driftPosition ?? track.scrollLeft) + speed * elapsed / 1000;
      // Retain the fractional offset when crossing into an identical set of cards.
      driftPosition = loopStart + ((next - loopStart) % loopWidth + loopWidth) % loopWidth;
      placeScroll(driftPosition);
      const current = scrollIndex();
      if (index !== current) {
        index = current;
        updateVisibleSlides();
      }
    }
    scheduleDrift();
  }

  viewToggle.addEventListener("click", () => {
    const expanded = allProjects.hidden;
    if (expanded) {
      savedScroll = track.scrollLeft;
      clearTimeout(scrollTimer);
      scrollTimer = undefined;
      pendingIndex = undefined;
    }

    track.hidden = expanded;
    allProjects.hidden = !expanded;
    viewToggle.setAttribute("aria-expanded", String(expanded));
    toggleLabel.textContent = expanded ? "View Less" : "View All";

    if (!expanded) {
      const previousWidth = stepWidth;
      const previousInset = inset;
      measure();
      if (stepWidth === previousWidth && inset === previousInset) placeScroll(savedScroll);
      scheduleDrift();
      viewToggle.scrollIntoView({ block: "nearest", behavior: "instant" });
    } else {
      allProjects.focus({ preventScroll: true });
      allProjects.scrollIntoView({ block: "start", behavior: "instant" });
    }
  });

  track.addEventListener("keydown", event => {
    if (event.target !== track) return;
    if (event.key === " ") {
      event.preventDefault();
      if (!event.repeat) {
        paused = !paused;
        scheduleDrift();
      }
      return;
    }
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    move(event.key === "ArrowRight" ? 1 : -1);
  });
  function directionAt(clientX) {
    const bounds = track.getBoundingClientRect();
    // Decrease the scroll offset to bring the cards on the left into view.
    return clientX < bounds.left + inset ? -1 : clientX > bounds.right - inset ? 1 : 0;
  }

  function updateHover(event) {
    if (event.pointerType !== "touch") hoverDirection = directionAt(event.clientX);
  }

  track.addEventListener("pointerenter", updateHover);
  track.addEventListener("pointermove", updateHover);
  track.addEventListener("mousedown", event => {
    if (directionAt(event.clientX)) event.preventDefault();
  });
  track.addEventListener("click", event => {
    if (event.detail && directionAt(event.clientX)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, { capture: true });
  track.addEventListener("pointerleave", () => {
    hoverDirection = undefined;
  });
  track.addEventListener("pointerdown", event => {
    if (event.pointerType !== "touch") return;
    touching = true;
    delete track.dataset.drifting;
  });
  function finishTouch(event) {
    if (event.pointerType !== "touch" || !touching) return;
    touching = false;
    queueSettle();
  }
  window.addEventListener("pointerup", finishTouch);
  window.addEventListener("pointercancel", finishTouch);
  track.addEventListener("wheel", event => {
    if (!event.deltaX && !event.shiftKey) return;
    delete track.dataset.drifting;
    queueSettle();
  }, { passive: true });
  track.addEventListener("scroll", () => {
    if (track.scrollLeft !== writtenScroll) queueSettle();
  }, { passive: true });

  motionPreference.addEventListener("change", scheduleDrift);
  measure();
  new ResizeObserver(measure).observe(track);
  new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio >= .25;
    scheduleDrift();
  }, { threshold: .25 }).observe(track);
  document.addEventListener("visibilitychange", scheduleDrift);
})();
