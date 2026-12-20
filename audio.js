// Live noise-cancelling simulation with the Web Audio API: every sound is synthesised.
export function createLab({ canvas, play, scene, mode, readout }) {
  const g = canvas.getContext('2d');
  let ctx, nodes, raf = 0, playing = false, place = 'cabin', listen = 'off';

  // [low rumble, mid wash, hiss] levels per place
  const PLACES = { cabin: [.95, .22, .09], train: [.75, .4, .07], cafe: [.22, .72, .16] };
  // how much of each band reaches the ear, plus the music level
  const MODES = { off: [1, 1, 1, .5], anc: [.04, .1, .35, .9], pass: [.55, 1.15, 1.2, .35] };

  function noise(kind) {
    const b = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + .02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w * .5;
    }
    const s = ctx.createBufferSource();
    s.buffer = b; s.loop = true; s.start();
    return s;
  }
  const filter = type => Object.assign(ctx.createBiquadFilter(), { type }), gain = v => { const n = ctx.createGain(); n.gain.value = v; return n; };

  function band(kind, type, freq, q, room, out) {
    const f = filter(type); f.frequency.value = freq; f.Q.value = q;
    const level = gain(0), ear = gain(1);
    noise(kind).connect(f).connect(level);
    level.connect(room);
    level.connect(ear).connect(out);
    return { level, ear };
  }

  function build() {
    ctx = new AudioContext();
    const master = gain(0), ear = ctx.createAnalyser(), room = ctx.createAnalyser(), mute = gain(0);
    ear.fftSize = room.fftSize = 2048;
    ear.smoothingTimeConstant = room.smoothingTimeConstant = .85;
    ear.connect(master).connect(ctx.destination);
    room.connect(mute).connect(ctx.destination); // silent path so the room keeps being analysed

    const bands = [
      band('brown', 'lowpass', 220, .7, room, ear),
      band('white', 'bandpass', 700, .5, room, ear),
      band('white', 'highpass', 3200, .7, room, ear),
    ];
    // rhythm for the train, chatter for the café
    const lfo = ctx.createOscillator(), depth = gain(0);
    lfo.frequency.value = 2.3; lfo.connect(depth).connect(bands[1].level.gain); lfo.start();

    // a soft evolving chord stands in for your music
    const music = gain(0), tone = filter('lowpass'); tone.frequency.value = 1400;
    music.connect(tone).connect(ear);
    const notes = [220, 277.18, 329.63, 415.3];
    notes.forEach((hz, i) => {
      const o = ctx.createOscillator(), v = gain(.012), swell = ctx.createOscillator(), amount = gain(.011);
      o.type = 'triangle'; o.frequency.value = hz;
      swell.frequency.value = .08 + i * .031; swell.connect(amount).connect(v.gain);
      o.connect(v).connect(music); o.start(); swell.start();
    });
    nodes = { master, ear, room, bands, depth, lfo, music };
  }

  function apply() {
    if (!ctx) return;
    const t = ctx.currentTime, set = (p, v, s = .25) => p.setTargetAtTime(v, t, s);
    const levels = PLACES[place], m = MODES[listen];
    nodes.bands.forEach((b, i) => { set(b.level.gain, levels[i] * .34); set(b.ear.gain, m[i]); });
    set(nodes.depth.gain, place === 'train' ? .09 : place === 'cafe' ? .05 : 0);
    nodes.lfo.frequency.value = place === 'cafe' ? 3.7 : 2.3;
    set(nodes.music.gain, m[3]);
    set(nodes.master.gain, playing ? .55 : 0, .08);
  }

  function power(analyser, data) {
    analyser.getFloatFrequencyData(data);
    let sum = 0;
    for (let i = 1; i < 400; i++) sum += 10 ** (data[i] / 10);
    return 10 * Math.log10(sum || 1e-12);
  }

  let quieter = 0;
  function frame() {
    const dpr = Math.min(devicePixelRatio, 2), w = canvas.clientWidth * dpr, h = canvas.clientHeight * dpr;
    if (canvas.width !== Math.round(w) || canvas.height !== Math.round(h)) { canvas.width = w; canvas.height = h; }
    g.clearRect(0, 0, w, h);
    const bars = Math.max(32, Math.min(96, Math.floor(canvas.clientWidth / 11))), step = w / bars;
    const earData = new Float32Array(1024), roomData = new Float32Array(1024);
    let drop = 0;
    if (ctx) drop = power(nodes.room, roomData) - power(nodes.ear, earData);
    const glow = getComputedStyle(document.documentElement).getPropertyValue('--glow').trim();
    for (let i = 0; i < bars; i++) {
      const bin = Math.min(1023, Math.max(1, Math.round(2 ** (i / bars * 9))));
      const height = d => (ctx && playing ? Math.max(0, Math.min(1, (d[bin] + 100) / 70)) : .06 + .04 * Math.sin(i * .5) ** 2) * h * .72;
      const a = height(earData), b = height(roomData), x = i * step + step * .18, bw = step * .64;
      g.fillStyle = glow;
      g.beginPath(); g.roundRect(x, h - a, bw, a, bw / 2); g.fill();
      g.strokeStyle = 'rgba(190,198,215,.5)'; g.lineWidth = dpr;
      g.beginPath(); g.roundRect(x, h - b, bw, b, bw / 2); g.stroke();
    }
    quieter += ((playing && listen === 'anc' ? Math.max(0, drop) : 0) - quieter) * .06;
    readout.value = Math.round(quieter);
    raf = requestAnimationFrame(frame);
  }
  new IntersectionObserver(([e]) => {
    cancelAnimationFrame(raf);
    if (e.isIntersecting) frame();
    else if (playing) stop();
  }).observe(canvas);

  function label() {
    play.classList.toggle('on', playing);
    play.lastChild.textContent = playing ? 'Stop sound' : 'Start sound';
  }
  function stop() { playing = false; apply(); label(); }
  play.addEventListener('click', () => {
    if (playing) return stop();
    if (!ctx) build();
    ctx.resume();
    playing = true; apply(); label();
  });
  for (const [group, pick] of [[scene, v => (place = v)], [mode, v => (listen = v)]]) {
    group.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      [...group.children].forEach(c => c.setAttribute('aria-checked', c === b));
      pick(b.dataset.v); apply();
    });
  }
}
