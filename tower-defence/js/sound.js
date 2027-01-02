// The mixing desk: what is heard, how loud, from which side, and what makes room for what.
// kit.js draws the samples and music.js is the band. Nothing starts until the player touches something.
(function (root) {
  const TD = root.TD = root.TD || {}, kit = TD.kit;
  const KEY = 'tower-defence.sound';
  const OPEN = 19000, MUFFLED = 520; // the highest pitch that gets through, normally and in slow motion
  const LABELS = { on: 'Sound on', quiet: 'Music off', off: 'Sound off' }, AFTER = { on: 'quiet', quiet: 'off', off: 'on' };
  let mode = 'on';
  try { const kept = localStorage.getItem(KEY); if (LABELS[kept]) mode = kept; } catch (e) { /* private browsing */ }

  // name: [decibels, the least milliseconds between two of them, where it goes]. Every sample is equally loud to
  // begin with, so this table is the whole mix. world: on the board, muffled in slow motion. big: the same, with
  // more echo, and the band ducks. front: under your finger, always clear.
  const MIX = {
    pop: [-5, 0, 'world'], crackle: [-3, 120, 'world'], spark: [-17, 55, 'world'], clay: [-11, 55, 'world'], drum: [-11, 60, 'world'], burst: [-5, 80, 'world'], bang: [-1, 130, 'big'], boom: [4, 250, 'big'],
    clink: [-17, 70, 'world'], iron: [-11, 90, 'world'], leak: [0, 160, 'big'], slip: [-13, 260, 'world'],
    bolt: [-17, 60, 'world'], rail: [-11, 110, 'world'], jab: [-14, 110, 'world'], slam: [-8, 110, 'world'], lob: [-12, 110, 'world'], blast: [-5, 90, 'world'], pulse: [-20, 220, 'world'], gust: [-14, 160, 'world'],
    toss: [-13, 110, 'world'], slipup: [-12, 170, 'world'], harpoon: [-8, 110, 'world'], chime: [-20, 260, 'world'],
    splash: [-5, 160, 'world'], aim: [-16, 260, 'world'], steam: [-8, 180, 'world'], shatter: [-9, 150, 'world'], freeze: [-10, 220, 'world'], solar: [-7, 180, 'world'],
    wound: [-13, 140, 'world'], alert: [-8, 600, 'world'], fall: [-4, 200, 'world'], heal: [-20, 320, 'world'], dew: [-20, 260, 'world'], assist: [-16, 260, 'world'], save: [-8, 300, 'world'],
    full: [-12, 200, 'world'], surge: [-7, 120, 'world'], thud: [-6, 120, 'world'], combo: [-12, 70, 'world'], drive: [1, 120, 'big'], link: [4, 0, 'big'], flare: [4, 0, 'big'],
    breath: [-6, 0, 'world'], early: [-5, 0, 'world'], boss: [2, 0, 'big'], cleared: [-2, 0, 'big'], won: [1, 0, 'big'], lost: [0, 0, 'big'], bell: [1, 0, 'big'], sluice: [-6, 0, 'world'], clock: [-3, 0, 'big'],
    lay: [-7, 0, 'front'], trap: [-15, 70, 'world'], worn: [-12, 150, 'world'],
    tap: [-15, 40, 'front'], hop: [-14, 0, 'front'], lift: [-9, 0, 'front'], place: [-3, 0, 'front'], land: [-9, 0, 'front'], turn: [-13, 30, 'front'], lock: [-12, 0, 'front'], no: [-10, 150, 'front'], take: [-8, 0, 'front'],
    upgrade: [-5, 0, 'front'], crest: [-5, 0, 'front'], coin: [-13, 60, 'front'], deal: [-7, 0, 'front'], reroll: [-8, 120, 'front'], haul: [-17, 25, 'front'], relic: [-6, 0, 'front'], emote: [-9, 120, 'front'], ping: [-9, 0, 'front'], page: [-9, 0, 'front'], pages: [-8, 0, 'front'], hello: [-9, 0, 'front'],
  };
  const LOUDEST = 1.1, BAND = 0.85, SEA = 0.07, RAIN = 0.11; // the whole lot, the band, and what the harbour does by itself
  const VOICES = 44; // more at once than this and the small ones are left out
  const SMALL = -7; // below this is small
  const decibels = (db) => Math.pow(10, db / 20);
  const any = (from, to) => from + Math.random() * (to - from);

  // ---- samples -----------------------------------------------------------------------
  // Drawn by a worker while the title is up. Whatever is wanted sooner is drawn on the spot, if it is short.
  const drawn = new Map(), SLOW = new Set(['won', 'link', 'flare', 'boss', 'lost', 'cleared', 'boom', 'bell', 'drive', 'loop:sea', 'loop:rain']);
  let drawing = true;
  function keep(name, channels) {
    if (drawn.has(name)) return;
    const buffer = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate: kit.RATE });
    channels.forEach((d, i) => buffer.copyToChannel(d, i));
    drawn.set(name, buffer);
  }
  function take(name) {
    if (!drawn.has(name)) { if (drawing && SLOW.has(name.split('.')[0])) return null; keep(name, kit.render(name)); }
    return drawn.get(name);
  }
  const SOON = ['hello', 'tap', 'place', 'lift', 'turn', 'marimba', 'keys', 'bass', 'drum', 'uke', 'pop', 'crackle', 'pan', 'bolt', 'jab', 'breath'];
  function draw() {
    const rank = (name) => { const at = SOON.indexOf(name.split(/[.:]/)[0]); return at < 0 ? SOON.length : at; };
    const names = [...kit.names].sort((a, b) => rank(a) - rank(b));
    const byHand = () => { // no workers here (a page opened from disk): one at a time, in between frames
      const name = names.shift();
      if (!name) { drawing = false; return; }
      if (!drawn.has(name)) keep(name, kit.render(name));
      setTimeout(byHand, 25);
    };
    try {
      const worker = new Worker(document.querySelector('script[src*="js/kit.js"]').src);
      let left = names.length;
      worker.onmessage = ({ data }) => { keep(data.name, data.channels); if (!--left) { drawing = false; worker.terminate(); } };
      worker.onerror = (event) => { event.preventDefault(); worker.terminate(); byHand(); };
      worker.postMessage(names);
    } catch (e) { byHand(); }
  }
  if (root.AudioBuffer) { if (document.readyState === 'complete') setTimeout(draw, 300); else addEventListener('load', () => setTimeout(draw, 300)); }

  // ---- the desk ------------------------------------------------------------------------
  let ctx = null, touched = false, broken = false, live = 0, veil = null, duck = null, all = null, air = {};
  const bus = {};
  const fader = (value, to) => { const gain = ctx.createGain(); gain.gain.value = value; gain.connect(to); return gain; };
  function build() {
    const Audio = root.AudioContext || root.webkitAudioContext;
    if (!Audio || !root.AudioBuffer) return false;
    ctx = new Audio({ latencyHint: 'interactive' });
    // A hundred pops and a bell at once still have to come out of two small speakers.
    const lid = ctx.createDynamicsCompressor();
    lid.threshold.value = -9; lid.knee.value = 8; lid.ratio.value = 14; lid.attack.value = 0.002; lid.release.value = 0.14;
    // What still gets past it is rounded off below full, so nothing ever crackles. Anything quieter goes straight through.
    const roof = ctx.createWaveShaper(), bend = new Float32Array(4097), STRAIGHT = 0.6, TOP = 0.86;
    for (let i = 0; i < bend.length; i++) { const x = (i / 2048 - 1) * 4, much = Math.abs(x); bend[i] = Math.sign(x) * (much < STRAIGHT ? much : STRAIGHT + (TOP - STRAIGHT) * Math.tanh((much - STRAIGHT) / (TOP - STRAIGHT))); }
    roof.curve = bend;
    lid.connect(fader(0.25, roof)); // its curve reaches four times as far as the speakers do
    roof.connect(ctx.destination);
    // Less boom and more snap: most people hear this through a laptop or a phone.
    let to = lid;
    for (const [type, pitch, db] of [['highshelf', 3200, 4], ['lowshelf', 170, -6], ['highpass', 38, 0]]) {
      const tilt = ctx.createBiquadFilter();
      tilt.type = type; tilt.frequency.value = pitch; tilt.gain.value = db;
      tilt.connect(to); to = tilt;
    }
    all = fader(LOUDEST, to);
    veil = ctx.createBiquadFilter();
    veil.type = 'lowpass'; veil.frequency.value = OPEN; veil.Q.value = 0.5;
    veil.connect(all);
    const room = ctx.createConvolver();
    room.normalize = false;
    const walls = kit.render('room'), echo = ctx.createBuffer(walls.length, walls[0].length, ctx.sampleRate); // an echo has to run at the sound card's own speed
    walls.forEach((d, i) => echo.copyToChannel(d, i));
    room.buffer = echo;
    room.connect(veil);
    bus.world = fader(1, veil); bus.world.connect(fader(0.16, room));
    bus.big = fader(1, veil); bus.big.connect(fader(0.3, room));
    bus.front = fader(1, all); bus.front.connect(fader(0.1, room));
    duck = fader(1, veil);
    bus.band = fader(BAND, duck); bus.band.connect(fader(0.07, room));
    return true;
  }
  const running = () => mode !== 'off' && !broken && !!ctx && ctx.state === 'running';
  // Browsers want a touch before they make a sound. Also brings it back after a phone call, or from another tab.
  function wake() {
    touched = true;
    if (mode === 'off' || broken || document.hidden) return;
    try {
      if (!ctx && !build()) return;
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      if (mode === 'on') TD.band.begin(ctx, bus.band, take); else TD.band.stop();
    } catch (error) { // no sound card, or none left: play on in silence
      broken = true;
      console.warn('No sound.', error);
      TD.band.stop();
    }
  }
  for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => { if (!touched || (ctx && ctx.state !== 'running')) wake(); }, true);
  document.addEventListener('visibilitychange', () => {
    if (!ctx) { if (touched) wake(); return; }
    if (document.hidden) ctx.suspend().catch(() => {}); else if (touched) wake();
  });
  function ready() {
    if (mode === 'off' || !touched || broken || document.hidden) return false;
    if (!ctx) wake();
    return !!ctx && !broken;
  }

  let side = 0, near = 1; // where the thing being heard right now is: -1 left to 1 right, and how close
  let busy = 0, busyAt = 0, frontAt = 0;
  const last = {}, heard = {};
  // In a fight the same thing happens many times a second: let only so many be heard.
  function often(what, gap) {
    const now = performance.now();
    if (now - (heard[what] || -1e9) < gap) return false;
    heard[what] = now;
    return true;
  }
  function play(name, { as = name, db = 0, rate = 1, loose = 0.05, delay = 0, pan = null } = {}) {
    if (!ready()) return;
    const [level, gap, where] = MIX[as], loud = level + db, many = kit.many(name);
    if (gap && !often(name, gap)) return;
    if (live > VOICES && loud < SMALL) return;
    let which = Math.floor(Math.random() * many);
    if (many > 1 && which === last[name]) which = (which + 1) % many; // never the same one twice running
    last[name] = which;
    const buffer = take(name + '.' + which);
    if (!buffer) return;
    const now = ctx.currentTime, source = ctx.createBufferSource(), gain = ctx.createGain(), front = where === 'front';
    // The more there is to hear, the less each small thing needs to shout.
    busy = busy * Math.exp(-(now - busyAt) / 0.3) + 1; busyAt = now;
    const crowd = front ? 1 : loud < SMALL + 4 ? Math.pow(1 + busy / 9, -0.45) : Math.pow(1 + Math.max(0, busy - 14) / 9, -0.5);
    source.buffer = buffer;
    source.playbackRate.value = rate * any(1 - loose, 1 + loose);
    gain.gain.value = decibels(loud) * crowd * (front ? 1 : near);
    source.connect(gain);
    const at = pan === null ? (front ? side * 0.5 : side) : pan;
    if (at && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = at; gain.connect(p); p.connect(bus[where]); } else gain.connect(bus[where]);
    live++;
    source.onended = () => { live--; };
    source.start(now + delay);
    if (front) frontAt = performance.now();
  }
  // The band steps back for a moment, so that something big can be heard over it.
  function hush(db, seconds) {
    if (!running()) return;
    const now = ctx.currentTime;
    duck.gain.cancelScheduledValues(now);
    duck.gain.setTargetAtTime(decibels(db), now, 0.02);
    duck.gain.setTargetAtTime(1, now + seconds, 0.3);
  }

  // Pops in quick succession climb whatever chord the band is on, and dance about at the top until there is a gap.
  const LAYER = [1, 1.1, 1, 0.91, 0.84]; // outer layers are a shade deeper
  const FIVE = [0, 2, 4, 7, 9]; // five notes of F that always fit
  let chain = 0, lastPop = 0, popAt = 0, missed = 0;

  // The harbour: the sea always, and rain when it rains.
  function weather(name, level) {
    const was = air[name];
    if (!was) {
      if (level < 0.002) return;
      const buffer = take('loop:' + name);
      if (!buffer) return;
      const source = ctx.createBufferSource(), gain = fader(0, veil);
      source.buffer = buffer; source.loop = true;
      source.connect(gain); source.start();
      air[name] = { gain, level: 0 };
    } else if (Math.abs(was.level - level) > 0.004 || (!level && was.level)) { was.level = level; was.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.6); }
  }

  let hushed = 0, mouthful = 0;
  const S = TD.sound = {
    // Where the next sounds come from. Nothing: from everywhere.
    from(pan = 0, close = 1) { side = pan; near = close; },

    // A layer pops. Many at once do not get louder, they turn into a crackle.
    pop(tier, big, dead) {
      if (!ready()) return;
      if (big) {
        if (dead) { play('boom', { loose: 0.03 }); hush(-9, 1.2); } else { play('bang'); hush(-4, 0.25); }
        return;
      }
      const ms = performance.now(), now = ctx.currentTime;
      chain = ms - lastPop < 480 ? chain + 1 : 0;
      lastPop = ms;
      const at = Math.max(now, popAt + any(0.016, 0.034));
      if (at > now + 0.08) {
        if (++missed > 5 && often('crackling', 140)) { missed = 0; play('crackle', { rate: 1.05 }); }
        return;
      }
      popAt = at;
      play('pop', { delay: at - now, rate: (LAYER[tier] || 1) * any(0.93, 1.1) });
      if (chain > 2 && chain % 2) {
        const notes = TD.band.fitting(), step = chain >> 1, note = step < notes.length ? notes[step] : notes[notes.length - 1 - [0, 2, 1, 3][step % 4]];
        play('spark', { rate: Math.pow(2, (note - 81) / 12), loose: 0, db: Math.min(5, step * 0.6), delay: at - now });
      }
    },
    // Not through yet. A door knocks like a flowerpot, a Bailiff and the airship like a drum.
    knock(door) { play(door ? 'clay' : 'drum', { loose: 0.07 }); },
    burst() { play('burst'); },

    bolt() { play('bolt', { loose: 0.08 }); },
    fall() { play('fall'); hush(-5, 0.7); },
    leak() { play('leak'); hush(-6, 0.5); },
    slip() { play('slip'); },
    // early: let go before it was full, so it is smaller and higher.
    drive(early) { if (early) { play('drive', { loose: 0.02, db: -7, rate: 1.3 }); return; } play('drive', { loose: 0.02 }); hush(-7, 0.7); },
    link(many) { play('link', { loose: 0, db: Math.min(3, many - 2) }); hush(-11, 1.9); },
    flare() { play('flare', { loose: 0 }); hush(-12, 2); },
    bell() { play('bell', { loose: 0 }); hush(-7, 2); },
    clock() { play('clock', { loose: 0 }); hush(-12, 1.6); },

    breath() { play('breath', { loose: 0 }); },
    early() { play('early', { loose: 0 }); },
    boss() { play('boss', { loose: 0 }); TD.band.rest(2.1); },
    cleared() { play('cleared', { loose: 0 }); hush(-16, 1.5); },
    won() { play('won', { loose: 0 }); TD.band.rest(5); },
    lost() { play('lost', { loose: 0 }); TD.band.rest(4.6); },

    // An upgrade is paid for, and the unit changes shape: a click at every quarter turn, each a little higher, and a
    // thud as it drops back on its plinth, in step with drawRise in renderer.js. The third of a path gets the brass
    // out, and the last makes everyone listen. still: nothing moves, so nothing clicks.
    upgrade(tier, still) {
      play('coin'); play('upgrade', { loose: 0 });
      const turns = tier > 3 ? 8 : 4, late = still ? 0 : 1.42;
      if (!still) {
        for (let n = 0; n < turns; n++) play('turn', { as: 'lock', db: 2, loose: 0, rate: 0.72 + 0.5 * n / turns, delay: 0.155 + (n + 0.56) * 1.116 / turns });
        play('place', { db: -3, delay: late });
      }
      if (tier > 2) { play('crest', { loose: 0, db: tier > 3 ? 2 : -3, delay: late }); hush(-5, late + 0.9); }
    },
    // It lands: the same thud for everyone, and something of its own on top.
    place(type) { play('place'); if (type >= 0 && type < TD.UNITS.length) play('land' + type, { as: 'land', delay: 0.05, loose: 0.02 }); },
    // A trap is laid, and later goes off under somebody; the last of it leaves with a sweep.
    lay(kind) { play('lay' + kind, { as: 'lay', loose: 0.03 }); },
    spring(kind, last) { play('trap' + kind, { as: 'trap' }); if (last) play('worn', { delay: 0.06 }); },
    page(all) { play(all ? 'pages' : 'page', { loose: 0 }); },
    // A hop that lands higher on higher ground.
    hop(height) { play('hop', { rate: 0.82 + height * 0.62, loose: 0.02 }); },
    no() { play('no', { loose: 0.02 }); },

    // Reactions in quick succession: one note each, up five steps and no further. And a wave's gold landing in the counter, coin by coin.
    combo(step) { play('combo', { rate: Math.pow(2, (FIVE[Math.max(0, Math.min(4, step | 0))] - 4) / 12), loose: 0 }); },
    haul(step) { const n = Math.max(0, Math.min(9, step | 0)); play('haul', { rate: Math.pow(2, (FIVE[n % 5] + 12 * Math.floor(n / 5) - 7) / 12), loose: 0 }); },

    // Somebody says something short. Not words: a few little vowels at their own pitch.
    voice(pitch, parts) {
      if (!ready() || !often('voice', 500)) return;
      for (let i = 0; i < parts; i++) {
        mouthful = (mouthful * 5 + i + 3) % 97;
        const source = ctx.createBufferSource(), gain = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        source.buffer = take('vox:' + Math.round(pitch / 2) + ':' + mouthful % kit.MOUTHS);
        source.playbackRate.value = (1 + 0.13 * Math.sin(i * 2.3 + pitch)) * (i === parts - 1 ? 1.16 : 1);
        gain.gain.value = decibels(-9) * (i ? 0.85 : 1);
        source.connect(gain);
        if (p) { p.pan.value = side; gain.connect(p); p.connect(bus.world); } else gain.connect(bus.world);
        source.start(ctx.currentTime + 0.12 + i * 0.105);
      }
    },

    // Everything sounds as if under water while time crawls. much: 0 to 1.
    hush(much) {
      const want = Math.round(much * 20) / 20;
      if (!ctx || want === hushed) return;
      hushed = want;
      veil.frequency.setTargetAtTime(OPEN * Math.pow(MUFFLED / OPEN, want), ctx.currentTime, 0.05);
    },
    // Once a frame, what is going on. mood: what the band should play. slow: 0 to 1. rain: 0 to 1.
    scene({ mood, slow = 0, fast = false, rain = 0 }) {
      if (!running()) return;
      S.hush(slow);
      TD.band.follow(mood, fast);
      weather('sea', SEA);
      weather('rain', RAIN * rain);
    },

    get on() { return mode !== 'off'; },
    get label() { return LABELS[mode]; },
    // On, then without the band, then nothing at all.
    toggle() {
      mode = AFTER[mode];
      try { localStorage.setItem(KEY, mode); } catch (e) { /* private browsing */ }
      if (mode === 'off') { TD.band.stop(); if (ctx) ctx.suspend().catch(() => {}); } else { wake(); play('tap'); }
      return mode !== 'off';
    },
  };
  // The ones with nothing more to say than what is in the table.
  for (const name of Object.keys(MIX)) if (!S[name] && name !== 'land' && name !== 'trap') S[name] = () => play(name);
  for (const name of ['lock', 'full', 'alert', 'assist', 'heal', 'save', 'deal', 'relic', 'ping', 'hello', 'take', 'freeze', 'pulse', 'chime', 'solar', 'surge', 'reroll', 'aim']) S[name] = () => play(name, { loose: 0 }); // these are notes: always in tune

  // Every button clicks, unless it already made a sound of its own.
  document.addEventListener('click', (event) => {
    if (event.target.closest && event.target.closest('button, summary, label, select') && performance.now() - frontAt > 60) play('tap');
  });
})(window);
