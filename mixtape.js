(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const play = $('#play-track');
  const navSound = $('.sound');
  const scrub = $('#track-progress');
  const label = $('#track-time');
  const status = $('.mix-status');
  const audio = $('#local-track');
  const trackName = $('.track-name');
  const trackButtons = [...document.querySelectorAll('.tracklist button')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // Audio files live in assets/music/ (downloaded with yt-dlp as m4a).
  const tracks = [
    { title: 'Apple Cider', path: 'assets/music/apple-cider.m4a', bpm: 98 },
    { title: 'The Perfect Pair', path: 'assets/music/the-perfect-pair.m4a', bpm: 86 },
    { title: 'Glue Song', path: 'assets/music/glue-song.m4a', bpm: 72 },
  ];
  const count = 20;
  const bars = Array.from({ length: count }, () => $('.beat-meter').appendChild(document.createElement('i')));
  let current = 0;
  let loaded = -1;
  let active = false;
  let analyser;
  let spectrum;
  let audioContext;
  let energy = 0;
  let transient = 0;
  let pulseMeasure = 0;
  let frame = 0;
  let lastSeek = 0;
  let wantsAudio = false;
  let version = 0;
  let notice = '';
  const missing = () => `Немає файлу «${tracks[current].title}». Поклади файл у папку assets/music/.`;

  const beatLength = () => 60 / tracks[current].bpm;
  const displayTime = (time) => Math.floor(time / 60) + ':' + String(Math.floor(time % 60)).padStart(2, '0');
  const duration = () => Number.isFinite(audio.duration) ? audio.duration : 0;
  const position = () => Math.max(0, Math.min(duration(), audio.currentTime || 0));

  function sampleAudio(time) {
    if (!analyser || !active) return 0;
    const now = performance.now();
    if (now - pulseMeasure < 13) return transient;
    pulseMeasure = now;
    analyser.getByteFrequencyData(spectrum);
    let bass = 0;
    for (let i = 2; i < 11; i++) bass += spectrum[i] / (255 * 9);
    transient = Math.max(transient * .86, Math.min(1, Math.max(0, bass - energy) * 7));
    energy += (bass - energy) * (time < .15 ? .28 : .09);
    return transient;
  }

  function timing() {
    const time = position();
    const beat = Math.floor(time / beatLength());
    const phase = time / beatLength() - beat;
    const playing = active && !audio.paused;
    const grid = playing ? Math.exp(-phase * 7.4) : 0;
    const pulse = Math.max(.35 * grid, sampleAudio(time));
    return { playing, time, beat, phase, pulse };
  }

  function showProgress() {
    const { time, pulse, playing } = timing();
    const total = duration();
    if (performance.now() - lastSeek > 420) scrub.value = String(time);
    scrub.max = String(total || 1);
    const clock = displayTime(time) + ' / ' + displayTime(total);
    if (label.textContent !== clock) label.textContent = clock;
    scrub.setAttribute('aria-valuetext', displayTime(Number(scrub.value)));
    document.documentElement.style.setProperty('--mix-pulse', reduced.matches ? '0' : pulse.toFixed(3));
    for (let i = 0; i < count; i++) {
      const spectrumLevel = spectrum?.[Math.round(2 + 1.4 ** (i * .57))] / 255 || 0;
      const envelope = .25 + .75 * Math.sin((i + 2) * .21) ** 2;
      const level = playing && !reduced.matches ? Math.max(spectrumLevel * .88, pulse * envelope * .71) : 0;
      bars[i].style.setProperty('--level', (.12 + level * .88).toFixed(3));
    }
  }

  function paint() {
    frame = 0;
    showProgress();
    if (active) frame = requestAnimationFrame(paint);
  }

  function selectState(playing, message = '') {
    active = playing;
    play.setAttribute('aria-pressed', String(playing));
    navSound.setAttribute('aria-pressed', String(playing));
    play.querySelector('use').setAttribute('href', playing ? '#i-pause' : '#i-play');
    navSound.querySelector('use').setAttribute('href', playing ? '#i-sound' : '#i-mute');
    play.querySelector('span').textContent = playing ? 'Пауза' : 'Увімкнути';
    document.documentElement.classList.toggle('music-on', playing);
    status.textContent = message;
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function showTrack() {
    trackName.textContent = tracks[current].title;
    trackButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === current)));
  }

  function armAnalyser() {
    if (location.protocol === 'file:') return;
    try {
      if (!audioContext) {
        audioContext = new AudioContext();
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 1024;
        spectrum = new Uint8Array(analyser.frequencyBinCount);
        audioContext.createMediaElementSource(audio).connect(analyser).connect(audioContext.destination);
      }
      if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    } catch {
      analyser = undefined;
    }
  }

  function load(index) {
    loaded = index;
    audio.src = tracks[index].path;
    audio.load();
    scrub.disabled = true;
  }

  async function start() {
    wantsAudio = true;
    if (!audio.paused) return;
    const mine = ++version;
    armAnalyser();
    if (loaded !== current) load(current);
    try {
      await audio.play();
    } catch (error) {
      if (mine === version && error.name !== 'AbortError') {
        notice = missing();
        selectState(false, notice);
      }
    }
  }

  function pause() {
    wantsAudio = false;
    audio.pause();
  }

  function toggle() {
    if (!audio.paused) pause();
    else start();
  }

  function choose(index, autoplay) {
    current = (index + tracks.length) % tracks.length;
    notice = '';
    showTrack();
    load(current);
    scrub.value = '0';
    showProgress();
    if (autoplay) start();
  }

  audio.addEventListener('loadedmetadata', () => { scrub.disabled = false; showProgress(); });
  audio.addEventListener('playing', () => { notice = ''; selectState(true, `Грає «${tracks[current].title}».`); });
  audio.addEventListener('waiting', () => selectState(false, 'Завантаження…'));
  audio.addEventListener('pause', () => selectState(false, notice));
  audio.addEventListener('ended', () => choose(current + 1, true));
  audio.addEventListener('error', () => {
    if (!audio.getAttribute('src')) return;
    notice = missing();
    selectState(false, notice);
  });
  audio.addEventListener('seeked', showProgress);

  audio.volume = .85;
  play.addEventListener('click', toggle);
  navSound.addEventListener('click', toggle);
  trackButtons.forEach((button, i) => button.addEventListener('click', () => choose(i, true)));
  scrub.addEventListener('input', () => {
    lastSeek = performance.now();
    label.textContent = displayTime(Number(scrub.value)) + ' / ' + displayTime(duration());
  });
  scrub.addEventListener('change', () => {
    lastSeek = 0;
    audio.currentTime = Math.min(Number(scrub.value), Math.max(0, duration() - .08));
  });
  showTrack();

  window.mixtape = {
    start,
    pause,
    timing,
    pulse: () => timing().pulse,
    nextBeat(minimum) {
      if (!active) return minimum;
      const time = position();
      return Math.ceil((time + minimum) / beatLength()) * beatLength() - time;
    },
  };
})();
