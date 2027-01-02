// The sound kit: every sound and every instrument, drawn sample by sample. No recordings, nothing to download.
// It runs as a worker too, so that drawing them never holds up the picture: sound.js asks for names and gets samples.
// To change a sound, change its recipe below; how loud it is in the game is in the table in sound.js.
(function (root) {
  const RATE = 44100, TAU = Math.PI * 2;
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  // The same dice every time, so a sound is the same on every visit. hiss: the dice all noise is made of.
  function dice(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function seedOf(name) { let s = 2166136261; for (let i = 0; i < name.length; i++) s = Math.imul(s ^ name.charCodeAt(i), 16777619); return s >>> 0; }
  let hiss = dice(1);

  // ---- the tools ---------------------------------------------------------------
  // low, mid and high: what is below, round and above one pitch.
  class Filter {
    constructor() { this.a = this.b = this.low = this.mid = this.high = 0; }
    set(pitch, q) { const g = Math.tan(Math.PI * Math.max(20, Math.min(pitch, 19500)) / RATE), k = 1 / q; this.k = k; this.c = 1 / (1 + g * (g + k)); this.d = g * this.c; this.e = g * this.d; return this; }
    run(x) {
      const u = x - this.b, v = this.c * this.a + this.d * u, w = this.b + this.d * this.a + this.e * u;
      this.a = 2 * v - this.a; this.b = 2 * w - this.b;
      this.low = w; this.mid = v * this.k; this.high = x - this.k * v - w;
    }
  }
  // Waves with their corners rounded off, or they would whistle up high.
  const corner = (p, step) => { if (p < step) { const t = p / step; return t + t - t * t - 1; } if (p > 1 - step) { const t = (p - 1) / step; return t * t + t + t + 1; } return 0; };
  const WAVES = {
    sine: (p) => Math.sin(p * TAU),
    tri: (p) => 1 - 4 * Math.abs(p - 0.5),
    saw: (p, step) => 2 * p - 1 - corner(p, step),
    square: (p, step) => (p < 0.5 ? 1 : -1) + corner(p, step) - corner((p + 0.5) % 1, step),
  };
  const span = (d, at, long) => { const from = Math.max(0, Math.round(at * RATE)); return [from, Math.min(d.length, from + Math.ceil(long * RATE))]; };

  // One note: from `f`, sliding to `to`, dying away over `tau`. ratio, index: a second wave that bends it, for bells and zaps.
  function tone(d, { at = 0, f, to = f, slide = 0.05, a = 1, up = 0.002, hold = 0, tau = 0.1, wave = 'sine', ratio = 0, index = 0, fade = tau, wob = 0, wobHz = 5.5 }) {
    const [from, end] = span(d, at, up + hold + tau * 7), shape = WAVES[wave], near = Math.exp(-1 / (slide * RATE));
    let p = 0, q = 0, now = f;
    for (let i = from; i < end; i++) {
      const t = (i - from) / RATE, loud = t < up ? t / up : t < up + hold ? 1 : Math.exp(-(t - up - hold) / tau);
      const pitch = now * (wob ? 1 + wob * Math.sin(t * wobHz * TAU) : 1), step = pitch / RATE;
      let x = p;
      if (index) { x += Math.sin(q * TAU) * index * Math.exp(-t / fade) / TAU; q += step * ratio; x -= Math.floor(x); }
      d[i] += a * loud * shape(x, step);
      p += step; if (p >= 1) p -= 1;
      now = to + (now - to) * near;
    }
  }
  // Noise round one pitch (band), below one (low) or above one (high), which may slide to `to`. beats: it flaps so often a second.
  function noise(d, { at = 0, a = 1, up = 0.001, hold = 0, tau = 0.05, band = 0, low = 0, high = 0, to = 0, slide = 0.05, q = 0.8, beats = 0, beatsTo = beats }) {
    const [from, end] = span(d, at, up + hold + tau * 7), filter = new Filter(), start = band || low || high || 1000, goal = to || start, near = Math.exp(-16 / (slide * RATE));
    const part = band ? 'mid' : high ? 'high' : 'low';
    let now = start, flap = 0;
    filter.set(now, q);
    for (let i = from; i < end; i++) {
      const t = (i - from) / RATE, loud = t < up ? t / up : t < up + hold ? 1 : Math.exp(-(t - up - hold) / tau);
      if (goal !== start && !((i - from) & 15)) { now = goal + (now - goal) * near; filter.set(now, q); }
      filter.run(hiss() * 2 - 1);
      let x = a * loud * filter[part];
      if (beats) { flap += (beats + (beatsTo - beats) * Math.min(1, t / (up + hold + tau * 2))) / RATE; const s = 0.5 + 0.5 * Math.sin(flap * TAU); x *= 0.15 + 0.85 * s * s; }
      d[i] += x;
    }
  }
  // Something solid is struck: a few pitches that do not fit together, each dying at its own speed. [[pitch, loud, tau], ...]
  function ring(d, at, modes, a = 1, size = 1) { for (const [f, loud, tau] of modes) tone(d, { at, f: f * size, a: loud * a, up: 0.0006, tau }); }
  // A string: a burst of noise goes round and round and loses its edge.
  function pluck(d, { at = 0, f, a = 1, bright = 0.6, keep = 0.994, long = 0.6 }) {
    const [from, end] = span(d, at, long), lag = RATE / f - 0.5, size = Math.ceil(lag) + 2, line = new Float32Array(size), skin = new Filter().set(600 + bright * 9000, 0.7);
    for (let i = 0; i < size; i++) { skin.run(hiss() * 2 - 1); line[i] = skin.low; }
    let w = 0, last = 0;
    for (let i = from; i < end; i++) {
      let r = w - lag; if (r < 0) r += size;
      const k = Math.floor(r), x = line[k % size] + (line[(k + 1) % size] - line[k % size]) * (r - k);
      line[w] = keep * 0.5 * (x + last); last = x;
      d[i] += a * x * Math.min(1, (end - i) / 400);
      w = (w + 1) % size;
    }
  }
  // A held voice: a few waves a little out of tune, through a filter that opens and closes again.
  function horn(d, { at = 0, f, to = f, slide = 0.06, len = 0.3, a = 1, up = 0.03, rel = 0.07, wave = 'saw', many = 3, apart = 0.005, from = 500, open = 2600, shut = 1500, q = 0.8, wob = 0.004 }) {
    const [start, end] = span(d, at, len + rel * 6), p = [], filter = new Filter(), shape = WAVES[wave], near = Math.exp(-1 / (slide * RATE));
    for (let v = 0; v < many; v++) p.push((v * 0.37) % 1);
    let now = f;
    for (let i = start; i < end; i++) {
      const t = (i - start) / RATE, loud = (t < up ? t / up : 1) * (t > len ? Math.exp(-(t - len) / rel) : 1);
      if (!((i - start) & 15)) filter.set(t < up * 1.6 ? from + (open - from) * t / (up * 1.6) : shut + (open - shut) * Math.exp(-(t - up * 1.6) / 0.16), q);
      const sway = 1 + wob * Math.min(1, t * 3) * Math.sin(t * 5.4 * TAU);
      let x = 0;
      for (let v = 0; v < many; v++) {
        const step = now * sway * (1 + apart * (v - (many - 1) / 2)) / RATE;
        x += shape(p[v], step);
        p[v] += step; if (p[v] >= 1) p[v] -= 1;
      }
      filter.run(x / many);
      d[i] += a * loud * filter.low;
      now = to + (now - to) * near;
    }
  }
  // Leans on everything from `from` on, so it gets thick instead of sharp.
  function press(d, much) { const k = 1 / Math.tanh(much); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * much) * k; }

  // ---- the instruments -----------------------------------------------------------
  // All of them: (where, when, pitch, how long, how loud). The band plays them, and so do the fanfares.
  const PLAYS = {
    marimba(d, at, f, len, a) {
      const long = 0.34 * Math.pow(330 / f, 0.55);
      tone(d, { at, f, a: a * 0.9, up: 0.0015, tau: long });
      tone(d, { at, f: f * 3.93, a: a * 0.26, up: 0.001, tau: long * 0.22 });
      tone(d, { at, f: f * 9.3, a: a * 0.07, up: 0.0005, tau: 0.012 });
      noise(d, { at, a: a * 0.5, tau: 0.005, low: 1300 });
    },
    // A steel pan: the octave blooms a moment after the stroke.
    pan(d, at, f, len, a) {
      tone(d, { at, f, a: a * 0.75, up: 0.003, tau: 0.3, ratio: 1, index: 1.1, fade: 0.05 });
      tone(d, { at, f: f * 2.004, a: a * 0.5, up: 0.02, tau: 0.26 });
      tone(d, { at, f: f * 3.01, a: a * 0.2, up: 0.008, tau: 0.13 });
      tone(d, { at, f: f * 4.07, a: a * 0.1, up: 0.002, tau: 0.07 });
      noise(d, { at, a: a * 0.22, tau: 0.006, band: 2600 });
    },
    glock(d, at, f, len, a) {
      tone(d, { at, f, a: a * 0.8, up: 0.001, tau: 0.5 });
      tone(d, { at, f: f * 2.756, a: a * 0.22, up: 0.001, tau: 0.14 });
      tone(d, { at, f: f * 5.404, a: a * 0.1, up: 0.0005, tau: 0.05 });
    },
    // An electric piano with a soft tine in it.
    keys(d, at, f, len, a) {
      tone(d, { at, f, a: a * 0.8, up: 0.004, tau: 0.75, ratio: 1, index: 1.2, fade: 0.35 });
      tone(d, { at, f: f * 1.003, a: a * 0.3, up: 0.006, tau: 0.6 });
      tone(d, { at, f, a: a * 0.22, up: 0.001, tau: 0.12, ratio: 7, index: 0.8, fade: 0.05 });
    },
    bass(d, at, f, len, a) {
      horn(d, { at, f, len, a: a * 0.8, up: 0.003, rel: 0.05, many: 2, apart: 0.004, from: 2400, open: 2400, shut: 620, q: 1.3, wob: 0 });
      tone(d, { at, f, a: a * 0.32, up: 0.004, hold: len * 0.5, tau: 0.22 });
      noise(d, { at, a: a * 0.14, tau: 0.005, band: 1700 });
    },
    uke(d, at, f, len, a) { pluck(d, { at, f, a, bright: 0.5, keep: 0.985, long: 0.42 }); tone(d, { at, f, a: a * 0.15, up: 0.001, tau: 0.05 }); },
    harp(d, at, f, len, a) { pluck(d, { at, f, a, bright: 0.75, keep: 0.998, long: 1 }); },
    brass(d, at, f, len, a) { horn(d, { at, f, len, a }); },
    tuba(d, at, f, len, a) { horn(d, { at, f, len, a, up: 0.02, from: 260, open: 1150, shut: 560, q: 1.1 }); tone(d, { at, f, a: a * 0.4, up: 0.02, hold: len, tau: 0.05 }); },
    flute(d, at, f, len, a) {
      tone(d, { at, f: f * 0.985, to: f, slide: 0.02, a: a * 0.75, up: 0.035, hold: len, tau: 0.06, wob: 0.006, wobHz: 5.1 });
      tone(d, { at, f: f * 2, a: a * 0.16, up: 0.05, hold: len, tau: 0.05, wob: 0.006, wobHz: 5.1 });
      noise(d, { at, a: a * 0.1, up: 0.02, hold: len, tau: 0.05, band: f * 2, q: 2 });
    },
  };
  // Every instrument is drawn at a few pitches; the ones in between are played a little faster or slower.
  const ROOTS = { marimba: [57, 63, 69, 75, 81], pan: [60, 66, 72, 78, 84], glock: [77, 84, 91], keys: [55, 60, 65, 70], bass: [34, 39, 44], uke: [57, 62, 67, 72], brass: [55, 61, 67, 73, 79], tuba: [34, 39, 44, 50], flute: [67, 73, 79, 84] };
  const HELD = { bass: 0.55, brass: 1.5, tuba: 0.7, flute: 2 };
  const LONG = { marimba: 1.1, pan: 1.1, glock: 1.6, keys: 2.2, bass: 0.95, uke: 0.45, brass: 1.9, tuba: 1, flute: 2.3 };
  // A tune in beats: [[beat, note, length, loud], ...]. The whole game is in F, so everything fits whatever the band plays.
  function tune(d, name, beat, notes, at = 0, a = 1) { for (const [when, note, len = 0.5, loud = 1] of notes) PLAYS[name](d, at + when * beat, hz(note), len * beat, loud * a); }

  const DRUMS = {
    kick: [0.4, (d) => { tone(d, { f: 190, to: 50, slide: 0.022, a: 1, up: 0.001, tau: 0.1 }); tone(d, { f: 620, to: 180, slide: 0.008, a: 0.5, up: 0.0006, tau: 0.018 }); noise(d, { a: 0.8, tau: 0.005, band: 2600 }); press(d, 1.8); }],
    snare: [0.35, (d) => { tone(d, { f: 260, to: 185, slide: 0.02, a: 0.7, tau: 0.045 }); noise(d, { a: 0.9, tau: 0.065, band: 2600, q: 0.5 }); noise(d, { a: 0.3, tau: 0.09, high: 5000 }); press(d, 1.3); }],
    rim: [0.12, (d) => { ring(d, 0, [[1720, 0.8, 0.014], [820, 0.6, 0.018], [2960, 0.3, 0.008]]); noise(d, { a: 0.4, tau: 0.002, high: 2000 }); }],
    hat: [0.12, (d) => { noise(d, { a: 1, tau: 0.016, high: 8200 }); ring(d, 0, [[7300, 0.1, 0.012], [9100, 0.1, 0.01]]); }],
    open: [0.5, (d) => { noise(d, { a: 1, tau: 0.1, high: 7600 }); ring(d, 0, [[7300, 0.1, 0.08], [9650, 0.1, 0.06]]); }],
    shaker: [0.14, (d) => noise(d, { a: 1, up: 0.018, tau: 0.02, band: 6400, q: 0.9 })],
    conga: [0.45, (d) => { tone(d, { f: 372, to: 318, slide: 0.02, a: 1, up: 0.001, tau: 0.09 }); tone(d, { f: 610, a: 0.25, tau: 0.03 }); noise(d, { a: 0.3, tau: 0.006, band: 1500 }); }],
    tumba: [0.5, (d) => { tone(d, { f: 246, to: 208, slide: 0.02, a: 1, up: 0.001, tau: 0.12 }); tone(d, { f: 410, a: 0.2, tau: 0.03 }); noise(d, { a: 0.25, tau: 0.006, band: 1100 }); }],
    slap: [0.15, (d) => { tone(d, { f: 480, to: 400, slide: 0.01, a: 0.5, tau: 0.02 }); noise(d, { a: 1, tau: 0.014, band: 2100, q: 1 }); }],
    clap: [0.35, (d) => { for (const [at, a] of [[0, 0.6], [0.011, 0.7], [0.021, 1]]) noise(d, { at, a, tau: 0.006, band: 1500, q: 1.1 }); noise(d, { at: 0.021, a: 0.5, tau: 0.06, band: 1700, q: 0.9 }); }],
    tom: [0.6, (d) => { tone(d, { f: 168, to: 104, slide: 0.05, a: 1, up: 0.001, tau: 0.14 }); tone(d, { f: 420, to: 260, slide: 0.03, a: 0.35, up: 0.001, tau: 0.05 }); noise(d, { a: 0.9, tau: 0.014, band: 1100 }); press(d, 1.5); }],
    agogo: [0.35, (d) => ring(d, 0, [[1046, 0.8, 0.07], [1568, 0.4, 0.05], [2760, 0.25, 0.03]])],
    crash: [1.9, (d) => { noise(d, { a: 0.9, tau: 0.38, high: 5200, q: 0.6 }); noise(d, { a: 0.5, tau: 0.16, band: 3400, q: 0.6 }); ring(d, 0, [[4120, 0.06, 0.3], [5630, 0.06, 0.25], [7410, 0.05, 0.2]]); }],
  };

  // One of the drums, mixed into something else.
  function strike(d, name, at, a = 1) {
    const [long, make] = DRUMS[name], from = Math.round(at * RATE), one = new Float32Array(Math.min(d.length - from, Math.round(long * RATE)));
    make(one);
    for (let i = 0; i < one.length; i++) d[from + i] += one[i] * a * Math.min(1, (one.length - i) / 2000);
  }

  // ---- the sounds ------------------------------------------------------------------
  // A popping skin: it splits, the air gets out with a round little "op", and the rubber slaps back.
  function skin(d, r, at, a, size) {
    const f = 720 * size * (0.85 + r() * 0.35);
    noise(d, { at, a: a * 0.9, up: 0.0003, tau: 0.0022, high: 1900 });
    noise(d, { at, a: a * 1.1, up: 0.0004, tau: 0.009, band: 2300 * size * (0.85 + r() * 0.4), q: 1.1 });
    tone(d, { at, f: f * 2.3, to: f * 0.55, slide: 0.006, a: a * 0.95, up: 0.0005, tau: 0.013 });
    tone(d, { at, f: f * 0.95, to: f * 0.34, slide: 0.012, a: a * 0.6, up: 0.001, tau: 0.026 });
    noise(d, { at: at + 0.01 + r() * 0.009, a: a * 0.34, up: 0.0004, tau: 0.005, band: 3600, q: 1.4 });
  }
  // Bits landing: `many` small things within `long` seconds, more of them early on.
  function bits(d, r, { at = 0, many, long, low, high, a = 0.3, tau = 0.03 }) {
    for (let i = 0; i < many; i++) {
      const t = at + long * r() * r(), f = low * Math.pow(high / low, r()), loud = a * (1 - 0.7 * (t - at) / long) * (0.4 + 0.6 * r());
      ring(d, t, [[f, 1, tau * (0.5 + r())], [f * 1.53, 0.5, tau * 0.5]], loud);
      noise(d, { at: t, a: loud * 0.5, tau: 0.002, high: 3000 });
    }
  }
  const thump = (d, at, f, to, a, tau) => tone(d, { at, f, to, slide: 0.035, a, up: 0.0015, tau });
  // A blast: the crack, the body, the rumble.
  function blow(d, r, at, size, a = 1) {
    noise(d, { at, a: a * 0.8, up: 0.0005, tau: 0.006, high: 1500 });
    thump(d, at, 190 / size, 36, a, 0.13 * size);
    noise(d, { at, a: a * 2.2, up: 0.001, tau: 0.085 * size, low: 5200, to: 420, slide: 0.07 * size, q: 0.6 });
    noise(d, { at, a: a * 2.4, up: 0.004, tau: 0.1 * size, band: 950 / size, to: 330, slide: 0.12 * size, q: 0.7 }); // what small speakers can play of it
    noise(d, { at: at + 0.02, a: a * 0.8, up: 0.02, tau: 0.22 * size, low: 420, q: 0.7 });
  }
  const bubbles = (d, r, at, many, long, a) => { for (let i = 0; i < many; i++) { const f = 420 + r() * 900; tone(d, { at: at + r() * long, f, to: f * 1.9, slide: 0.03, a: a * (0.4 + r() * 0.6), up: 0.004, tau: 0.022 }); } };

  // name: [how many different ones, seconds, how to make it (samples, dice, which one), wide: different left and right]
  const SOUNDS = {
    // what the enemies are made of
    pop: [8, 0.16, (d, r) => skin(d, r, 0, 1, 1)],
    crackle: [4, 0.34, (d, r) => { let at = 0; for (let i = 0; i < 9; i++) { skin(d, r, at, 0.55 + r() * 0.45, 0.8 + r() * 0.6); at += 0.01 + r() * 0.034; } }, true],
    spark: [1, 0.5, (d) => { PLAYS.marimba(d, 0, hz(81), 0.2, 0.7); tone(d, { f: hz(93), a: 0.2, up: 0.001, tau: 0.07 }); }],
    clay: [4, 0.16, (d, r, v) => { ring(d, 0, [[690, 1, 0.022], [1610, 0.6, 0.02], [2740, 0.4, 0.014], [4100, 0.2, 0.01]], 1, 0.9 + v * 0.07); noise(d, { a: 0.7, tau: 0.004, band: 2600 }); }],
    burst: [3, 0.6, (d, r, v) => {
      noise(d, { a: 1, up: 0.0004, tau: 0.012, high: 1400 }); noise(d, { at: 0.016, a: 0.8, tau: 0.03, band: 2500, q: 0.8 });
      ring(d, 0, [[640, 0.8, 0.035], [1490, 0.7, 0.04], [2630, 0.5, 0.03]], 1, 1 + v * 0.06);
      thump(d, 0, 260, 70, 0.7, 0.05); bits(d, r, { at: 0.03, many: 13, long: 0.38, low: 1500, high: 5200, a: 0.42, tau: 0.02 });
    }, true],
    drum: [3, 0.28, (d, r, v) => { tone(d, { f: 250 + v * 22, to: 120, slide: 0.03, a: 1, tau: 0.05 }); noise(d, { a: 2.4, tau: 0.022, band: 1000, q: 0.9 }); tone(d, { at: 0.006, f: 620, to: 980, slide: 0.03, a: 0.4, up: 0.01, tau: 0.03, wave: 'tri' }); }],
    bang: [3, 0.9, (d, r, v) => {
      blow(d, r, 0, 0.9); skin(d, r, 0, 1, 0.6);
      noise(d, { at: 0.03, a: 0.8, up: 0.01, hold: 0.12, tau: 0.09, band: 1100, to: 420, slide: 0.15, q: 1.2, beats: 62 - v * 6, beatsTo: 24 });
      press(d, 1.5);
    }, true],
    boom: [1, 2.3, (d, r) => {
      blow(d, r, 0, 1.9, 1.1); blow(d, r, 0.11, 1.1, 0.6); for (let i = 0; i < 9; i++) skin(d, r, 0.05 + r() * 0.5, 0.35, 0.6 + r() * 0.7);
      press(d, 1.7);
      // ... and what is left of it blows away like a balloon nobody tied.
      noise(d, { at: 0.22, a: 0.55, up: 0.03, hold: 0.7, tau: 0.16, band: 1500, to: 380, slide: 0.5, q: 2.2, beats: 58, beatsTo: 17 });
      tone(d, { at: 0.22, f: 940, to: 130, slide: 0.42, a: 0.17, up: 0.03, hold: 0.75, tau: 0.12, wave: 'saw', wob: 0.07, wobHz: 17 });
      bits(d, r, { at: 0.2, many: 12, long: 1.1, low: 700, high: 2600, a: 0.14, tau: 0.03 });
    }, true],
    clink: [3, 0.22, (d, r, v) => { ring(d, 0, [[1980, 0.7, 0.028], [3260, 0.6, 0.035], [5120, 0.3, 0.018]], 1, 1 + v * 0.06); noise(d, { a: 0.3, tau: 0.002, high: 3600 }); }],
    iron: [3, 0.5, (d, r, v) => { ring(d, 0, [[1180, 0.7, 0.07], [2410, 0.8, 0.1], [3390, 0.5, 0.06], [5170, 0.35, 0.045], [7020, 0.2, 0.02]], 1, 1 + v * 0.055); noise(d, { a: 0.7, tau: 0.003, high: 3200 }); thump(d, 0, 320, 180, 0.35, 0.02); }],
    leak: [2, 0.75, (d, r, v) => { tone(d, { f: 620 - v * 60, to: 150, slide: 0.11, a: 0.8, up: 0.004, hold: 0.08, tau: 0.1, wave: 'tri', wob: 0.03, wobHz: 14 }); thump(d, 0.02, 130, 48, 1, 0.16); bits(d, r, { at: 0.02, many: 6, long: 0.2, low: 2100, high: 4300, a: 0.2, tau: 0.03 }); tune(d, 'keys', 0.12, [[1, 58, 1, 0.5], [1, 64, 1, 0.5]]); }],
    slip: [2, 0.28, (d, r, v) => { tone(d, { f: 480 + v * 50, to: 1250, slide: 0.07, a: 0.8, up: 0.01, hold: 0.06, tau: 0.03, wob: 0.03, wobHz: 22 }); noise(d, { a: 0.25, up: 0.03, tau: 0.04, band: 2600 }); }],

    // what the units do
    bolt: [5, 0.17, (d, r, v) => { noise(d, { a: 0.9, up: 0.002, tau: 0.018, band: 4200, to: 1300, slide: 0.016, q: 1.3 }); tone(d, { f: 1050 + v * 60, to: 380, slide: 0.014, a: 0.5, tau: 0.018, wave: 'tri' }); pluck(d, { f: 236 + v * 14, a: 0.9, bright: 0.5, keep: 0.93, long: 0.1 }); }],
    rail: [2, 0.7, (d, r, v) => { tone(d, { f: 2500 - v * 200, to: 190, slide: 0.055, a: 0.8, up: 0.001, hold: 0.05, tau: 0.07, ratio: 1.41, index: 3.2, fade: 0.12 }); noise(d, { a: 0.7, tau: 0.01, high: 2500 }); thump(d, 0, 210, 60, 0.7, 0.07); tone(d, { at: 0.04, f: 3136, a: 0.09, up: 0.02, tau: 0.17, wob: 0.01, wobHz: 31 }); }],
    jab: [4, 0.17, (d, r, v) => { noise(d, { a: 0.55, up: 0.02, tau: 0.018, band: 1100, to: 3400, slide: 0.025, q: 1.2 }); ring(d, 0.03, [[520, 0.9, 0.022], [1260, 0.5, 0.014], [2210, 0.25, 0.008]], 1, 0.94 + v * 0.05); }],
    slam: [3, 0.55, (d, r, v) => { thump(d, 0, 165 - v * 8, 40, 1.1, 0.12); noise(d, { a: 2.6, tau: 0.05, low: 2200, to: 420, slide: 0.05 }); noise(d, { a: 0.5, tau: 0.005, high: 1500 }); ring(d, 0, [[410, 0.6, 0.07], [655, 0.45, 0.06], [1130, 0.25, 0.03]], 1, 1 + v * 0.05); bits(d, r, { at: 0.05, many: 9, long: 0.28, low: 600, high: 2200, a: 0.3, tau: 0.014 }); press(d, 1.4); }, true],
    lob: [3, 0.35, (d, r, v) => { tone(d, { f: 118, to: 205 + v * 10, slide: 0.03, a: 1, up: 0.004, tau: 0.07 }); tone(d, { f: 330, to: 470, slide: 0.03, a: 0.35, up: 0.004, tau: 0.05 }); noise(d, { a: 1.6, up: 0.003, tau: 0.05, low: 2200, to: 500, slide: 0.05 }); ring(d, 0.004, [[540, 0.5, 0.05], [1090, 0.3, 0.03]], 1, 1 + v * 0.05); }],
    blast: [4, 0.95, (d, r, v) => { blow(d, r, 0, 0.95 + v * 0.08); bits(d, r, { at: 0.06, many: 7, long: 0.4, low: 900, high: 3000, a: 0.12, tau: 0.015 }); press(d, 1.6); }, true],
    pulse: [3, 0.8, (d, r, v) => { const f = hz([77, 81, 84][v]); tone(d, { f, a: 0.5, up: 0.03, tau: 0.16, ratio: 2.01, index: 0.9, fade: 0.14 }); tone(d, { f: f * 2, a: 0.16, up: 0.05, tau: 0.12, wob: 0.008, wobHz: 9 }); noise(d, { a: 0.12, up: 0.04, tau: 0.07, high: 6000 }); }],
    gust: [3, 0.6, (d, r, v) => { noise(d, { a: 1, up: 0.07, tau: 0.09, band: 420, to: 1700 + v * 200, slide: 0.1, q: 1 }); noise(d, { a: 0.35, up: 0.1, tau: 0.08, band: 2900, q: 3 }); }, true],
    splash: [2, 1.2, (d, r) => { thump(d, 0, 210, 70, 0.8, 0.06); noise(d, { a: 1, up: 0.004, tau: 0.13, low: 5200, to: 900, slide: 0.16 }); noise(d, { at: 0.09, a: 0.55, up: 0.05, tau: 0.2, band: 2300, q: 0.6 }); bubbles(d, r, 0.1, 12, 0.6, 0.4); }, true],
    aim: [1, 0.72, (d) => [0, 0.2, 0.36, 0.48, 0.57].forEach((at, i) => tone(d, { at, f: 1180 + i * 70, to: 1560 + i * 90, slide: 0.014, a: 0.45 + i * 0.1, up: 0.006, hold: 0.012, tau: 0.016 }))],
    steam: [2, 1, (d, r) => { thump(d, 0, 200, 60, 0.9, 0.08); noise(d, { a: 0.9, up: 0.01, hold: 0.06, tau: 0.15, high: 2200, to: 5200, slide: 0.2 }); tone(d, { f: 1500, to: 2350, slide: 0.09, a: 0.16, up: 0.03, hold: 0.14, tau: 0.08, wob: 0.015, wobHz: 27 }); }, true],
    shatter: [3, 0.7, (d, r) => { noise(d, { a: 0.9, up: 0.0004, tau: 0.008, high: 3500 }); bits(d, r, { many: 20, long: 0.34, low: 2300, high: 7600, a: 0.42, tau: 0.045 }); }, true],
    freeze: [2, 1, (d, r) => { for (let i = 0; i < 16; i++) noise(d, { at: r() * 0.2, a: 0.3 + r() * 0.4, up: 0.0003, tau: 0.003, high: 4200 }); [96, 93, 89, 84].forEach((note, i) => PLAYS.glock(d, 0.02 + i * 0.045, hz(note), 0.2, 0.32)); noise(d, { a: 0.3, up: 0.04, tau: 0.2, high: 7000 }); }, true],
    solar: [2, 1.3, (d, r) => { noise(d, { a: 0.7, up: 0.09, tau: 0.03, band: 700, to: 5200, slide: 0.05 }); thump(d, 0.1, 230, 58, 1, 0.09); noise(d, { at: 0.1, a: 1.2, up: 0.002, tau: 0.16, band: 2600, to: 700, slide: 0.16, q: 0.6 }); [77, 84, 89, 93].forEach((note, i) => tone(d, { at: 0.1 + i * 0.022, f: hz(note), a: 0.34, up: 0.006, tau: 0.22, ratio: 1, index: 1.6, fade: 0.14 })); }, true],
    wound: [4, 0.25, (d, r, v) => { thump(d, 0, 230 - v * 12, 85, 1, 0.045); noise(d, { a: 2, tau: 0.016, band: 1300, q: 0.9 }); ring(d, 0.004, [[760, 0.5, 0.035], [1930, 0.3, 0.02]], 1, 1 + v * 0.06); }],
    fall: [1, 1.2, (d, r) => { tone(d, { f: 1150, to: 190, slide: 0.17, a: 0.45, up: 0.01, hold: 0.33, tau: 0.03, wob: 0.03, wobHz: 11 }); thump(d, 0.42, 190, 48, 1, 0.11); noise(d, { at: 0.42, a: 0.7, tau: 0.04, low: 1800 }); bits(d, r, { at: 0.44, many: 9, long: 0.4, low: 500, high: 2400, a: 0.35, tau: 0.03 }); }],
    heal: [2, 0.9, (d, r, v) => tune(d, 'keys', 0.075, [[0, 77 + v * 4, 1, 0.8], [1, 84, 1, 0.7]])],
    dew: [3, 0.6, (d, r, v) => { tone(d, { f: 700, to: 1700 + v * 120, slide: 0.018, a: 0.8, up: 0.002, tau: 0.025 }); PLAYS.glock(d, 0.035, hz([89, 84, 93][v]), 0.2, 0.3); }],
    assist: [1, 0.8, (d) => tune(d, 'marimba', 0.07, [[0, 84, 1, 0.9], [1, 89, 1, 1]])],
    save: [1, 1.5, (d) => { tune(d, 'glock', 0.07, [[0, 77], [1, 81], [2, 84], [3, 89]], 0, 0.7); tune(d, 'keys', 0.07, [[3, 65, 2, 0.5], [3, 72, 2, 0.5]]); }],
    alert: [1, 1, (d) => tune(d, 'marimba', 0.13, [[0, 86, 1, 1], [1, 81, 1, 0.9]])],
    full: [1, 1.5, (d) => { noise(d, { a: 0.14, up: 0.16, tau: 0.05, high: 5000 }); tune(d, 'glock', 0.075, [[1, 81], [2, 86], [3, 93]], 0, 0.7); }],
    surge: [1, 1.1, (d) => { horn(d, { f: 131, to: 349, slide: 0.07, len: 0.3, a: 0.7, up: 0.03, rel: 0.1, from: 500, open: 3600, shut: 2200, apart: 0.01 }); noise(d, { a: 0.35, up: 0.2, tau: 0.06, band: 1200, to: 4800, slide: 0.12 }); tune(d, 'marimba', 0.06, [[1, 77], [2, 81], [3, 84], [4, 89]], 0, 0.55); }],
    thud: [2, 0.6, (d, r, v) => { thump(d, 0, 185 - v * 12, 46, 1.1, 0.1); noise(d, { a: 2, tau: 0.04, low: 2400, to: 500, slide: 0.05 }); noise(d, { at: 0.02, a: 0.9, up: 0.03, tau: 0.08, band: 520, to: 1500, slide: 0.1, q: 0.8 }); ring(d, 0, [[390, 0.5, 0.05], [720, 0.35, 0.035]]); press(d, 1.3); }, true],
    combo: [1, 0.55, (d) => { PLAYS.marimba(d, 0, hz(81), 0.2, 0.8); PLAYS.glock(d, 0.004, hz(93), 0.2, 0.22); }],
    drive: [1, 1.9, (d, r) => {
      horn(d, { f: 87, to: 700, slide: 0.07, len: 0.16, a: 0.9, up: 0.02, rel: 0.02, from: 400, open: 4200, shut: 4200, apart: 0.012 }); noise(d, { a: 0.5, up: 0.15, tau: 0.02, band: 900, to: 5200, slide: 0.08 });
      blow(d, r, 0.17, 1.35, 1.1); press(d, 1.5);
      tune(d, 'brass', 0.17, [[1, 65, 1.5, 0.34], [1, 72, 1.5, 0.3], [1, 77, 1.5, 0.26]]); [89, 93, 96, 101].forEach((note, i) => PLAYS.glock(d, 0.22 + i * 0.045, hz(note), 0.2, 0.2));
    }, true],
    link: [1, 3, (d, r) => {
      noise(d, { a: 0.5, up: 0.24, tau: 0.03, band: 500, to: 6000, slide: 0.14 }); blow(d, r, 0.26, 1.9, 1.1); press(d, 1.5);
      tune(d, 'brass', 0.26, [[1, 53, 4, 0.34], [1, 65, 4, 0.3], [1, 69, 4, 0.28], [1, 72, 4, 0.28], [1, 76, 4, 0.22], [1, 79, 4, 0.2]]);
      [77, 81, 84, 88, 91, 96, 101].forEach((note, i) => PLAYS.glock(d, 0.32 + i * 0.05, hz(note), 0.2, 0.25)); strike(d, 'crash', 0.26, 0.3);
    }, true],

    // the town
    breath: [1, 1.9, (d, r) => { noise(d, { a: 0.8, up: 1.05, tau: 0.06, band: 260, to: 2100, slide: 0.7, q: 1.1 }); for (let i = 0; i < 5; i++) tone(d, { at: 0.1 + i * 0.17, f: 150 + i * 17, to: 210 + i * 22, slide: 0.06, a: 0.12, up: 0.02, tau: 0.04, wave: 'saw', wob: 0.06, wobHz: 31 }); blow(d, r, 1.06, 0.8, 0.9); }, true],
    early: [1, 0.9, (d) => { tune(d, 'brass', 0.13, [[0, 72, 0.6, 0.7], [0, 77, 0.6, 0.6], [1, 72, 0.6, 0.7], [1, 77, 0.6, 0.6], [2, 77, 2, 0.8], [2, 81, 2, 0.7], [2, 84, 2, 0.6]]); strike(d, 'snare', 0.26, 0.4); }],
    boss: [1, 3.2, (d, r) => {
      for (const at of [0, 0.85]) { horn(d, { at, f: hz(38) * 0.94, to: hz(38), slide: 0.05, len: at ? 1.3 : 0.55, a: 0.9, up: 0.06, rel: 0.18, many: 4, apart: 0.009, from: 120, open: 1300, shut: 700 }); horn(d, { at, f: hz(44) * 0.94, to: hz(44), slide: 0.05, len: at ? 1.3 : 0.55, a: 0.6, up: 0.06, rel: 0.18, from: 120, open: 1100, shut: 600 }); thump(d, at, 120, 34, 0.9, 0.2); }
      noise(d, { a: 0.4, up: 0.4, hold: 1.6, tau: 0.25, low: 420, beats: 11, beatsTo: 14 }); press(d, 1.5);
    }, true],
    cleared: [1, 2.6, (d) => {
      tune(d, 'brass', 0.14, [[0, 65, 0.7, 0.4], [0, 69, 0.7, 0.4], [0, 72, 0.7, 0.5], [1.5, 65, 0.7, 0.4], [1.5, 69, 0.7, 0.4], [1.5, 72, 0.7, 0.5], [3, 67, 0.8, 0.4], [3, 70, 0.8, 0.4], [3, 76, 0.8, 0.5], [4.5, 69, 4, 0.45], [4.5, 72, 4, 0.45], [4.5, 77, 4, 0.55]]);
      tune(d, 'bass', 0.14, [[0, 41, 1, 0.5], [1.5, 41, 1, 0.5], [3, 36, 1, 0.5], [4.5, 41, 4, 0.6]]); tune(d, 'marimba', 0.07, [[9, 77], [10, 81], [11, 84], [12, 89], [13, 93]], 0, 0.45);
      strike(d, 'crash', 0.63, 0.22); for (const at of [0, 0.21, 0.42, 0.63]) strike(d, 'kick', at, 0.5);
    }],
    won: [1, 5.2, (d, r) => {
      const b = 0.155, chord = (at, notes, len) => tune(d, 'brass', b, notes.map((note) => [at, note, len, 0.34]));
      chord(0, [65, 69, 72], 0.7); chord(1, [65, 69, 72], 0.7); chord(2, [65, 69, 72], 0.7); chord(3, [69, 72, 77], 2.4); chord(6, [67, 70, 74], 1.6); chord(8, [67, 72, 76], 1.6); chord(10, [69, 72, 77], 1); chord(11.5, [70, 74, 79], 1); chord(13, [69, 72, 77, 81], 8);
      tune(d, 'bass', b, [[0, 41, 2, 0.5], [3, 41, 2, 0.5], [6, 46, 1.5, 0.5], [8, 36, 1.5, 0.5], [10, 41, 1, 0.5], [11.5, 43, 1, 0.5], [13, 41, 6, 0.6]]);
      for (let i = 0; i < 14; i++) PLAYS.glock(d, b * 13 + i * 0.07, hz([77, 81, 84, 89, 93, 96, 101][i % 7] - (i > 6 ? 0 : 12)), 0.2, 0.22);
      for (const at of [0, 1, 2, 3, 6, 8, 10, 11.5]) strike(d, 'snare', at * b, 0.35);
      for (const at of [3, 13]) { strike(d, 'crash', at * b, 0.25); strike(d, 'kick', at * b, 0.6); }
    }, true],
    lost: [1, 4, (d) => { tune(d, 'tuba', 0.34, [[0, 50, 0.9, 0.7], [1, 48, 0.9, 0.7], [2, 46, 0.9, 0.7], [3, 45, 3.5, 0.8]]); tune(d, 'brass', 0.34, [[0, 65, 0.9, 0.3], [1, 64, 0.9, 0.3], [2, 62, 0.9, 0.3], [3, 61, 3.5, 0.32]]); tune(d, 'keys', 0.34, [[3, 57, 4, 0.3], [3, 64, 4, 0.3], [3, 67, 4, 0.3]]); thump(d, 1.02, 100, 34, 0.7, 0.3); }],
    flare: [1, 3, (d, r) => { noise(d, { a: 0.8, up: 0.45, tau: 0.03, band: 300, to: 7000, slide: 0.28 }); tone(d, { f: 110, to: 1760, slide: 0.26, a: 0.3, up: 0.4, tau: 0.03, wave: 'saw' }); blow(d, r, 0.47, 2.2, 1.2); press(d, 1.5); tune(d, 'brass', 0.47, [[1, 65, 2, 0.26], [1, 72, 2, 0.26], [1, 77, 2, 0.24], [1, 81, 2, 0.2]]); [84, 89, 93, 96, 101, 105].forEach((note, i) => PLAYS.glock(d, 0.5 + i * 0.05, hz(note), 0.2, 0.26)); }, true],
    bell: [1, 4.5, (d) => { ring(d, 0, [[87.3, 0.7, 1.3], [174.6, 1, 1.1], [207.6, 0.6, 0.8], [261.6, 0.45, 0.7], [349.2, 0.6, 0.6], [478, 0.25, 0.4], [523, 0.3, 0.35], [704, 0.2, 0.25], [1180, 0.16, 0.12]]); noise(d, { a: 0.5, tau: 0.008, band: 1500 }); }],
    sluice: [1, 1.7, (d, r) => { for (let i = 0; i < 6; i++) { ring(d, i * 0.075, [[480, 0.8, 0.014], [1130, 0.5, 0.01], [2300, 0.3, 0.006]], 0.8, 1 - i * 0.035); } thump(d, 0.48, 150, 52, 1, 0.1); noise(d, { at: 0.46, a: 0.8, up: 0.16, hold: 0.25, tau: 0.16, low: 900, to: 2600, slide: 0.3 }); bubbles(d, r, 0.55, 16, 0.75, 0.3); }, true],
    clock: [1, 3, (d) => { for (const [at, f] of [[0, 1], [0.15, 0.78]]) { ring(d, at, [[1900, 0.8, 0.012], [3100, 0.5, 0.008], [760, 0.5, 0.014]], 1, f); } PLAYS.glock(d, 0.32, hz(77), 1, 0.6); ring(d, 0.32, [[174.6, 0.8, 0.8], [349.2, 0.6, 0.6], [523, 0.3, 0.4], [1046, 0.14, 0.2]]); }],

    // what you do
    tap: [3, 0.07, (d, r, v) => { ring(d, 0, [[1050, 0.8, 0.007], [1970, 0.4, 0.005]], 1, 0.94 + v * 0.06); noise(d, { a: 0.35, tau: 0.0018, band: 3000 }); }],
    hop: [1, 0.3, (d) => { tone(d, { f: 330, to: 560, slide: 0.03, a: 0.8, up: 0.003, tau: 0.04, wave: 'tri' }); PLAYS.marimba(d, 0.012, 440, 0.1, 0.5); }],
    lift: [2, 0.24, (d, r, v) => { tone(d, { f: 260 + v * 30, to: 900, slide: 0.035, a: 0.9, up: 0.004, hold: 0.02, tau: 0.02 }); noise(d, { a: 0.3, up: 0.02, tau: 0.02, band: 2400 }); skin(d, r, 0.055, 0.35, 1.3); }],
    place: [3, 0.5, (d, r, v) => { thump(d, 0, 205 - v * 10, 62, 1.1, 0.07); noise(d, { a: 1.8, tau: 0.02, low: 2800 }); ring(d, 0, [[360, 0.8, 0.045], [870, 0.6, 0.03], [1640, 0.4, 0.016]], 1, 1 + v * 0.05); bits(d, r, { at: 0.03, many: 8, long: 0.18, low: 800, high: 2600, a: 0.35, tau: 0.012 }); press(d, 1.3); }],
    turn: [3, 0.14, (d, r, v) => { ring(d, 0, [[840, 0.6, 0.008], [1730, 0.4, 0.006]], 1, 1 + v * 0.05); ring(d, 0.04, [[1080, 0.9, 0.012], [2210, 0.5, 0.008]], 1, 1 + v * 0.05); noise(d, { at: 0.04, a: 0.35, tau: 0.002, band: 3000 }); }],
    lock: [1, 0.9, (d) => { ring(d, 0, [[1500, 0.7, 0.008], [2900, 0.4, 0.006]]); tune(d, 'glock', 0.05, [[0.5, 84, 1, 0.6], [1.5, 89, 1, 0.5]]); }],
    no: [1, 0.35, (d) => { for (const at of [0, 0.1]) { tone(d, { at, f: 196 - at * 300, to: 150 - at * 200, slide: 0.03, a: 0.9, up: 0.003, tau: 0.035, wave: 'tri' }); ring(d, at, [[590 - at * 900, 0.5, 0.03], [1180 - at * 1800, 0.25, 0.015]]); noise(d, { at, a: 0.8, tau: 0.007, band: 900 }); } }],
    take: [1, 0.9, (d, r) => { noise(d, { a: 0.5, up: 0.03, tau: 0.05, band: 2400, to: 600, slide: 0.06 }); bits(d, r, { at: 0.08, many: 9, long: 0.35, low: 2800, high: 6400, a: 0.4, tau: 0.05 }); tune(d, 'glock', 0.06, [[2, 89, 1, 0.4], [3, 84, 1, 0.4]]); }],
    upgrade: [1, 1.8, (d, r) => { noise(d, { a: 0.5, up: 0.1, tau: 0.02, band: 900, to: 5200, slide: 0.06 }); ring(d, 0.1, [[620, 0.5, 0.03], [1540, 0.4, 0.05], [2900, 0.3, 0.06]]); thump(d, 0.1, 190, 70, 0.7, 0.05); tune(d, 'pan', 0.06, [[1.7, 72, 1, 0.5], [2.7, 77, 1, 0.5], [3.7, 81, 1, 0.5], [4.7, 84, 2, 0.6]]); tune(d, 'glock', 0.06, [[4.7, 96, 2, 0.4], [5.7, 101, 2, 0.3]]); }],
    crest: [1, 1.6, (d) => { tune(d, 'brass', 0.12, [[2, 65, 3.5, 0.4], [2, 69, 3.5, 0.4], [2, 72, 3.5, 0.4], [2, 77, 3.5, 0.4]]); strike(d, 'crash', 0.24, 0.2); strike(d, 'kick', 0.24, 0.5); }, true],
    coin: [4, 0.5, (d, r, v) => { for (const [at, a] of [[0, 0.7], [0.045 + v * 0.006, 1]]) ring(d, at, [[2637, 0.6, 0.07], [4180, 0.5, 0.09], [6350, 0.35, 0.05], [8900, 0.2, 0.03]], a, (at ? 1.12 : 1) * (0.96 + v * 0.03)); noise(d, { a: 0.3, tau: 0.002, high: 5000 }); }],
    deal: [1, 1, (d) => { [0, 1, 2].forEach((i) => { const at = i * 0.12; noise(d, { at, a: 0.9, up: 0.012, tau: 0.016, band: 2600 - i * 200, to: 1100, slide: 0.03, q: 0.8 }); noise(d, { at: at + 0.03, a: 0.5, tau: 0.004, low: 1800 }); PLAYS.marimba(d, at + 0.03, hz([72, 77, 81][i]), 0.1, 0.45); }); }],
    haul: [3, 0.26, (d, r, v) => { ring(d, 0, [[2093, 0.6, 0.03], [4186, 0.5, 0.045], [6420, 0.25, 0.02]], 1, 1 + v * 0.004); noise(d, { a: 0.25, tau: 0.002, high: 5000 }); }],
    reroll: [1, 0.95, (d) => { for (let i = 0; i < 7; i++) noise(d, { at: i * 0.042, a: 0.45 + i * 0.06, up: 0.008, tau: 0.01, band: 1700 + i * 190, to: 1000 + i * 120, slide: 0.02, q: 0.9 }); [0, 1, 2].forEach((i) => { const at = 0.36 + i * 0.075; noise(d, { at, a: 0.8, tau: 0.005, low: 2200 }); PLAYS.marimba(d, at, hz([81, 77, 84][i]), 0.1, 0.5); }); }],
    relic: [1, 2.2, (d) => { [65, 69, 72, 76, 77, 81, 84, 88, 89].forEach((note, i) => PLAYS.harp(d, i * 0.042, hz(note), 1, 0.45)); tune(d, 'glock', 0.05, [[9, 96, 2, 0.35], [10, 101, 2, 0.3]]); noise(d, { at: 0.2, a: 0.08, up: 0.3, tau: 0.25, high: 7000 }); }, true],
    emote: [1, 0.5, (d, r) => { skin(d, r, 0, 0.6, 1.2); skin(d, r, 0.08, 0.7, 1.6); tune(d, 'marimba', 0.08, [[0, 77], [1, 84]], 0, 0.6); }],
    ping: [1, 1.5, (d) => { tune(d, 'glock', 0.09, [[0, 81, 1, 0.9], [1, 88, 1, 0.6]]); tone(d, { f: 900, to: 1750, slide: 0.012, a: 0.4, tau: 0.02 }); }],
    page: [1, 1.5, (d) => { noise(d, { a: 0.7, up: 0.03, tau: 0.03, band: 1800, to: 4200, slide: 0.04, q: 0.7 }); tune(d, 'harp', 0.11, [[0.6, 77], [1.6, 81], [2.6, 88]], 0, 0.7); }],
    pages: [1, 2.6, (d) => { noise(d, { a: 0.7, up: 0.03, tau: 0.03, band: 1800, to: 4200, slide: 0.04, q: 0.7 }); tune(d, 'harp', 0.11, [[0.6, 65], [1.6, 72], [2.6, 77], [3.6, 81], [4.6, 84], [5.6, 89]], 0, 0.7); tune(d, 'glock', 0.11, [[6.6, 93, 1, 0.5], [7.6, 96, 1, 0.4]]); }, true],
    hello: [1, 1.1, (d) => tune(d, 'marimba', 0.085, [[0, 72], [1, 77], [2, 81], [3, 84]], 0, 0.9)],

    // what each unit sounds like as it lands: lamp glass, iron, a spring, a clay pot, star glass, water
    land0: [1, 0.7, (d) => { ring(d, 0.02, [[2093, 0.5, 0.1], [3320, 0.3, 0.07], [5240, 0.2, 0.04]]); noise(d, { at: 0.06, a: 0.5, up: 0.03, tau: 0.07, band: 1400, q: 0.7 }); }],
    land1: [1, 0.8, (d) => { ring(d, 0, [[196, 0.9, 0.16], [311, 0.6, 0.13], [524, 0.5, 0.1], [1130, 0.3, 0.06], [2240, 0.2, 0.03]]); thump(d, 0, 130, 42, 1, 0.1); }],
    land2: [1, 0.6, (d) => { tone(d, { at: 0.02, f: 330, to: 690, slide: 0.05, a: 0.7, up: 0.004, tau: 0.09, wave: 'tri', wob: 0.1, wobHz: 26 }); ring(d, 0.12, [[2400, 0.4, 0.02], [3900, 0.3, 0.015]]); }],
    land3: [1, 0.6, (d) => { ring(d, 0, [[300, 0.9, 0.06], [655, 0.6, 0.05], [1210, 0.4, 0.03]]); noise(d, { at: 0.05, a: 0.5, up: 0.02, tau: 0.07, low: 900 }); }],
    land4: [1, 1.4, (d) => [84, 89, 93].forEach((note, i) => tone(d, { at: 0.03 + i * 0.05, f: hz(note), a: 0.4, up: 0.008, tau: 0.25, ratio: 2.01, index: 0.6, fade: 0.2 }))],
    land5: [1, 0.9, (d, r) => { noise(d, { a: 0.8, up: 0.03, tau: 0.1, low: 3600, to: 800, slide: 0.12 }); bubbles(d, r, 0.05, 7, 0.3, 0.5); }, true],

    // ... a bunch of bananas, an anchor chain, singing glasses
    land6: [1, 0.6, (d) => { for (let i = 0; i < 3; i++) { tone(d, { at: i * 0.07, f: 300 + i * 110, to: 620 + i * 130, slide: 0.04, a: 0.6, up: 0.006, tau: 0.045, wave: 'tri' }); ring(d, i * 0.07, [[640 + i * 90, 0.3, 0.03]]); } }],
    land7: [1, 0.9, (d) => { ring(d, 0, [[240, 0.7, 0.1], [905, 0.5, 0.12], [1610, 0.35, 0.08], [2950, 0.25, 0.05]]); noise(d, { at: 0.06, a: 0.5, up: 0.04, tau: 0.12, band: 900, to: 2400, slide: 0.1, beats: 24 }); }],
    land8: [1, 1.5, (d) => [77, 81, 84, 89].forEach((note, i) => { tone(d, { at: 0.02 + i * 0.06, f: hz(note), a: 0.34, up: 0.03, tau: 0.3, wob: 0.006, wobHz: 6 }); tone(d, { at: 0.02 + i * 0.06, f: hz(note) * 2.76, a: 0.08, up: 0.001, tau: 0.09 }); })],
    // A banana leaves the spoon, somebody steps on the peel, a harpoon goes out and strikes, a glass rings.
    toss: [3, 0.34, (d, r, v) => { tone(d, { f: 250 + v * 25, to: 560 + v * 40, slide: 0.05, a: 0.8, up: 0.006, tau: 0.06, wave: 'tri', wob: 0.06, wobHz: 19 }); ring(d, 0, [[430, 0.5, 0.03], [980, 0.3, 0.018]], 1, 1 + v * 0.06); noise(d, { a: 0.4, up: 0.02, tau: 0.04, band: 1500, to: 3000, slide: 0.05 }); }],
    slipup: [3, 0.55, (d, r, v) => { tone(d, { f: 1150 + v * 90, to: 300, slide: 0.11, a: 0.8, up: 0.008, hold: 0.12, tau: 0.03, wob: 0.03, wobHz: 24 }); thump(d, 0.2, 170, 60, 0.9, 0.05); noise(d, { at: 0.2, a: 0.5, tau: 0.03, low: 1600 }); }],
    harpoon: [2, 0.8, (d, r, v) => { thump(d, 0, 190, 60, 0.9, 0.06); noise(d, { a: 0.9, up: 0.004, tau: 0.06, band: 2600 - v * 200, to: 700, slide: 0.06 }); ring(d, 0.06, [[310, 0.8, 0.09], [845, 0.5, 0.07], [1730, 0.35, 0.05], [3120, 0.2, 0.03]], 1, 1 + v * 0.05); noise(d, { at: 0.12, a: 0.25, up: 0.05, hold: 0.1, tau: 0.06, band: 1400, beats: 30 }); }],
    chime: [3, 1.1, (d, r, v) => { const f = hz([84, 88, 91][v]); tone(d, { f, a: 0.5, up: 0.04, tau: 0.24, wob: 0.006, wobHz: 6 }); tone(d, { f: f * 1.5, a: 0.2, up: 0.06, tau: 0.2 }); tone(d, { f: f * 2.76, a: 0.14, up: 0.001, tau: 0.08 }); }],
    // Traps, by sort. Laying one: coals tipped out and settling, brine poured, glass scattered on stone.
    lay0: [2, 0.7, (d, r, v) => { thump(d, 0, 150 - v * 10, 55, 0.7, 0.05); bits(d, r, { many: 9, long: 0.22, low: 500, high: 1700, a: 0.45, tau: 0.014 }); noise(d, { at: 0.08, a: 0.45, up: 0.05, hold: 0.1, tau: 0.16, high: 3200 }); }],
    lay1: [2, 0.8, (d, r) => { noise(d, { a: 0.8, up: 0.02, hold: 0.05, tau: 0.12, low: 3000, to: 700, slide: 0.16 }); bubbles(d, r, 0.06, 6, 0.3, 0.45); }, true],
    lay2: [2, 0.6, (d, r) => { bits(d, r, { many: 11, long: 0.3, low: 2600, high: 7200, a: 0.45, tau: 0.03 }); ring(d, 0.02, [[2960, 0.35, 0.05], [4410, 0.25, 0.035]]); }],
    // One goes off under somebody: a coal spits, a foot slaps the wet, a spike snaps.
    trap0: [3, 0.4, (d, r, v) => { noise(d, { a: 0.9, up: 0.002, hold: 0.02, tau: 0.07, high: 2400, to: 5200, slide: 0.1 }); bits(d, r, { many: 4, long: 0.1, low: 900, high: 2400, a: 0.4, tau: 0.01 }); thump(d, 0, 170 - v * 12, 70, 0.4, 0.03); }],
    trap1: [3, 0.45, (d, r, v) => { thump(d, 0, 230 - v * 15, 95, 0.55, 0.035); noise(d, { a: 0.8, up: 0.003, tau: 0.06, low: 3400, to: 1100, slide: 0.08 }); bubbles(d, r, 0.03, 3, 0.12, 0.4); }],
    trap2: [3, 0.35, (d, r, v) => { noise(d, { a: 0.8, up: 0.0004, tau: 0.006, high: 4200 }); ring(d, 0, [[3140 + v * 260, 0.5, 0.03], [5020 + v * 300, 0.3, 0.02]]); bits(d, r, { many: 5, long: 0.12, low: 3000, high: 8000, a: 0.35, tau: 0.02 }); }],
    // The last of one is used up, and what is left of it is swept away.
    worn: [2, 0.5, (d) => { noise(d, { a: 0.6, up: 0.03, tau: 0.12, band: 1500, to: 500, slide: 0.2, q: 0.7 }); tone(d, { at: 0.02, f: 520, to: 260, slide: 0.12, a: 0.25, up: 0.01, tau: 0.1, wave: 'tri' }); }],
  };

  // Loops, longer than they need to be: the end is faded into the beginning, so nobody hears the seam.
  const LOOPS = {
    sea: [11, (d, r) => {
      const deep = new Filter().set(340, 0.6), foam = new Filter().set(2400, 0.5), long = 11, shift = r() * 0.5;
      for (let i = 0; i < d.length; i++) {
        const t = i / RATE, x = hiss() * 2 - 1, one = 0.5 + 0.5 * Math.sin((2 * t / long + shift) * TAU), two = 0.5 + 0.5 * Math.sin((3 * t / long + 0.3) * TAU);
        deep.run(x); foam.run(x);
        d[i] = deep.low * (0.35 + 0.65 * one * one) + foam.mid * 0.5 * Math.pow(one * 0.7 + two * 0.3, 5);
      }
    }],
    rain: [5, (d, r) => {
      const veil = new Filter().set(3600, 0.5), roof = new Filter().set(900, 0.6);
      for (let i = 0; i < d.length; i++) { const x = hiss() * 2 - 1; veil.run(x); roof.run(x); d[i] = veil.high * 0.35 + roof.mid * 0.12; }
      for (let i = 0; i < 190; i++) { const f = 1400 + r() * 3800, at = hiss() * (d.length / RATE - 0.05); tone(d, { at, f, to: f * 1.3, slide: 0.01, a: 0.05 + 0.25 * hiss() * hiss(), up: 0.0008, tau: 0.007 }); }
    }],
  };
  const SEAM = 0.8;

  // One syllable out of a mouth. pitch: how high they speak. Small people have small mouths.
  const MOUTHS = [[760, 1250, 2600], [430, 2050, 2800], [320, 2400, 3100], [500, 950, 2500], [360, 820, 2400]]; // ah eh ee oh oo
  function syllable(d, r, pitch, mouth) {
    const size = Math.pow(pitch / 210, 0.28), bands = MOUTHS[mouth].map((f, i) => new Filter().set(f * size, [7, 10, 9][i])), loud = [1, 0.6, 0.25], lips = new Filter().set(300, 0.8), long = d.length / RATE - 0.02;
    let p = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / RATE, step = pitch * (1 + 0.1 * Math.sin(Math.PI * t / long)) / RATE, x = WAVES.saw(p, step) + (hiss() - 0.5) * 0.25, open = Math.min(1, t / 0.022);
      p += step; if (p >= 1) p -= 1;
      let y = 0;
      for (let k = 0; k < 3; k++) { bands[k].run(x); y += bands[k].mid * loud[k]; }
      lips.run(x);
      d[i] = (y * open + lips.low * 0.5 * (1 - open)) * Math.min(1, t / 0.006) * Math.max(0, Math.min(1, (long - t) / 0.03));
    }
  }

  // ---- finishing ----------------------------------------------------------------------
  // How loud an ear would call it: the loudest 80 thousandths of a second, with the very low counted less and the high more.
  function loudness(channels) {
    const size = Math.round(0.08 * RATE);
    let most = 0;
    for (const d of channels) {
      const floor = new Filter().set(90, 0.6), air = new Filter().set(1700, 0.6);
      let sum = 0;
      const held = new Float32Array(size);
      for (let i = 0; i < d.length; i++) {
        floor.run(d[i]); air.run(floor.high);
        const x = floor.high + 0.55 * air.high, e = x * x;
        sum += e - held[i % size]; held[i % size] = e;
        if (sum > most) most = sum;
      }
    }
    return Math.sqrt(most / size);
  }
  const EVEN = 0.1, PEAK = 1.5; // everything comes out equally loud, so the table in sound.js means what it says
  function finish(channels, loop) {
    for (const d of channels) {
      const floor = new Filter().set(28, 0.7), tail = Math.round(d.length * 0.25);
      for (let i = 0; i < d.length; i++) { floor.run(d[i]); d[i] = floor.high; }
      if (!loop) for (let i = 0; i < tail; i++) d[d.length - 1 - i] *= Math.sin(Math.PI / 2 * i / tail);
    }
    const level = loudness(channels) || 1;
    let peak = 0;
    for (const d of channels) for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    const scale = Math.min(EVEN / level, PEAK / (peak || 1));
    for (const d of channels) for (let i = 0; i < d.length; i++) d[i] *= scale;
    return channels;
  }

  // Every name there is: `pop.3` a sound, `marimba:69` an instrument at a pitch, `drum:kick`, `loop:sea`, `vox:280:2` a syllable, `room` the echo.
  function render(name) {
    const seed = seedOf(name), sheet = (seconds) => new Float32Array(Math.ceil(seconds * RATE));
    const both = (seconds, make, wide) => (wide ? [1, 2] : [1]).map((side) => { hiss = dice(seed + side * 7919); const d = sheet(seconds); make(d, dice(seed)); return d; });
    if (name === 'room') {
      // A small square with stone walls: a few walls answer, then it goes dull and dies.
      return [1, 2].map((side) => {
        const r = dice(seed + side), d = sheet(1.15), dull = new Filter();
        for (let i = 0; i < d.length; i++) { const t = i / RATE; if (!(i & 31)) dull.set(700 + 6500 * Math.exp(-t * 5), 0.6); dull.run(r() * 2 - 1); d[i] = dull.low * Math.exp(-t / 0.2) * Math.min(1, t / 0.012) * 0.5; }
        for (let k = 0; k < 7; k++) d[Math.round((0.009 + r() * 0.05) * RATE)] += (r() < 0.5 ? -1 : 1) * (0.8 - k * 0.08);
        let sum = 0;
        for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
        for (let i = 0; i < d.length; i++) d[i] /= Math.sqrt(sum);
        return d;
      });
    }
    const [kind, which, extra] = name.split(':');
    if (kind === 'drum') return finish(both(DRUMS[which][0], DRUMS[which][1], which === 'crash'));
    if (kind === 'vox') return finish(both(0.12, (d, r) => syllable(d, r, +which, +extra)));
    if (kind === 'loop') {
      const [long, make] = LOOPS[which], seam = Math.round(SEAM * RATE), size = Math.round(long * RATE);
      return finish(both(long + SEAM, make, true).map((d) => {
        const out = d.slice(0, size);
        for (let i = 0; i < seam; i++) { const k = i / seam; out[i] = d[i] * Math.sqrt(k) + d[size + i] * Math.sqrt(1 - k); }
        return out;
      }), true);
    }
    if (ROOTS[kind]) return finish(both(LONG[kind], (d) => PLAYS[kind](d, 0, hz(+which), HELD[kind] || 0.3, 1)));
    const [sound, variant] = name.split('.'), [, seconds, make, wide] = SOUNDS[sound];
    return finish(both(seconds, (d, r) => make(d, r, +variant || 0), wide));
  }

  const names = [];
  for (const name of Object.keys(SOUNDS)) for (let v = 0; v < SOUNDS[name][0]; v++) names.push(name + '.' + v);
  for (const name of Object.keys(DRUMS)) names.push('drum:' + name);
  for (const name of Object.keys(ROOTS)) for (const note of ROOTS[name]) names.push(name + ':' + note);
  for (const name of Object.keys(LOOPS)) names.push('loop:' + name);

  const kit = { RATE, ROOTS, MOUTHS: MOUTHS.length, names, render, loudness, many: (name) => SOUNDS[name][0] };
  if (typeof root.document === 'undefined' && typeof root.importScripts === 'function') {
    root.onmessage = ({ data }) => {
      for (const name of data) { const channels = render(name); root.postMessage({ name, channels }, channels.map((d) => d.buffer)); }
    };
  } else (root.TD = root.TD || {}).kit = kit;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : globalThis);
