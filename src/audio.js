// Sounds made on the spot, no files.
(function () {
  const SW = window.SW;
  let ac = null, out = null, noise = null, on = true;
  function wake() {
    if (ac) { if (ac.state === "suspended") ac.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    ac = new A(); out = ac.createGain(); out.gain.value = on ? 0.32 : 0; out.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function env(at, len, vol) { const g = ac.createGain(); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + len); g.connect(out); return g; }
  function tone(type, from, to, len, vol, wait = 0) {
    const t = ac.currentTime + wait, o = ac.createOscillator();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    o.connect(env(t, len, vol)); o.start(t); o.stop(t + len);
  }
  function hiss(kind, from, to, len, vol, wait = 0) {
    const t = ac.currentTime + wait, s = ac.createBufferSource(), f = ac.createBiquadFilter();
    s.buffer = noise; s.loop = true; f.type = kind; f.Q.value = 1; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
    s.connect(f); f.connect(env(t, len, vol)); s.start(t); s.stop(t + len);
  }
  const play = {
    swing: (e) => { if (e.sound === "fire") hiss("lowpass", 300, 2400, 0.3, 0.5); else if (e.sound === "water") hiss("bandpass", 500, 1800, 0.3, 0.6); else if (e.sound !== "super") hiss("bandpass", e.sound === "light" ? 2200 : 1100, 500, 0.11, 0.45); },
    hit: (e) => { const big = e.sound !== "light"; hiss("lowpass", big ? 2600 : 3800, 200, big ? 0.17 : 0.09, 1); tone("square", big ? 190 : 260, 45, big ? 0.2 : 0.11, 0.55); if (e.sound === "water") hiss("highpass", 1800, 5000, 0.25, 0.3); },
    block: () => { tone("triangle", 1500, 700, 0.09, 0.5); hiss("highpass", 3500, 6000, 0.06, 0.4); },
    jump: () => hiss("bandpass", 500, 1300, 0.09, 0.25),
    land: (e) => { hiss("lowpass", 500, 80, e.hard ? 0.26 : 0.09, e.hard ? 1 : 0.4); if (e.hard) tone("sine", 110, 35, 0.25, 0.8); },
    grab: () => tone("square", 120, 170, 0.08, 0.35),
    shot: (e) => { if (e.kind === "furnace") { hiss("lowpass", 180, 3200, 0.8, 1); tone("sawtooth", 60, 34, 0.9, 0.6); } else if (e.kind === "tide") { hiss("bandpass", 250, 2200, 1, 1); tone("sine", 70, 40, 0.8, 0.7); } else tone("sawtooth", e.kind === "rivet" ? 700 : 420, 130, 0.16, 0.3); },
    super: () => { tone("sawtooth", 90, 720, 0.5, 0.35); hiss("highpass", 900, 7000, 0.5, 0.35); },
    round: () => bell(0), fight: () => { bell(0); bell(0.14); },
    ko: () => { tone("square", 240, 28, 0.9, 0.7); hiss("lowpass", 3200, 60, 0.9, 1); bell(0.5); },
    win: () => [294, 370, 440, 587].forEach((n, i) => tone("square", n, n * 0.995, i === 3 ? 0.5 : 0.13, 0.22, i * 0.13)),
  };
  function bell(wait) { tone("sine", 620, 612, 0.9, 0.4, wait); tone("sine", 1490, 1470, 0.5, 0.18, wait); tone("triangle", 933, 925, 0.7, 0.18, wait); }
  SW.audio = {
    wake,
    toggle() { on = !on; if (out) out.gain.value = on ? 0.32 : 0; return on; },
    handle(events) { if (ac && on) for (const e of events) if (play[e.type]) play[e.type](e); },
  };
})();
