(() => {
  if (!window.Matter) return;

  const { Bodies, Body, Composite, Engine, Query, Sleeping, Vertices } = Matter;
  const root = document.documentElement;
  const list = document.querySelector(".skill-list");
  const playHint = document.querySelector(".skill-play-hint");
  const playControls = playHint.parentElement;
  const instrumentPicker = playControls.querySelector(".skill-instrument-picker");
  const instrumentName = playControls.querySelector(".skill-instrument-name");
  const muteButton = playControls.querySelector(".skill-mute");
  const soundTooltip = document.querySelector(".skill-sound-tooltip");
  const hero = list.closest(".hero");
  const backdrop = hero.querySelector(".hero-backdrop");
  const floorGeometry = hero.querySelector(".hero-floor-geometry");
  const elements = [...list.children];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const mobile = matchMedia("(max-width: 690px)");
  const stepMs = 1000 / 120;
  const maxSteps = 120 * 7;
  const dropPlaybackRate = .86;
  const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
  const noteVolume = .495766656;
  // MIDI pitches from the supplied C-major score, one row per four measures.
  // The pointer sets the rhythm, so rests and tied continuations have no separate strike.
  const melody = [
    67, 72, 74, 76, 74, 72, 72, 67, 72, 74, 76, 74, 72, 74, 76,
    76, 67, 72, 74, 76, 74, 72, 72, 67, 72, 74, 76, 74, 72, 74, 79,
    76, 76, 77, 79, 79, 79, 79, 79, 76, 72, 76, 77, 79, 79, 79, 79,
    79, 76, 72, 72, 74, 76, 76, 76, 76, 76, 81, 76, 72, 74,
  ];
  const marimbaModes = [
    { ratio: 1, gain: .052, duration: .27 },
    { ratio: 4, gain: .014, duration: .075 },
    { ratio: 9.96, gain: .003, duration: .032 },
  ];
  const guitarPitches = [67, 72, 74, 76, 77, 79, 81];
  let currentScene;
  let frame;
  let previousPointer;
  let hoveredBody;
  let mousePosition;
  let soundTooltipTimer;
  let soundTooltipTimedOut = false;
  let audioContext;
  let soundOutput;
  let muted = muteButton.getAttribute("aria-pressed") === "true";
  let soundWasEnabled = !muted;
  let guitarBuffer;
  let guitarReady;
  let guitarOutput;
  let melodyIndex = 0;
  let instrument = instrumentName.textContent;
  let hasHoveredSkill = false;

  function projectIsOpen() {
    return Boolean(document.querySelector(".project-dialog[open]"));
  }

  function enableAudio(event) {
    if (muted || !event.isTrusted || !AudioContextClass || document.hidden || projectIsOpen()) return;
    try {
      if (!audioContext) {
        audioContext = new AudioContextClass();
        soundOutput = audioContext.createGain();
        soundOutput.connect(audioContext.destination);
        if (typeof skillGuitarSampleData === "string") {
          const bytes = Uint8Array.from(atob(skillGuitarSampleData), byte => byte.charCodeAt(0));
          guitarReady = audioContext.decodeAudioData(bytes.buffer).then(buffer => {
            guitarBuffer = buffer;
            guitarOutput = audioContext.createGain();
            guitarOutput.gain.value = noteVolume * .75;
            guitarOutput.connect(soundOutput);
          }).catch(() => {});
        }
      }
      if (audioContext.state !== "running") return audioContext.resume().catch(() => {});
    } catch {
      // The sound is optional on browsers without available audio output.
    }
  }

  function playMarimba(pitch) {
    const frequency = 440 * 2 ** ((pitch - 69) / 12);
    const start = audioContext.currentTime;
    for (const { ratio, gain, duration } of marimbaModes) {
      const mode = audioContext.createOscillator();
      const envelope = audioContext.createGain();
      mode.frequency.value = frequency * ratio;
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.exponentialRampToValueAtTime(gain * noteVolume, start + .003);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
      mode.connect(envelope);
      envelope.connect(soundOutput);
      mode.start(start);
      mode.stop(start + duration);
    }
  }

  function playNote() {
    if (muted || audioContext?.state !== "running" || document.hidden || projectIsOpen()) return;
    const pitch = melody[melodyIndex];
    if (instrument === "Guitar") {
      const offset = guitarPitches.indexOf(pitch);
      if (!guitarBuffer || offset < 0) return;
      const note = audioContext.createBufferSource();
      note.buffer = guitarBuffer;
      note.connect(guitarOutput);
      note.start(audioContext.currentTime, offset, 1);
    } else {
      playMarimba(pitch);
    }
    melodyIndex = (melodyIndex + 1) % melody.length;
  }

  function strikeNote(event) {
    if (muted || !event.isTrusted || !AudioContextClass) return;
    const starting = audioContext ? undefined : enableAudio(event);
    const selectedInstrument = instrument;
    const decoding = selectedInstrument === "Guitar" && !guitarBuffer ? guitarReady : undefined;
    if (starting || decoding) {
      // If autoplay is blocked, skip this note instead of replaying it after activation.
      const deadline = performance.now() + 150;
      const hadActivation = navigator.userActivation?.hasBeenActive;
      Promise.all([starting, decoding]).then(() => {
        if (instrument === selectedInstrument && performance.now() <= deadline &&
            hadActivation === navigator.userActivation?.hasBeenActive) {
          playNote();
        }
      });
      return;
    }
    playNote();
  }

  function createFloor(left, right, ellipse) {
    const radiusX = ellipse.width / 2;
    const radiusY = ellipse.height / 2;
    const centerX = ellipse.left + radiusX;
    const centerY = ellipse.top + radiusY;
    const floorY = x => centerY + radiusY *
      Math.sqrt(Math.max(0, 1 - ((x - centerX) / radiusX) ** 2)) - 2;

    const material = { isStatic: true, friction: .38, frictionStatic: .85 };
    const segments = Math.ceil((right - left) / 44);
    const segmentWidth = (right - left) / segments;
    const bottom = ellipse.top + ellipse.height + 80;
    const surfaces = [];
    for (let index = 0; index < segments; index++) {
      const x1 = left + segmentWidth * index;
      const x2 = left + segmentWidth * (index + 1);
      const points = [
        { x: x1, y: floorY(x1) }, { x: x2, y: floorY(x2) },
        { x: x2, y: bottom }, { x: x1, y: bottom },
      ];
      const center = Vertices.centre(points);
      surfaces.push(Bodies.fromVertices(center.x, center.y, points, material));
    }
    return surfaces;
  }

  function createScene() {
    const bounds = hero.getBoundingClientRect();
    const listBox = list.getBoundingClientRect();
    const ground = backdrop.getBoundingClientRect();
    const ellipse = floorGeometry.getBoundingClientRect();
    const left = ground.left - bounds.left + 4;
    const right = ground.right - bounds.left - 4;
    const centerX = listBox.left - bounds.left + listBox.width / 2;
    const engine = Engine.create({
      gravity: { x: 0, y: 1, scale: .001 },
      positionIterations: 12,
      velocityIterations: 10,
      enableSleeping: true,
    });
    const sideMaterial = { isStatic: true, friction: .15 };
    const tall = bounds.height + 160;
    const floor = new Set(createFloor(left, right, {
      left: ellipse.left - bounds.left,
      top: ellipse.top - bounds.top,
      width: ellipse.width,
      height: ellipse.height,
    }));
    // The entire visible arc is solid, with walls only at the edges of the backdrop.
    Composite.add(engine.world, [
      ...floor,
      Bodies.rectangle(left - 20, tall / 2, 40, tall, sideMaterial),
      Bodies.rectangle(right + 20, tall / 2, 40, tall, sideMaterial),
    ]);

    const hasRoomOnLeft = listBox.left - ground.left >= 160;
    // Wider rows need less sideways momentum to give the next tag room to land.
    const leftwardSpeeds = listBox.width >= 520
      ? [undefined, -2.6, -2.65, -2.1]
      : [undefined, -5, -3, -3.2];
    let leftmostTag = 0;
    const bricks = elements.map(element => {
      const { left, top, width, height } = element.getBoundingClientRect();
      let releaseVelocityX;
      if (hasRoomOnLeft && left < listBox.left + 1) {
        // Let three tags beneath the top row spill into the open space on the left.
        releaseVelocityX = leftwardSpeeds[leftmostTag];
        leftmostTag++;
      }
      const x = left - bounds.left + width / 2;
      const y = top - bounds.top + height / 2;
      const cornerRadius = parseFloat(getComputedStyle(element).borderTopLeftRadius);
      const body = Bodies.rectangle(x, y, width, height, {
        chamfer: { radius: Math.min(cornerRadius, Math.min(width, height) / 2 - .5), quality: 8 },
        friction: .56,
        frictionStatic: .85,
        frictionAir: .058,
        restitution: .13,
        sleepThreshold: 30,
      });
      // A slightly weighted base keeps the lettering facing up as pills tip.
      const compact = width < height * 2.4;
      const centerOffset = height * (compact ? .28 : .2);
      Body.setCentre(body, { x: 0, y: centerOffset }, true);
      Body.setInertia(body, body.inertia * (compact ? 5 : 2.5));
      const heightRatio = (listBox.bottom - top - height / 2) / listBox.height;
      return { element, body, x, y, centerOffset, heightRatio, releaseVelocityX };
    });
    // Release the bottom row first, starting with tags closest to the center.
    bricks.sort((a, b) => b.y - a.y || Math.abs(a.x - centerX) - Math.abs(b.x - centerX));
    return {
      engine, floor, bricks, centerX, activeBodies: [], touchedDown: new Set(), pushes: new WeakMap(),
      steps: 0, lastPushStep: 0, hasFloorContact: false, hasLanded: false,
    };
  }

  function simulate(scene) {
    const { engine, bricks, activeBodies } = scene;
    const next = activeBodies.length;
    const elapsed = scene.steps * stepMs;
    if (next < bricks.length && elapsed >= 75 + next * 66) {
      const { body, heightRatio, releaseVelocityX } = bricks[next];
      const direction = next % 2 === 0 ? 1 : -1;
      // The rest drift inward more when they start higher in the list.
      const inward = (scene.centerX - body.position.x) * (.008 + heightRatio * .032);
      const sideSpeed = Math.max(-4.4, Math.min(4.4, inward + direction * .65));
      Body.setVelocity(body, { x: releaseVelocityX ?? sideSpeed, y: 0 });
      Body.setAngularVelocity(body, direction * (.003 + heightRatio * .007));
      Composite.add(engine.world, body);
      activeBodies.push(body);
    }
    // A soft restoring torque prevents a hard collision from flipping the lettering.
    for (const body of activeBodies) {
      const readableAngle = Math.max(-.64, Math.min(.64, body.angle));
      body.torque -= (body.angle - readableAngle) * body.inertia * .0005;
    }
    Engine.update(engine, stepMs);
    scene.steps++;
    return scene.steps - scene.lastPushStep >= maxSteps ||
      (activeBodies.length === bricks.length && activeBodies.every(body => body.isSleeping));
  }

  function draw(scene) {
    for (const { element, body, x, y, centerOffset } of scene.bricks) {
      const dx = body.position.x + Math.sin(body.angle) * centerOffset - x;
      const dy = body.position.y - Math.cos(body.angle) * centerOffset - y;
      element.style.transform = `translate(${dx}px, ${dy}px) rotate(${body.angle}rad)`;
    }
  }

  function positionPlayHint(chipElements) {
    const hint = playHint.getBoundingClientRect();
    const chips = chipElements.map(element => element.getBoundingClientRect());
    const topmost = chips.reduce((edge, chip) => chip.top < edge.top ? chip : edge);
    const leftmost = chips.reduce((edge, chip) => chip.left < edge.left ? chip : edge);
    const rightmost = chips.reduce((edge, chip) => chip.right > edge.right ? chip : edge);
    const bottom = Math.max(...chips.map(chip => chip.bottom));
    const preferredY = topmost.top + (bottom - topmost.top) / 3;
    const gap = 26;
    const viewportWidth = root.clientWidth;
    const left = {
      side: "left",
      x: leftmost.left - gap - hint.width,
      centerY: Math.max(leftmost.top, Math.min(preferredY, leftmost.bottom)),
    };
    const right = {
      side: "right",
      x: rightmost.right + gap,
      centerY: (topmost.top + bottom) / 2 - 20,
    };
    const placement = mobile.matches
      ? [right, left].find(({ x }) => x >= 0 && x + hint.width <= viewportWidth)
      : undefined;
    const sideInset = Math.max(0, (instrumentPicker.offsetWidth - hint.width) / 2);
    const desiredX = placement?.x ?? (topmost.left + topmost.right - hint.width) / 2;
    const x = Math.max(sideInset, Math.min(viewportWidth - hint.width - sideInset, desiredX));
    const y = placement ? placement.centerY - hint.height / 2 : topmost.top - gap - hint.height;
    const origin = playControls.offsetParent.getBoundingClientRect();
    playHint.dataset.side = placement?.side ?? "above";
    playControls.style.insetInlineStart = `${x - origin.left}px`;
    playControls.style.insetBlockStart = `${y - origin.top}px`;
  }

  function showPlayHint(chipElements) {
    if (playHint.hasAttribute("data-visible") || !playControls.offsetParent) return;
    positionPlayHint(chipElements);
    playHint.dataset.visible = "";
    if (hasHoveredSkill) playHint.dataset.dismissed = "";
  }

  function markLanded(scene) {
    scene.hasFloorContact = true;
    scene.hasLanded = true;
    list.dataset.landed = "";
    showPlayHint(elements);
    refreshSkillHover();
  }

  function drawSettled(scene) {
    while (!simulate(scene)) {
      // Use the same physics to lay out the final state without animation.
    }
    draw(scene);
  }

  function finish(scene) {
    cancelAnimationFrame(frame);
    frame = undefined;
    drawSettled(scene);
    markLanded(scene);
  }

  function recordTouchdowns(scene) {
    // A brick can land directly on the floor or on a stack supported by it.
    const grounded = new Set(scene.floor);
    const contacts = scene.engine.pairs.list.filter(pair => pair.isActive);
    let previousSize;
    do {
      previousSize = grounded.size;
      for (const { bodyA, bodyB } of contacts) {
        const a = bodyA.parent;
        const b = bodyB.parent;
        if (grounded.has(a) || grounded.has(b)) {
          grounded.add(a);
          grounded.add(b);
        }
      }
    } while (grounded.size > previousSize);

    for (const body of scene.activeBodies) {
      if (grounded.has(body)) scene.touchedDown.add(body);
    }
    scene.hasFloorContact = scene.touchedDown.size > 0;
  }

  function play(scene) {
    if (frame !== undefined) return;
    const hintThreshold = Math.max(1, scene.bricks.length - 2);
    let previous;
    let remaining = 0;
    function update(now) {
      const playbackRate = scene.lastPushStep > 0 ? 1 : dropPlaybackRate;
      remaining += Math.min(50, now - (previous ?? now)) * playbackRate;
      previous = now;
      let settled = false;
      while (remaining >= stepMs && !settled) {
        settled = simulate(scene);
        if (scene.touchedDown.size < hintThreshold) recordTouchdowns(scene);
        remaining -= stepMs;
      }
      draw(scene);
      if (scene.touchedDown.size >= hintThreshold && !playHint.hasAttribute("data-visible")) {
        showPlayHint(scene.bricks.filter(({ body }) => scene.touchedDown.has(body)).map(({ element }) => element));
      }
      if (settled && !scene.hasLanded) markLanded(scene);
      frame = settled ? undefined : requestAnimationFrame(update);
    }
    frame = requestAnimationFrame(update);
  }

  function restoreSkillCursor() {
    hero.removeAttribute("data-skill-cursor");
    soundTooltipTimedOut = false;
    fadeSoundTooltip();
  }

  function isInSkillArea({ clientX, clientY }, target) {
    if (!currentScene?.hasFloorContact || !hero.contains(target) ||
        target.closest?.(".skill-instrument-picker") || projectIsOpen()) return false;

    if (playHint.dataset.side === "above" && clientY <= instrumentPicker.getBoundingClientRect().bottom) return false;
    // The physics transforms move bricks past the original list box, including into gaps.
    const bricks = elements.map(element => element.getBoundingClientRect());
    return clientX >= Math.min(...bricks.map(brick => brick.left)) &&
      clientX <= Math.max(...bricks.map(brick => brick.right)) &&
      clientY >= Math.min(...bricks.map(brick => brick.top)) &&
      clientY <= Math.max(...bricks.map(brick => brick.bottom));
  }

  function updateSkillHover(pointer, target) {
    if (!isInSkillArea(pointer, target)) {
      restoreSkillCursor();
      return false;
    }
    hero.toggleAttribute("data-skill-cursor", true);
    if (!hasHoveredSkill) {
      hasHoveredSkill = true;
      if (playHint.hasAttribute("data-visible")) playHint.dataset.dismissed = "";
    }
    updateSoundTooltip(pointer);
    return true;
  }

  function refreshSkillHover() {
    if (!mousePosition) return;
    const { clientX, clientY } = mousePosition;
    updateSkillHover(mousePosition, document.elementFromPoint(clientX, clientY));
  }

  function fadeSoundTooltip() {
    clearTimeout(soundTooltipTimer);
    soundTooltipTimer = undefined;
    soundTooltip.removeAttribute("data-visible");
  }

  function updateSoundTooltip(event) {
    const visible = Boolean(AudioContextClass && !soundWasEnabled && !soundTooltipTimedOut);
    if (visible) {
      soundTooltipTimer ??= setTimeout(() => {
        soundTooltipTimedOut = true;
        fadeSoundTooltip();
      }, 5000);
      const margin = 8;
      const gap = 8;
      const caretHeight = 6;
      // The visible note sits above and to the right of the cursor hotspot.
      const cursorTop = event.clientY - 18;
      const cursorCenterX = event.clientX + 6;
      const halfWidth = soundTooltip.offsetWidth / 2;
      const x = Math.max(halfWidth + margin, Math.min(cursorCenterX, root.clientWidth - halfWidth - margin));
      const aboveY = cursorTop - gap - caretHeight;
      const below = aboveY < soundTooltip.offsetHeight + margin;
      soundTooltip.style.left = `${x}px`;
      soundTooltip.style.top = `${below ? event.clientY + 4 + gap + caretHeight : aboveY}px`;
      soundTooltip.style.setProperty("--tooltip-arrow-x", `${cursorCenterX - x + halfWidth}px`);
      soundTooltip.toggleAttribute("data-below", below);
    }
    soundTooltip.toggleAttribute("data-visible", visible);
  }

  function pushSkills(event) {
    const scene = currentScene;
    if (!scene || !event.isPrimary || event.pointerType === "touch") return;
    let overSkillArea = false;
    if (event.pointerType === "mouse") {
      mousePosition = { clientX: event.clientX, clientY: event.clientY };
      overSkillArea = updateSkillHover(mousePosition, event.target);
    }
    if (event.target.closest?.(".skill-instrument-picker")) {
      previousPointer = undefined;
      hoveredBody = undefined;
      return;
    }

    const canPlayNote = overSkillArea;
    let strikeOnSweep = canPlayNote;
    if (canPlayNote) {
      const tag = event.target.closest?.(".skill-list li");
      const body = tag && scene.bricks.find(brick => brick.element === tag)?.body;
      // Play direct hover entries even before there are two samples for a physics sweep.
      if (body && body !== hoveredBody) {
        strikeNote(event);
        strikeOnSweep = false;
      }
      hoveredBody = body;
    } else {
      hoveredBody = undefined;
    }

    if (reducedMotion.matches) return;
    const pointer = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    const previous = previousPointer;
    if (!previous || pointer.time - previous.time > 180) {
      previousPointer = pointer;
      return;
    }

    const dx = pointer.x - previous.x;
    const dy = pointer.y - previous.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 1.5) return;
    previousPointer = pointer;

    const bounds = hero.getBoundingClientRect();
    if (Math.max(pointer.y, previous.y) < bounds.top ||
        Math.min(pointer.y, previous.y) > bounds.bottom) return;
    const start = { x: previous.x - bounds.left, y: previous.y - bounds.top };
    const end = { x: pointer.x - bounds.left, y: pointer.y - bounds.top };
    const direction = { x: dx / distance, y: dy / distance };
    const speed = distance / Math.max(8, pointer.time - previous.time);
    const impulse = Math.min(6.7, 1.7 + speed * 2.2);
    const alreadyUnderPointer = canPlayNote ? Query.point(scene.activeBodies, start) : [];

    for (const { body } of Query.ray(scene.activeBodies, start, end, 4)) {
      if (pointer.time - (scene.pushes.get(body) ?? -Infinity) < 145) continue;
      scene.pushes.set(body, pointer.time);
      if (strikeOnSweep && body !== hoveredBody && !alreadyUnderPointer.includes(body)) {
        // A single pointer sample may cross several tags. Keep its note distinct.
        strikeNote(event);
        strikeOnSweep = false;
      }
      Sleeping.set(body, false);

      const alongSweep = body.velocity.x * direction.x + body.velocity.y * direction.y;
      const push = Math.max(0, Math.min(impulse, 7.8 - alongSweep));
      Body.setVelocity(body, {
        x: body.velocity.x + direction.x * push,
        y: body.velocity.y + direction.y * push,
      });

      const offsetX = start.x - body.position.x;
      const offsetY = start.y - body.position.y;
      const lever = offsetX * direction.y - offsetY * direction.x;
      const twist = Math.max(-.027, Math.min(.027, lever * push * .00034));
      Body.setAngularVelocity(body, body.angularVelocity + twist);
      // Slow the response to a nudge without slowing the initial drop.
      scene.engine.timing.timeScale = .55;
      scene.lastPushStep = scene.steps;
      play(scene);
    }
  }

  function run(animate) {
    cancelAnimationFrame(frame);
    frame = undefined;
    previousPointer = undefined;
    hoveredBody = undefined;
    restoreSkillCursor();
    delete list.dataset.landed;
    elements.forEach(element => { element.style.transform = ""; });
    currentScene = createScene();
    if (animate) {
      play(currentScene);
    } else {
      finish(currentScene);
    }
  }

  function start() {
    run(!reducedMotion.matches);
    const clearPointer = () => {
      previousPointer = undefined;
      hoveredBody = undefined;
      mousePosition = undefined;
      restoreSkillCursor();
    };
    // A project dialog makes the Hero inert, but its pointer events still reach window.
    hero.addEventListener("pointermove", pushSkills, { passive: true });
    window.addEventListener("scroll", refreshSkillHover, { passive: true });
    hero.addEventListener("pointerleave", clearPointer);
    root.addEventListener("pointerleave", clearPointer);
    window.addEventListener("blur", clearPointer);
    for (const dialog of document.querySelectorAll(".project-dialog")) {
      dialog.addEventListener("focusin", clearPointer);
    }

    const getLayoutSize = () => [
      hero.clientWidth, hero.clientHeight, backdrop.clientWidth, list.clientWidth, list.clientHeight,
    ].join(":");
    let layoutSize = getLayoutSize();
    let viewportWidth = window.innerWidth;
    const observer = new ResizeObserver(() => {
      const size = getLayoutSize();
      if (size === layoutSize) return;
      layoutSize = size;
      const widthChanged = window.innerWidth !== viewportWidth;
      viewportWidth = window.innerWidth;
      const alreadyPositioned = playHint.hasAttribute("data-visible");
      run(false);
      // Rebuilding the physics should not move the controls at the same viewport width.
      if (widthChanged && alreadyPositioned && playControls.offsetParent) positionPlayHint(elements);
    });
    observer.observe(hero);
    observer.observe(backdrop);
    observer.observe(list);
    reducedMotion.addEventListener("change", () => {
      if (!reducedMotion.matches) return;
      restoreSkillCursor();
      if (currentScene) finish(currentScene);
    });
  }

  document.addEventListener("pointerup", enableAudio, { passive: true });
  document.addEventListener("keydown", enableAudio);
  instrumentPicker.querySelector(".skill-tone-button").addEventListener("click", event => {
    instrument = instrument === "Marimba" ? "Guitar" : "Marimba";
    instrumentName.textContent = instrument;
    enableAudio(event);
  });
  function setSkillMuted(nextMuted, event) {
    muted = nextMuted;
    muteButton.setAttribute("aria-pressed", String(muted));
    if (soundOutput) soundOutput.gain.value = muted ? 0 : 1;
    fadeSoundTooltip();
    if (!muted) {
      soundWasEnabled = true;
      enableAudio(event);
    }
  }

  muteButton.addEventListener("click", event => setSkillMuted(!muted, event));
  hero.addEventListener("click", event => {
    if (!event.isTrusted || soundWasEnabled || !isInSkillArea(event, event.target)) return;
    setSkillMuted(false, event);
  });

  function observeSkills() {
    if (reducedMotion.matches) {
      start();
      return;
    }
    const onScreen = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      onScreen.disconnect();
      start();
    });
    onScreen.observe(list);
  }

  document.fonts.ready.then(() => {
    if (document.documentElement.hasAttribute("data-portfolio-loading")) {
      document.addEventListener("portfolio-ready", observeSkills, { once: true });
    } else {
      observeSkills();
    }
  });
})();
