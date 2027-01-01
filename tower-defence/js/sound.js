// Small sounds made on the spot. Nothing starts until the player touches something.
(function (root) {
  const TD = root.TD = root.TD || {};
  const KEY = 'tower-defence.sound';
  let ctx = null, out = null;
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
        out.connect(ctx.destination);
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
    burst() {
      if (!often('burst', 80)) return;
      tone(300, 55, 0.26, 'sawtooth', 0.3);
      tone(1500, 500, 0.14, 'triangle', 0.3);
    },
    bolt() { if (often('bolt', 75)) tone(1250, 520, 0.05, 'triangle', 0.13); },
    rail() {
      if (!often('rail', 110)) return;
      tone(1900, 210, 0.2, 'sawtooth', 0.13);
      tone(2600, 900, 0.12, 'sine', 0.16);
    },
    slam() { if (often('slam', 110)) tone(140, 44, 0.17, 'triangle', 0.6); },
    lob() { if (often('lob', 120)) tone(180, 420, 0.14, 'sine', 0.34); },
    blast() { if (often('blast', 90)) { tone(230, 42, 0.24, 'triangle', 0.6); tone(900, 180, 0.09, 'sawtooth', 0.1); } },
    pulse() { if (often('pulse', 200)) tone(1480, 1180, 0.22, 'sine', 0.12); },
    // A bolt off a Doorman's door.
    clink() { if (often('clink', 90)) tone(2300, 1900, 0.06, 'square', 0.05); },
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
