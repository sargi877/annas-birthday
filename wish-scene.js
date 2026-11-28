
(() => {
  'use strict';

  const THREE = window.THREE;
  const canvas = document.querySelector('#wish-stage');
  const section = canvas?.closest('#finale');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!canvas || !section) return;

  const pi = Math.PI;
  const tau = pi * 2;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const ease = (value) => 1 - (1 - clamp(value, 0, 1)) ** 3;
  const colors = ['#ffd98f', '#fc719e', '#c2a4ff', '#98efd9'];
  const photoIds = ['assets/photo_13_2026-11-24_20-56-25.jpg', 'assets/photo_1_2026-11-24_20-56-25.jpg', 'assets/photo_25_2026-11-24_20-56-25.jpg', 'assets/photo_3_2026-11-24_20-56-25.jpg', 'assets/photo_9_2026-11-24_20-56-25.jpg'];
  const pointer = { x: 0, y: 0 };
  let enabled = false;
  let frame = 0;
  let visible = false;
  let last = 0;
  let clock = 0;
  let snuffed = -1;
  let burst = -1;
  let view;
  window.wishScene = {
    extinguish() {
      if (!enabled || snuffed >= 0) return;
      snuffed = clock;
      schedule();
    },
    blow(origin) {
      if (!enabled || burst >= 0) return;
      window.wishScene.extinguish();
      burst = clock;
      view.launch(origin);
      schedule();
    },
    reset() {
      snuffed = burst = -1;
      view?.reset();
      schedule();
    },
  };
  if (!THREE) return;

  function schedule() {
    if (enabled && visible && !frame && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = 0;
    const dt = last ? Math.min(.045, (now - last) * .001) : 0;
    clock += dt;
    last = now;
    const fade = snuffed < 0 ? 1 : Math.max(0, 1 - (clock - snuffed) / .16) ** 2;
    const smoke = snuffed < 0 ? -1 : clock - snuffed;
    const drop = burst < 0 ? -1 : clock - burst;
    const song = window.mixtape?.timing?.();
    view.draw(clock, fade, smoke, drop, song?.playing ? song.pulse : 0, dt);
    schedule();
  }

  function lathe(profile, count = 48) {
    const points = [];
    const uv = [];
    const index = [];
    const spread = profile.at(-1)[1] - profile[0][1];
    for (let row = 0; row < profile.length; row++) {
      const [radius, y] = profile[row];
      for (let side = 0; side <= count; side++) {
        const angle = side * tau / count;
        points.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        uv.push(side / count, (y - profile[0][1]) / spread);
        if (row < profile.length - 1 && side < count) {
          const i = row * (count + 1) + side;
          index.push(i, i + count + 1, i + 1, i + 1, i + count + 1, i + count + 2);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  }

  function finishMaterial(base, warm, mode = 0) {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uBase: { value: new THREE.Color(base) },
        uWarm: { value: new THREE.Color(warm) },
        uMode: { value: mode },
        uLit: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec2 vUV;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vUV = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: `
        uniform vec3 uBase;
        uniform vec3 uWarm;
        uniform float uMode;
        uniform float uLit;
        varying vec3 vNormal;
        varying vec2 vUV;
        void main() {
          vec3 n = normalize(vNormal);
          float key = max(dot(n, normalize(vec3(-.65, .75, .8))), 0.);
          float rim = pow(1. - abs(n.z), 2.8);
          float grit = fract(sin(dot(floor(vUV * vec2(690., 335.)), vec2(127.1, 311.7))) * 43758.5453);
          float mixColor = .25 + .28 * key;
          if (uMode > 1.5) {
            float wrap = sin((vUV.y * 5.8 - vUV.x * 1.9) * 6.283185);
            mixColor = smoothstep(-.38, .02, wrap);
          } else if (uMode > .5) {
            float drip = .61 + .092 * sin(vUV.x * 43.982) + .062 * sin(vUV.x * 81.681);
            mixColor = smoothstep(drip - .015, drip + .028, vUV.y);
          }
          vec3 color = mix(uBase, uWarm, mixColor);
          color *= .735 + .40 * key + .05 * grit;
          color += rim * vec3(.047, .016, .065);
          color += uLit * key * vec3(.12, .028, .014);
          gl_FragColor = vec4(color, 1.);
          #include <colorspace_fragment>
        }
      `,
    });
  }

  function stageMaterial() {
    return new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { uClock: { value: 0 }, uDrop: { value: 0 }, uWarm: { value: .4 }, uAspect: { value: 1 } },
      vertexShader: `
        varying vec2 vUV;
        void main() {
          vUV = uv;
          gl_Position = vec4(position.xy, .99, 1.);
        }
      `,
      fragmentShader: `
        varying vec2 vUV;
        uniform float uClock;
        uniform float uDrop;
        uniform float uWarm;
        uniform float uAspect;
        void main() {
          vec2 p = (vUV - .5) * 2.;
          float dx = p.x * (uAspect > 1. ? 1.06 : .75);
          float vel = .17 * sin(uClock * .44);
          float halo = pow(max(0., 1. - length(vec2(dx, (p.y + .05) * .96))), 1.5);
          float spotlight = pow(max(0., 1. - length(vec2(dx * 2.4, (p.y + .35) * 2.6))), 2.);
          float purple = pow(max(0., 1. - length((p - vec2(.36, .34)) * vec2(.73, .88))), 3.);
          float curtain = .5 + .5 * sin(p.x * 33. + 1.5 * cos(p.y * 1.4 + p.x * 5.));
          float beamLeft = exp(-pow((dx + .65 + p.y * .53 + vel) * 4.7, 2.));
          float beamRight = exp(-pow((dx - .62 - p.y * .64 - vel) * 5.2, 2.));
          vec3 c = vec3(.023, .006, .031);
          c += halo * vec3(.075, .014, .084);
          c += purple * vec3(.049, .021, .10);
          c += curtain * halo * vec3(.017, .004, .025);
          c += spotlight * (uWarm * vec3(.105, .032, .018) + uDrop * vec3(.12, .03, .08));
          c += (beamLeft * vec3(.097, .02, .11) + beamRight * vec3(.13, .032, .043)) * uDrop;
          vec2 grid = floor(gl_FragCoord.xy);
          c += (fract(sin(dot(grid, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .013;
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }
      `,
    });
  }

  function flameMaterial() {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uClock: { value: 0 }, uFade: { value: 1 } },
      vertexShader: `
        uniform float uClock;
        uniform float uFade;
        varying vec3 vNormal;
        varying vec2 vUV;
        void main() {
          vUV = uv;
          vNormal = normalize(normalMatrix * normal);
          vec3 p = position;
          p.x += (sin(uClock * 11. + p.y * 6.) * .036 + sin(uClock * 4.3) * .07) * pow(uv.y, 1.5);
          p.z += cos(uClock * 6. + uv.y * 7.) * .12 * uv.y;
          p.y *= (.96 + .08 * sin(uClock * 8.) + .065 * sin(uClock * 15.)) * uFade;
          p.xz *= .54 + uFade * .46;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec2 vUV;
        void main() {
          float center = pow(abs(normalize(vNormal).z), .59);
          vec3 edge = mix(vec3(1., .23, .019), vec3(.91, .049, .009), smoothstep(.42, 1., vUV.y));
          vec3 core = mix(vec3(1., .96, .48), vec3(1., .47, .046), smoothstep(.36, .92, vUV.y));
          vec3 c = mix(edge, core, center);
          c = mix(vec3(.21, .25, .91), c, smoothstep(0., .16, vUV.y));
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }
      `,
    });
  }

  function hazeMaterial(smoke) {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      ...(smoke ? {} : { blending: THREE.AdditiveBlending }),
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
      vertexShader: `
        varying vec2 vUV;
        void main() {
          vUV = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: smoke ? `
        varying vec2 vUV;
        uniform float uTime;
        uniform float uAlpha;
        void main() {
          float x = vUV.x - .5 - sin(vUV.y * 11. - uTime * 4.) * (.10 + vUV.y * .15);
          float root = smoothstep(.03, .25, vUV.y);
          float tip = 1. - smoothstep(.64, 1., vUV.y);
          float lane = exp(-abs(x) * (11. + 12. * (1. - vUV.y)));
          float thread = (.58 + .42 * sin(31. * vUV.y - uTime * 7.));
          gl_FragColor = vec4(.65, .44, .61, lane * thread * root * tip * uAlpha);
          #include <colorspace_fragment>
        }
      ` : `
        varying vec2 vUV;
        uniform float uTime;
        uniform float uAlpha;
        void main() {
          vec2 p = (vUV - .5) * vec2(2.1, 2.);
          float r = length(p);
          float glow = exp(-r * 7.4) * (1. - smoothstep(.66, 1., r));
          gl_FragColor = vec4(1., .36, .082, glow * uAlpha);
          #include <colorspace_fragment>
        }
      `,
    });
  }

  function makePhoto(index) {
    const source = document.createElement('canvas');
    source.width = 288;
    source.height = 321;
    const texture = new THREE.CanvasTexture(source);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(1, 321 / 288), material);
    photo.userData.ready = false;
    photo.visible = false;
    const image = new Image();
    image.onload = () => {
      const paint = source.getContext('2d');
      paint.fillStyle = ['#fff0d7', '#ffcfdf', '#d7c3ff', '#d9f4e6'][index % 4];
      paint.fillRect(0, 0, 288, 321);
      const scale = Math.max(264 / image.width, 260 / image.height);
      paint.save();
      paint.beginPath();
      paint.rect(12, 12, 264, 260);
      paint.clip();
      paint.drawImage(image, 12 + (264 - image.width * scale) * .5, 12 + (260 - image.height * scale) * .44, image.width * scale, image.height * scale);
      paint.restore();
      texture.needsUpdate = true;
      photo.userData.ready = true;
    };
    return { photo, image };
  }

  function photoSources() {
    if (location.protocol !== 'file:') return Promise.resolve(null);
    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'assets/performance-photos.js';
      script.onload = () => {
        resolve(window.performancePhotoSources ?? null);
        delete window.performancePhotoSources;
        script.remove();
      };
      script.onerror = () => { resolve(null); script.remove(); };
      document.head.append(script);
    });
  }

  function sparkField(scene) {
    const count = 205;
    const base = Array.from({ length: count }, (_, i) => {
      const angle = i * 2.399963;
      const speed = .43 + (i * 29 % 93) / 100;
      return {
        x: Math.cos(angle) * speed, y: Math.sin(angle) * speed,
        z: ((i * 59 % 91) / 90 - .46) * 2.35,
        scale: 1 + (i * 19 % 31) / 12,
      };
    });
    const geo = new THREE.BufferGeometry();
    const positions = new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3);
    const alpha = new THREE.Float32BufferAttribute(new Float32Array(count), 1);
    const size = new THREE.Float32BufferAttribute(base.map((p) => p.scale), 1);
    const palette = colors.map((color) => new THREE.Color(color));
    const rgb = [];
    for (let i = 0; i < count; i++) {
      const color = palette[i % 4];
      rgb.push(color.r, color.g, color.b);
    }
    for (const attr of [positions, alpha]) attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', positions);
    geo.setAttribute('aFade', alpha);
    geo.setAttribute('aScale', size);
    geo.setAttribute('aTint', new THREE.Float32BufferAttribute(rgb, 3));
    const uniforms = { uPixelRatio: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: `
        attribute vec3 aTint;
        attribute float aFade;
        attribute float aScale;
        uniform float uPixelRatio;
        varying vec4 vTint;
        void main() {
          vec4 eye = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * eye;
          gl_PointSize = aScale * uPixelRatio * clamp(14. / -eye.z, .7, 1.7);
          vTint = vec4(aTint, aFade);
        }
      `,
      fragmentShader: `
        varying vec4 vTint;
        void main() {
          vec2 p = abs(gl_PointCoord - .5) * 2.;
          float d = max(p.x, p.y) + min(p.x, p.y) * 2.05;
          gl_FragColor = vec4(vTint.rgb, vTint.a * (1. - smoothstep(.18, 1.02, d)));
          #include <colorspace_fragment>
        }
      `,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);
    return {
      resize(dpr) { uniforms.uPixelRatio.value = dpr; },
      draw(time, drop, origin, width, height) {
        const t = Math.max(0, drop);
        const spread = ease(t / 1.05);
        for (let i = 0; i < count; i++) {
          const p = base[i];
          if (i < 28) {
            const angle = time * (.46 + i * .01) + i * 1.72;
            positions.setXYZ(i, Math.cos(angle) * (.19 + i * .023), pitch(time, i) * .8, Math.sin(angle) * .96);
            alpha.setX(i, drop < 0 ? .11 + i * .004 : 0);
            continue;
          }
          const lag = .06 + (i % 19) * .010;
          const age = clamp((t - lag) / 2.8, 0, 1);
          const arc = age * angleBias(i);
          const x = Math.cos(arc) * p.x - Math.sin(arc) * p.y;
          const y = Math.sin(arc) * p.x + Math.cos(arc) * p.y;
          positions.setXYZ(i, origin.x + x * width * .44 * spread, origin.y + y * height * .46 * spread - age ** 2 * height * .29, p.z * spread);
          const glow = drop > lag ? (1 - age) ** 1.23 * (.50 + .42 * Math.cos(age * 16 + i) ** 2) : 0;
          alpha.setX(i, glow);
        }
        positions.needsUpdate = alpha.needsUpdate = true;
      },
    };
  }

  const pitch = (time, index) => Math.sin(time * .22 + index * .11) * .65 - .22;
  const angleBias = (index) => (index % 2 ? 1 : -1) * (.42 + index % 7 * .12);

  function ribbons(scene) {
    return Array.from({ length: 9 }, (_, i) => {
      const detail = 31;
      const positions = new THREE.Float32BufferAttribute(new Float32Array(detail * 6), 3);
      positions.setUsage(THREE.DynamicDrawUsage);
      const index = [];
      for (let j = 0; j < detail - 1; j++) index.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', positions);
      geo.setIndex(index);
      const mat = new THREE.MeshBasicMaterial({ color: colors[i % 4], transparent: true, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      scene.add(mesh);
      return (t, origin, w, h) => {
        mesh.visible = t > .04 && t < 3.8;
        if (!mesh.visible) return;
        const extension = ease((t - .04) / (1.15 + i * .047));
        const fall = clamp((t - 1.14) / 2.66, 0, 1);
        const fade = (1 - fall) ** .7;
        const angle = i * tau / 9 - .6;
        mat.opacity = (.34 + .25 * Math.sin(i * 2.13) ** 2) * fade;
        for (let j = 0; j < detail; j++) {
          const u = j / (detail - 1);
          const sweep = angle + u * (1.78 + i % 3 * .33) + .8 * t;
          const radius = u * extension * (.62 + .08 * (i % 4));
          const x = origin.x + Math.cos(sweep) * w * .56 * radius;
          const y = origin.y + Math.sin(sweep) * h * .63 * radius - fall ** 2 * h * .26;
          const z = Math.sin(u * 5.9 + i + t * 2.3) * .63;
          const width = (.015 + Math.sin(pi * u) * .075) * fade;
          positions.setXYZ(j * 2, x + Math.cos(sweep) * width, y + Math.sin(sweep) * width, z + width * .45);
          positions.setXYZ(j * 2 + 1, x - Math.cos(sweep) * width, y - Math.sin(sweep) * width, z - width * .45);
        }
        positions.needsUpdate = true;
      };
    });
  }

  function makeView(context) {
    const renderer = new THREE.WebGLRenderer({ canvas, context });
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, .1, 60);
    const targetY = .23;
    const backdropMaterial = stageMaterial();
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backdropMaterial);
    backdrop.frustumCulled = false;
    backdrop.renderOrder = -12;
    scene.add(backdrop);
    const sculpture = new THREE.Group();
    scene.add(sculpture);
    const marks = [];
    function ceramic(profile, base, light, mode = 0) {
      const material = finishMaterial(base, light, mode);
      const mesh = new THREE.Mesh(lathe(profile), material);
      sculpture.add(mesh);
      marks.push(material);
      return mesh;
    }

    ceramic([[.01, -2.68], [1.35, -2.68], [1.51, -2.63], [1.64, -2.57], [1.57, -2.51], [1.28, -2.47], [.01, -2.47]], '#481c48', '#f3a3b1');
    ceramic([[.01, -2.54], [1.23, -2.54], [1.33, -2.48], [1.34, -2.33], [1.32, -1.95], [1.27, -1.83], [1.21, -1.78], [.01, -1.76]], '#77335e', '#f395ae', 1);
    ceramic([[.01, -1.83], [.91, -1.83], [1.03, -1.77], [1.04, -1.51], [1.01, -1.40], [.97, -1.35], [.76, -1.33], [.01, -1.32]], '#a0527b', '#ffd3c4', 1);
    ceramic([[.135, -1.34], [.18, -1.23], [.175, -.39], [.151, -.27], [.071, -.22], [.012, -.24]], '#d54985', '#ffe19d', 2);
    ceramic([[.034, -.26], [.036, -.19], [.024, -.06], [.01, .024]], '#351a32', '#da5e84');
    const candyGeometry = lathe([[.015, -.071], [.106, -.054], [.123, .008], [.076, .080], [.013, .116]], 14);
    const candyMaterials = ['#ffe6bc', '#a72263', '#e78aa6'].map((stone) => finishMaterial(stone, '#ffd0b8'));
    for (let i = 0; i < 15; i++) {
      const angle = i * tau / 15 + .21;
      const berry = new THREE.Mesh(candyGeometry, candyMaterials[i % 3]);
      berry.position.set(Math.cos(angle) * .91, -1.34, Math.sin(angle) * .91);
      berry.rotation.z = .12 * Math.cos(angle);
      sculpture.add(berry);
    }

    const flame = new THREE.Mesh(lathe([[.027, 0], [.10, .035], [.215, .14], [.237, .26], [.207, .39], [.137, .52], [.067, .66], [.017, .81]], 36), flameMaterial());
    flame.position.set(-.007, -.04, 0);
    sculpture.add(flame);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.4), hazeMaterial(false));
    glow.position.set(.015, .31, .18);
    sculpture.add(glow);
    const smoke = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 2.8), hazeMaterial(true));
    smoke.position.set(.04, 1.24, .24);
    scene.add(smoke);

    const sparks = sparkField(scene);
    const layers = ribbons(scene);
    const photos = photoIds.map((_, index) => makePhoto(index));
    photos.forEach(({ photo }) => scene.add(photo));
    photoSources().then((embedded) => {
      if (location.protocol === 'file:' && !embedded) return;
      for (let i = 0; i < photos.length; i++) {
        const id = photoIds[i];
        photos[i].image.src = embedded?.[id] || id;
      }
    });

    let width = 1;
    let height = 1;
    let spanX = 10;
    let spanY = 8;
    const origin = { x: 0, y: .13 };
    let slideX = 0;
    let slideY = 0;
    return {
      reset() { origin.x = 0; origin.y = .13; },
      launch(hint) {
        if (!hint || !Number.isFinite(hint.x) || !Number.isFinite(hint.y)) return;
        const x = hint.x > 1 ? hint.x / width : hint.x;
        const y = hint.y > 1 ? hint.y / height : hint.y;
        if (x < 0 || x > 1 || y < 0 || y > 1) return;
        origin.x = (x - .5) * spanX;
        origin.y = targetY + (.5 - y) * spanY;
      },
      resize() {
        width = Math.max(1, canvas.clientWidth);
        height = Math.max(1, canvas.clientHeight);
        const ratio = Math.min(devicePixelRatio || 1, width < 550 ? 1.28 : 1.53);
        camera.aspect = width / height;
        camera.position.z = camera.aspect < .82 ? 12.9 : 11.65;
        camera.position.y = targetY;
        camera.updateProjectionMatrix();
        spanY = 2 * camera.position.z * Math.tan(camera.fov * pi / 360);
        spanX = spanY * camera.aspect;
        renderer.setPixelRatio(ratio);
        renderer.setSize(width, height, false);
        backdropMaterial.uniforms.uAspect.value = camera.aspect;
        sparks.resize(ratio);
      },
      draw(time, fade, smokeAge, drop, pulse, dt) {
        const celebrate = drop < 0 ? 0 : ease(drop / .74);
        const vibrance = celebrate * (.75 + .24 * Math.exp(-drop * .6) + .055 * (pulse || 0));
        slideX += (pointer.x * .24 - slideX) * Math.min(1, dt * 6);
        slideY += (pointer.y * .13 - slideY) * Math.min(1, dt * 6);
        camera.position.x = slideX;
        camera.position.y = targetY + slideY;
        sculpture.rotation.y = slideX * .33 + .083 * Math.sin(time * .59);
        sculpture.rotation.x = -.057 + slideY * .13;
        const settle = drop > 0 ? Math.sin(drop * 8) * Math.exp(-drop * 4.9) : 0;
        sculpture.position.y = settle * .13;
        backdropMaterial.uniforms.uClock.value = time;
        backdropMaterial.uniforms.uDrop.value = vibrance;
        backdropMaterial.uniforms.uWarm.value = fade;
        for (const surface of marks) surface.uniforms.uLit.value = fade * (.92 + .08 * Math.sin(time * 14.2)) + celebrate * .64;
        flame.visible = fade > .013;
        flame.material.uniforms.uClock.value = time;
        flame.material.uniforms.uFade.value = fade;
        glow.visible = fade > .013;
        glow.material.uniforms.uTime.value = time;
        glow.material.uniforms.uAlpha.value = fade * (.85 + .12 * Math.sin(time * 11.6));
        smoke.visible = smokeAge > 0 && smokeAge < 2.6;
        smoke.material.uniforms.uTime.value = smokeAge;
        smoke.material.uniforms.uAlpha.value = clamp(smokeAge * 12, 0, 1) * (1 - clamp(smokeAge / 2.6, 0, 1)) * .76;
        smoke.position.y = 1.21 + Math.max(0, smokeAge) * .30;
        smoke.rotation.z = .14 * Math.sin(smokeAge * 3.2);
        sparks.draw(time, drop, origin, spanX, spanY);
        for (const layer of layers) layer(drop, origin, spanX, spanY);
        const size = Math.min(spanX * (camera.aspect < .8 ? .269 : .142), spanY * .218, 2.17);
        for (let i = 0; i < photos.length; i++) {
          const { photo } = photos[i];
          const pass = drop - .31 - i * .097;
          photo.visible = photo.userData.ready && pass > 0;
          if (!photo.visible) continue;
          const open = ease(pass / .96);
          const arc = i * tau / photos.length + .41 + Math.min(pass, 3.6) * .23;
          const radiusX = spanX * (camera.aspect < .8 ? .322 : .354);
          const radiusY = spanY * (camera.aspect < .8 ? .324 : .277);
          photo.position.set(
            origin.x * (1 - open) + Math.cos(arc) * radiusX * open,
            origin.y * (1 - open) + Math.sin(arc) * radiusY * open,
            -1.65 + Math.cos(arc * 1.35) * .69 + (1 - open) * 2.8,
          );
          const ring = Math.sin(pass * 2.8) * Math.exp(-pass * 1.6);
          photo.rotation.set(Math.sin(arc) * .23, Math.cos(arc) * .42, Math.cos(arc - .48) * .22 + ring * .51);
          photo.scale.setScalar(size * (open * .84 + .25 + ring * .18));
          photo.material.opacity = Math.min(.93, pass * 4);
        }
        renderer.render(scene, camera);
      },
    };
  }

  const observer = new ResizeObserver(() => {
    if (!enabled) return;
    view.resize();
    schedule();
  });
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = 0;
    if (visible) schedule();
    else {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  });
  function modeChange() {
    if (reduced.matches) {
      enabled = false;
      delete canvas.dataset.wishRenderer;
      delete section.dataset.wishRenderer;
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    try {
      if (!view) {
        const context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
        if (!context) return;
        view = makeView(context);
      }
      view.resize();
      enabled = true;
      canvas.dataset.wishRenderer = section.dataset.wishRenderer = 'webgl';
      schedule();
    } catch {
      enabled = false;
      delete canvas.dataset.wishRenderer;
      delete section.dataset.wishRenderer;
    }
  }

  section.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || !enabled) return;
    const bounds = canvas.getBoundingClientRect();
    pointer.x = clamp(2 * (event.clientX - bounds.left) / bounds.width - 1, -1, 1);
    pointer.y = clamp(1 - 2 * (event.clientY - bounds.top) / bounds.height, -1, 1);
  });
  section.addEventListener('pointerleave', () => { pointer.x = pointer.y = 0; });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    enabled = false;
    delete canvas.dataset.wishRenderer;
    delete section.dataset.wishRenderer;
    cancelAnimationFrame(frame);
    frame = 0;
  });
  canvas.addEventListener('webglcontextrestored', modeChange);
  document.addEventListener('visibilitychange', () => { last = 0; schedule(); });
  reduced.addEventListener('change', modeChange);
  observer.observe(canvas);
  intersection.observe(canvas);
  modeChange();
})();

