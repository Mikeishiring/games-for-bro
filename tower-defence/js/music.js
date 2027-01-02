// The band. It never stops to change tunes: it plays one song, and players join in or sit out as the battle does.
// At the title and between waves it is a marimba, a piano and a shaker; a wave brings the drums, the bass and the
// ukulele; late waves bring the brass; and the Landlord has a song of his own. Changes come on the next bar.
// sound.js starts it, gives it its samples and its place in the mix, and asks it which notes fit right now.
(function (root) {
  const TD = root.TD = root.TD || {};
  const BPM = 112, AHEAD = 0.3, SWING = 0.12; // AHEAD: seconds that are already written down; SWING: how late every other sixteenth is

  // ---- the songs ------------------------------------------------------------------
  // Bars between |, notes as pitch:sixteenths, r is a rest. Every bar has 16.
  const LETTERS = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  const pitch = (text) => 12 * (+text[text.length - 1] + 1) + LETTERS[text[0]] + (text[1] === '#' ? 1 : text.length === 3 ? -1 : 0);
  const score = (text) => text.split('|').map((bar) => {
    const steps = [];
    let at = 0;
    for (const word of bar.trim().split(/\s+/)) { const [note, long] = word.split(':'); if (note !== 'r') steps[at] = [pitch(note), +long]; at += +long; }
    if (at !== 16) throw new Error('A bar of ' + at + ': ' + bar);
    return steps;
  });
  // What the left hand plays, and what the right hand holds over it. low: a minor chord, for the Landlord's bass.
  const CHORDS = {
    F: [41, [57, 60, 64, 69]], Dm: [38, [57, 60, 65, 69], true], Gm: [43, [58, 62, 65, 70], true], C: [36, [58, 60, 64, 67]], Bb: [34, [57, 62, 65, 69]],
    Am: [45, [60, 64, 67, 69], true], D: [38, [60, 62, 66, 69]], dm: [38, [57, 62, 65, 69], true], bb: [34, [58, 62, 65, 70]], A: [33, [57, 61, 64, 67]], gm: [43, [58, 62, 67, 70], true], f: [41, [57, 60, 65, 69]],
  };
  const song = (lead, chords, tune, more) => Object.assign({ lead, chords: chords.split(' ').map((name) => CHORDS[name]), tune: score(tune) }, more);

  const HARBOUR = 'c5:3 a4:3 c5:2 r:2 d5:2 c5:2 a4:2 | f4:3 a4:3 d5:4 r:2 c5:2 a4:2 | bb4:3 g4:3 bb4:2 r:2 c5:2 bb4:2 g4:2 | e4:3 g4:3 c5:2 r:8 '
    + '| c5:3 a4:3 c5:2 r:2 d5:2 e5:2 f5:2 | a5:3 f5:3 d5:4 r:2 c5:2 d5:2 | f5:3 d5:3 bb4:2 r:2 a4:2 bb4:2 d5:2 | c5:6 r:2 g4:2 bb4:2 e5:2 r:2';
  const ANSWER = 'r:2 c5:2 f5:2 a5:2 g5:3 f5:3 c5:2 | d5:3 f5:3 a5:4 r:2 g5:2 f5:2 | r:2 d5:2 g5:2 bb5:2 a5:3 g5:3 d5:2 | e5:3 g5:3 bb5:2 a5:2 g5:2 e5:4 '
    + '| c5:2 f5:2 a5:2 c6:4 a5:2 g5:2 f5:2 | a5:3 g5:3 f5:4 r:2 d5:2 f5:2 | g5:2 f5:2 d5:2 bb4:4 d5:2 f5:2 g5:2 | a5:3 g5:3 e5:2 c5:4 r:4';
  const ROOFS = 'd5:6 f5:2 a5:6 g5:2 | e5:6 g5:2 c5:8 | d5:4 bb4:4 g4:4 bb4:4 | a4:10 r:2 c5:2 f5:2 '
    + '| d5:6 f5:2 a5:4 bb5:4 | a5:4 g5:4 f#5:6 r:2 | g5:3 f5:3 d5:2 bb4:4 g4:4 | c5:2 r:1 c5:2 r:1 c5:2 e5:4 r:4';
  const STREET = 'c5:1 r:1 c5:2 a4:2 c5:2 f5:2 c5:2 a4:2 r:2 | c5:1 r:1 c5:2 a4:2 c5:2 g5:2 f5:2 c5:2 r:2 | d5:1 r:1 d5:2 bb4:2 d5:2 f5:2 d5:2 bb4:2 r:2 | d5:1 r:1 d5:2 bb4:2 d5:2 a5:2 f5:2 d5:2 r:2 '
    + '| bb4:1 r:1 bb4:2 g4:2 bb4:2 d5:2 bb4:2 g4:2 r:2 | bb4:1 r:1 bb4:2 g4:2 bb4:2 f5:2 d5:2 bb4:2 r:2 | c5:1 r:1 c5:2 g4:2 c5:2 e5:2 c5:2 g4:2 r:2 | c5:2 e5:2 g5:2 bb5:2 g5:2 e5:2 c5:2 e5:2';
  const RENT = 'd5:8 f5:4 e5:4 | d5:6 c5:2 a4:8 | bb4:8 d5:4 c5:4 | c#5:12 r:4 | d5:8 f5:4 g5:4 | a5:10 g5:2 f5:4 | g5:4 f5:4 e5:4 d5:4 | e5:6 c#5:2 a4:8';
  const TOWN = [
    song('marimba', 'F Dm Gm C F Dm Bb C', HARBOUR),
    song('pan', 'F Dm Gm C F Dm Bb C', ANSWER),
    song('flute', 'Bb Am Gm F Bb D Gm C', ROOFS, { long: true }),
    song('pan', 'F Dm Gm C F Dm Bb C', HARBOUR, { twin: 'marimba' }),
    song('marimba', 'F F Bb Bb Gm Gm C C', STREET, { bare: true }),
  ];
  const LANDLORD = [
    song('brass', 'dm dm bb A dm f gm A', RENT, { long: true }),
    song('marimba', 'dm dm bb A dm f gm A', RENT, { arp: true }),
  ];

  // How loud each player is, in decibels, and where on the stage they stand.
  const STAGE = {
    marimba: [-7, -0.25], pan: [-9, 0.3], flute: [-10, 0.12], keys: [-14, -0.2], uke: [-9, 0.42], bass: [-7, 0], brass: [-10, -0.35], tuba: [-8, 0.05],
    kick: [-7, 0], snare: [-10, 0.06], rim: [-17, 0.3], hat: [-20, 0.25], open: [-20, 0.25], shaker: [-20, -0.45], conga: [-13, -0.4], tumba: [-12, -0.32], slap: [-18, -0.4], clap: [-15, 0], tom: [-11, 0.15], agogo: [-20, 0.5], crash: [-15, -0.15],
  };
  // Who plays when. 0 nobody, then title, between waves, wave, late wave, the Landlord.
  const LEVEL = { home: 1, calm: 2, wave: 3, late: 4, boss: 5 }, MIX = { home: 2, calm: -2, wave: -1, late: 0, boss: 0 };

  let ctx = null, out = null, take = null, timer = 0; // take(name): a sample, or nothing while it is still being drawn
  let mood = 'home', wanted = 'home', part = 0, bar = 0, step = 0, next = 0, sixteenth = 60 / BPM / 4, quick = false, quiet = 0, round = 0;
  let sounding = []; // [time, chord] of the last few bars, so that other sounds can fit in

  const chance = (share) => Math.random() < share;
  function strike(name, sample, rate, when, loud, long) {
    const buffer = take(sample);
    if (!buffer) return;
    const [db, side] = STAGE[name], source = ctx.createBufferSource(), gain = ctx.createGain(), at = Math.max(ctx.currentTime, when + (Math.random() - 0.5) * 0.006);
    const level = Math.pow(10, db / 20) * loud * (0.92 + Math.random() * 0.16);
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = level;
    source.connect(gain);
    if (ctx.createStereoPanner && side) { const pan = ctx.createStereoPanner(); pan.pan.value = side; gain.connect(pan); pan.connect(out); } else gain.connect(out);
    source.start(at);
    if (long) { gain.gain.setValueAtTime(level, at + long); gain.gain.setTargetAtTime(0, at + long, 0.035); source.stop(at + long + 0.25); }
  }
  const drum = (name, when, loud = 1) => strike(name, 'drum:' + name, 1, when, loud);
  const LET_GO = new Set(['flute', 'brass', 'tuba', 'bass']); // the ones that hold a note until they are told to stop
  function play(name, note, when, long, loud = 1) {
    const roots = TD.kit.ROOTS[name];
    let root = roots[0];
    for (const other of roots) if (Math.abs(other - note) < Math.abs(root - note)) root = other;
    strike(name, name + ':' + root, Math.pow(2, (note - root) / 12), when, loud, LET_GO.has(name) ? long * sixteenth * 0.92 : 0);
  }

  // ---- one bar at a time ------------------------------------------------------------
  function turnPage() {
    if (wanted !== mood) {
      const was = LEVEL[mood], now = LEVEL[wanted];
      // Into battle, and in and out of the Landlord's song, everyone starts from the top of a tune.
      if ((was < 3 && now > 2) || (was === 5) !== (now === 5)) { bar = 0; part = now === 5 ? 0 : [0, 1, 3][round++ % 3]; }
      mood = wanted;
      if (!quiet) out.gain.setTargetAtTime(Math.pow(10, MIX[mood] / 20), next, 0.25);
    }
    if (bar >= 8) { bar = 0; part++; } // also when the mood changes on the very last beat of a tune
    sixteenth = 60 / (BPM * (mood === 'boss' ? 1.07 : 1) * (quick ? 1.08 : 1)) / 4;
  }
  function playStep(at) {
    const level = LEVEL[mood], songs = mood === 'boss' ? LANDLORD : TOWN, now = songs[part % songs.length];
    const chord = now.chords[bar], after = now.chords[(bar + 1) % 8], [root, hand, minor] = chord, odd = bar & 1, last = bar === 7;
    if (!step) { sounding.push([at, hand]); if (sounding.length > 4) sounding.shift(); }
    const lead = now.tune[bar][step], beat = step % 4 === 0;

    // The tune. Between waves it is only hummed now and then, so nobody tires of it while they think.
    if (now.arp) {
      play('marimba', hand[[0, 1, 2, 3, 2, 1, 2, 3][step % 8]] + (step > 7 ? 24 : 12), at, 1, step % 4 ? 0.55 : 0.9);
      if (step === 0 || step === 6 || step === 12) for (const note of hand) play('brass', note + 12, at, 1.6, 0.42);
    } else if (lead && (level !== 2 || part % 2 === 0)) {
      const loud = level === 2 ? 0.6 : now.long ? 0.95 : beat ? 1 : 0.82;
      play(now.lead, lead[0], at, lead[1], loud);
      if (now.twin) play(now.twin, lead[0] - 12, at, lead[1], loud * 0.55);
      if (mood === 'boss') play('pan', lead[0] + 12, at, lead[1], 0.35);
    }

    if (mood === 'boss') {
      // Something heavy comes up the lane.
      const walk = { 0: 0, 3: 0, 4: minor ? 3 : 7, 6: 0, 8: minor ? 6 : 12, 10: minor ? 5 : 10, 12: minor ? 3 : 7, 14: -2 }[step];
      if (walk !== undefined) { play('tuba', root + walk, at, 1.7, step ? 0.85 : 1); play('bass', root + walk, at, 1.7, 0.7); }
      if (step === 0 || step === 6 || step === 8 || (step === 14 && odd)) drum('kick', at);
      if (step === 4 || step === 12) { drum('snare', at); drum('clap', at, 0.7); }
      if (step % 2) drum('shaker', at, 0.9); else drum('hat', at, beat ? 1 : 0.7);
      if ([3, 7, 10, 11, 15].includes(step)) drum('tom', at, step === 15 ? 0.7 : 0.5);
      if (!step && (bar === 0 || bar === 4)) drum('crash', at);
      return;
    }

    // Left hand.
    const fifth = root + 7 > 46 ? root - 5 : root + 7, lean = after[0] + (after[0] > root ? -1 : after[0] < root ? 1 : 7);
    if (level > 2) {
      const line = { 0: [root, 2.6, 1], 3: [root, 1, 0.7], 6: [fifth, 1.7, 0.85], 8: [root, 1.6, 0.95], 10: [root + 12, 1, 0.75], 11: [root, 0.7, 0.5], 14: [lean, 1.7, 0.85] }[step];
      if (line) play('bass', line[0], at, line[1], line[2]);
    } else if (step === 0 || step === 8 || (step === 14 && odd)) play('bass', step === 0 ? root : step === 8 ? fifth : lean, at, step === 14 ? 1.6 : 5, 0.62);

    // Right hand: the piano holds the chord, the ukulele chops it on the off beats.
    if (level < 3 || now.long) { if (step === 0 || (step === 10 && odd)) for (const note of hand) play('keys', note, at, 8, step ? 0.4 : 0.55); }
    if (level > 2 ? step % 4 === 2 || (step === 11 && odd) : level === 1 && step % 8 === 6) {
      hand.slice(1).forEach((note, i) => play('uke', note, at + i * 0.009, 1, step === 11 ? 0.35 : 0.6));
    }

    // Drums.
    if (level > 2) {
      if (step === 0 || step === 6 || (step === 10 && !now.bare) || (step === 15 && odd && chance(0.5))) drum('kick', at, step ? 0.85 : 1);
      if (!last || step < 12) { if (step === 4 || step === 12) drum('snare', at); else if ([7, 9, 15].includes(step) && chance(0.45)) drum('snare', at, 0.16); }
      else { drum(step === 13 ? 'tom' : 'snare', at, [0.9, 0.7, 0.6, 1][step - 12]); } // round the corner into the next tune
      if (step === 14 && !last) drum('open', at, 0.9); else if (step % 2 === 0) drum('hat', at, beat ? 1 : 0.7);
      drum('shaker', at, [0.9, 0.35, 0.6, 0.4][step % 4]);
      if (!step && !bar) drum('crash', at, 0.9);
      if (now.bare && [0, 3, 6, 10, 12].includes(step)) drum('agogo', at, step % 4 ? 0.7 : 1);
    } else if (step % 2 === 0) drum('shaker', at, beat ? 0.4 : 0.75);
    if (step === 4) drum('slap', at, level > 2 ? 1 : 0.5);
    if (step === 12 || step === 14) drum('conga', at, level > 2 ? 0.8 : 0.42);
    if (odd && (step === 6 || step === 7)) drum('tumba', at, level > 2 ? 0.75 : 0.4);
    if (level < 3 && (odd ? step === 4 || step === 8 : step === 0 || step === 6 || step === 12)) drum('rim', at, 0.8);

    // The brass answers once there is something to shout about.
    if (level > 3 && (bar === 3 || last) && (last ? [0, 3, 6, 8] : [8, 11, 14]).includes(step)) for (const note of hand) play('brass', note + 12, at, last && step === 8 ? 3 : 1.4, 0.5);
    if (level > 3 && now.long && !step) for (const note of hand.slice(1)) play('brass', note, at, 13, 0.24);
  }
  function write() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (quiet) {
      if (now < quiet) return;
      quiet = 0; next = now + 0.05; step = bar = 0;
      out.gain.cancelScheduledValues(now);
      out.gain.setTargetAtTime(Math.pow(10, MIX[wanted] / 20), now, 0.05);
    }
    if (next < now - 0.05) next = now + 0.05; // the tab was held up: carry on from here instead of catching up
    while (next < now + AHEAD) {
      if (!step) turnPage();
      playStep(next + (step & 1 ? sixteenth * SWING : 0));
      next += sixteenth;
      if (++step > 15) { step = 0; bar++; }
    }
  }

  const PLAIN = [57, 60, 65, 69];
  TD.band = {
    get playing() { return !!timer; },
    begin(audio, bus, sampler) {
      if (timer) return;
      ctx = audio; take = sampler;
      if (!out) { out = ctx.createGain(); out.connect(bus); }
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setValueAtTime(0.0001, ctx.currentTime);
      out.gain.setTargetAtTime(Math.pow(10, MIX[wanted] / 20), ctx.currentTime, 0.3);
      mood = wanted; part = bar = step = 0; quiet = 0; next = ctx.currentTime + 0.1;
      timer = setInterval(write, 60);
    },
    stop() {
      clearInterval(timer); timer = 0; sounding = [];
      if (out) { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(0, ctx.currentTime, 0.06); }
    },
    // What is going on. fast: the battle runs at double speed, so the band hurries a little.
    follow(what, fast) { wanted = what; quick = fast; },
    // Somebody else has something to say: stop for so many seconds, then start again from the top.
    rest(seconds) {
      if (!timer) return;
      quiet = ctx.currentTime + seconds;
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.07);
    },
    // Two octaves of notes that fit what is being played right now, lowest first.
    fitting() {
      let hand = PLAIN;
      if (timer && !quiet) for (const [at, chord] of sounding) if (at <= ctx.currentTime + 0.05) hand = chord;
      const notes = new Set();
      for (const note of hand) for (let n = note; n < 101; n += 12) if (n > 71) notes.add(n);
      return [...notes].sort((a, b) => a - b);
    },
  };
})(window);
