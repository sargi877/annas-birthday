(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const stage = $('.stage');
  const replay = $('.replay');
  const print = $('.hero-print');
  const photo = $('.hero-image');
  const play = $('#play');
  const memories = $('#memories');
  const wordmark = $('.wordmark');
  const mix = window.mixtape;
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const part = (position, start, end) => clamp((position - start) / (end - start));
  const smooth = (value) => value * value * (3 - 2 * value);
  const set = (node, name, value) => node.style.setProperty(`--${name}`, value);
  const topOf = (node) => node.getBoundingClientRect().top + window.scrollY;

  let metrics;
  let repaint = 0;
  let coverProgress = 0;
  let paintedProgress = -1;
  let paintedCross = -1;
  let playing = 0;
  let replayRequest = 0;

  const spring = { x: 0, y: 0, vx: 0, vy: 0, frame: 0, last: 0, grab: null };
  function springPose() {
    const amount = 1 - part(coverProgress, .04, .28);
    set(print, 'spring-x', `${spring.x * amount}px`);
    set(print, 'spring-y', `${spring.y * amount}px`);
    set(print, 'spring-angle', `${spring.x * .137 * amount}deg`);
    set(print, 'spring-tilt', `${spring.x * .25 * amount}deg`);
  }

  function swing(now) {
    const dt = Math.min(.024, (now - spring.last) / 1000);
    spring.last = now;
    spring.vx += (-spring.x * 125 - 15 * spring.vx) * dt;
    spring.vy += (-spring.y * 140 - 17 * spring.vy) * dt;
    spring.x += spring.vx * dt;
    spring.y += spring.vy * dt;
    const moving = Math.hypot(spring.x, spring.y, spring.vx / 10, spring.vy / 10) > .3 && !reducedMotion.matches;
    if (!moving) spring.x = spring.y = spring.vx = spring.vy = 0;
    springPose();
    spring.frame = moving ? requestAnimationFrame(swing) : 0;
  }

  function releasePrint() {
    cancelAnimationFrame(spring.frame);
    spring.grab = null;
    print.classList.remove('grabbed');
    spring.last = performance.now();
    spring.frame = requestAnimationFrame(swing);
  }

  print.addEventListener('pointerdown', (event) => {
    if (reducedMotion.matches || coverProgress > .13 || event.button !== 0 || event.target.closest('button')) return;
    cancelAnimationFrame(spring.frame);
    spring.grab = { id: event.pointerId, x: event.clientX - spring.x, y: event.clientY - spring.y, last: event.timeStamp };
    print.setPointerCapture(event.pointerId);
    print.classList.add('grabbed');
  });
  print.addEventListener('pointermove', (event) => {
    const grab = spring.grab;
    if (grab?.id !== event.pointerId) return;
    const x = Math.max(-91, Math.min(91, event.clientX - grab.x));
    const y = Math.max(-64, Math.min(64, event.clientY - grab.y));
    const dt = Math.max(.014, (event.timeStamp - grab.last) / 1000);
    spring.vx = Math.max(-450, Math.min(450, (x - spring.x) / dt));
    spring.vy = Math.max(-450, Math.min(450, (y - spring.y) / dt));
    spring.x = x;
    spring.y = y;
    grab.last = event.timeStamp;
    springPose();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    print.addEventListener(type, (event) => {
      if (spring.grab?.id === event.pointerId) releasePrint();
    });
  }

  const current = $('#current');
  const water = current.getContext('2d');
  const stream = Array.from({ length: 82 }, () => ({ x: Math.random(), y: Math.random(), z: .2 + Math.random() * .8, vx: 0, vy: 0 }));
  const pointer = { x: .5, y: .5, active: false };
  let waterFrame = 0;
  let waterLast = 0;

  stage.addEventListener('pointermove', (event) => {
    if (coverProgress < .6 || coverProgress >= 1) return;
    const box = stage.getBoundingClientRect();
    pointer.x = clamp((event.clientX - box.left) / box.width);
    pointer.y = clamp((event.clientY - box.top) / box.height);
    pointer.active = true;
  }, { passive: true });
  stage.addEventListener('pointerleave', () => { pointer.active = false; });

  function drawWater(now) {
    const width = current.clientWidth;
    const height = current.clientHeight;
    water.clearRect(0, 0, width, height);
    waterFrame = 0;
    if (coverProgress < .6 || coverProgress >= 1 || reducedMotion.matches) return;
    const dt = Math.min(.032, (now - waterLast) / 1000);
    const fade = smooth(part(coverProgress, .62, .71)) * (1 - smooth(part(coverProgress, .95, 1)));
    const pulse = mix.pulse();
    set(current.parentElement, 'water-pulse', pulse.toFixed(3));
    waterLast = now;
    for (const grain of stream) {
      const dx = grain.x - pointer.x;
      const dy = grain.y - pointer.y;
      const curl = pointer.active ? Math.max(0, .16 - Math.hypot(dx, dy)) : 0;
      grain.vx = (grain.vx - dy * curl * 12 * dt) * .94;
      grain.vy = (grain.vy + dx * curl * 12 * dt) * .94;
      grain.x += (grain.vx + .017 * Math.sin(grain.z * 6 + now * .001)) * dt;
      grain.y += (grain.vy - (.026 + pulse * .047) * grain.z) * dt;
      if (grain.y < -.04) grain.y = 1.04;
      if (grain.y > 1.05) grain.y = 0;
      if (grain.x < -.04) grain.x = 1.04;
      if (grain.x > 1.04) grain.x = -.04;
      const perspective = .64 + grain.z * .48;
      const x = (.5 + (grain.x - .5) * perspective) * width;
      const y = (.5 + (grain.y - .5) * perspective) * height;
      water.globalAlpha = fade * grain.z * (.32 + .38 * pulse);
      water.beginPath();
      water.arc(x, y, (1.1 + 4 * grain.z) * (1 + .29 * pulse), 0, 2 * Math.PI);
      water.strokeStyle = '#c0ffff';
      water.stroke();
    }
    waterFrame = requestAnimationFrame(drawWater);
  }

  function measureReplay() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const zoom = Math.max(width / photo.offsetWidth, height / photo.offsetHeight) * 1.025;
    const spill = photo.offsetWidth * zoom - width;
    metrics = {
      start: topOf(replay) - $('.masthead').offsetHeight,
      travel: Math.max(1, replay.offsetHeight - height),
      height,
      zoom,
      x: width / 2 - print.offsetLeft - (width < 760 ? spill * .23 : 0),
      y: height / 2 - print.offsetTop - (photo.offsetTop + photo.offsetHeight / 2 - print.offsetHeight / 2) * zoom,
    };
    paintedProgress = -1;
    paintedCross = -1;
    const pixels = Math.min(window.devicePixelRatio || 1, 1.6);
    current.width = Math.round(width * pixels);
    current.height = Math.round(height * pixels);
    water.setTransform(pixels, 0, 0, pixels, 0, 0);
    requestPaint();
  }

  function requestPaint() {
    if (!repaint) repaint = requestAnimationFrame(paintScroll);
  }

  function paintScroll() {
    repaint = 0;
    set(root, 'progress', clamp(window.scrollY / Math.max(1, root.scrollHeight - window.innerHeight)));
    const passed = window.scrollY - metrics.start;
    const cross = Math.max(0, Math.min(metrics.height, passed - metrics.travel));
    if (cross !== paintedCross) {
      set(stage, 'city-cross', `${cross}px`);
      set(memories, 'city-join', `${cross - metrics.height}px`);
      paintedCross = cross;
    }
    const position = reducedMotion.matches ? 0 : clamp(passed / metrics.travel);
    if (position === paintedProgress) return;
    coverProgress = position;
    paintedProgress = position;

    const peel = smooth(part(position, .03, .2));
    const zoom = smooth(part(position, .11, .59));
    const lift = Math.sin(Math.PI * part(position, .07, .53));
    const burn = part(position, .53, .79);
    const city = smooth(part(position, .59, .73));
    const depth = part(position, .68, .99);
    const paper = 1 - smooth(part(position, .37, .54));
    set(stage, 'hero-copy', 1 - smooth(part(position, .025, .31)));
    set(stage, 'copy-rise', `${peel * 24}px`);
    set(stage, 'stack', 1 - smooth(part(position, .04, .36)));
    set(stage, 'zoom', 1 + (metrics.zoom - 1) * zoom);
    set(stage, 'print-x', `${metrics.x * zoom}px`);
    set(stage, 'print-y', `${metrics.y * zoom - lift * 21}px`);
    set(stage, 'angle', `${-6 * (1 - zoom) + 3 * lift}deg`);
    set(stage, 'tilt', `${-21 * lift}deg`);
    set(stage, 'paper-alpha', paper);
    set(stage, 'curl', lift * .87);
    set(stage, 'tape-alpha', .91 * (1 - peel));
    set(stage, 'tape-angle', `${4 + 58 * peel}deg`);
    set(stage, 'tape-x', `${peel * 66}px`);
    set(stage, 'tape-y', `${-peel * 164}px`);
    set(stage, 'tape-stretch', 1 + .33 * Math.sin(peel * Math.PI));
    set(stage, 'burn', .81 * Math.sin(Math.PI * burn) ** 1.4);
    set(stage, 'burn-x', `${-37 + burn * 66}%`);
    set(stage, 'portal', city);
    set(stage, 'city-zoom', 1.12 - .12 * smooth(part(position, .69, 1)));
    set(stage, 'depth-opacity', .91 * Math.sin(Math.PI * depth));
    set(stage, 'depth-left', `${36 - depth * 210}px`);
    set(stage, 'depth-right', `${-39 + depth * 185}px`);
    set(stage, 'depth-bottom', `${-34 + depth * 118}px`);
    play.tabIndex = position < .27 ? 0 : -1;
    play.style.pointerEvents = position < .27 ? '' : 'none';
    if (position >= .27 && !playing && document.activeElement === play) wordmark.focus({ preventScroll: true });
    springPose();
    if (position >= .6 && position < 1 && !waterFrame) {
      waterLast = performance.now();
      waterFrame = requestAnimationFrame(drawWater);
    }

  }

  function stopReplay() {
    replayRequest++;
    if (!playing) return;
    cancelAnimationFrame(playing);
    playing = 0;
    if (coverProgress >= .27 && document.activeElement === play) wordmark.focus({ preventScroll: true });
  }

  async function startReplay(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || coverProgress >= .27) return;
    const control = event.currentTarget;
    const focusAfter = document.activeElement === control;
    if (control.getAttribute('aria-busy') === 'true') {
      event.preventDefault();
      return;
    }
    const musicReady = mix.start();
    if (reducedMotion.matches) return;
    event.preventDefault();
    stopReplay();
    const request = replayRequest;
    if (musicReady) {
      control.setAttribute('aria-busy', 'true');
      await musicReady;
      control.removeAttribute('aria-busy');
    }
    if (request !== replayRequest) return;
    const start = window.scrollY;
    const finish = topOf(memories) - $('.masthead').offsetHeight;
    const startTime = performance.now();
    const duration = 3500 * (1 - coverProgress * .72);
    function advance(now) {
      const progress = clamp((now - startTime) / duration);
      window.scrollTo({ top: start + (finish - start) * smooth(progress), behavior: 'instant' });
      if (progress < 1) {
        playing = requestAnimationFrame(advance);
      } else {
        playing = 0;
        if (focusAfter) $('#memories-title').focus({ preventScroll: true });
      }
    }
    playing = requestAnimationFrame(advance);
  }
  play.addEventListener('click', startReplay);

  window.addEventListener('scroll', requestPaint, { passive: true });
  window.addEventListener('resize', measureReplay, { passive: true });
  window.addEventListener('wheel', stopReplay, { passive: true });
  window.addEventListener('touchstart', stopReplay, { passive: true });
  window.addEventListener('keydown', stopReplay);
  document.querySelectorAll('.masthead a').forEach((link) => link.addEventListener('click', stopReplay));
  reducedMotion.addEventListener('change', () => {
    stopReplay();
    measureReplay();
  });
  measureReplay();
  document.fonts.ready.then(measureReplay);

  const dialog = $('#photo-view');
  const dialogImage = $('#dialog-image');
  const codeForm = $('#courier-code');
  const courierAnswer = $('#courier-answer');
  const courierStatus = $('#courier-status');
  let trigger;
  function showPhoto(button, source, alt, title, note, isCat = false) {
    trigger = button;
    dialog.classList.toggle('cat', isCat);
    codeForm.hidden = !isCat;
    if (isCat) {
      codeForm.reset();
      courierStatus.textContent = '';
    }
    dialogImage.src = source;
    dialogImage.alt = alt;
    set(dialogImage, 'photo-crop', button.querySelector('img')?.style.getPropertyValue('--photo-crop') || 'inset(0)');
    $('#photo-title').textContent = title;
    $('#photo-note').textContent = note;
    dialog.showModal();
  }

  document.querySelectorAll('.panel:not(#outtake-print)').forEach((button) => {
    button.addEventListener('click', () => {
      const image = button.querySelector('img');
      showPhoto(button, image.src, image.alt, '', '');
    });
  });
  $('#courier').addEventListener('click', (event) => {
    showPhoto(event.currentTarget, 'assets/cat.webp', 'Кіт лежить на мурі над нічним містом', 'Доставка для Ані', 'Ані Гуль сенс життя.', true);
  });
  codeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (courierAnswer.value.trim() !== '993') {
      courierStatus.textContent = 'Няв. Кур’єр чекає на інший код.';
      courierAnswer.select();
      return;
    }
    dialog.classList.remove('cat');
    dialog.classList.add('parcel-open');
    dialogImage.src = 'assets/photo_5_2026-11-24_20-56-25.jpg';
    dialogImage.alt = 'Антена.';
    $('#photo-title').textContent = 'Код прийнято!';
    $('#photo-note').textContent = '';
    codeForm.hidden = true;
    dialog.querySelector('.close').focus();
  });
  dialog.addEventListener('close', () => {
    dialog.classList.remove('parcel-open');
    trigger?.focus({ preventScroll: true });
  });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  });

  const outtakes = [
    [2, 'Дубль догори дриґом', 'Портрет догори дриґом із заплющеними очима.'],
    [21, 'Зайшла у власну обкладинку', 'Поза у фотобудці з рожевим світлом.'],
    [22, 'Дерево погодилося на фото', 'Двоє друзів позують під деревом.'],
    [27, 'Гравітація пішла на перерву', 'Компанія позує в коридорі на різних рівнях.'],
    [28, 'Ми тут дуже зайняті', 'Друзі в русі біля цегляної стіни.'],
    [30, 'Дубль, у якого є ціль', 'Дівчина натягує лук перед мішенню.'],
  ];
  const outtakeDeck = [];
  const outtakeButton = $('#draw-outtake');
  const outtakePrint = $('#outtake-print');
  const outtakeImage = outtakePrint.querySelector('img');
  let previousOuttake;
  let outtakeMotion;
  outtakeButton.addEventListener('click', () => {
    if (!outtakeDeck.length) outtakeDeck.push(...outtakes);
    const picks = outtakeDeck.filter((entry) => entry !== previousOuttake);
    const entry = picks[Math.floor(Math.random() * picks.length)] ?? outtakeDeck[0];
    const [number, , alt] = entry;
    outtakeDeck.splice(outtakeDeck.indexOf(entry), 1);
    previousOuttake = entry;
    outtakeImage.src = `assets/photo_${number}_2026-11-24_20-56-25.jpg`;
    outtakeImage.alt = alt;
    $('.outtake-back').hidden = true;
    outtakePrint.hidden = false;
    $('.outtake-status').textContent = alt;
    outtakeButton.querySelector('span').textContent = 'Ще один дубль';
    outtakeMotion?.cancel();
    if (!reducedMotion.matches) {
      outtakeMotion = outtakePrint.animate([
        { transform: 'translateY(23px) rotateY(-67deg) rotate(-13deg) scale(.82)', opacity: .25 },
        { transform: 'translateY(-8px) rotateY(11deg) rotate(5deg) scale(1.02)', opacity: 1, offset: .64 },
        { transform: 'rotate(-3deg)', opacity: 1 },
      ], { duration: 560, easing: 'cubic-bezier(.23,1,.32,1)' });
    }
  });
  outtakePrint.addEventListener('click', () => showPhoto(outtakePrint, outtakeImage.src, outtakeImage.alt, '', ''));

  const sketch = $('#sketch');
  const pen = $('#pen-toggle');
  const undo = $('#undo');
  const hint = $('#ink-hint');
  const keyCursor = $('.key-cursor');
  const swatches = Array.from(document.querySelectorAll('.swatches button'));
  const strokes = [];
  const ink = sketch.getContext('2d');
  let color = swatches[0].dataset.ink;
  let activePointer = null;
  let sketchWidth = 0;
  let sketchHeight = 0;
  let keyPoint = { x: .5, y: .5 };
  let keyStroke = null;

  function drawSegment(a, b, hue) {
    ink.strokeStyle = hue;
    ink.fillStyle = hue;
    const x = a.x * sketchWidth;
    const y = a.y * sketchHeight;
    ink.beginPath();
    if (a === b) {
      ink.arc(x, y, 2.35, 0, Math.PI * 2);
      ink.fill();
    } else {
      ink.moveTo(x, y);
      ink.lineTo(b.x * sketchWidth, b.y * sketchHeight);
      ink.stroke();
    }
  }

  function refreshSketch() {
    ink.clearRect(0, 0, sketchWidth, sketchHeight);
    for (const stroke of strokes) {
      drawSegment(stroke.points[0], stroke.points[0], stroke.color);
      for (let i = 1; i < stroke.points.length; i++) drawSegment(stroke.points[i - 1], stroke.points[i], stroke.color);
    }
    undo.disabled = strokes.length === 0;
    hint.hidden = strokes.length > 0 || pen.getAttribute('aria-pressed') === 'true';
  }

  function resizeSketch() {
    sketchWidth = sketch.clientWidth;
    sketchHeight = sketch.clientHeight;
    const density = Math.min(2, window.devicePixelRatio || 1);
    sketch.width = Math.round(sketchWidth * density);
    sketch.height = Math.round(sketchHeight * density);
    ink.setTransform(density, 0, 0, density, 0, 0);
    ink.lineWidth = 4.7;
    ink.lineJoin = ink.lineCap = 'round';
    refreshSketch();
  }

  function point(event, box) {
    return { x: clamp((event.clientX - box.left) / box.width), y: clamp((event.clientY - box.top) / box.height) };
  }

  function beginStroke(first) {
    const stroke = { color, points: [first] };
    strokes.push(stroke);
    drawSegment(first, first, color);
    undo.disabled = false;
    return stroke;
  }

  function extendStroke(stroke, next) {
    drawSegment(stroke.points.at(-1), next, stroke.color);
    stroke.points.push(next);
  }

  function liftKeyboardPen() {
    keyStroke = null;
    keyCursor.classList.remove('drawing-on');
  }

  pen.addEventListener('click', (event) => {
    const active = pen.getAttribute('aria-pressed') !== 'true';
    pen.setAttribute('aria-pressed', String(active));
    sketch.classList.toggle('active', active);
    sketch.tabIndex = active ? 0 : -1;
    hint.hidden = active || strokes.length > 0;
    if (active && event.detail === 0) sketch.focus({ preventScroll: true });
    if (!active) liftKeyboardPen();
  });
  swatches.forEach((swatch) => swatch.addEventListener('click', () => {
    color = swatch.dataset.ink;
    swatches.forEach((item) => item.setAttribute('aria-pressed', String(item === swatch)));
  }));
  undo.addEventListener('click', () => {
    activePointer = null;
    liftKeyboardPen();
    strokes.pop();
    refreshSketch();
  });
  sketch.addEventListener('pointerdown', (event) => {
    if (!sketch.classList.contains('active') || activePointer !== null || event.button !== 0) return;
    const first = point(event, sketch.getBoundingClientRect());
    activePointer = event.pointerId;
    liftKeyboardPen();
    sketch.setPointerCapture(event.pointerId);
    beginStroke(first);
    event.preventDefault();
  });
  sketch.addEventListener('pointermove', (event) => {
    if (activePointer !== event.pointerId) return;
    const stroke = strokes.at(-1);
    const box = sketch.getBoundingClientRect();
    const samples = event.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [event]) {
      extendStroke(stroke, point(sample, box));
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    sketch.addEventListener(type, (event) => {
      if (activePointer === event.pointerId) activePointer = null;
    });
  }
  const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  sketch.addEventListener('blur', liftKeyboardPen);
  sketch.addEventListener('keydown', (event) => {
    if (!sketch.classList.contains('active') || activePointer !== null) return;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (event.repeat) return;
      if (keyStroke) liftKeyboardPen();
      else {
        keyStroke = beginStroke(keyPoint);
        keyCursor.classList.add('drawing-on');
      }
      return;
    }
    if (event.key === 'Escape') liftKeyboardPen();
    const direction = arrows[event.key];
    if (!direction) return;
    event.preventDefault();
    keyPoint = { x: clamp(keyPoint.x + direction[0] * 9 / sketchWidth), y: clamp(keyPoint.y + direction[1] * 9 / sketchHeight) };
    set(keyCursor, 'key-x', `${keyPoint.x * 100}%`);
    set(keyCursor, 'key-y', `${keyPoint.y * 100}%`);
    if (keyStroke) extendStroke(keyStroke, keyPoint);
  });
  new ResizeObserver(resizeSketch).observe(sketch);
  resizeSketch();

  const finale = $('#finale');
  const flame = $('.flame');
  const candle = $('#candle');
  const burst = $('#burst');
  const wish = $('.wish-message');
  const returnDrawing = $('.drawing-return');
  const drawingImage = returnDrawing.querySelector('img');
  const openLetter = $('#open-letter');
  const letter = $('#letter');
  let celebration = 0;
  let reveal = 0;
  letter.hidden = true;

  function typewriter(element, value, duration) {
    if (reducedMotion.matches) {
      element.textContent = value;
      return;
    }
    const letters = Array.from(value);
    const original = document.createElement('span');
    original.className = 'type-space';
    original.textContent = value;
    const inked = document.createElement('span');
    inked.className = 'type-ink is-typing';
    inked.setAttribute('aria-hidden', 'true');
    element.classList.add('type-slot');
    element.replaceChildren(original, inked);
    const start = performance.now();
    let shown = -1;
    function type(now) {
      if (!inked.isConnected) return;
      const count = Math.min(letters.length, Math.floor((now - start) * letters.length / duration));
      if (count !== shown) {
        inked.textContent = letters.slice(0, count).join('');
        shown = count;
      }
      if (count < letters.length) requestAnimationFrame(type);
      else inked.classList.remove('is-typing');
    }
    requestAnimationFrame(type);
  }

  function letterPoints() {
    const mask = document.createElement('canvas');
    mask.width = 215;
    mask.height = 90;
    const pen = mask.getContext('2d', { willReadFrequently: true });
    pen.font = `700 79px ${getComputedStyle(root).getPropertyValue('--heading')}`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText('АНЯ', 107.5, 47, 206);
    const pixels = pen.getImageData(0, 0, 215, 90).data;
    const points = [];
    for (let y = 3; y < 90; y += 5) {
      for (let x = 3; x < 215; x += 5) {
        if (pixels[(y * 215 + x) * 4 + 3] > 140) points.push({ x: (x - 107.5) / 215, y: (y - 45) / 90 });
      }
    }
    return points;
  }

  function confetti(origin) {
    const width = finale.clientWidth;
    const height = finale.clientHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    burst.width = Math.ceil(width * scale);
    burst.height = Math.ceil(height * scale);
    const ctx = burst.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const tones = ['#fff173', '#ff7cb3', '#ffc6df', '#d0bcff', '#bdf7e0'];
    const shards = Array.from(document.querySelectorAll('.panel img')).filter((image) => image.complete && image.naturalWidth);
    const points = letterPoints();
    const pieces = Array.from({ length: 126 }, (_, i) => {
      const angle = Math.random() * Math.PI * 2;
      const speed = .43 + Math.random() * .56;
      return {
        x: Math.cos(angle) * speed * Math.min(width, 810) * .64,
        y: -45 + Math.sin(angle) * speed * Math.min(height, 720) * .52,
        size: 3 + Math.random() * 6,
        turn: Math.random() * 12 - 6,
        tone: tones[i % tones.length],
        image: i < 12 ? shards[i % shards.length] : null,
        crop: Math.random() * .7,
        point: points.length ? points[Math.floor(i / 126 * points.length)] : null,
      };
    });
    const textWidth = Math.min(width * .58, 350);
    const started = performance.now();
    function paint(now) {
      const t = (now - started) / 1000;
      ctx.clearRect(0, 0, width, height);
      if (t > 2.8 || reducedMotion.matches) return;
      const throwOut = 1 - (1 - part(t, 0, .95)) ** 3;
      const fall = part(t, 1.25, 2.8);
      const assemble = smooth(part(t, .72, 1.38)) * (1 - smooth(part(t, 1.65, 2.43)));
      ctx.globalAlpha = 1 - smooth(part(t, 2.02, 2.78));
      for (const piece of pieces) {
        const x = origin.x + piece.x * throwOut;
        const y = origin.y + piece.y * throwOut + fall * fall * height * .85;
        const group = piece.image ? 0 : assemble;
        const targetX = width / 2 + (piece.point?.x ?? 0) * textWidth;
        const targetY = origin.y - 8 + (piece.point?.y ?? 0) * textWidth * .42;
        ctx.save();
        ctx.translate(x + (targetX - x) * group, y + (targetY - y) * group);
        ctx.rotate(piece.turn * t * (1 - group));
        if (piece.image) {
          const image = piece.image;
          ctx.beginPath();
          ctx.moveTo(-13, -8);
          ctx.lineTo(18, -12);
          ctx.lineTo(14, 15);
          ctx.lineTo(-17, 11);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(image, image.naturalWidth * piece.crop, image.naturalHeight * .2, image.naturalWidth * .28, image.naturalHeight * .32, -18, -13, 37, 29);
        } else {
          ctx.fillStyle = piece.tone;
          ctx.fillRect(-piece.size / 2, -2, piece.size, 4);
        }
        ctx.restore();
      }
      celebration = requestAnimationFrame(paint);
    }
    celebration = requestAnimationFrame(paint);
  }

  candle.addEventListener('click', () => {
    const focusAfter = document.activeElement === candle;
    const scene = finale.getBoundingClientRect();
    const light = flame.getBoundingClientRect();
    const origin = { x: light.left + light.width / 2 - scene.left, y: light.top + light.height / 2 - scene.top };
    candle.disabled = true;
    finale.classList.add('out');
    window.wishScene?.extinguish();
    const drop = reducedMotion.matches ? 0 : mix.nextBeat(.24);
    reveal = window.setTimeout(() => {
      finale.classList.add('celebrating');
      if (!reducedMotion.matches) {
        if (finale.dataset.wishRenderer === 'webgl') window.wishScene?.blow();
        else confetti(origin);
      }
      if (strokes.length) {
        drawingImage.src = sketch.toDataURL();
        returnDrawing.hidden = false;
      }
      typewriter(wish, 'Хай здійсниться.', 720);
      openLetter.hidden = false;
      if (focusAfter && (document.activeElement === candle || document.activeElement === document.body)) openLetter.focus({ preventScroll: true });
    }, drop * 1000);
  });

  const letterLine = $('.letter-line');
  const letterText = letterLine.textContent;
  function revealLetter() {
    if (!letter.hidden) return;
    letter.hidden = false;
    typewriter(letterLine, letterText, 1750);
  }

  openLetter.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    revealLetter();
    history.pushState(null, '', '#letter');
    letter.scrollIntoView({ block: 'start' });
    $('#letter-title').focus({ preventScroll: true });
  });
  $('#restart').addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    clearTimeout(reveal);
    cancelAnimationFrame(celebration);
    burst.width = 0;
    finale.classList.remove('out', 'celebrating');
    window.wishScene?.reset();
    candle.disabled = false;
    wish.textContent = '';
    openLetter.hidden = true;
    returnDrawing.hidden = true;
    letter.hidden = true;
    letterLine.textContent = letterText;
    mix.pause();
    history.pushState(null, '', '#top');
    window.scrollTo({ top: 0, behavior: 'instant' });
    wordmark.focus({ preventScroll: true });
  });

  const filmSet = $('.filmstrip-set');
  if (filmSet) {
    for (let copy = 0; copy < 3; copy++) {
      const loop = filmSet.cloneNode(true);
      loop.setAttribute('aria-hidden', 'true');
      loop.querySelectorAll('img').forEach((image) => { image.alt = ''; });
      filmSet.parentElement.append(loop);
    }
  }

  if (window.location.hash === '#letter') revealLetter();
  window.addEventListener('hashchange', () => {
    if (window.location.hash === '#letter') revealLetter();
  });
})();
