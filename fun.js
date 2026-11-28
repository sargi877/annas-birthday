/* Fun layer: every section gets its own cursor trail, its own click trick and its own entrance. */
(() => {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  /* ---------- particle canvas ---------- */
  const canvas = document.createElement('canvas');
  canvas.className = 'fun-layer';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  const bits = [];
  let raf = 0;
  let dpr = 1;
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
  }
  size();
  addEventListener('resize', size);

  function add(bit) {
    if (bits.length > 500) bits.shift();
    bits.push(Object.assign({ vx: 0, vy: 0, g: 0, drag: 1, life: 1, decay: .02, rot: 0, spin: 0, size: 4, age: 0 }, bit));
    if (!raf) raf = requestAnimationFrame(tick);
  }

  const draw = {
    paper(b) { ctx.fillStyle = b.color; ctx.scale(1, Math.cos(b.rot * 2)); ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2); },
    glyph(b) { ctx.fillStyle = b.color; ctx.font = `${b.size}px Rubik, "Segoe UI Symbol", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.glyph, 0, 0); },
    dot(b) { ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(0, 0, b.size * Math.max(.2, b.life), 0, Math.PI * 2); ctx.fill(); },
    bubble(b) {
      const r = b.size * (1 + (1 - b.life) * .4);
      ctx.strokeStyle = `hsla(${(b.age * 4 + b.hue) % 360}, 90%, 70%, .9)`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.arc(-r * .35, -r * .35, r * .22, 0, Math.PI * 2); ctx.fill();
    },
    ember(b) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, b.size * 2.4);
      g.addColorStop(0, '#fff6c8'); g.addColorStop(.35, '#ffb347'); g.addColorStop(1, '#ff4d0000');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, b.size * 2.4, 0, Math.PI * 2); ctx.fill();
    },
    dust(b) { ctx.fillStyle = b.color; ctx.fillRect(0, 0, b.size, b.size * (b.streak || 1)); },
  };

  function tick() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.age++;
      b.vx = b.vx * b.drag + (b.wobble ? Math.sin(b.age * .12 + b.seed) * b.wobble : 0);
      b.vy = b.vy * b.drag + b.g;
      b.x += b.vx; b.y += b.vy; b.rot += b.spin;
      b.life -= b.decay;
      if (b.life <= 0 || b.y > innerHeight + 60 || b.y < -80) { bits.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = b.blink ? (Math.floor(b.age / 6) % 2 ? .25 : 1) * Math.min(1, b.life * 2) : Math.min(1, b.life * 1.7);
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      draw[b.kind](b);
      ctx.restore();
    }
    raf = bits.length ? requestAnimationFrame(tick) : 0;
  }

  const party = ['#fff173', '#e2356f', '#4b34c0', '#83e8ce', '#ff9fc0', '#ffffff'];
  function burst(x, y, count = 50, power = 1) {
    if (reduced.matches) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = rand(3, 12) * power;
      add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 5 * power, g: .32, drag: .985, decay: rand(.008, .018),
        size: rand(6, 13), spin: rand(-.2, .2), rot: rand(0, 6), color: party[i % party.length], kind: 'paper' });
    }
  }
  function rain(count = 150) {
    if (reduced.matches) return;
    for (let i = 0; i < count; i++) {
      add({ x: rand(0, innerWidth), y: rand(-60, -10) - i * 3, vx: rand(-1, 1), vy: rand(2, 5), g: .03, decay: .0028,
        size: rand(7, 15), spin: rand(-.15, .15), rot: rand(0, 6), color: party[i % party.length], kind: 'paper', wobble: .06, seed: i });
    }
  }
  window.funBurst = burst;

  /* ---------- a different cursor trail in every section ---------- */
  const trails = {
    hero(x, y) { add({ x, y, vx: rand(-.6, .6), vy: rand(-1.4, -.2), g: .03, decay: .035, size: rand(12, 20), kind: 'glyph', glyph: '✦', color: pick(['#4b34c0', '#e2356f', '#ffffff']), spin: rand(-.1, .1) }); },
    travel(x, y, vx, vy) {
      add({ x, y, decay: .03, size: 2.2, kind: 'dot', color: '#1f1a35aa' });
      if (Math.random() < .14) add({ x, y, vx: vx * .4, vy: vy * .4, drag: .96, decay: .025, size: 22, kind: 'glyph', glyph: '✈', color: '#4b34c0', rot: Math.atan2(vy, vx) });
    },
    music(x, y) {
      const loud = document.documentElement.classList.contains('music-on');
      add({ x, y, vx: rand(-.8, .8), vy: rand(-2.2, -1), decay: .016, size: rand(16, loud ? 34 : 24), kind: 'glyph', glyph: pick(['♪', '♫', '♬', '♩']),
        color: pick(['#ff9fc0', '#fff173', '#b9a2ff']), wobble: .08, seed: rand(0, 9), spin: rand(-.03, .03) });
    },
    bubbles(x, y) { if (Math.random() < .5) add({ x, y, vx: rand(-.4, .4), vy: rand(-1.5, -.6), decay: .011, size: rand(6, 16), kind: 'bubble', hue: rand(0, 360), wobble: .05, seed: rand(0, 9) }); },
    hearts(x, y) { add({ x, y, vx: rand(-1, 1), vy: rand(.3, 1.2), g: .02, decay: .022, size: rand(14, 24), kind: 'glyph', glyph: '♥', color: pick(['#e2356f', '#ff9fc0', '#c42a5c']), spin: rand(-.06, .06) }); },
    film(x, y) { add({ x: x + rand(-40, 40), y: y + rand(-40, 40), vx: rand(-.3, .3), vy: rand(-.3, .3), decay: .05, size: rand(1, 2.5), streak: Math.random() < .3 ? rand(8, 30) : 1, kind: 'dust', color: '#ffffffcc' }); },
    oops(x, y) { add({ x, y, vx: rand(-2, 2), vy: rand(-3, -1), g: .18, decay: .025, size: rand(16, 26), kind: 'glyph', glyph: pick(['?', '✕', '!?', '¿']), color: pick(['#e2356f', '#1f1a35']), spin: rand(-.25, .25) }); },
    rec(x, y) { add({ x, y, decay: .03, size: 5, kind: 'dot', color: '#ff2b4a', blink: true }); },
    embers(x, y) { add({ x, y, vx: rand(-.6, .6), vy: rand(-2.6, -1), decay: .02, size: rand(2, 4.5), kind: 'ember', wobble: .1, seed: rand(0, 9) }); },
    petals(x, y) { add({ x, y, vx: rand(-1.2, 1.2), vy: rand(.2, 1), g: .015, decay: .014, size: rand(14, 22), kind: 'glyph', glyph: pick(['✿', '❀', '❁']), color: pick(['#ff9fc0', '#e2356f', '#fff173']), spin: rand(-.08, .08), wobble: .05, seed: rand(0, 9) }); },
  };
  const zones = [
    ['.replay', 'hero'], ['.street-intro', 'travel'], ['.travel-paper', 'travel'], ['.mixtape', 'music'],
    ['.childhood', 'bubbles'], ['.gallery-paper', 'hearts'], ['.contact-sheet', 'film'], ['.outtakes-paper', 'oops'],
    ['.reel-section', 'rec'], ['.finale', 'embers'], ['.letter', 'petals'],
  ];
  zones.forEach(([selector, name]) => $$(selector).forEach((el) => { el.dataset.trail = name; }));

  let last = 0;
  let lx = 0;
  let ly = 0;
  addEventListener('pointermove', (event) => {
    if (!finePointer.matches || reduced.matches || event.pointerType !== 'mouse') return;
    const now = performance.now();
    if (now - last < 34) return;
    const vx = event.clientX - lx;
    const vy = event.clientY - ly;
    lx = event.clientX; ly = event.clientY;
    last = now;
    if (Math.hypot(vx, vy) < 3) return;
    const zone = event.target.closest?.('[data-trail]');
    if (zone) trails[zone.dataset.trail](event.clientX, event.clientY, vx, vy);
  }, { passive: true });

  /* ---------- googly eyes on the hero print ---------- */
  const eyes = $$('.googly i');
  let px = innerWidth / 2;
  let py = innerHeight / 2;
  let eyeFrame = 0;
  function lookAt() {
    eyeFrame = 0;
    for (const eye of eyes) {
      const r = eye.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      const dx = px - (r.left + r.width / 2);
      const dy = py - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy) || 1;
      const reach = r.width * .22 * Math.min(1, len / 140);
      eye.style.setProperty('--ex', `${dx / len * reach}px`);
      eye.style.setProperty('--ey', `${dy / len * reach}px`);
    }
  }
  const queueLook = () => { if (!eyeFrame) eyeFrame = requestAnimationFrame(lookAt); };
  addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; queueLook(); }, { passive: true });
  addEventListener('scroll', queueLook, { passive: true });
  $$('.googly').forEach((pair) => pair.addEventListener('pointerdown', (event) => { event.stopPropagation(); restart(pair, 'dizzy'); }));
  setInterval(() => {
    if (reduced.matches) return;
    $$('.googly').forEach((pair) => { pair.classList.add('blink'); setTimeout(() => pair.classList.remove('blink'), 170); });
  }, 3800);

  /* ---------- tilt + glare, only on the paper prints ---------- */
  $$('.travel-prints .print, .child-print').forEach((card) => {
    card.addEventListener('pointermove', (event) => {
      if (!finePointer.matches || reduced.matches) return;
      const r = card.getBoundingClientRect();
      const x = (event.clientX - r.left) / r.width - .5;
      const y = (event.clientY - r.top) / r.height - .5;
      card.style.setProperty('--gx', `${(x + .5) * 100}%`);
      card.style.setProperty('--gy', `${(y + .5) * 100}%`);
      card.style.rotate = `${-y} ${x} 0 ${Math.hypot(x, y) * 22}deg`;
      card.classList.add('tilting');
    });
    card.addEventListener('pointerleave', () => { card.style.rotate = ''; card.classList.remove('tilting'); });
  });

  /* ---------- Свої люди: random layout every visit ---------- */
  const albumPanels = $$('.manga .panel');
  const focus = { 'new_1': 'center 22%', 'photo_4_': 'center 22%', 'mud-face': 'center 35%', 'photo_26_': 'center 69%', 'photo_23_': 'center 29%' };
  function shuffleAlbum(animate) {
    const shots = albumPanels.map((panel) => {
      const img = $('img', panel);
      return { src: img.getAttribute('src'), alt: img.alt, w: img.getAttribute('width'), h: img.getAttribute('height') };
    });
    // Shuffle wide photos only between wide slots and tall photos only between tall slots, so nobody gets cropped.
    const wide = (shot) => Number(shot.w) > Number(shot.h);
    for (const group of [shots.filter(wide), shots.filter((shot) => !wide(shot))]) {
      const slots = shots.map((shot, i) => (group.includes(shot) ? i : -1)).filter((i) => i >= 0);
      const mixed = [...group];
      for (let i = mixed.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
      }
      if (animate && mixed.length > 1 && mixed.every((shot, k) => shot === group[k])) mixed.push(mixed.shift());
      slots.forEach((slot, k) => { shots[slot] = mixed[k]; });
    }
    albumPanels.forEach((panel, i) => {
      const img = $('img', panel);
      const apply = () => {
        Object.assign(img, { src: shots[i].src, alt: shots[i].alt });
        img.setAttribute('width', shots[i].w);
        img.setAttribute('height', shots[i].h);
        const key = Object.keys(focus).find((k) => shots[i].src.includes(k));
        img.style.objectPosition = key ? focus[key] : '';
      };
      if (!animate || reduced.matches) return apply();
      const out = panel.animate([{ rotate: 'y 0deg' }, { rotate: 'y 90deg' }], { duration: 180 + i * 60, easing: 'ease-in', fill: 'forwards' });
      out.finished.then(() => {
        apply();
        out.cancel();
        panel.animate([{ rotate: 'y -90deg' }, { rotate: 'y 0deg' }], { duration: 320, easing: 'cubic-bezier(.2,1.4,.4,1)' });
      });
    });
  }
  shuffleAlbum(false);

  /* ---------- every heading does its own trick ---------- */
  function paperPlane() {
    if (reduced.matches) return;
    const plane = document.createElement('div');
    plane.className = 'paper-plane';
    plane.textContent = '✈';
    document.body.append(plane);
    const w = innerWidth;
    const h = innerHeight;
    plane.animate([
      { translate: `-80px ${h * .7}px`, rotate: '-20deg' },
      { translate: `${w * .3}px ${h * .25}px`, rotate: '-35deg', offset: .3 },
      { translate: `${w * .55}px ${h * .45}px`, rotate: '200deg', offset: .55 },
      { translate: `${w * .7}px ${h * .3}px`, rotate: '330deg', offset: .75 },
      { translate: `${w + 80}px ${h * .1}px`, rotate: '340deg' },
    ], { duration: 2600, easing: 'cubic-bezier(.4,.1,.5,.9)' }).finished.then(() => plane.remove());
    const trail = setInterval(() => {
      const r = plane.getBoundingClientRect();
      add({ x: r.left + r.width / 2, y: r.top + r.height / 2, decay: .012, size: 2.5, kind: 'dot', color: '#4b34c088' });
    }, 30);
    setTimeout(() => clearInterval(trail), 2600);
  }

  function countdown(video) {
    if (!video || document.querySelector('.countdown')) return;
    const box = document.createElement('div');
    box.className = 'countdown';
    video.closest('figure').append(box);
    let n = 3;
    const step = () => {
      if (n === 0) { box.remove(); video.play().catch(() => {}); return; }
      box.innerHTML = `<span>${n}</span>`;
      restart(box, 'tick');
      n--;
      setTimeout(step, 700);
    };
    step();
  }

  function rewind() {
    const track = $('.filmstrip-track');
    const strip = $('.filmstrip');
    if (!track || reduced.matches) return;
    if (strip.classList.contains('rewinding')) return;
    const badge = document.createElement('span');
    badge.className = 'rew-badge';
    badge.textContent = '◀◀ REW';
    strip.append(badge);
    strip.classList.add('rewinding');
    track.getAnimations().forEach((a) => { a.playbackRate = -14; });
    setTimeout(() => {
      track.getAnimations().forEach((a) => { a.playbackRate = 1; });
      strip.classList.remove('rewinding');
      badge.remove();
    }, 1300);
  }

  const tricks = {
    'memories-title': paperPlane,
    'childhood-title': () => restart($('.childhood'), 'old-film'),
    'gallery-title': () => shuffleAlbum(true),
    'sheet-title': rewind,
    'outtakes-title': () => {
      restart(document.body, 'shake');
      const flash = document.createElement('div');
      flash.className = 'camera-flash';
      document.body.append(flash);
      setTimeout(() => flash.remove(), 650);
    },
    'reel-title': () => countdown($('.reel-film video')),
    'drawing-title': (h) => restart(h, 'scribble'),
    'mix-title': () => restart($('.performance-screen'), 'spin-in'),
    'letter-title': (h, e) => burst(e.clientX, e.clientY, 70, 1),
  };
  $('.gallery-heading')?.setAttribute('id', 'gallery-title');
  Object.entries(tricks).forEach(([id, trick]) => {
    const heading = document.getElementById(id);
    if (!heading) return;
    heading.classList.add('has-trick');
    heading.addEventListener('click', (event) => trick(heading, event));
  });

  /* ---------- party mode: click the big title 5 times ---------- */
  const title = $('#title');
  let clicks = [];
  let partyTimer;
  title?.addEventListener('click', () => {
    const now = performance.now();
    clicks = clicks.filter((t) => now - t < 2200);
    clicks.push(now);
    restart(title, 'boing');
    if (clicks.length < 5) return;
    clicks = [];
    document.documentElement.classList.add('party');
    rain(200);
    clearTimeout(partyTimer);
    partyTimer = setTimeout(() => document.documentElement.classList.remove('party'), 7000);
  });

  /* ---------- different entrances per section ---------- */
  const entrances = [
    ['.travel-prints .print', 'enter-drop'],
    ['.child-print', 'enter-develop'],
    ['.manga .panel', 'enter-slide'],
    ['.filmstrip', 'enter-skew'],
    ['.reel-film', 'enter-zoom'],
    ['.sketchbook', 'enter-flip'],
    ['h2:not(#finale-title)', 'enter-rise'],
  ];
  if ('IntersectionObserver' in window && !reduced.matches) {
    const seen = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('entered');
        seen.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -10% 0px' });
    entrances.forEach(([selector, cls]) => $$(selector).forEach((el, i) => {
      if (el.closest('.replay')) return;
      el.classList.add('enter', cls);
      if (cls === 'enter-slide') el.classList.add(i % 2 ? 'from-right' : 'from-left');
      el.style.setProperty('--enter-delay', `${(i % 3) * 110}ms`);
      seen.observe(el);
    }));
  }

  /* ---------- finale ---------- */
  $('#candle')?.addEventListener('click', () => setTimeout(() => rain(170), 900));
  $('#open-letter')?.addEventListener('click', () => setTimeout(() => {
    burst(innerWidth * .2, innerHeight * .5, 60, 1.2);
    burst(innerWidth * .8, innerHeight * .5, 60, 1.2);
  }, 500));
})();
