// Small sounds made on the spot. Nothing starts until the player touches something.
(function (root) {
  const TD = root.TD = root.TD || {};
  const KEY = 'tower-defence.sound';
  const OPEN = 19000, MUFFLED = 520; // the highest pitch that gets through, normally and in slow motion
  let ctx = null, out = null, veil = null, hiss = null; // veil: what muffles everything in slow motion; hiss: a second of noise
  let hushed = 0;
  let on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* private browsing */ }

  function ready() {
    if (!on) return false;
    try {
      if (!ctx) {
        const Audio = root.AudioContext || root.webkitAudioContext;
        if (!Audio) return false;
        ctx = new Audio();
        out = ctx.createGain();
        out.gain.value = 0.22;
        veil = ctx.createBiquadFilter();
        veil.type = 'lowpass';
        veil.frequency.value = OPEN;
        veil.Q.value = 0.5;
        out.connect(veil); veil.connect(ctx.destination);
        hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = hiss.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    } catch (e) { return false; }
  }

  function tone(from, to, length, wave, level, delay) {
    const t = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain); gain.connect(out);
    osc.start(t); osc.stop(t + length + 0.02);
  }

  // A burst of noise round one pitch that slides: cracks, thuds, steam and water.
  function rush(from, to, length, narrow, level, delay) {
    const t = ctx.currentTime + (delay || 0);
    const source = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = hiss; source.loop = true;
    band.type = 'bandpass'; band.Q.value = narrow;
    band.frequency.setValueAtTime(from, t);
    band.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(band); band.connect(gain); gain.connect(out);
    source.start(t, Math.random() * 0.5); source.stop(t + length + 0.02);
  }

  // In a fight the same thing happens many times a second: let only so many be heard.
  const heard = {};
  function often(what, gap) {
    const now = performance.now();
    if (now - (heard[what] || 0) < gap || !ready()) return false;
    heard[what] = now;
    return true;
  }

  // Pops in quick succession climb a scale, and dance about at the top of it until there is a gap.
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  let chain = 0, lastPop = 0;

  TD.sound = {
    // A layer pops: a dry click and a round little note. The outer layers are a shade deeper.
    pop(tier, big) {
      if (big) {
        if (!often('big', 120)) return;
        tone(210, 48, 0.4, 'triangle', 1);
        tone(620, 90, 0.18, 'square', 0.14);
        return;
      }
      if (!often('pop', 36)) return;
      const now = performance.now();
      chain = now - lastPop < 420 ? chain + 1 : 0;
      lastPop = now;
      const step = chain < SCALE.length * 2 ? chain >> 1 : SCALE.length - 1 - [0, 2, 1, 3][chain % 4];
      const base = 340 * [1, 1.06, 1, 0.94, 0.89][tier] * Math.pow(2, SCALE[step] / 12);
      tone(base, base * 1.5, 0.055, 'triangle', 0.42);
      tone(base * 4.2, base * 2, 0.014, 'square', 0.05);
    },
    // The Lamplighter's pole, a unit being hit, one going down, one being healed, and DP out of a lantern.
    jab() { if (often('jab', 120)) tone(520, 240, 0.07, 'triangle', 0.26); },
    wound() { if (often('wound', 160)) { tone(170, 90, 0.1, 'square', 0.1); tone(120, 60, 0.12, 'triangle', 0.35); } },
    // Somebody is nearly down: two soft notes, falling.
    alert() { if (often('alert', 600)) { tone(932, 930, 0.16, 'sine', 0.34); tone(698, 696, 0.26, 'sine', 0.3, 0.13); } },
    fall() { if (often('fall', 200)) { tone(500, 90, 0.5, 'triangle', 0.6); tone(250, 45, 0.6, 'sawtooth', 0.14, 0.05); } },
    heal() { if (often('heal', 320)) { tone(784, 790, 0.16, 'sine', 0.22); tone(1175, 1182, 0.22, 'sine', 0.18, 0.07); } },
    dew() { if (often('dew', 260)) { tone(880, 1320, 0.08, 'sine', 0.2); tone(1760, 1770, 0.12, 'sine', 0.1, 0.06); } },
    // The Landlord's airship: two long, low horns.
    boss() { if (ready()) for (const at of [0, 0.62]) { tone(98, 92, 0.55, 'sawtooth', 0.34, at); tone(147, 139, 0.55, 'sawtooth', 0.22, at); } },
    won() { if (ready()) [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((note, i) => tone(note, note * 1.003, i === 7 ? 1.2 : 0.3, 'triangle', 0.4, i * 0.12)); },
    // A Doorman's door cracks like a dropped plate: two dry snaps, then the bits landing.
    burst() {
      if (!often('burst', 80)) return;
      rush(3800, 1500, 0.07, 1.5, 0.9); rush(2600, 900, 0.1, 2, 0.6, 0.035);
      tone(300, 55, 0.24, 'triangle', 0.5);
      [3100, 2350, 3700].forEach((note, i) => tone(note, note * 0.97, 0.05, 'triangle', 0.13, 0.07 + i * 0.045));
    },
    bolt() { if (often('bolt', 75)) tone(1250, 520, 0.05, 'triangle', 0.13); },
    rail() {
      if (!often('rail', 110)) return;
      tone(1900, 210, 0.2, 'sawtooth', 0.13);
      tone(2600, 900, 0.12, 'sine', 0.16);
    },
    // The heavy ones are felt more than heard: a low thud with some grit in it.
    slam() { if (often('slam', 110)) { tone(120, 36, 0.26, 'sine', 1); tone(210, 60, 0.09, 'triangle', 0.4); rush(320, 90, 0.14, 0.8, 0.7); } },
    lob() { if (often('lob', 120)) { tone(180, 420, 0.14, 'sine', 0.34); rush(260, 700, 0.1, 1, 0.3); } },
    blast() { if (often('blast', 90)) { tone(150, 32, 0.34, 'sine', 1); rush(900, 120, 0.22, 0.7, 0.9); tone(900, 180, 0.09, 'sawtooth', 0.08); } },
    pulse() { if (often('pulse', 200)) tone(1480, 1180, 0.22, 'sine', 0.12); },
    // A bolt off a Doorman's door, and off iron: notes that do not fit together, ringing on.
    clink() { if (often('clink', 90)) { [3136, 4699, 6271].forEach((note, i) => tone(note, note * 0.998, 0.16 - i * 0.04, 'sine', 0.13 - i * 0.035)); rush(6200, 5200, 0.014, 3, 0.2); } },
    iron() { if (often('clink', 90)) { [1870, 2793, 4217, 5340].forEach((note, i) => tone(note, note * 0.995, 0.26 - i * 0.045, 'sine', 0.2 - i * 0.035)); rush(5200, 4200, 0.02, 3, 0.4); } },
    // The wheel opens on a tile: a latch, and a small chime.
    lock() { if (ready()) { tone(1900, 1500, 0.02, 'square', 0.14); tone(1319, 1321, 0.28, 'sine', 0.3, 0.02); tone(1976, 1979, 0.34, 'sine', 0.2, 0.07); } },
    gust() { if (often('gust', 160)) { rush(420, 1300, 0.22, 0.9, 0.6); tone(260, 520, 0.14, 'sine', 0.14); } },
    splash() { if (often('splash', 160)) { rush(1600, 320, 0.4, 0.8, 0.8); tone(420, 90, 0.24, 'sine', 0.5); [700, 980, 860].forEach((note, i) => tone(note, note * 1.5, 0.05, 'sine', 0.16, 0.16 + i * 0.07)); } },
    // An Ember Slinger takes aim: two soft chirps, and a fuse hissing upwards.
    aim() { if (often('aim', 260)) { for (const at of [0, 0.11]) tone(1480, 1760, 0.07, 'sine', 0.2, at); rush(1800, 5200, 0.5, 3, 0.16, 0.1); } },
    // Two elements meeting on one enemy.
    steam() { if (often('steam', 180)) { rush(2400, 5600, 0.42, 0.8, 0.5); tone(160, 60, 0.2, 'sine', 0.6); } },
    shatter() { if (often('shatter', 180)) [2637, 3520, 4186, 3136].forEach((note, i) => tone(note, note * 0.98, 0.14, 'triangle', 0.16, i * 0.028)); },
    freeze() { if (often('freeze', 220)) { tone(2093, 1046, 0.3, 'sine', 0.22); tone(3136, 3130, 0.5, 'sine', 0.1, 0.05); rush(6000, 3000, 0.16, 2, 0.24); } },
    // Ember and Starlight: a match struck, and a warm chord opening over it.
    solar() { if (often('solar', 200)) { rush(900, 4200, 0.26, 0.9, 0.42); [587, 880, 1175].forEach((note, i) => tone(note, note * 1.01, 0.34, 'triangle', 0.2, 0.03 + i * 0.03)); } },
    // Reactions in quick succession: one small bell each, a step higher up the scale. step: 0 to 4.
    combo(step) { if (often('combo', 70)) { const note = 784 * Math.pow(2, SCALE[step] / 12); tone(note, note * 1.002, 0.22, 'sine', 0.15, 0.03); } },
    // A unit is pushed for a moment; one lands hard enough for the ground to feel it.
    surge() { if (often('surge', 120)) { tone(220, 880, 0.16, 'triangle', 0.4); tone(1175, 1180, 0.2, 'sine', 0.2, 0.1); } },
    thud() { if (often('thud', 140)) { tone(140, 40, 0.24, 'sine', 0.9); rush(500, 120, 0.16, 0.8, 0.5); } },
    // One coin of the town's gold lands in the purse. step: which one, from 0.
    haul(step) { if (ready()) { const note = 1568 * Math.pow(2, SCALE[Math.min(step, 7)] / 24); tone(note, note * 1.002, 0.1, 'triangle', 0.12); tone(note * 1.5, note * 1.502, 0.14, 'sine', 0.06, 0.03); } },
    reroll() { if (ready()) for (let i = 0; i < 5; i++) rush(1400 + i * 260, 900, 0.04, 1.2, 0.3, i * 0.035); },
    // Two players did something together; then the same, but all at once and with everything in it.
    assist() { if (often('assist', 260)) { tone(1047, 1049, 0.09, 'triangle', 0.2); tone(1568, 1571, 0.16, 'triangle', 0.2, 0.06); } },
    link(many) {
      if (!ready()) return;
      const notes = [220, 277, 330, 440, 554, 659].slice(0, 3 + Math.min(3, many));
      notes.forEach((note, i) => { tone(note, note * 1.002, 1.1, 'sawtooth', 0.13, i * 0.035); tone(note * 2, note * 2.004, 0.9, 'triangle', 0.16, i * 0.035); });
      tone(70, 34, 0.7, 'sine', 1);
    },
    save() { if (often('save', 300)) [784, 988, 1319].forEach((note, i) => tone(note, note * 1.002, 0.24, 'sine', 0.3, i * 0.06)); },
    // The Flood Bell, a sluice going over, something paid for, and the star's own last stand.
    bell() { if (ready()) { [147, 294, 371, 523, 698].forEach((note, i) => tone(note, note * 0.996, 2.4 - i * 0.32, 'sine', 0.55 - i * 0.09)); rush(900, 300, 0.05, 1, 0.5); } },
    sluice() { if (ready()) { for (let i = 0; i < 4; i++) tone(190 - i * 14, 120, 0.05, 'square', 0.14, i * 0.07); rush(300, 1100, 0.7, 0.7, 0.5, 0.18); } },
    coin() { if (often('coin', 60)) { tone(1568, 1571, 0.06, 'square', 0.07); tone(2093, 2097, 0.18, 'triangle', 0.24, 0.05); } },
    flare() { if (ready()) { tone(110, 1760, 0.5, 'sawtooth', 0.22); [1047, 1319, 1568, 2093].forEach((note, i) => tone(note, note * 1.004, 0.9, 'sine', 0.26, 0.3 + i * 0.04)); rush(300, 4000, 0.6, 0.6, 0.5); } },
    // Three cards are dealt, and one of them is taken.
    deal() { if (ready()) for (let i = 0; i < 3; i++) { rush(2200, 900, 0.07, 1, 0.5, i * 0.11); tone(523 * [1, 1.26, 1.5][i], 523 * [1, 1.26, 1.5][i], 0.3, 'sine', 0.2, i * 0.11); } },
    relic() { if (ready()) [392, 587, 784, 1175].forEach((note, i) => tone(note, note * 1.003, 0.5, 'triangle', 0.3, i * 0.07)); },
    early() { if (ready()) for (const at of [0, 0.16]) { tone(392, 396, 0.13, 'sawtooth', 0.16, at); tone(587, 592, 0.13, 'triangle', 0.3, at); } },
    emote() { if (often('emote', 120)) { tone(660, 990, 0.08, 'triangle', 0.3); tone(990, 1320, 0.1, 'triangle', 0.24, 0.07); } },
    // Somebody says something short. Not words: a few little vowels at their own pitch.
    voice(pitch, parts) {
      if (!often('voice', 500)) return;
      for (let i = 0; i < parts; i++) {
        const note = pitch * (1 + 0.16 * Math.sin(i * 2.3 + pitch)) * (i === parts - 1 ? 1.14 : 1);
        tone(note, note * (i % 2 ? 0.9 : 1.1), 0.075, 'sawtooth', 0.07, i * 0.085);
        tone(note * 2, note * (i % 2 ? 2.3 : 1.8), 0.07, 'triangle', 0.15, i * 0.085);
      }
    },
    // Everything sounds as if under water while time crawls. much: 0 to 1.
    hush(much) {
      const want = Math.round(much * 20) / 20;
      if (!ctx || want === hushed) return;
      hushed = want;
      veil.frequency.setTargetAtTime(OPEN * Math.pow(MUFFLED / OPEN, want), ctx.currentTime, 0.05);
    },
    slip() { if (often('slip', 260)) tone(420, 880, 0.12, 'triangle', 0.3); },
    // A charge ring fills up; then it is let go.
    full() { if (often('full', 200)) { tone(660, 664, 0.12, 'triangle', 0.3); tone(990, 996, 0.2, 'triangle', 0.3, 0.08); } },
    drive() {
      if (!often('drive', 120)) return;
      tone(90, 620, 0.12, 'sawtooth', 0.25);
      tone(760, 52, 0.55, 'sawtooth', 0.3, 0.1);
      tone(1980, 500, 0.3, 'sine', 0.3, 0.1);
    },
    upgrade() { if (ready()) [494, 659, 988].forEach((note, i) => tone(note, note * 1.004, 0.2, 'triangle', 0.4, i * 0.06)); },
    no() { if (often('no', 150)) tone(210, 160, 0.12, 'square', 0.1); },
    // The Sky Clock stops: two ticks, then a long bell.
    clock() {
      if (!ready()) return;
      tone(1700, 1500, 0.03, 'square', 0.2); tone(1300, 1200, 0.03, 'square', 0.2, 0.12);
      tone(392, 390, 1.6, 'sine', 0.6, 0.24); tone(1176, 1170, 1.1, 'sine', 0.2, 0.24);
    },
    leak() { if (often('leak', 140)) { tone(330, 150, 0.32, 'square', 0.14); tone(196, 90, 0.4, 'triangle', 0.6); } },
    // The doors breathe in.
    breath() {
      if (!ready()) return;
      tone(58, 190, 1.6, 'sawtooth', 0.2);
      tone(90, 420, 1.6, 'sine', 0.3);
    },
    cleared() { if (ready()) [523, 659, 784, 1047].forEach((note, i) => tone(note, note * 1.003, 0.4, 'triangle', 0.36, i * 0.09)); },
    lost() { if (ready()) [440, 349, 262, 175].forEach((note, i) => tone(note, note * 0.97, 0.6, 'triangle', 0.5, i * 0.2)); },
    get on() { return on; },
    toggle() {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* private browsing */ }
      if (on) this.hop(0.3);
      return on;
    },
    // A hop that lands higher on higher ground.
    hop(height) {
      if (!ready()) return;
      const base = 300 + height * 420;
      tone(base, base * 1.7, 0.11, 'triangle', 0.55);
      tone(base * 2.6, base * 2.2, 0.06, 'sine', 0.28, 0.1);
    },
    // A unit lands (thunk, then its core lights up), turns, or is taken back.
    place() {
      if (!ready()) return;
      tone(170, 62, 0.16, 'triangle', 0.9);
      tone(420, 840, 0.2, 'sine', 0.35, 0.09);
      tone(1260, 1280, 0.24, 'sine', 0.16, 0.2);
    },
    turn() {
      if (!ready()) return;
      tone(620, 480, 0.05, 'square', 0.12);
      tone(740, 700, 0.06, 'triangle', 0.35, 0.05);
    },
    // A unit is lifted out of the tray: the town holds its breath.
    lift() {
      if (!ready()) return;
      tone(520, 180, 0.34, 'sine', 0.4);
      tone(300, 620, 0.1, 'triangle', 0.3);
    },
    take() {
      if (!ready()) return;
      tone(760, 240, 0.2, 'triangle', 0.45);
    },
    // A page of the story: paper flicked, then three glass notes. The last page gets two more.
    page(last) {
      if (!ready()) return;
      tone(1900, 700, 0.05, 'square', 0.05);
      const notes = last ? [523, 659, 784, 988, 1319] : [587, 740, 1109];
      notes.forEach((note, i) => tone(note, note * 1.003, 0.6, 'sine', 0.34, 0.05 + i * 0.11));
    },
    ping() {
      if (!ready()) return;
      tone(880, 872, 0.5, 'sine', 0.5);
      tone(1320, 1310, 0.42, 'sine', 0.28, 0.07);
    },
    hello() {
      if (!ready()) return;
      tone(520, 526, 0.16, 'triangle', 0.4);
      tone(780, 788, 0.24, 'triangle', 0.4, 0.1);
    },
  };
})(window);
