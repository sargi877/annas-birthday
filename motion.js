
(() => {
  'use strict';

  let canvas = document.querySelector('#performance');
  if (!canvas) return;

  const THREE = window.THREE;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const files = ['assets/lesson.webp', 'assets/portrait.webp', 'assets/photo_31_2026-11-24_20-56-25.jpg', 'assets/paris.jpg', 'assets/new_5.jpg', 'assets/seaside.webp', 'assets/photo_11_2026-11-24_20-56-25.jpg'];
  const tones = ['#ffe380', '#b9a2ff', '#ff91bb', '#83e8ce'];
  const paper = ['#fff4de', '#decfff', '#ffdbde', '#e4f7ed'];
  const tau = Math.PI * 2;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const pointer = { x: 0, y: 0, downX: 0, downY: 0, id: null };
  const prints = files.map((number, index) => makePrint(number, index));

  let frame = 0;
  let visible = false;
  let width = 1;
  let height = 1;
  let density = 1;
  let time = 0;
  let lastFrame = 0;
  let lastBeat = -1;
  let twist = 0;
  let twistSpeed = 0;
  let accent = 0;
  let view;

  function makePrint(number, index) {
    const image = new Image();
    const card = document.createElement('canvas');
    card.width = 336;
    card.height = 374;
    const context = card.getContext('2d');
    const texture = THREE && new THREE.CanvasTexture(card);
    if (texture) texture.colorSpace = THREE.SRGBColorSpace;

    image.onload = () => {
      context.fillStyle = paper[index % paper.length];
      context.fillRect(0, 0, 336, 374);
      const scale = Math.max(304 / image.naturalWidth, 302 / image.naturalHeight);
      context.save();
      context.beginPath();
      context.rect(16, 15, 304, 302);
      context.clip();
      context.drawImage(image, 16 + (304 - image.naturalWidth * scale) / 2, 15 + (302 - image.naturalHeight * scale) * .39, image.naturalWidth * scale, image.naturalHeight * scale);
      context.restore();
      context.fillStyle = '#422c64';
      context.globalAlpha = .31;
      context.fillRect(16, 342, 52, 2);
      context.globalAlpha = 1;
      context.strokeStyle = '#5c377d';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(298, 332);
      context.quadraticCurveTo(297, 344, 284, 346);
      context.quadraticCurveTo(297, 347, 298, 358);
      context.quadraticCurveTo(300, 347, 313, 346);
      context.quadraticCurveTo(300, 344, 298, 332);
      context.stroke();
      if (texture) texture.needsUpdate = true;
      if (!view) return;
      view.ready(index);
      request();
    };
    return { card, image, texture, source: number };
  }

  function makeThreeView(context) {
    const renderer = new THREE.WebGLRenderer({ canvas, context });
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(43, 1, .1, 100);
    camera.position.z = 11;
    const plane = new THREE.PlaneGeometry(1, 374 / 336);
    const cards = prints.map((print) => {
      const card = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: print.texture, side: THREE.DoubleSide }));
      card.visible = print.image.complete && print.image.naturalWidth > 0;
      scene.add(card);
      return card;
    });

    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { uAccent: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.99, 1.);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uAccent;
        void main() {
          vec2 p = vUv - vec2(.5);
          float center = max(0., 1. - length(p * vec2(1.25, 1.55)));
          float amber = max(0., 1. - length((p + vec2(.26, .25)) * vec2(1.95, 2.4)));
          float purple = max(0., 1. - length((p - vec2(.27, .19)) * vec2(1.45, 1.6)));
          vec3 c = vec3(.027, .017, .061);
          c += center * center * vec3(.065, .03, .14);
          c += purple * purple * vec3(.043, .028, .095);
          c += amber * amber * vec3(.063, .031, .029);
          c += center * uAccent * vec3(.022, .016, .035);
          vec2 cell = floor(gl_FragCoord.xy);
          c += (fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .011;
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }
      `,
    }));
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    scene.add(sky);

    const starGeometry = new THREE.BufferGeometry();
    const starCount = 410;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const detail = new Float32Array(starCount * 3);
    const palette = tones.map((tone) => new THREE.Color(tone));
    for (let i = 0; i < starCount; i++) {
      const color = palette[i % palette.length];
      colors.set([color.r, color.g, color.b], i * 3);
      const phase = i * 2.399963;
      const fraction = i / starCount;
      detail.set([phase, fraction, 1 + (i * 29 % 23) / 15], i * 3);
    }
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    starGeometry.setAttribute('aTint', new THREE.Float32BufferAttribute(colors, 3));
    starGeometry.setAttribute('aDetail', new THREE.Float32BufferAttribute(detail, 3));
    const starUniforms = {
      uTime: { value: 0 },
      uAccent: { value: 0 },
      uDensity: { value: 1 },
      uPlot: { value: new THREE.Vector2(4, 3) },
      uTwist: { value: 0 },
    };
    const starMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: starUniforms,
      vertexShader: `
        attribute vec3 aTint;
        attribute vec3 aDetail;
        uniform float uTime;
        uniform float uAccent;
        uniform float uDensity;
        uniform vec2 uPlot;
        uniform float uTwist;
        varying vec4 vTint;
        void main() {
          float id = aDetail.y;
          float angle = aDetail.x + uTime * (.13 + mod(id * 17., .39)) + uTwist * (.08 + id * .22);
          float lane = .2 + id * .86;
          float swell = (.075 + id * .13) * uAccent;
          vec3 world = vec3(
            cos(angle) * uPlot.x * (lane + swell),
            sin(angle) * uPlot.y * (lane + swell) + sin(angle * 2. + id * 35.) * .23,
            cos(angle * 1.5 - id * 52.) * 2.25 - 1.55 + swell * 4.
          );
          vec4 eye = modelViewMatrix * vec4(world, 1.);
          gl_Position = projectionMatrix * eye;
          gl_PointSize = aDetail.z * uDensity * clamp(12. / -eye.z, .65, 1.55) * (1. + uAccent * .7);
          vTint = vec4(aTint, .24 + .3 * pow(.5 + .5 * sin(aDetail.x + uTime * 1.05), 3.) + uAccent * .17);
        }
      `,
      fragmentShader: `
        varying vec4 vTint;
        void main() {
          float d = length(gl_PointCoord - .5);
          gl_FragColor = vec4(vTint.rgb, vTint.a * (1. - smoothstep(.08, .49, d)));
          #include <colorspace_fragment>
        }
      `,
    });
    const stars = new THREE.Points(starGeometry, starMaterial);
    stars.frustumCulled = false;
    scene.add(stars);

    const ribbons = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      transparent: true,
      uniforms: { uTime: { value: 0 }, uAccent: { value: 0 }, uAspect: { value: 1 }, uTwist: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.98, 1.);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uAccent;
        uniform float uAspect;
        uniform float uTwist;
        void main() {
          vec2 p = (vUv - .5) * 2.;
          float bend = .19 + uTwist * .006;
          vec2 q = vec2(p.x + p.y * bend, p.y - p.x * bend);
          float angle = atan(q.y, q.x);
          float d = length(q * vec2(1.03, 1.58 + .12 / uAspect));
          float r = .73 + .057 * sin(angle * 3. + uTime * .24);
          float outer = exp(-abs(d - r) * 105.);
          float inner = exp(-abs(d - r + .105) * 105.);
          float light = pow(.5 + .5 * cos(angle * 2. + uTime * .72), 4.);
          float tint = .33 + .3 * sin(angle + uTime * .16);
          vec3 c = mix(vec3(.53, .23, .76), vec3(.93, .58, .24), tint);
          gl_FragColor = vec4(c, (outer + inner * .56) * (.055 + light * .22 + uAccent * .15));
          #include <colorspace_fragment>
        }
      `,
    }));
    ribbons.frustumCulled = false;
    ribbons.renderOrder = -9;
    scene.add(ribbons);

    const sparks = makeSparks();
    const sparkGeometry = new THREE.BufferGeometry();
    const sparkPositions = new Float32Array(sparks.length * 3);
    const sparkColors = new Float32Array(sparks.length * 3);
    for (let i = 0; i < sparks.length; i++) {
      sparkPositions[i * 3 + 2] = -100;
      const color = palette[i % palette.length];
      sparkColors.set([color.r, color.g, color.b], i * 3);
    }
    const movingSparks = new THREE.Float32BufferAttribute(sparkPositions, 3);
    movingSparks.setUsage(THREE.DynamicDrawUsage);
    sparkGeometry.setAttribute('position', movingSparks);
    sparkGeometry.setAttribute('aTint', new THREE.Float32BufferAttribute(sparkColors, 3));
    const sparkMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uDensity: { value: 1 } },
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aTint;
        uniform float uDensity;
        varying vec3 vTint;
        void main() {
          vec4 eye = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * eye;
          gl_PointSize = uDensity * clamp(49. / -eye.z, 1.8, 7.);
          vTint = aTint;
        }
      `,
      fragmentShader: `
        varying vec3 vTint;
        void main() {
          vec2 p = abs(gl_PointCoord - .5) * 2.;
          float a = 1. - smoothstep(.1, .95, (p.x + p.y) * .85 + min(p.x, p.y) * 1.25);
          gl_FragColor = vec4(vTint, a * .75);
          #include <colorspace_fragment>
        }
      `,
    });
    const sparkCloud = new THREE.Points(sparkGeometry, sparkMaterial);
    sparkCloud.frustumCulled = false;
    scene.add(sparkCloud);
    const worldHeight = 2 * camera.position.z * Math.tan(camera.fov * Math.PI / 360);
    let worldWidth = worldHeight;

    return {
      ready(index) { cards[index].visible = true; },
      resize() {
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        worldWidth = worldHeight * camera.aspect;
        renderer.setPixelRatio(density);
        renderer.setSize(width, height, false);
        ribbons.material.uniforms.uAspect.value = camera.aspect;
        starUniforms.uDensity.value = density;
        starUniforms.uPlot.value.set(worldWidth * .57, worldHeight * .56);
        sparkMaterial.uniforms.uDensity.value = density;
      },
      fire(x, y, energy) { scatter(sparks, x * worldWidth * .45, y * worldHeight * .45, energy); },
      draw(clock, pulse, song, dt) {
        const narrow = width / height < .91;
        const orbit = clock * .29 + twist * .19;
        const phrase = song.playing ? ((song.beat + song.phase) % 16) / 16 : 0;
        const lift = Math.sin(Math.PI * clamp((phrase - .34) / .58, 0, 1)) ** 2;
        camera.position.x = pointer.x * .12;
        camera.position.y = pointer.y * .10;
        camera.position.z = 11 - lift * .35;
        const radiusX = worldWidth * (narrow ? .335 : .356);
        const radiusY = worldHeight * (narrow ? .321 : .235);
        const size = Math.min(worldWidth * (narrow ? .402 : .226), worldHeight * (narrow ? .329 : .373), 3.65);
        cards.forEach((card, i) => {
          if (i === 0) {
            card.position.set(pointer.x * .10, pointer.y * .065 + Math.sin(clock * .8) * .13, 1.05 + .23 * pulse + lift * .29);
            card.rotation.set(-.045 + pointer.y * -.065, pointer.x * .12 + Math.sin(clock * .65) * .11, -.10 + twist * .026);
            card.scale.setScalar(size * (1 + pulse * .035));
            return;
          }
          const angle = (i - 1) / 6 * tau + orbit + .48;
          const depth = Math.sin(angle + .5) * .98 - .72;
          const drift = .2 * Math.cos(clock * .8 + i);
          card.position.set(
            Math.cos(angle) * radiusX * (1 + pulse * .055),
            Math.sin(angle) * radiusY + drift + Math.sin(angle * 2) * lift * .44,
            depth + pulse * .22 + Math.cos(angle + .8) * lift * .78,
          );
          card.rotation.set(Math.cos(angle) * -.19, Math.sin(angle) * .43 + pointer.x * .105, Math.cos(angle + .68) * .19 + twist * .022);
          card.scale.setScalar(size * (narrow ? .52 : .63) * (1 + depth * .045));
        });
        sky.material.uniforms.uAccent.value = pulse;
        for (const uniforms of [ribbons.material.uniforms, starUniforms]) {
          uniforms.uTime.value = clock;
          uniforms.uAccent.value = pulse;
          uniforms.uTwist.value = twist;
        }
        for (let i = 0; i < sparks.length; i++) {
          const spark = sparks[i];
          if (spark.life > 0) {
            spark.life -= dt;
            spark.x += spark.vx * dt;
            spark.y += spark.vy * dt;
            spark.z += spark.vz * dt;
            spark.vy -= 1.4 * dt;
          }
          movingSparks.setXYZ(i, spark.x, spark.y, spark.life > 0 ? spark.z : -110);
        }
        movingSparks.needsUpdate = true;
        renderer.render(scene, camera);
      },
    };
  }

  function makeSparks() {
    return Array.from({ length: 96 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0 }));
  }

  function scatter(sparks, x, y, energy) {
    const count = energy > 1 ? 54 : 17;
    let fired = 0;
    for (const spark of sparks) {
      if (fired === count) break;
      if (spark.life > 0) continue;
      const angle = Math.random() * tau;
      const force = (.5 + Math.random() * 1.65) * energy;
      Object.assign(spark, {
        x, y, z: 1.35, vx: Math.cos(angle) * force, vy: Math.sin(angle) * force, vz: Math.random() * .76 - .39,
        life: .34 + Math.random() * .84,
      });
      fired++;
    }
  }

  function makeStillView() {
    const context = canvas.getContext('2d');
    if (!context) return null;

    return {
      ready() {},
      fire() {},
      resize() {
        canvas.width = Math.round(width * density);
        canvas.height = Math.round(height * density);
        context.setTransform(density, 0, 0, density, 0, 0);
      },
      draw() {
        const wash = context.createRadialGradient(width * .5, height * .5, 0, width * .5, height * .5, Math.max(width, height) * .62);
        wash.addColorStop(0, '#382655');
        wash.addColorStop(1, '#18112b');
        context.fillStyle = wash;
        context.fillRect(0, 0, width, height);
        context.strokeStyle = '#f2c6ef48';
        context.beginPath();
        context.ellipse(width * .5, height * .5, width * .39, height * .31, -.10, 0, tau);
        context.stroke();
        for (let i = 0; i < 85; i++) {
          const x = width * ((i * 137 % 863) / 863);
          const y = height * ((i * 719 % 877) / 877);
          context.fillStyle = tones[i % tones.length] + (i % 4 ? '6a' : 'bc');
          context.fillRect(x, y, i % 3 ? 1 : 2, i % 3 ? 1 : 2);
        }
        const size = Math.min(width * .44, height * .47, 234);
        for (const index of [1, 2, 3, 4, 5, 6, 0]) {
          const print = prints[index];
          if (!print.image.complete || !print.image.naturalWidth) continue;
          const angle = (index - 1) / 6 * tau + .38;
          const x = width * .5 + (index ? Math.cos(angle) * width * .33 : 0);
          const y = height * .5 + (index ? Math.sin(angle) * height * .30 : 0);
          const w = size * (index ? .52 : 1);
          const h = w * 374 / 336;
          context.save();
          context.translate(x, y);
          context.rotate(index ? Math.cos(angle + .66) * .19 : -.10);
          context.drawImage(print.card, -w / 2, -h / 2, w, h);
          context.restore();
        }
      },
    };
  }

  function stableRenderer() {
    const replacement = canvas.cloneNode(false);
    resizeObserver.unobserve(canvas);
    intersection.unobserve(canvas);
    canvas.replaceWith(replacement);
    canvas = replacement;
    canvas.dataset.renderer = 'still';
    view = makeStillView();
    resizeObserver.observe(canvas);
    intersection.observe(canvas);
    measure();
  }

  function measure() {
    if (!view) return;
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    density = Math.min(devicePixelRatio || 1, width < 540 ? 1.32 : 1.55);
    view.resize();
    request();
  }

  function render(now) {
    frame = 0;
    if (!view) return;
    const dt = lastFrame ? Math.min(.05, (now - lastFrame) / 1000) : 0;
    lastFrame = now;
    const song = window.mixtape?.timing?.() ?? { playing: false, time: 0, pulse: 0, beat: -1, phase: 0 };
    const active = !motion.matches && canvas.dataset.renderer === 'three';
    time += dt * (song.playing ? 1.42 : .72);
    if (active && song.playing && song.beat !== lastBeat && song.phase < .55) {
      view.fire(0, -.10, song.beat % 4 ? .68 : 1.28);
      if (song.beat % 4 === 0) twistSpeed += .74;
    }
    lastBeat = song.playing ? song.beat : -1;
    twistSpeed += (-twist * 11 - twistSpeed * 4) * dt;
    twist += twistSpeed * dt;
    accent *= Math.exp(-dt * 3.6);
    const pulse = active ? Math.min(1.6, (song.playing ? song.pulse : 0) + accent) : 0;
    try {
      view.draw(active ? time : 0, pulse, active ? song : { playing: false }, dt);
    } catch (error) {
      if (canvas.dataset.renderer !== 'three') throw error;
      stableRenderer();
    }
    if (active && visible && !document.hidden && canvas.dataset.renderer === 'three') request();
  }

  function request() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(render);
  }

  function burst(x = 0, y = 0, direction = 1) {
    if (motion.matches || canvas.dataset.renderer !== 'three') return;
    accent = 1;
    twistSpeed += clamp(direction, -1, 1) * 12;
    view.fire(x, y, 1.8);
    request();
  }

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = clamp(2 * (event.clientX - rect.left) / width - 1, -1, 1);
    pointer.y = clamp(1 - 2 * (event.clientY - rect.top) / height, -1, 1);
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (motion.matches || event.button !== 0) return;
    updatePointer(event);
    pointer.downX = event.clientX;
    pointer.downY = event.clientY;
    pointer.id = event.pointerId;
  });
  canvas.addEventListener('pointermove', updatePointer);
  canvas.addEventListener('pointerleave', () => {
    pointer.x = 0;
    pointer.y = 0;
    pointer.id = null;
  });
  canvas.addEventListener('pointercancel', () => { pointer.id = null; });
  canvas.addEventListener('pointerup', (event) => {
    if (pointer.id !== event.pointerId) return;
    pointer.id = null;
    const travelX = event.clientX - pointer.downX;
    const travelY = event.clientY - pointer.downY;
    if (Math.abs(travelY) > 24 && Math.abs(travelY) > Math.abs(travelX)) return;
    updatePointer(event);
    burst(pointer.x, pointer.y, Math.abs(travelX) > 13 ? Math.sign(travelX) : 1);
  });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    stableRenderer();
  });

  const resizeObserver = new ResizeObserver(measure);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    lastFrame = 0;
    if (visible) request();
    else {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  });
  resizeObserver.observe(canvas);
  intersection.observe(canvas);
  document.addEventListener('visibilitychange', () => {
    lastFrame = 0;
    if (!document.hidden && visible) request();
  });
  motion.addEventListener('change', request);
  function localTextures() {
    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'assets/performance-photos.js';
      script.onload = () => {
        resolve(window.performancePhotoSources ?? null);
        delete window.performancePhotoSources;
      };
      script.onerror = () => resolve(null);
      document.head.append(script);
    });
  }

  async function mount() {
    const filePage = location.protocol === 'file:';
    // Chromium blocks texture uploads from file-origin images. The local data forms keep WebGL offline.
    const embedded = filePage && THREE && !motion.matches ? await localTextures() : null;
    for (let i = 0; i < prints.length; i++) prints[i].image.src = embedded?.[files[i]] ?? prints[i].source;
    try {
      const canAnimate = THREE && !motion.matches && (!filePage || embedded);
      const context = canAnimate && canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' });
      if (context) {
        view = makeThreeView(context);
        canvas.dataset.renderer = 'three';
      } else {
        view = makeStillView();
        canvas.dataset.renderer = 'still';
      }
      measure();
    } catch {
      stableRenderer();
    }
  }

  window.photoPerformance = { burst, render: request };
  mount();
})();

