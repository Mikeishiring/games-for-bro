// The battle itself: waves, enemies, shooting, units on the lane, every player's purse, and the star's health.
// Knows nothing about drawing, input or the network. One copy decides (yours when alone, the
// host's when online). Everyone else restores its snapshots and coasts in between.
// What happened is left in `events` for the picture and the sound to pick up.
(function (root) {
  const TD = root.TD = root.TD || {};
  const T = TD.TYPE, EL = TD.EL;
  const TICK = 1 / 30;
  const MAX = 480;          // most enemies on the board at once
  const FINAL = 20;         // holding this wave wins the run; after it comes freeplay
  const BREATH = 1.7;       // the doors breathe in this long before anything comes out
  const HOME = 0.3;         // this close to the star counts as reaching it
  const BOLT_SPEED = 11, FLIGHT = 0.55; // tiles a second; seconds a shell is in the air, and so how far ahead it is aimed
  const BURST_REACH = 0.9;  // how far a Doorman's breaking door pops things
  const PURSE = 15, POP_PAY = 1, wavePay = (n) => 10 + 2 * n; // gold: at the start, per layer, per wave held
  // DP: at the start, where it stays until wave 1 opens, the most there can be, where it stops filling up
  // between waves, and how much comes in by itself every second.
  const DP_START = 18, DP_MOST = 99, DP_REST = 18, DP_RATE = 0.7;
  const MENDS = [5, 10, 15];  // holding these waves gives the star 1 health back
  // Calling the next wave while this one is still coming: once CALL_FROM of it is out of the doors. The more
  // of it is left, on the board or behind the doors, the more it pays.
  const CALL_FROM = 0.65, CALL_DP = 5, CALL_MORE_DP = 10, callPay = (n) => 36 + Math.min(20, n);
  // Surge: DP for a burst of work and some charge, on one unit at a time. And winding the Sky Clock up again.
  const SURGE_DP = 15, SURGE_REST = 8, SURGE_TIME = 2, SURGE_CHARGE = 0.3;
  // Overdrive: a full charge takes this many times the hits in units.js. From EARLY on it may already be let
  // go, and then does only powerOf() of what a full one does: 10% at EARLY, half of it just short of full.
  const SLOW_FILL = 1.5, EARLY = 0.35, powerOf = (charge) => (charge >= 1 ? 1 : 0.5 * Math.pow(Math.max(0, charge), 1.5));
  const REWIND_DP = 25, REWIND_WAVES = 5;
  const WARM = 0.2;         // the charge every unit of a Starlight player has at least as the doors open
  // A dared wave: this many times the small enemies, this much faster, and every pop pays this many times.
  // Together about three times the gold of the same wave undared. Bosses and Crowned ones are not multiplied.
  const DARE_MORE = 1.5, DARE_PACE = 1.25, DARE_PAY = 2;
  const RUSH = 1.3, FRESH = 3, BRINE = 0.8; // what falls out runs this much faster; brine slows the freshly split
  const STILL = 2;          // seconds the Sky Clock stops everyone
  const DRIVE_REACH = 7;    // a Lookout's Overdrive beam
  const BITE = 1;           // seconds between two blows of an enemy that is held
  const GROW = 3;           // seconds without a hit until a Regrow enemy grows a layer back
  const KNOCKS = 8;         // knocks of a Lamplighter's pole that wear a layer of iron off
  const FLARE = 5;          // seconds a Lamplighter's flare shows every Camo enemy
  const FUSE = 0.7;         // seconds between an Ember Slinger's red arc and its shot
  const MARK = 2.2;         // seconds an element stays on an enemy, for another one to react with
  const SOLAR = 0.85, SOLAR_SEEN = 4; // how far a Solar Flare reaches, and for how long it shows Camo
  const LINK = 3, LINK_EACH = 0.25, LINK_MOST = 0.75; // Overdrives this close together are linked; extra power for every other player
  // Resonance: what 2 of a sort add (relics and the doctrine together). From 3 on all of it is half as much again.
  const COALS = 1.5, SPLASH = 0.5, SPLASH_REACH = 1.2, FRAIL = 0.25, CHORUS = 0.4, ECHO = 0.2, THUD = { reach: 1.1, much: 0.5, time: 2 };
  const REROLL = 20;        // gold for three other relics, once in every draft
  const DRAFTS = [3, 6, 9, 12, 15, 18], DRAFT_TIME = 15; // waves that pay a relic; seconds to pick one in a room
  const FLARE_AT = 5, FLARE_REACH = 5, FLARE_BACK = 2, FLARE_DP = 12; // the star's own last stand
  const CHIP = 10;          // gold for a shared landmark, at a time
  const SLUICE_DP = 8, SLUICE_REST = 25; // DP to throw a sluice, and seconds until either can be thrown again
  const BELL_WAVES = 5, BELL_TIME = 3;
  const SWEEP = 0.55, BEAM_HALF = 0.24;  // how fast the Lighthouse turns, and half the angle of its beam
  // A route is its gate * STATES + the sluices (2 bits) + the forks (2 bits). From wave FORK_FROM on LONG_WAY of
  // every ten light enemies take the long road at a fork. Wind hurries them along there; in mist only a unit
  // this near, or one that sees Camo, can aim at them.
  const STATES = 16, FORK_FROM = 3, LONG_WAY = 4, WIND = 1.35, MIST_SIGHT = 2.6;
  const SPIN_TIME = 9;      // seconds of battle between two quarter turns of a turntable
  const LOST = 0.7, LOST_PACE = 0.8; // how long, and how fast, somebody who slipped and has no other road walks back
  // Peels on the lane: most at once, seconds one stays, how close counts as stepping on it, and seconds after
  // getting up in which nobody falls again. Heavy ones are down for this share of the time.
  const PEELS = 40, PEEL_LIFE = 9, PEEL_REACH = 0.3, UPRIGHT = 1.6, HEAVY_DOWN = 0.4, SPLAT = 0.42;
  const PLAIN = TD.tuned(T.banana, 0, null, null), FRIED = Object.assign({}, PLAIN, { fry: true }); // peels whose thrower is not known here
  const SHOVED_DOWN = 1.5; // whoever lies on the ground is shoved this much further
  const ROPE = 1.25;        // how far from the last one a harpoon finds the next
  // Teamwork: every other kind of unit that hit the same enemy in the last few seconds adds this much to a hit.
  const TEAM = 0.1, TEAM_MOST = 3, TEAM_TIME = 2.5;
  // The doors learn: from this wave on, when one kind of unit made this share of a wave's pops, the next wave
  // is padded against that kind, and its hits do only this much. Forgotten as soon as a wave is shared better.
  const LEARN_FROM = 5, LEARN_SHARE = 0.65, LEARN_POPS = 30, PADDED = 0.6;
  const PHASES = ['calm', 'wave', 'lost'];

  // What the picture is told about an enemy besides its layers, as bits.
  const FAST = 1, COLD = 2, ICE = 4, HELD = 8, CAMO = 16, IRON = 32, REGROW = 64, SEEN = 128, CROWN = 256;
  const PRIME = 512; // times 1 to 4 for the element that is on it, 0 for none; the top three bits

  // hp: one number per layer, innermost first. An enemy's `tier` is how many layers it has left.
  // cost: health the star loses. sway: how far from the middle of the lane it may walk.
  // weight: how many places it takes on a unit that holds; 0 cannot be held. hit: what one blow of it does.
  // crack: from which layer on something falls out, what, how many, and how many out of the last one.
  // hard: the layer a Stargazer strips. big: hardly slowed, never thrown back. sling: shoots at units on its way.
  const SCAMP = 0, DOORMAN = 1, KITE = 2, BAILIFF = 3, AIRSHIP = 4, SLINGER = 5;
  const KINDS = [
    { name: 'Scamp', speed: 1.3, hp: [1, 1, 1, 1], cost: 1, sway: 0.22, weight: 1, hit: 1 },
    { name: 'Doorman', speed: 0.72, hp: [3, 4, 8], cost: 3, sway: 0.1, weight: 1, hit: 4, crack: { from: 3, kind: SCAMP, count: 3, last: 3 }, hard: 3 },
    { name: 'Kite', speed: 1.0, hp: [1, 2], cost: 2, sway: 0.2, air: true, weight: 0, hit: 0 },
    { name: 'Bailiff', speed: 0.42, hp: [20, 22, 26, 32], cost: 10, sway: 0, weight: 2, hit: 10, crack: { from: 1, kind: SCAMP, count: 4, last: 4 }, hard: 4 },
    { name: 'Landlord', speed: 0.34, hp: [80, 85, 90, 95], cost: 15, sway: 0, weight: 0, hit: 0, big: true, crack: { from: 1, kind: DOORMAN, count: 1, last: 4 }, hard: 4 },
    { name: 'Ember Slinger', speed: 0.8, hp: [2, 3, 4], cost: 2, sway: 0.14, weight: 1, hit: 2, sling: { reach: 2.9, wait: 2.8, hit: 5 } },
  ];
  const isHuge = (kind) => kind === BAILIFF || kind === AIRSHIP;

  // A smooth line through a row of points, measured so that d is real distance along it.
  // Corners are rounded on the inside, so nothing leaves the lane.
  class Route {
    constructor(points) {
      const raw = [points[0]], end = points.length - 1;
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      for (let i = 1; i < end; i++) {
        const c = points[i];
        const a = i === 1 ? points[0] : mid(points[i - 1], c), b = i === end - 1 ? points[end] : mid(c, points[i + 1]);
        for (let k = 1; k <= 12; k++) {
          const t = k / 12, u = 1 - t;
          raw.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
        }
      }
      const run = [0];
      for (let i = 1; i < raw.length; i++) run.push(run[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
      this.length = run[run.length - 1];
      const n = this.last = Math.ceil(this.length * 16);
      this.x = []; this.z = []; this.dx = []; this.dz = []; this.bend = [];
      for (let i = 0, k = 1; i <= n; i++) {
        const want = this.length * i / n;
        while (k < run.length - 1 && run[k] < want) k++;
        const t = Math.min(1, Math.max(0, (want - run[k - 1]) / Math.max(1e-6, run[k] - run[k - 1])));
        this.x.push(raw[k - 1][0] + (raw[k][0] - raw[k - 1][0]) * t);
        this.z.push(raw[k - 1][1] + (raw[k][1] - raw[k - 1][1]) * t);
      }
      const slot = (i) => Math.max(0, Math.min(n, i));
      for (let i = 0; i <= n; i++) {
        const a = slot(i - 1), b = slot(i + 1);
        const x = this.x[b] - this.x[a], z = this.z[b] - this.z[a], l = Math.hypot(x, z) || 1;
        this.dx.push(x / l); this.dz.push(z / l);
      }
      const step = this.length / n;
      for (let i = 0; i <= n; i++) {
        const a = slot(i - 2), b = slot(i + 2);
        // Above zero when it turns to the right.
        this.bend.push((this.dx[a] * this.dz[b] - this.dz[a] * this.dx[b]) / (Math.max(1, b - a) * step));
      }
      for (const key of ['x', 'z', 'dx', 'dz', 'bend']) this[key] = Float64Array.from(this[key]);
    }

    // Fills out with x, z, the heading dx, dz, and how sharply it bends there. Runs tens of thousands of
    // times a second in a big wave, so it is written out in full.
    at(d, out) {
      const f = Math.max(0, Math.min(1, d / this.length)) * this.last;
      const i = Math.min(this.last - 1, Math.floor(f)), j = i + 1, t = f - i, u = 1 - t;
      const dx = this.dx[i] * u + this.dx[j] * t, dz = this.dz[i] * u + this.dz[j] * t, l = Math.sqrt(dx * dx + dz * dz) || 1;
      out.x = this.x[i] * u + this.x[j] * t;
      out.z = this.z[i] * u + this.z[j] * t;
      out.dx = dx / l; out.dz = dz / l;
      out.bend = this.bend[i] * u + this.bend[j] * t;
      return out;
    }
  }

  // Everything one wave sends, in order: when, what, through which gate, and with which traits.
  // heads: how many players it is for. gates: how many doors the map has. rules: see RULES in session.js.
  function planWave(n, show, heads, gates, rules, dare) {
    let rows = [];
    const extra = show ? 0 : Math.min(8, heads) - 1, many = (1 + 0.22 * extra) * (dare && !show ? DARE_MORE : 1), few = 1 + 0.1 * extra;
    // gate: 0 from the top down, -1 all in turn
    const add = (kind, tier, count, from, gap, gate, traits) => {
      const k = isHuge(kind) || (traits & CROWN) ? few : many, total = Math.round(count * k), space = gap / k;
      for (let i = 0; i < total; i++) rows.push({ at: BREATH + from + i * space, kind, tier, gate: gate < 0 ? i % gates : gate, traits: traits || 0 });
    };
    const sprint = (tier, count, from, gate) => { const was = rows.length; add(SCAMP, tier, count, from, 0.2, gate); for (const row of rows.slice(was)) row.fast = true; };
    if (show) {
      // The parade: everything at once, and none of it hurts the star.
      add(SCAMP, 4, 220, 0, 0.024, -1);
      add(DOORMAN, 3, 58, 0.2, 0.09, -1);
      add(KITE, 2, 80, 0.4, 0.06, -1);
      add(BAILIFF, 4, 2, 0.8, 0.4, -1);
    } else {
      // One new pattern in every early wave: a sprint at the end of 1, every door and a Doorman on 2, three
      // Doormen on 3, Kites 4, Camo and an Ember Slinger 5, the Bailiff 7, iron and the first Crowned one 8,
      // Regrow 9, and the Landlord's airship on 10 and 20.
      const both = n > 1 ? -1 : 0, tier = Math.min(4, 2 + Math.floor((n - 1) / 4)), boss = n % 10 === 0;
      const crowd = n === 1 ? 10 : Math.min(300, Math.round((8 + n * 3 + n * n * 0.25) * (boss ? 0.6 : 1))), gap = n === 1 ? 0.48 : Math.max(0.07, 0.64 - n * 0.035);
      const first = Math.round(crowd * 0.4);
      add(SCAMP, tier - 1, first, 0, gap, both);
      add(SCAMP, tier, crowd - first, first * gap + (n === 1 ? 0.6 : 1.2), gap, both);
      if (n === 1) sprint(1, 4, 6.4, both);
      if (n >= 2) add(DOORMAN, 3, n === 3 ? 3 : Math.min(44, Math.max(n === 2 ? 1 : 2, Math.floor((n - 1) / 2))), 1.5, Math.max(0.4, 2.2 - n * 0.07), both);
      if (n >= 4) {
        const kites = n === 4 ? 3 : Math.min(70, 2 * (n - 3)), ghosts = n >= 16 ? Math.floor(kites / 4) : 0;
        add(KITE, n > 8 ? 2 : 1, kites - ghosts, 3, Math.max(0.12, 0.9 - n * 0.03), both);
        add(KITE, 2, ghosts, 5, 0.5, both, CAMO);
      }
      if (n >= 5) add(SCAMP, Math.min(3, tier), Math.min(40, Math.round((n - 4) * 1.5)), 2, Math.max(0.2, 1.1 - n * 0.04), both, CAMO);
      if (n >= 5) add(SLINGER, n >= 14 ? 3 : 2, Math.min(16, Math.max(1, Math.floor((n - 4) / 2))), 4, Math.max(0.9, 2.8 - n * 0.08), both);
      if (n >= 8) add(SCAMP, tier, Math.min(40, Math.round((n - 6) * 1.6)), 4, Math.max(0.25, 1.2 - n * 0.04), both, IRON);
      if (n >= 9) add(SCAMP, tier, Math.min(50, (n - 7) * 2), 1, Math.max(0.2, 1 - n * 0.035), both, REGROW);
      if (n >= 14) add(DOORMAN, 3, Math.min(20, Math.floor((n - 12) / 2)), 6, 1.4, both, CAMO);
      if (n >= 18) add(SCAMP, 4, Math.min(40, n - 12), 7, 0.3, both, IRON | REGROW);
      if (n >= 7 && n % 5 === 2) add(BAILIFF, 4, Math.min(8, (n - 2) / 5), 2.5, 4, both);
      if (boss) add(AIRSHIP, 4, Math.min(5, n / 10), 3, 9, both);
      if (n >= 8 && n % 3 === 2) { // one Crowned Elite: three times as tough, and it carries a relic
        const kind = [DOORMAN, SLINGER, BAILIFF][(n - 8) / 3 % 3];
        rows.push({ at: BREATH + 6, kind, tier: KINDS[kind].hp.length, gate: n % gates, traits: CROWN | (kind === SLINGER ? IRON : 0) | (n >= 14 ? REGROW : 0) });
      }
      // Only every third one on wave 1, when nobody has much to break iron with yet.
      if (rules.ironclad) rows.forEach((row, i) => { if (!KINDS[row.kind].air && (n > 1 || i % 3 === 1)) row.traits |= IRON; });
      // Never more at once than there is room for: the small ones are thinned out evenly.
      const room = MAX - 40;
      if (rows.length > room) {
        const keep = room / rows.length;
        let share = 0;
        rows = rows.filter((row) => {
          if (isHuge(row.kind) || row.traits & CROWN) return true;
          share += keep;
          if (share < 1) return false;
          share--;
          return true;
        });
      }
    }
    return rows.sort((a, b) => a.at - b.at);
  }

  // Numbers as short text, so a few hundred enemies fit in one message.
  const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
  const pack = (value, width) => {
    let v = Math.max(0, Math.round(value)), out = '';
    for (let i = 0; i < width; i++) { out = DIGITS[v % 64] + out; v = Math.floor(v / 64); }
    return out;
  };
  const unpack = (text, from, width) => {
    let v = 0;
    for (let i = from; i < from + width; i++) v = v * 64 + Math.max(0, DIGITS.indexOf(text[i]));
    return v;
  };
  const LETTERS = 12; // one enemy in a snapshot
  const DOTS = 96;    // steps a tile is cut into, for how far along its route an enemy is
  const FINE = 16, ROW = 330; // for packing a place on the board into one number, in 16ths of a tile: up to 20 rows
  // Everything that can be seen happening, one letter each. After the letter come two numbers: a tile
  // and an enemy, or a tile and an amount (jab, wound, fall, dew, heal, and the capital ones), or for
  // SPOTTED ones a tile (lob) or a size in hundredths, and a place on the board.
  const SHOTS = {
    f: 'solar', S: 'surge', T: 'thud',
    b: 'bolt', r: 'rail', s: 'slam', p: 'pulse', o: 'drive', c: 'clink', l: 'slip', z: 'clock', m: 'lob', k: 'blast', e: 'ember',
    j: 'jab', h: 'wound', x: 'fall', d: 'dew', i: 'heal',
    w: 'gust', g: 'aim', t: 'steam', n: 'shatter', q: 'freeze', y: 'splash', a: 'assist', v: 'save', u: 'starflare',
    L: 'link', B: 'bell', W: 'sluice', D: 'built', R: 'crown', C: 'coin',
    G: 'gift', P: 'timeout', // no place of their own: the number says who, and to whom
    X: 'spring',             // a trap goes off: its tile, and which sort it is * 64 + how much of it is left
    N: 'toss',               // a banana in the air, like a lob: whose tile, and where it comes down
    O: 'slipup',             // somebody steps on a peel: the tile, and who
    H: 'harpoon', I: 'chime', // a harpoon: whose tile, and who it hits. A glass rings: its tile, and how many it cheers on
    Q: 'astray',             // somebody is confused: where, and who. They take another road, or walk back
  };
  const SPOTTED = 'mketyfTN', SIZED = 'ketyfT';

  // One player's purse and everything they have done in this run. on: whether they are here.
  // draft: the relics they may pick from, or null. owed: how many more picks are waiting. left: seconds to pick.
  // rolled: they had this draft dealt again. paused: their one pause in this wave is used. wait: seconds until
  // an assist pays again. places: how many more units they have bought room for in this run (see capOf in session.js).
  const COUNTS = ['pops', 'tank', 'mended', 'saved', 'gave', 'assists', 'places'];
  function newBank(slot) {
    const bank = { slot, on: false, name: '', hue: slot % 16, crest: slot % 6, doctrine: -1 };
    return emptyBank(bank);
  }
  function emptyBank(bank) {
    Object.assign(bank, { gold: PURSE, dp: DP_START, relics: [], draft: null, rolled: false, owed: 0, left: 0, ready: false, paused: false, wait: 0 });
    for (const count of COUNTS) bank[count] = 0;
    TD.signBank(bank);
    return bank;
  }
  const letters = (list) => list.map((i) => DIGITS[i]).join('');
  const readLetters = (text) => (typeof text === 'string' ? [...text].map((l) => DIGITS.indexOf(l)).filter((i) => TD.RELICS[i]) : []);
  const bankRow = (b) => [b.slot, (b.on ? 1 : 0) | (b.ready ? 2 : 0) | (b.paused ? 4 : 0) | (b.rolled ? 8 : 0), b.name, b.hue, b.crest, b.doctrine,
    Number(b.gold.toFixed(1)), Number(b.dp.toFixed(2)), letters(b.relics), b.draft ? letters(b.draft) : '', Math.ceil(b.left), b.owed, ...COUNTS.map((c) => Math.round(b[c]))];

  class Sim {
    // rules: see RULES in session.js. banks: the purses to carry on with, by slot, if there are any.
    constructor(board, rules, banks) {
      this.board = board; this.rules = rules;
      const gates = board.ofKind('gate'), sluices = (1 << board.sluices.length) - 1, splits = ((1 << board.forks.length) - 1) << TD.FORK_BIT;
      this.gates = gates.length;
      // A route for every gate and every way the sluices and forks can be set: gate * STATES + bits. Bits that
      // mean nothing on this map, or on this gate's way, share the route without them.
      this.ground = [];
      this.forksOf = gates.map((gate) => board.trail(gate, 0).filter((tile) => tile.fork >= 0).map((tile) => tile.fork)); // whom each gate's way comes past
      gates.forEach((gate, g) => {
        let own = sluices;
        for (const k of this.forksOf[g]) own |= (1 << (TD.FORK_BIT + k)) & splits;
        for (let bits = 0; bits < STATES; bits++) {
          if (bits & ~own) { this.ground.push(this.ground[g * STATES + (bits & own)]); continue; }
          const points = board.trail(gate, bits).map((tile) => [tile.c + 0.5, tile.r + 0.5]);
          this.ground.push(new Route([[gate.c + 0.5 - gate.dirX * 0.4, gate.r + 0.5 - gate.dirZ * 0.4], ...points]));
        }
      });
      this.air = gates.map((gate, g) => new Route(board.airOf(g)));
      this.cells = board.tiles.map(() => []);
      this.covers = new Map(); // what a unit reaches, by tile, facing and how far
      this.lines = new Map();  // where on a route a tile's middle is, for holding enemies there
      this.forks = new Map();  // how far two routes run together
      this.turns = 0;          // quarter turns the turntables have made, up to 63 and round again
      this.spot = {}; this.nose = {};
      this.crew = new Map();   // the units, as handed over for the step under way
      this.traps = new Map();  // the traps on the lanes, the same way: those that are used up are taken out
      this.fallen = [];        // units beaten off the board, for the session to deal with
      this.events = [];
      this.banks = banks || new Map();
      this.heads = 1;          // players this wave is meant for
      this.reset();
    }

    bankOf(slot) {
      let bank = this.banks.get(slot);
      if (!bank) this.banks.set(slot, bank = newBank(slot));
      return bank;
    }
    emptyBank(slot) { emptyBank(this.bankOf(slot)); }
    get here() { return [...this.banks.values()].filter((bank) => bank.on); }
    // A unit's numbers, with its district, its upgrades and its owner's relics in them.
    stats(unit) { return TD.tuned(unit.type, unit.level, unit.tile, this.bankOf(unit.slot)); }

    reset() {
      this.phase = 'calm';
      this.wave = 0;        // the last wave that was started
      this.show = false;    // the harmless parade
      this.time = 0; this.next = 0; this.debt = 0;
      this.ids = this.ids || 0;
      this.enemies = new Map();
      this.tidy();
      this.shots = '';       // fired since the last snapshot
      this.newRun();
    }

    // Nothing in the air, nobody halfway through a shot.
    tidy() {
      this.bolts = []; this.bursts = []; this.shells = []; this.embers = [];
      this.peels = [];       // on the lanes: { x, z, left: walkers, life: seconds, unit, s }
      this.guns = new Map(); // tile -> { type, wait, eye, lamp }; eye: how long it has had something to do
      this.still = 0;        // seconds everyone stands still, under the Sky Clock
      // Of a wave that was called over before all of it was out: how many are still behind the doors, how far
      // its clock had got, and who they are (worked out again where that is not known, see tailOf).
      this.late = 0; this.shift = 0; this.tail = null;
      this.drives = [];      // who let an Overdrive go just now: { slot, at }
      this.fallen = [];
    }
    newRun() {
      this.wave = 0;
      this.dare = false;        // this wave was dared
      this.daring = false;      // the next one will be
      this.mostLives = this.lives = this.rules.lives;
      this.clockUsed = false;
      this.clockAt = 0;         // the first wave the Sky Clock may be wound up again in
      this.flared = false;      // the star has made its last stand
      this.sluice = 0;          // which way the sluices stand, as bits
      this.board.setSluices(0);
      this.sluiceWait = 0;      // seconds until one can be thrown again
      this.works = this.board.works.map(() => 0); // gold in each shared landmark
      this.bellAt = 0;          // the first wave the Flood Bell may ring in again
      this.sweep = 0;           // where the Lighthouse's beam points
      this.spinIn = SPIN_TIME;  // seconds of battle until the turntables turn
      this.age = 0;             // seconds of battle in this run
      this.wise = -1;           // the kind of unit this wave is padded against (the next one, between waves), or -1
      this.tally = new Map();   // pops of this wave by kind of unit
      for (const bank of this.banks.values()) emptyBank(bank);
    }

    // Small things may be dropped in a crush, but never the start or end of a wave.
    emit(event) { if (this.events.length < 400 || event.id === undefined) this.events.push(event); }

    planOf(n) { return planWave(n, false, this.heads, this.gates, this.rules, this.phase === 'wave' ? n === this.wave && this.dare : n === this.wave + 1 && this.daring); }
    get plan() {
      const key = (this.show ? 'show' : this.wave) + ',' + this.heads + ',' + (this.rules.ironclad ? 1 : 0) + ',' + (this.dare ? 1 : 0);
      if (this.planKey !== key) { this.planKey = key; this.planned = planWave(this.wave, this.show, this.heads, this.gates, this.rules, this.dare); }
      return this.planned;
    }
    // What a wave brings, for the preview: kinds is [{ kind, tier, count }], tier being the thickest one,
    // traits all the traits in it as bits, and doors the gates it comes out of.
    forecast(n) {
      const out = new Map(), doors = new Set();
      let traits = 0;
      for (const row of this.planOf(n)) {
        const seen = out.get(row.kind) || { kind: row.kind, tier: 0, count: 0 };
        seen.tier = Math.max(seen.tier, row.tier); seen.count++;
        out.set(row.kind, seen);
        traits |= row.traits;
        doors.add(row.gate);
      }
      return { kinds: [...out.values()].sort((a, b) => a.kind - b.kind), traits, doors: [...doors] };
    }

    // What a wave is a landmark for, for the rail at the top: whether it pays a relic, and who leads it.
    markOf(n) {
      return { relic: !!this.rules.relics && DRAFTS.includes(n), boss: n % 10 === 0 ? 'The Landlord' : n >= 7 && n % 5 === 2 ? 'The Bailiff' : '' };
    }
    // Whether somebody who is here is still looking at their relics.
    get picking() { return this.here.some((bank) => bank.draft); }

    // Enemies still to be dealt with in this wave.
    get left() { return this.enemies.size + (this.phase === 'wave' ? Math.max(0, this.plan.length - this.next) + this.late : 0); }
    // Whether so much of this wave is out that the next one may be called. Never out of the last one, and
    // never three at once. Never out of a dared one either: one prize at a time.
    get canCall() {
      return !!this.rules.early && !this.dare && this.phase === 'wave' && !this.show && this.wave !== FINAL && !this.late
        && this.next >= Math.ceil(this.plan.length * CALL_FROM) && this.left > 0;
    }
    // What calling would pay each player right now. It shrinks with every one that is popped: the danger and the prize go together.
    get callPrize() {
      const share = this.plan.length ? Math.min(1, this.left / this.plan.length) : 0;
      return { gold: Math.round(callPay(this.wave) * share), dp: CALL_DP + Math.round(CALL_MORE_DP * share) };
    }

    // The biggest thing on the board, for the bar at the top: { name, share }, or null.
    get boss() {
      if (this.show || this.phase !== 'wave') return null;
      let best = null;
      for (const e of this.enemies.values()) {
        if (isHuge(e.kind) && (!best || e.kind > best.kind || (e.kind === best.kind && e.d > best.d))) best = e;
      }
      if (!best) return null;
      let all = 0, left = best.hp;
      for (let t = 1; t <= KINDS[best.kind].hp.length; t++) {
        const hp = this.hpOf(best.kind, t, best.traits);
        all += hp;
        if (t < best.tier) left += hp;
      }
      return { name: best.kind === AIRSHIP ? "The Landlord's airship" : best.traits & CROWN ? 'The Crowned Bailiff' : 'The Bailiff', share: Math.max(0, Math.min(1, left / all)), e: best };
    }

    // DP fills up by itself, all the way in a wave and only so far between waves. Not before wave 1: nobody
    // gets anything for waiting there. The Lighthouse turns, and the sluices cool down.
    drip(seconds) {
      const most = this.phase === 'wave' && !this.show ? DP_MOST : DP_REST, rate = DP_RATE * (this.rules.turbo ? 1.6 : 1);
      if (this.wave && this.phase !== 'lost') {
        for (const bank of this.banks.values()) {
          if (bank.on && bank.dp < most) bank.dp = Math.min(most, bank.dp + seconds * rate * (TD.hasRelic(bank, 'falling') ? 1.25 : 1));
        }
      }
      this.sluiceWait = Math.max(0, this.sluiceWait - seconds);
      this.sweep = (this.sweep + seconds * SWEEP) % (Math.PI * 2);
    }

    // Real seconds, not the battle's: in a room nobody may keep the others waiting with a relic.
    hurry(seconds) {
      for (const bank of this.banks.values()) {
        if (!bank.draft) continue;
        bank.left -= seconds;
        if (bank.left <= 0 || !bank.on) this.takeRelic(bank, 0);
      }
    }

    indexOf(tile) { return tile.r * this.board.cols + tile.c; }
    routeOf(e) { return (KINDS[e.kind].air ? this.air : this.ground)[e.route]; }
    speedOf(e) { return e.v; }
    // How fast it walks right now, with everything that slows or stops it.
    paceOf(e) {
      if (this.still > 0 || e.ice > 0 || e.hold >= 0 || e.down > 0) return 0;
      const { speed, air, big } = KINDS[e.kind];
      let v = speed * (0.92 + 0.08 * e.tier) * (this.show ? 1 : (1 + Math.min(0.6, this.wave * 0.014)) * (this.rules.pace ? 1.25 : 1) * (this.dare ? DARE_PACE : 1));
      if (e.fast) v *= RUSH;
      if (e.chill > 0) v *= 1 - e.cold * (big ? 0.5 : 1);
      if (!air && (e.fresh > 0 || this.board.forks.length)) {
        const tile = this.board.at(Math.floor(e.x), Math.floor(e.z));
        if (tile && e.fresh > 0 && tile.zone === 3) v *= BRINE; // the Salt Market's lanes
        if (tile && tile.road === 'wind') v *= WIND;
      }
      return e.lost > 0 ? -v * LOST_PACE : v;
    }
    // Which bits a new enemy's route has: the sluices as they stand, and its own choice at every fork it comes
    // past. Heavy ones, and everybody in the first waves, take the town road.
    roadOf(row) {
      let bits = this.sluice;
      if (this.show || (this.wave >= FORK_FROM && !isHuge(row.kind) && row.kind !== DOORMAN)) {
        for (const k of this.forksOf[row.gate]) if ((this.ids * 7 + k * 3) % 10 < LONG_WAY) bits |= 1 << (TD.FORK_BIT + k);
      }
      return row.gate * STATES + bits;
    }
    offsetOf(e) { return e.off; }
    hpOf(kind, tier, traits) {
      const n = this.wave;
      const grow = this.show ? 1 : kind === AIRSHIP ? 0.75 + Math.max(0, n - 10) * 0.1 : kind === BAILIFF ? 0.3 + n * 0.1 : kind === DOORMAN || kind === SLINGER ? 1 + n * 0.03
        : 1 + Math.floor(Math.max(0, n - FINAL) / 6); // in freeplay even the small ones toughen up
      const crowd = this.show ? 1 : 1 + 0.06 * (Math.min(8, this.heads) - 1);
      return Math.min(4000, Math.max(1, Math.round(KINDS[kind].hp[tier - 1] * grow * crowd * (traits & CROWN ? 3 : 1))));
    }

    // 'go' opens the doors for the next wave (from the first one again after a loss), 'show' sends the parade.
    start(what) {
      if (this.phase === 'wave') return false;
      if (this.phase === 'lost') this.newRun();
      this.show = what === 'show';
      if (!this.show) this.wave++;
      this.dare = !this.show && this.daring;
      this.daring = false;
      this.phase = 'wave';
      this.time = 0; this.next = 0; this.debt = 0;
      this.spinIn = SPIN_TIME;
      this.enemies.clear();
      this.tidy();
      for (const bank of this.banks.values()) bank.ready = bank.paused = false;
      this.warm();
      this.emit({ type: 'open' });
      return true;
    }
    // A Starlight player's units have some charge in them as the doors open.
    warm() { for (const unit of this.crew.values()) if (TD.warmOf(this.bankOf(unit.slot))) unit.charge = Math.max(unit.charge, WARM); }

    // Arm the next wave as a dare, or take that back. Only between waves, and it holds for one wave.
    setDare(on) {
      if (this.phase !== 'calm' || this.daring === !!on) return false;
      this.daring = !!on;
      return true;
    }

    // The next wave, while this one is still walking. Whoever of it is behind the doors comes out as well.
    call(heads) {
      if (!this.canCall) return false;
      const prize = this.callPrize;
      this.called = prize; // for the words on the screen
      this.pay();
      this.learn();
      for (const bank of this.here) { bank.dp = Math.min(DP_MOST, bank.dp + prize.dp); bank.gold += prize.gold; bank.paused = false; }
      this.tail = this.plan.slice(this.next); this.late = this.tail.length; this.shift = this.time;
      this.wave++;
      this.heads = heads;
      this.time = 0; this.next = 0;
      this.warm();
      this.emit({ type: 'early' });
      return true;
    }
    // Who is still to come of the wave before. Only the host that called knows for sure; one that took over
    // works it out from that wave's plan.
    tailOf() {
      if (!this.tail || this.tail.length < this.late) this.tail = this.planOf(this.wave - 1).slice(-this.late);
      return this.tail;
    }

    // A wave is behind them: everybody gets the town's gold, and now and then a relic.
    pay() {
      for (const bank of this.here) bank.gold += wavePay(this.wave);
      if (MENDS.includes(this.wave)) this.lives = Math.min(this.mostLives, this.lives + 1);
      if (DRAFTS.includes(this.wave)) this.deal();
    }

    // What the doors made of the wave that is over: whether one kind of unit did nearly all of it.
    learn() {
      let all = 0, top = -1, most = 0;
      for (const [type, pops] of this.tally) { all += pops; if (pops > most) { most = pops; top = type; } }
      this.tally.clear();
      this.wise = this.wave >= LEARN_FROM && all >= LEARN_POPS && most / all > LEARN_SHARE ? top : -1;
    }

    // ---- relics ------------------------------------------------------------
    deal() {
      if (!this.rules.relics) return;
      for (const bank of this.here) { bank.owed++; this.offer(bank); }
    }
    offer(bank) {
      if (bank.draft || !bank.owed) return;
      bank.owed--;
      const draft = TD.dealRelics(bank);
      if (draft.length) { bank.draft = draft; bank.left = DRAFT_TIME; bank.rolled = false; } else bank.gold += 25; // they have them all
    }
    // Three others instead of these, once in every draft.
    reroll(bank, free) {
      if (!bank.draft || bank.rolled || (!free && bank.gold < REROLL)) return false;
      const draft = TD.dealRelics(bank, bank.draft);
      if (!draft.length) return false;
      if (!free) bank.gold -= REROLL;
      bank.draft = draft; bank.rolled = true; bank.left = Math.max(bank.left, DRAFT_TIME / 2);
      return true;
    }
    takeRelic(bank, i) {
      const relic = bank.draft && bank.draft[i];
      if (relic === undefined || relic === null) return false;
      const before = new Map();
      for (const unit of this.crew.values()) if (unit.slot === bank.slot) before.set(unit, unit.hp / this.stats(unit).hp);
      bank.relics.push(relic);
      bank.draft = null; bank.left = 0;
      TD.signBank(bank);
      for (const [unit, share] of before) unit.hp = this.stats(unit).hp * share; // as hurt as they were
      this.offer(bank);
      return true;
    }

    place(e) {
      const s = this.routeOf(e).at(e.d, this.spot), off = this.offsetOf(e);
      e.x = s.x - s.dz * off;
      e.z = s.z + s.dx * off;
    }

    // An enemy. hold: the lane tile a unit is holding it on, or -1. past: the last one it got past.
    // bite: seconds until its next blow while held. born: the layers it started with, low: the fewest it has
    // had (layers that grew back pay nothing). grow: seconds since it was last hit. The rest are seconds
    // left: chilled, frozen, brittle, freshly split, seen in spite of its Camo. off: how far beside the
    // middle of the lane it walks, always the same for the same id. chillBy and seenBy: the unit that did it.
    // mark: seconds each element is still on it, by: who put it there. react: seconds until two can react
    // again. load, wind and foe: an Ember Slinger's next shot, its fuse, and whom it is meant for.
    // trod: the trap it is standing on, which has had its go at it. down: seconds it still lies on the ground,
    // upright: seconds until it can fall again. struck: when each kind of unit last hit it.
    make(id, kind, route) {
      const lot = Math.sin(id * 12.9898) * 43758.5453, off = (lot - Math.floor(lot) - 0.5) * 2 * KINDS[kind].sway;
      return {
        id, kind, route, off, tier: 1, hp: 1, d: 0, x: 0, z: 0, v: 0, flags: 0, traits: 0, iron: false, fast: false, hold: -1, past: -1, bite: 0,
        born: 1, low: 9, grow: 0, chill: 0, cold: 0, ice: 0, brittle: 0, fresh: 0, seen: 0, knocks: 0, chillBy: null, seenBy: null,
        mark: [0, 0, 0, 0], by: [null, null, null, null], react: 0, load: 1, wind: 0, foe: null, trod: null,
        down: 0, upright: 0, struck: null, lost: 0,
      };
    }

    spawn(kind, tier, route, d, fast, traits) {
      if (this.enemies.size >= MAX) return null;
      this.ids = (this.ids + 1) % 262144;
      const e = this.make(this.ids, kind, route);
      e.tier = e.born = tier; e.hp = this.hpOf(kind, tier, traits); e.d = Math.max(0, d);
      e.traits = traits & (CAMO | REGROW | CROWN); e.iron = !!(traits & IRON);
      if (fast) { e.fast = true; e.fresh = FRESH; }
      this.place(e);
      this.enemies.set(e.id, e);
      if (traits & CROWN) this.fire('R', 0, e.id);
      return e;
    }

    // ---- deciding (you when alone, or the host) ----------------------------
    // units may lose members: those that are beaten are taken out and put in `fallen`. traps lose the ones
    // that are used up.
    advance(seconds, units, traps) {
      this.crew = units;
      if (traps) this.traps = traps;
      if (this.phase !== 'wave') { this.debt = 0; this.tuneUp(units); return; }
      this.debt += seconds;
      while (this.debt >= TICK && this.phase === 'wave') { this.debt -= TICK; this.step(units); }
    }

    step(units) {
      this.time += TICK; this.age += TICK;
      this.crew = units;
      if (this.board.tables.length && !this.show && (this.spinIn -= TICK) <= 0) { this.spinIn += SPIN_TIME; this.spin(units); }
      const plan = this.plan;
      const out = (row) => this.spawn(row.kind, row.tier, KINDS[row.kind].air ? row.gate : this.roadOf(row), 0, !!row.fast, row.traits);
      while (this.late) {
        const tail = this.tailOf(), row = tail[tail.length - this.late];
        if (!row) { this.late = 0; break; }
        if (row.at > this.time + this.shift || this.enemies.size >= MAX) break;
        this.late--;
        out(row);
      }
      while (this.next < plan.length && plan[this.next].at <= this.time && this.enemies.size < MAX) out(plan[this.next++]);
      for (const bank of this.banks.values()) if (bank.wait > 0) bank.wait -= TICK;
      const walls = this.wallsOf(units), lamp = this.lamp;
      const traps = this.show ? null : this.traps, sprung = [], tripped = [];
      if (this.peels.length) this.peels = this.peels.filter((peel) => (peel.life -= TICK) > 0 && peel.left > 0);
      const peels = this.peels;
      for (const cell of this.cells) cell.length = 0;
      for (const e of this.enemies.values()) {
        if (e.chill > 0) e.chill -= TICK;
        if (e.ice > 0) e.ice -= TICK;
        if (e.brittle > 0) e.brittle -= TICK;
        if (e.fresh > 0) e.fresh -= TICK;
        if (e.seen > 0) e.seen -= TICK;
        if (e.react > 0) e.react -= TICK;
        if (e.down > 0) e.down -= TICK;
        if (e.upright > 0) e.upright -= TICK;
        if (e.lost > 0 && e.down <= 0) e.lost -= TICK;
        for (let k = 0; k < 4; k++) if (e.mark[k] > 0) e.mark[k] -= TICK;
        if (lamp && e.traits & CAMO && this.inBeam(lamp, e.x, e.z)) { e.seen = Math.max(e.seen, 1); e.seenBy = null; }
        this.regrow(e);
        this.halt(e, walls);
        if (e.kind === SLINGER) this.sling(e);
        e.v = this.paceOf(e);
        e.flags = this.flagsOf(e);
        e.d = Math.max(Math.min(e.d, 0.1), e.d + e.v * TICK);
        if (e.d >= this.routeOf(e).length - HOME) {
          this.arrive(e);
          if (this.phase !== 'wave') return;
          continue;
        }
        this.place(e);
        const cell = this.cellAt(e.x, e.z);
        if (cell) cell.push(e);
        if (peels.length && e.v > 0 && e.upright <= 0 && !KINDS[e.kind].air && !KINDS[e.kind].big) {
          for (const peel of peels) {
            if (peel.left > 0 && Math.abs(peel.x - e.x) < PEEL_REACH && Math.abs(peel.z - e.z) < PEEL_REACH) { peel.left--; e.upright = UPRIGHT; tripped.push([e, peel]); break; }
          }
        }
        if (traps && (traps.size || e.trod)) {
          const kind = KINDS[e.kind], trap = (!kind.air && !kind.big && traps.get(this.board.at(Math.floor(e.x), Math.floor(e.z)))) || null;
          if (trap !== e.trod) { e.trod = trap; if (trap) sprung.push(e); }
        }
      }
      for (const e of sprung) this.spring(e, e.trod); // after the walk: what falls out of them must not walk in it
      for (const [e, peel] of tripped) this.trip(e, peel);
      this.still = Math.max(0, this.still - TICK);
      this.tuneUp(units);
      for (const unit of units.values()) {
        unit.lit = !!lamp && this.inBeam(lamp, unit.tile.c + 0.5, unit.tile.r + 0.5);
        this.work(unit);
      }
      this.fly();
      this.land();
      this.burst();
      if (this.next >= plan.length && !this.late && !this.enemies.size) {
        this.phase = 'calm';
        this.dare = false;
        const fallen = this.fallen;
        this.tidy();
        this.fallen = fallen;
        for (const unit of units.values()) unit.hp = this.stats(unit).hp; // everyone mends between waves
        if (!this.show) { this.pay(); this.learn(); }
        this.emit({ type: 'clear' });
      }
    }

    // A quarter turn clockwise of every turntable: whoever stands on it goes along to the next tile, and faces
    // the next way. What each of them was in the middle of goes along as well.
    spin(units) {
      for (const { tiles } of this.board.tables) {
        const riders = tiles.map((tile) => units.get(tile)), guns = tiles.map((tile) => this.guns.get(tile));
        for (const tile of tiles) { units.delete(tile); this.guns.delete(tile); }
        tiles.forEach((tile, i) => {
          const to = tiles[(i + 1) % 4], unit = riders[i];
          if (guns[i]) this.guns.set(to, guns[i]);
          if (!unit) return;
          unit.tile = to; unit.dir = (unit.dir + 1) % 4;
          units.set(to, unit);
        });
      }
      this.turns = (this.turns + 1) % 64;
    }

    flagsOf(e) {
      return (e.fast ? FAST : 0) | (e.chill > 0 ? COLD : 0) | (e.ice > 0 || this.still > 0 ? ICE : 0) | (e.hold >= 0 ? HELD : 0)
        | e.traits | (e.iron ? IRON : 0) | (e.seen > 0 ? SEEN : 0) | (this.primeOf(e) + 1) * PRIME;
    }
    // The element that waits on it for another one to react with: the newest, or -1. None while it is still
    // getting over the last reaction.
    primeOf(e) {
      if (e.react > 0) return -1;
      let best = -1;
      for (let k = 0; k < 4; k++) if (e.mark[k] > 0 && (best < 0 || e.mark[k] > e.mark[best])) best = k;
      return best;
    }

    // A Regrow enemy that is left alone gets its popped layers back, one at a time.
    regrow(e) {
      if (!(e.traits & REGROW) || e.tier >= e.born || e.ice > 0 || this.still > 0) return;
      e.grow += TICK;
      if (e.grow < GROW) return;
      e.grow = 0;
      e.tier++;
      e.hp = this.hpOf(e.kind, e.tier, e.traits);
    }

    // An Ember Slinger shoots while it walks, always at whoever was deployed last of those in its reach. A
    // red arc shows who it will be.
    sling(e) {
      if (this.show || this.still > 0 || e.ice > 0 || e.down > 0) return;
      const { reach, wait, hit } = KINDS[SLINGER].sling;
      if (e.wind > 0) {
        e.wind -= TICK;
        if (e.wind > 0) return;
        if (e.foe && this.crew.get(e.foe.tile) === e.foe) this.wound(e.foe, hit + Math.floor(this.wave / 5));
        e.load = wait; e.foe = null;
        return;
      }
      e.load -= TICK;
      if (e.load > 0) return;
      let newest = null;
      for (const unit of this.crew.values()) {
        if (Math.hypot(unit.tile.c + 0.5 - e.x, unit.tile.r + 0.5 - e.z) <= reach && (!newest || unit.seq > newest.seq)) newest = unit;
      }
      if (!newest) { e.load = 0.2; return; }
      e.foe = newest; e.wind = FUSE;
      this.fire('g', this.indexOf(newest.tile), e.id);
    }

    // ---- holding the lane --------------------------------------------------
    // Every lane tile with a unit on it that holds enemies, and how full it is: tile -> { cap, held, count, unit }.
    wallsOf(units) {
      const walls = new Map();
      for (const unit of units.values()) {
        const s = this.stats(unit);
        if (s.block) walls.set(this.indexOf(unit.tile), { cap: s.block, held: 0, count: 0, unit });
      }
      for (const e of this.enemies.values()) {
        if (e.hold < 0) continue;
        const wall = walls.get(e.hold), weight = KINDS[e.kind].weight;
        if (!wall || wall.held + weight > wall.cap) e.hold = -1;
        else { wall.held += weight; wall.count++; }
      }
      return walls;
    }

    // How many places are taken on each lane unit, for the picture: tile -> places. Read off the enemies'
    // flags and where they stand, so it is right as well for whoever only follows along.
    holding() {
      const out = new Map();
      for (const e of this.enemies.values()) {
        if (!(e.flags & HELD)) continue;
        const tile = this.board.at(Math.floor(e.x), Math.floor(e.z));
        if (tile) out.set(tile, (out.get(tile) || 0) + KINDS[e.kind].weight);
      }
      return out;
    }

    // How far along a route the middle of a tile is.
    lineAt(route, at) {
      const key = route * 1000 + at;
      let line = this.lines.get(key);
      if (line === undefined) {
        const r = this.ground[route], x = at % this.board.cols + 0.5, z = Math.floor(at / this.board.cols) + 0.5;
        let near = Infinity;
        for (let i = 0; i <= r.last; i++) {
          const far = Math.hypot(r.x[i] - x, r.z[i] - z);
          if (far < near) { near = far; line = r.length * i / r.last; }
        }
        this.lines.set(key, line);
      }
      return line;
    }

    // Stops an enemy in front of a unit with room left, and lets it hit that unit while it is stopped.
    // When the unit is full, the rest walk past.
    halt(e, walls) {
      const { weight, hit } = KINDS[e.kind];
      if (!weight || !walls.size) return;
      if (e.hold >= 0) {
        const { unit } = walls.get(e.hold);
        if (TD.soaks(this.bankOf(unit.slot))) { e.mark[EL.brine] = MARK; e.by[EL.brine] = unit; } // the Brine doctrine
        if (this.still > 0 || e.ice > 0 || this.show) return;
        e.bite -= TICK;
        if (e.bite > 0) return;
        e.bite = BITE;
        this.wound(walls.get(e.hold).unit, hit + (e.kind === SCAMP && e.tier > 2 ? 1 : 0));
        return;
      }
      if (e.lost > 0) return; // nobody holds on to one that is walking away
      const c = Math.floor(e.x), r = Math.floor(e.z), at = r * this.board.cols + c, wall = walls.get(at);
      if (!wall || e.past === at) return;
      const line = this.lineAt(e.route, at);
      if (e.d < line - Math.min(0.46, 0.32 + wall.count * 0.05)) return; // they stand shoulder to shoulder in front of it
      const room = wall.held + weight <= wall.cap;
      if (!room) { e.past = at; this.fire('l', 0, e.id); return; }
      if (e.d > line + 0.3) { e.past = at; return; } // already behind it
      e.hold = at; e.bite = BITE * 0.6; wall.held += weight; wall.count++;
    }

    // A unit takes a blow. At 0 it leaves the board.
    wound(unit, amount) {
      if (unit.hp <= 0) return;
      const at = this.indexOf(unit.tile);
      this.bankOf(unit.slot).tank += Math.min(unit.hp, amount);
      unit.hp = Math.max(0, unit.hp - amount);
      this.fire('h', at, Math.ceil(amount));
      if (unit.hp > 0) return;
      this.crew.delete(unit.tile);
      this.fallen.push(unit);
      this.fire('x', at, unit.type);
    }

    cellAt(x, z) {
      const c = Math.floor(x), r = Math.floor(z);
      return c < 0 || r < 0 || c >= this.board.cols || r >= this.board.rows ? null : this.cells[r * this.board.cols + c];
    }

    arrive(e) {
      this.enemies.delete(e.id);
      this.emit({ type: 'leak', id: e.id, kind: e.kind });
      if (this.show) return;
      this.lives = Math.max(0, this.lives - KINDS[e.kind].cost);
      if (this.lives) {
        if (this.lives <= FLARE_AT && !this.flared && this.rules.flare) this.lastStand();
        return;
      }
      this.phase = 'lost';
      this.enemies.clear();
      this.tidy();
      this.emit({ type: 'lost' });
    }

    // Once a run, when it is nearly out, the star throws everyone near it back and gives every player DP.
    lastStand() {
      this.flared = true;
      for (const e of this.enemies.values()) {
        if (this.routeOf(e).length - e.d > FLARE_REACH) continue;
        e.d = Math.max(0, e.d - FLARE_BACK * (KINDS[e.kind].big ? 0.5 : 1)); e.hold = -1; e.past = -1;
        this.place(e);
      }
      for (const bank of this.here) bank.dp = Math.min(DP_MOST, bank.dp + FLARE_DP);
      this.fire('u', this.indexOf(this.board.ofKind('goal')[0]), 0);
    }

    // ---- units at work -----------------------------------------------------
    // What a unit covers: the enemy lists of those tiles, and the tiles themselves.
    coverOf(unit, s) {
      const key = ((((s.near + 8) * 32 + s.deep) * 8 + s.wide) * 2 + (s.climb > 1 ? 1 : 0)) * 4096 + this.indexOf(unit.tile) * 4 + unit.dir;
      let cover = this.covers.get(key);
      if (!cover) {
        const tiles = this.board.reach(unit.tile, unit.dir, s);
        cover = { cells: tiles.map((t) => this.cells[this.indexOf(t)]), tiles: new Set(tiles) };
        this.covers.set(key, cover);
      }
      return cover;
    }

    // Whether an enemy still carries its door, and carries it towards this spot. Bolts bounce off it. Flat on
    // the ground it covers nobody.
    shielded(e, x, z) {
      if (e.kind !== DOORMAN || e.tier !== 3 || e.down > 0) return false;
      const way = this.routeOf(e).at(e.d, this.nose), dx = x - e.x, dz = z - e.z;
      return dx * way.dx + dz * way.dz > 0.35 * (Math.hypot(dx, dz) || 1);
    }

    // Whether a unit can go for this enemy at all. A unit always notices whom it is holding.
    sees(e, unit, s) {
      if (e.tier < 1 || (KINDS[e.kind].air && !s.air)) return false;
      if (s.camo || e.seen > 0 || e.hold === this.indexOf(unit.tile)) return true;
      return !(e.traits & CAMO) && !(this.board.forks.length && this.misty(e, unit));
    }
    // On a misty road only whoever is close makes anybody out.
    misty(e, { tile }) {
      if (KINDS[e.kind].air) return false;
      const on = this.board.at(Math.floor(e.x), Math.floor(e.z));
      return !!on && on.road === 'mist' && Math.hypot(tile.c + 0.5 - e.x, tile.r + 0.5 - e.z) > MIST_SIGHT;
    }
    // Stands still for a moment. The biggest shake it off sooner.
    daze(e, seconds) {
      const { big, weight } = KINDS[e.kind];
      e.ice = Math.max(e.ice, seconds * (big ? 0.3 : weight > 1 || e.traits & CROWN ? 0.5 : 1));
    }

    // Who a unit goes for, best first: closest to the star, toughest, closest to the unit, or furthest behind.
    // Whoever its bolts would bounce off comes last.
    sight(unit, s, most) {
      const x = unit.tile.c + 0.5, z = unit.tile.r + 0.5, list = [];
      let best = null, low = Infinity;
      for (const cell of this.coverOf(unit, s).cells) for (const e of cell) {
        if (!this.enemies.has(e.id) || !this.sees(e, unit, s)) continue;
        const togo = this.routeOf(e).length - e.d;
        let score = unit.aim === 3 ? -togo : unit.aim === 2 ? Math.hypot(e.x - x, e.z - z)
          : unit.aim === 1 ? togo * 0.01 - KINDS[e.kind].cost * 1000 - e.tier * 100 - e.hp : togo;
        if (s.sharp && (e.iron || (s.bolts && this.shielded(e, x, z)))) score += 1e6;
        if (most > 1) list.push([score, e]);
        else if (score < low) { low = score; best = e; }
      }
      if (most > 1) return list.sort((a, b) => a[0] - b[0]).slice(0, most).map((row) => row[1]);
      return best ? [best] : [];
    }

    // Units in this unit's cone that are hurt, worst first.
    hurtNear(unit, cover) {
      const out = [];
      for (const other of this.crew.values()) {
        const most = this.stats(other).hp;
        if (other.hp > 0 && other.hp < most && cover.tiles.has(other.tile)) out.push([other.hp / most, other]);
      }
      return out.sort((a, b) => a[0] - b[0]).map((row) => row[1]);
    }
    // by: the unit that does the healing.
    mend(unit, amount, by) {
      const most = this.stats(unit).hp, got = Math.min(amount, most - unit.hp), at = this.indexOf(unit.tile);
      if (!(got > 0)) return;
      const close = unit.hp < most * 0.2, healer = this.bankOf(by.slot);
      unit.hp += got;
      healer.mended += got;
      this.fire('i', at, Math.ceil(got));
      if (by.slot === unit.slot) return;
      if (close) { healer.saved++; this.fire('v', at, by.slot); }
      this.assist(by, unit);
    }
    earn(amount, unit) {
      const bank = this.bankOf(unit.slot);
      bank.dp = Math.min(DP_MOST, bank.dp + amount);
      this.fire('d', this.indexOf(unit.tile), amount);
    }
    // Gold a unit makes by itself, for whoever placed it.
    coin(amount, unit) {
      this.bankOf(unit.slot).gold += amount;
      this.fire('C', this.indexOf(unit.tile), amount);
    }

    // Two players' units did something together: gold and a bit of charge for both, but not too often.
    assist(one, two) {
      if (!one || !two || one.slot === two.slot || this.show) return;
      const a = this.bankOf(one.slot), b = this.bankOf(two.slot);
      if (!a.on || !b.on || a.wait > 0 || b.wait > 0) return;
      for (const [bank, unit] of [[a, one], [b, two]]) {
        bank.wait = 0.8; bank.gold++; bank.assists++;
        unit.charge = Math.min(1, unit.charge + 0.04);
      }
      this.fire('a', this.indexOf(one.tile), 1);
    }

    // One unit looks for something to do.
    work(unit) {
      const { tile, type } = unit, s = this.stats(unit), at = this.indexOf(tile);
      let gun = this.guns.get(tile);
      if (!gun || gun.type !== type) { gun = { type, wait: tile.seed * 0.4, eye: 0, lamp: 0 }; this.guns.set(tile, gun); }
      gun.wait = Math.max(0, gun.wait - TICK * (unit.rush > 0 ? 1.6 : 1) * (1 + (unit.tune || 0)));
      if (unit.rush > 0) unit.rush = Math.max(0, unit.rush - TICK);
      if (unit.surge > 0) unit.surge = Math.max(0, unit.surge - TICK);
      if (unit.hp > s.hp) unit.hp = s.hp;
      if (s.mend && unit.hp < s.hp) unit.hp = Math.min(s.hp, unit.hp + s.mend * TICK);
      if (s.dp && !this.show) {
        gun.lamp += TICK;
        if (gun.lamp >= s.dpWait) { gun.lamp = 0; this.earn(s.dp, unit); if (s.coin) this.coin(s.coin, unit); }
      }
      if (gun.wait && !s.slow) return;
      const cover = this.coverOf(unit, s), all = [];
      for (const cell of cover.cells) for (const e of cell) if (this.sees(e, unit, s)) all.push(e);
      // Stargazer: its cold light never stops, and nobody hides in it.
      if (s.slow) {
        for (const e of all) {
          this.chill(e, s.slow, 0.2, unit);
          if (e.seen <= 0) e.seenBy = unit;
          e.seen = Math.max(e.seen, 0.3);
          // What a trap left on them reacts as the light first falls on them, whichever of the two came first.
          if (e.mark[EL.star] <= 0 && e.react <= 0 && e.by.some((by, k) => by && by.trap && e.mark[k] > 0)) {
            const more = this.touch(e, EL.star, unit, 0);
            if (more) this.hurt(e, more, unit);
          }
          e.mark[EL.star] = MARK; e.by[EL.star] = unit;
          if (s.brittle) e.brittle = Math.max(e.brittle, 0.2);
        }
      }
      if (gun.wait) return;
      const hurt = s.heal ? this.hurtNear(unit, cover) : [];
      gun.eye = all.length || hurt.length || (s.tune && this.enemies.size) ? gun.eye + TICK : 0;
      if (gun.eye < s.aim) return;
      gun.wait = s.wait;

      if (type === T.stargazer) {
        this.fire('p', at, 0);
        if (s.stun) for (const e of all) this.daze(e, s.stun);
        for (const e of all) if (e.tier === KINDS[e.kind].hard) this.hurt(e, s.strip * s.power, unit);
        const healed = s.healAll ? hurt : hurt.slice(0, 1);
        for (const other of healed) {
          this.mend(other, s.heal, unit);
          if (s.rush) other.rush = Math.max(other.rush || 0, s.rush);
        }
        this.gain(unit, s, Math.min(5, all.length + healed.length * 2));
      } else if (type === T.lamplighter) {
        // Whoever it is holding first, then whoever is closest to getting past.
        all.sort((a, b) => (b.hold === at) - (a.hold === at) || b.d - a.d);
        this.fire('j', at, 0);
        for (const e of all.slice(0, s.hits)) {
          if (s.sharp && e.iron) {
            // Enough knocks do wear iron off, so a held one cannot stand there for ever while its holder is healed.
            this.fire('c', 0, e.id);
            if (++e.knocks >= KNOCKS) e.iron = false;
          } else this.hurt(e, s.hit, unit, s);
        }
      } else if (type === T.bulwark) {
        // One slam hits everything on foot round it, doors, iron or not.
        this.fire('s', at, 0);
        for (const e of all) { if (s.numb) this.chill(e, 0.5, s.numb, unit); if (s.stun) this.daze(e, s.stun); this.hurt(e, s.hit + (e.down > 0 ? 1 : 0), unit, s); }
      } else if (type === T.tide) {
        this.fire('w', at, 0);
        for (const e of all) {
          if (s.numb) this.chill(e, 0.35, s.numb, unit);
          this.hurt(e, s.hit, unit, s);
          this.shove(e, s.push, unit, s);
        }
      } else if (type === T.mortar) {
        const [best] = this.sight(unit, s, 1);
        if (best) this.lob(unit, s, this.ahead(best), 0);
      } else if (type === T.banana) {
        // One for each of the best targets, and the rest in front of the first one.
        const list = this.sight(unit, s, s.bunch);
        for (let i = 0; list.length && i < s.bunch; i++) this.toss(unit, s, list[i] ? this.ahead(list[i]) : this.ahead(list[0], 0.55 * (i - list.length + 1)), i * 0.1);
      } else if (type === T.harpooner) {
        const [best] = this.sight(unit, s, 1);
        if (best) this.harpoon(unit, s, best, s.hit, s);
      } else if (type === T.harmonica) {
        const friends = this.friendsOf(unit, cover);
        this.fire('I', at, friends.length);
        for (const other of friends) other.charge = Math.min(1, other.charge + s.ring);
        for (const e of all.slice(0, s.hits)) this.hurt(e, s.hit, unit, s);
      } else this.shoot(unit, s, at);
    }

    // ---- the Glass Harmonica -------------------------------------------------
    // Every unit it reaches, without those of its own kind.
    friendsOf(unit, cover) {
      const out = [];
      for (const other of this.crew.values()) if (other.type !== T.harmonica && cover.tiles.has(other.tile)) out.push(other);
      return out;
    }
    // Who works faster, and hits harder, because one of them plays nearby: unit.tune and unit.loud. The best
    // one counts, two do not add up.
    tuneUp(units) {
      let any = false;
      for (const unit of units.values()) { unit.tune = unit.loud = 0; if (unit.type === T.harmonica) any = true; }
      if (!any) return;
      for (const unit of units.values()) {
        if (unit.type !== T.harmonica) continue;
        const s = this.stats(unit), friends = this.friendsOf(unit, this.coverOf(unit, s));
        const much = s.tune * Math.min(s.choir, new Set(friends.map((other) => other.type)).size);
        for (const other of friends) { other.tune = Math.max(other.tune, much); other.loud = Math.max(other.loud, s.loud); }
      }
    }

    // ---- the Harpooner -------------------------------------------------------
    // One throw at one enemy, and with a longer rope on into those nearest behind it. ring: its numbers, when
    // the hits should fill its charge ring.
    harpoon(unit, s, first, hit, ring) {
      let at = first;
      const done = new Set();
      for (let i = 0; at && i <= s.rope; i++) {
        done.add(at);
        this.fire('H', this.indexOf(unit.tile), at.id);
        const { x, z } = at;
        this.chill(at, 0.5, s.pin, unit);
        if (s.hook) at.ice = Math.max(at.ice, s.hook * (KINDS[at.kind].big ? 0.4 : 1));
        this.hurt(at, hit, unit, ring, EL.brine);
        at.brittle = Math.max(at.brittle, s.pin); // after the hit, so it is the others who gain by it
        at = null;
        if (i === s.rope) break;
        let near = ROPE;
        for (const e of this.within(x, z, ROPE)) {
          const far = Math.hypot(e.x - x, e.z - z);
          if (!done.has(e) && e.tier > 0 && far < near && this.sees(e, unit, s)) { near = far; at = e; }
        }
      }
    }

    // ---- bananas ---------------------------------------------------------------
    toss(unit, s, spot, wait, boost) { this.lob(unit, s, spot, wait, boost); this.shells[this.shells.length - 1].peel = true; }
    // One comes down: whoever is under it gets it on the head, and the peel stays. Nobody slips on iron feet
    // any less, but only a burning one hurts them.
    splat({ x, z, unit, s, free, boost }) {
      for (const e of this.within(x, z, SPLAT)) if (!KINDS[e.kind].air) this.squash(e, unit, s, boost, free);
      if (this.peels.length >= PEELS) this.peels.shift();
      this.peels.push({ x, z, left: s.slips, life: PEEL_LIFE, unit, s });
    }
    squash(e, unit, s, boost, free) {
      if (e.iron && !s.fry) { this.fire('c', 0, e.id); return; }
      e.iron = false;
      this.hurt(e, s.hit * boost, unit, free ? null : s, EL.ember);
    }
    // Somebody steps on a peel. The Bailiff and Crowned ones are soon up again.
    trip(e, { unit, s }) {
      if (e.tier < 1 || !this.enemies.has(e.id)) return;
      const heavy = KINDS[e.kind].weight > 1 || e.traits & CROWN;
      e.down = s.down * (heavy ? HEAVY_DOWN : 1);
      e.upright = e.down + UPRIGHT;
      e.hold = -1;
      if (s.slide && !heavy) { e.d = Math.max(0, e.d - s.slide); e.past = -1; this.place(e); }
      const tile = this.board.at(Math.floor(e.x), Math.floor(e.z));
      if (tile) this.fire('O', this.indexOf(tile), e.id);
      if (!heavy) this.astray(e);
      const { x, z } = e;
      if (e.iron && !s.fry) this.gain(unit, s, 1); else this.squash(e, unit, s, 1, false);
      if (s.pop) this.blast(x, z, 1, s.pop, unit, s, 'k');
    }
    // Whoever slipped no longer knows the way: it takes the other road at the next junction it has not come to
    // yet, and where there is none it first walks back a little.
    astray(e) {
      let to = -1, near = Infinity;
      for (let k = 0; k < this.board.sluices.length + this.board.forks.length; k++) {
        const bit = k < this.board.sluices.length ? 1 << k : 1 << (TD.FORK_BIT + k - this.board.sluices.length), other = e.route ^ bit;
        const at = this.forkOf(e.route, other);
        if (at >= Math.min(this.ground[e.route].length, this.ground[other].length) - 0.1) continue; // the same road, as far as this one goes
        if (e.d < at - 0.05 && at < near) { near = at; to = other; }
      }
      if (to >= 0) { e.route = to; this.place(e); } else e.lost = LOST;
      e.past = -1;
      const tile = this.board.at(Math.floor(e.x), Math.floor(e.z));
      if (tile) this.fire('Q', this.indexOf(tile), e.id);
    }

    // Back down the lane it goes. Heavy ones hardly move unless s.heavy. Whoever has a pit right behind them,
    // the way the unit faces, goes into it instead, all layers at once.
    shove(e, far, unit, s) {
      const { weight, big, air } = KINDS[e.kind], crown = e.traits & CROWN;
      if (e.tier < 1 || big || air) return;
      if (e.down > 0) far *= SHOVED_DOWN;
      if (!s.heavy && (weight > 1 || crown || (e.kind === DOORMAN && e.tier === 3))) far *= 0.25;
      else {
        const [dx, dz] = TD.DIRS[unit.dir], behind = this.board.at(Math.floor(e.x) + dx, Math.floor(e.z) + dz);
        if (behind && behind.kind === 'pit' && !crown && !this.show) { this.sink(e, unit, behind); return; }
        if (s.stun) e.ice = Math.max(e.ice, s.stun);
      }
      e.d = Math.max(0, e.d - far); e.hold = -1; e.past = -1;
      this.place(e);
    }
    sink(e, unit, pit) {
      this.reward(e, unit, Math.min(e.tier, e.low - 1), e.tier);
      this.emit({ type: 'pop', id: e.id, kind: e.kind, tier: e.tier, n: Math.max(1, Math.ceil(e.hp)), dead: true });
      e.tier = 0;
      this.enemies.delete(e.id);
      this.fireAt('y', 60, pit.c + 0.5, pit.r + 0.5);
    }

    chill(e, much, seconds, by) {
      e.cold = e.chill > 0 ? Math.max(e.cold, much) : much;
      e.chill = Math.max(e.chill, seconds);
      if (by) e.chillBy = by;
    }

    // Somebody on the ground walks onto a trap: its element lands on them, with whatever else it does, and
    // there is one walker less left in it. Whoever laid it gets the pops, the gold and the assists.
    spring(e, trap) {
      const sort = TD.TRAPS[trap.kind];
      if (e.tier < 1 || trap.left < 1 || this.traps.get(trap.tile) !== trap || (sort.heavy && e.kind === SCAMP)) return;
      trap.left--;
      this.fire('X', this.indexOf(trap.tile), trap.kind * 64 + Math.min(63, trap.left));
      if (trap.left < 1) this.traps.delete(trap.tile);
      if (sort.slow) this.chill(e, sort.slow, sort.time, trap);
      if (sort.hit) this.hurt(e, sort.hit, trap, null, sort.element);
      else { const more = this.touch(e, sort.element, trap, 0); if (more) this.hurt(e, more, trap); }
    }

    // Lookout: bolts, and now and then a rail beam that goes straight through the lot of them.
    shoot(unit, s, at) {
      const x = unit.tile.c + 0.5, z = unit.tile.r + 0.5, targets = this.sight(unit, s, s.bolts), best = targets[0];
      if (!best) return;
      unit.shots = (unit.shots + 1) % s.every;
      if (unit.shots) {
        for (const e of targets) {
          this.fire('b', at, e.id);
          this.bolts.push({ id: e.id, left: Math.max(0.08, Math.hypot(e.x - x, e.z - z) / BOLT_SPEED), x: e.x, z: e.z, fromX: x, fromZ: z, unit, s });
        }
        return;
      }
      this.fire('r', at, best.id);
      const dx = best.x - x, dz = best.z - z, far = Math.hypot(dx, dz) || 1;
      for (const e of this.inLine(x, z, dx / far, dz / far, s.beamReach, s.beamWide)) this.hurt(e, s.beam, unit, s);
    }

    // Both of these make their list first, so that hurting those in it, and what falls out of them, is safe.
    inLine(x, z, dx, dz, reach, wide) {
      const out = [];
      for (const e of this.enemies.values()) {
        const along = (e.x - x) * dx + (e.z - z) * dz;
        if (along > 0 && along < reach && Math.abs((e.x - x) * dz - (e.z - z) * dx) < wide) out.push(e);
      }
      return out;
    }
    within(x, z, wide) {
      const out = [], most = wide * wide;
      for (const e of this.enemies.values()) {
        const dx = e.x - x, dz = e.z - z;
        if (dx * dx + dz * dz < most) out.push(e);
      }
      return out;
    }

    // Where an enemy will be when a shell comes down. more: tiles further on.
    ahead(e, more = 0) {
      const s = this.routeOf(e).at(e.d + e.v * FLIGHT + more, this.spot);
      return [s.x, s.z];
    }
    // wait: seconds before it is thrown. boost: out of an Overdrive, and this strong; it does not fill the ring again.
    lob(unit, s, [x, z], wait, boost) { this.shells.push({ x, z, wait, left: FLIGHT, thrown: false, tile: unit.tile, unit, s, free: !!boost, boost: boost || 1, small: false }); }

    // Shells come down, and coals burn.
    land() {
      if (this.shells.length) {
        const flying = this.shells, down = [];
        this.shells = [];
        for (const shell of flying) {
          if (shell.wait > 0) { shell.wait -= TICK; this.shells.push(shell); continue; }
          if (!shell.thrown) {
            shell.thrown = true;
            if (!shell.small) this.fireAt(shell.peel ? 'N' : 'm', this.indexOf(shell.tile), shell.x, shell.z);
          }
          shell.left -= TICK;
          (shell.left > 0 ? this.shells : down).push(shell);
        }
        for (const shell of down) {
          if (shell.peel) { this.splat(shell); continue; }
          const { x, z, unit, s, small, free, boost } = shell;
          const wide = small ? s.blast * 0.7 : s.blast;
          this.blast(x, z, wide, (small ? 1 : s.hit) * boost, unit, free ? null : s, 'k');
          if (s.split && !small) {
            for (let i = 0; i < s.split; i++) {
              const a = i / s.split * Math.PI * 2 + x * 9;
              this.shells.push({ x: x + Math.cos(a) * 0.6, z: z + Math.sin(a) * 0.6, wait: 0.12 + i * 0.05, left: 0.16, thrown: false, tile: unit.tile, unit, s, free, boost, small: true });
            }
          }
          if (s.embers && !small) this.coals(x, z, s.blast, s.embers, unit, free ? null : s);
        }
      }
      if (!this.embers.length) return;
      this.embers = this.embers.filter((pool) => {
        pool.left -= TICK; pool.next -= TICK;
        if (pool.next <= 0) { pool.next = 0.6; this.blast(pool.x, pool.z, pool.wide, 1, pool.unit, pool.s, ''); }
        return pool.left > 0;
      });
    }
    // Coals that burn for a while. s: the numbers of whoever left them, when they should fill its ring.
    coals(x, z, wide, seconds, unit, s) {
      if (this.embers.length >= 24) return;
      this.embers.push({ x, z, wide, left: seconds, next: 0.6, unit, s });
      this.fireAt('e', Math.min(255, Math.round(wide * 100)) + Math.min(15, Math.round(seconds * 2)) * 256, x, z); // how wide, and for how long
    }

    blast(x, z, wide, hit, unit, s, letter) {
      if (letter) this.fireAt(letter, wide * 100, x, z);
      for (const e of this.within(x, z, wide)) if (!KINDS[e.kind].air) this.hurt(e, hit + (letter && e.down > 0 ? 1 : 0), unit, s, EL.ember);
    }

    // ---- elements ----------------------------------------------------------
    // An element lands on an enemy. With another one still on it they may react, whoever put it there.
    // Returns how much more this hit does.
    touch(e, element, unit, amount) {
      e.mark[element] = MARK; e.by[element] = unit;
      if (e.react > 0) return 0;
      const met = (a, b) => (element === a && e.mark[b] > 0 ? b : element === b && e.mark[a] > 0 ? a : -1);
      const bank = this.bankOf(unit.slot), hot = TD.resonance(bank, EL.ember);
      let other = met(EL.brine, EL.ember), more = 0;
      if (other >= 0) {
        const extra = TD.hasRelic(bank, 'steam'), wide = extra ? 1.45 : 1.05;
        this.fireAt('t', wide * 100, e.x, e.z);
        e.react = 1.2;
        more = 2 + (extra ? 2 : 0);
        for (const near of this.within(e.x, e.z, wide)) if (near !== e) this.hurt(near, more, unit);
        if (hot) this.coals(e.x, e.z, SOLAR, COALS * hot, unit, null);
      } else if ((other = met(EL.star, EL.glass)) >= 0) {
        this.fire('n', 0, e.id);
        e.react = 0.9;
        more = (amount * 0.5 + (e.tier === KINDS[e.kind].hard ? 3 : 0)) * (TD.hasRelic(bank, 'edge') ? 2 : 1);
        const splash = TD.resonance(bank, EL.glass) * SPLASH;
        if (splash) {
          const [next] = this.within(e.x, e.z, SPLASH_REACH).filter((near) => near !== e).sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z));
          if (next) this.hurt(next, Math.max(1, more * splash), unit);
        }
      } else if ((other = met(EL.ember, EL.star)) >= 0) {
        // Solar Flare: nobody near it stays hidden, and iron runs off them.
        this.fireAt('f', SOLAR * 100, e.x, e.z);
        e.react = 1.2;
        more = 2;
        for (const near of this.within(e.x, e.z, SOLAR)) {
          near.seen = Math.max(near.seen, SOLAR_SEEN); near.seenBy = unit; near.iron = false;
          if (near !== e) this.hurt(near, more, unit);
        }
        if (hot) this.coals(e.x, e.z, SOLAR, COALS * hot, unit, null);
      } else if (e.hold < 0 && (other = met(EL.brine, EL.star)) >= 0) {
        this.fire('q', 0, e.id);
        e.react = 3.5;
        e.ice = Math.max(e.ice, (KINDS[e.kind].big ? 0.4 : 1.2) + (TD.hasRelic(bank, 'snap') ? 0.8 : 0));
      } else return 0;
      const friend = e.by[other];
      e.mark[element] = e.mark[other] = 0;
      this.assist(unit, friend);
      return more;
    }

    // ---- Overdrive and the Sky Clock ---------------------------------------
    gain(unit, s, hits) { unit.charge = Math.min(1, unit.charge + hits * s.gain / (s.full * SLOW_FILL) * (unit.lit ? 1.25 : 1)); }

    // Overdrives of different players close together make each other stronger. Returns how strong this one is.
    link(unit) {
      this.drives = this.drives.filter((drive) => this.age - drive.at < LINK);
      const chorus = TD.resonance(this.bankOf(unit.slot), EL.star), echo = !!chorus && this.drives.some((drive) => drive.slot === unit.slot);
      this.drives.push({ slot: unit.slot, at: this.age });
      const many = new Set(this.drives.map((drive) => drive.slot)).size;
      if (many > 1 || echo) this.fire('L', this.indexOf(unit.tile), many);
      const each = chorus ? CHORUS * chorus : LINK_EACH;
      return 1 + Math.min(LINK_MOST * each / LINK_EACH, each * (many - 1)) + (echo ? ECHO * chorus : 0);
    }

    // A few seconds of hard work and some charge, for DP. Returns whether it went off.
    surge(unit, slot, free) {
      const bank = this.bankOf(slot);
      if (this.phase !== 'wave' || unit.surge > 0 || (!free && bank.dp < SURGE_DP)) return false;
      if (!free) bank.dp -= SURGE_DP;
      unit.surge = SURGE_REST;
      unit.rush = Math.max(unit.rush, SURGE_TIME);
      unit.charge = Math.min(1, unit.charge + SURGE_CHARGE);
      this.fire('S', this.indexOf(unit.tile), 0);
      return true;
    }

    // A unit came down on its tile. With Helidrop Resonance the ground shakes.
    landed(unit) {
      const much = TD.resonance(this.bankOf(unit.slot), TD.HELI), x = unit.tile.c + 0.5, z = unit.tile.r + 0.5;
      if (!much || this.phase !== 'wave') return;
      this.fireAt('T', THUD.reach * much * 100, x, z);
      for (const e of this.within(x, z, THUD.reach * much)) if (!KINDS[e.kind].air) this.chill(e, THUD.much, THUD.time * much, unit);
    }

    // The charge, let go all at once. A full ring does all it can, and links with others. An early one is far
    // weaker, never links, and uses up just as much: all there is.
    drive(unit) {
      if (this.phase !== 'wave' || unit.charge < EARLY) return false;
      const full = unit.charge >= 1, part = powerOf(unit.charge), some = (n) => (full ? n : Math.max(1, Math.round(n * part)));
      unit.charge = 0;
      const { tile, type, dir } = unit, s = this.stats(unit), [dx, dz] = TD.DIRS[dir], at = this.indexOf(tile), boost = full ? this.link(unit) : part, power = boost * s.power;
      const each = full ? power : 0.6 * s.power; // for those that throw fewer things instead of weaker ones
      const tilesTo = (deep) => this.board.reach(tile, dir, Object.assign({}, s, { near: 1, deep }));
      const standing = (deep) => tilesTo(deep)
        .flatMap((t) => this.cells[this.indexOf(t)]).filter((e) => e.tier > 0 && (s.air || !KINDS[e.kind].air));
      this.fire('o', at, Math.round(part * 100));
      if (type === T.lookout) {
        for (const e of this.inLine(tile.c + 0.5, tile.r + 0.5, dx, dz, DRIVE_REACH, full ? 0.6 : 0.35)) for (let i = 0; i < some(3); i++) this.hurt(e, (3 + s.hit) * each, unit, null, EL.glass);
      } else if (type === T.lamplighter) {
        if (!this.show) this.earn(Math.max(1, Math.round(s.flare * boost)), unit);
        for (const e of this.enemies.values()) { e.seen = Math.max(e.seen, FLARE * part); e.seenBy = unit; }
        for (const e of standing(2)) this.hurt(e, (2 + s.hit) * power, unit);
      } else if (type === T.bulwark) {
        for (const e of standing(3)) {
          if (!KINDS[e.kind].big) {
            e.d = Math.max(0, e.d - 0.9 * boost); e.hold = -1; e.past = -1;
            this.place(e);
          }
          this.hurt(e, 4 * power, unit, null, EL.brine); this.hurt(e, (3 + s.hit) * power, unit);
        }
      } else if (type === T.tide) {
        // A whole stretch of lane, three tiles wide.
        const cells = this.board.reach(tile, dir, Object.assign({}, s, { near: 0, deep: s.deep + 2, wide: 1 })).map((t) => this.cells[this.indexOf(t)]);
        const strong = Object.assign({}, s, { heavy: true, stun: 0 });
        for (const e of [...new Set(cells.flat())]) {
          if (e.tier < 1) continue;
          this.chill(e, 0.5, 2 * boost, unit);
          this.hurt(e, 2 * power, unit, null, EL.brine);
          this.shove(e, 2.2 * boost * (KINDS[e.kind].weight > 1 ? 0.5 : 1), unit, strong);
        }
      } else if (type === T.mortar) {
        const spots = this.sight(unit, s, 6).map((e) => this.ahead(e));
        const lanes = this.board.reach(tile, dir, s).filter((t) => t.kind === 'lane');
        for (let i = 0; i < some(6); i++) {
          const spare = lanes.length ? lanes[i % lanes.length] : tile;
          this.lob(unit, s, spots[i] || (spots.length ? spots[i % spots.length] : [spare.c + 0.5, spare.r + 0.5]), i * 0.13, each);
        }
      } else if (type === T.banana) {
        const lanes = this.board.reach(tile, dir, Object.assign({}, s, { deep: s.deep + 1 })).filter((t) => t.kind === 'lane').slice(0, full ? 14 : Math.max(2, some(8)));
        const big = Object.assign({}, s, { slips: s.slips + (full ? 2 : 0), down: s.down + 0.4 * boost });
        lanes.forEach((t, i) => this.toss(unit, big, [t.c + 0.5, t.r + 0.5], i * 0.07, full ? 2 * power : each));
      } else if (type === T.harpooner) {
        const far = Object.assign({}, s, { deep: s.deep + 2, wide: s.wide + 1, pin: s.pin + 2 * part, hook: Math.max(s.hook, 1.5 * part), rope: 0 });
        const list = [...new Set(this.coverOf(unit, far).cells.flat())].filter((e) => this.enemies.has(e.id) && this.sees(e, unit, far));
        list.sort((a, b) => KINDS[b.kind].cost - KINDS[a.kind].cost || b.tier - a.tier || b.hp - a.hp);
        // Three of them, and what the harpoons cannot share out they throw again at the same ones.
        for (let i = 0; list.length && i < some(3); i++) { const e = list[i % list.length]; for (let k = 0; k < some(3) && e.tier > 0; k++) this.harpoon(unit, far, e, (4 + s.hit * 0.75) * each, null); }
      } else if (type === T.harmonica) {
        for (const other of this.friendsOf(unit, this.coverOf(unit, s))) {
          other.charge = Math.min(1, other.charge + 0.25 * boost);
          other.rush = Math.max(other.rush, 5 * boost);
        }
        for (const e of standing(s.deep + 1)) this.hurt(e, (3 + s.hit) * power, unit, null, EL.glass);
      } else {
        for (const e of standing(s.deep + 1)) {
          e.ice = Math.max(e.ice, (KINDS[e.kind].big ? 1 : 2.5) * boost);
          if (e.tier === KINDS[e.kind].hard) this.hurt(e, 12 * power, unit);
        }
        const near = new Set(tilesTo(s.deep + 1));
        for (const other of this.crew.values()) if (near.has(other.tile)) this.mend(other, 40 * boost, unit);
      }
      return true;
    }

    // The Sky Clock stops everyone where they stand: once a run for nothing. On a map without sluices it can
    // be wound up again after that, for DP and not too often.
    get rewinds() { return !this.board.sluices.length; }
    get clockCost() { return this.clockUsed ? REWIND_DP : 0; }
    get clockReady() { return !this.clockUsed || (this.rewinds && this.wave >= this.clockAt); }
    freeze(slot, free) {
      const bank = this.bankOf(slot), cost = free ? 0 : this.clockCost;
      if (this.phase !== 'wave' || !this.clockReady || bank.dp < cost) return false;
      bank.dp -= cost;
      this.clockUsed = true;
      this.clockAt = this.wave + REWIND_WAVES;
      this.still = STILL;
      this.fire('z', 0, 0);
      return true;
    }

    // ---- what a map may have besides lanes -----------------------------------
    built(what) { const work = this.board.works.find((w) => w.what === what); return !!work && this.works[work.k] >= work.cost; }

    // The Lighthouse's beam once it is lit, or null.
    get lamp() {
      if (!this.built('lighthouse')) return null;
      const { tile } = this.board.works.find((w) => w.what === 'lighthouse');
      return { x: tile.c + 0.5, z: tile.r + 0.5, angle: this.sweep };
    }
    inBeam({ x, z, angle }, px, pz) {
      const off = Math.atan2(pz - z, px - x) - angle;
      return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < BEAM_HALF;
    }

    // Any player puts some gold in. Returns whether it went in.
    fund(slot, k, free) {
      const work = this.board.works[k], bank = this.bankOf(slot);
      if (!work || this.works[k] >= work.cost || (!free && bank.gold < CHIP)) return false;
      if (!free) bank.gold -= CHIP;
      bank.gave += CHIP;
      this.works[k] = Math.min(work.cost, this.works[k] + CHIP);
      this.fire('D', this.indexOf(work.tile), slot * 2 + (this.works[k] >= work.cost ? 1 : 0));
      return true;
    }

    get bellReady() { return this.built('bell') && this.phase === 'wave' && this.wave >= this.bellAt; }
    ring(slot) {
      if (!this.bellReady) return false;
      this.bellAt = this.wave + BELL_WAVES;
      for (const e of this.enemies.values()) this.chill(e, 0.5, BELL_TIME);
      this.fire('B', this.indexOf(this.board.works.find((w) => w.what === 'bell').tile), slot);
      return true;
    }

    // Sends one junction's lane the other way, and with it everyone who has not got there yet.
    throwSluice(slot, k, free) {
      const sluice = this.board.sluices[k], bank = this.bankOf(slot);
      if (!sluice || this.sluiceWait > 0 || (!free && bank.dp < SLUICE_DP)) return false;
      if (!free) bank.dp -= SLUICE_DP;
      this.sluice ^= 1 << k;
      this.sluiceWait = SLUICE_REST;
      this.board.setSluices(this.sluice);
      for (const e of this.enemies.values()) {
        if (KINDS[e.kind].air) continue;
        const other = e.route ^ (1 << k);
        if (e.d < this.forkOf(e.route, other)) e.route = other;
      }
      this.fire('W', this.indexOf(sluice.tile), slot * 4 + k);
      return true;
    }
    // How far two routes out of one gate run together.
    forkOf(a, b) {
      const key = a * 64 + b;
      let far = this.forks.get(key);
      if (far !== undefined) return far;
      const p = this.ground[a], q = this.ground[b], u = {}, v = {}, most = Math.min(p.length, q.length);
      for (far = 0; far < most; far += 0.05) {
        p.at(far, u); q.at(far, v);
        if (Math.hypot(u.x - v.x, u.z - v.z) > 0.03) break;
      }
      this.forks.set(key, far);
      return far;
    }

    // ---- telling what happened ---------------------------------------------
    tell(letter, a, b) {
      const event = { type: SHOTS[letter], id: b };
      if (!SPOTTED.includes(letter)) event.tile = this.board.tiles[a];
      else {
        event.x = Math.floor(b / ROW) / FINE; event.z = b % ROW / FINE;
        if (letter === 'm' || letter === 'N') event.tile = this.board.tiles[a];
        else if (letter === 'e') { event.size = (a & 255) / 100; event.life = (a >> 8) / 2; }
        else event.size = a / 100;
      }
      this.emit(event);
    }
    fire(letter, at, id) {
      if (this.shots.length < 1800) this.shots += letter + pack(at, 2) + pack(id, 3);
      this.tell(letter, at, id);
    }
    fireAt(letter, value, x, z) {
      const snug = (v, most) => Math.max(0, Math.min(most, Math.round(v * FINE)));
      this.fire(letter, Math.round(value), snug(x, this.board.cols * FINE) * ROW + snug(z, this.board.rows * FINE));
    }

    fly() {
      this.bolts = this.bolts.filter((bolt) => {
        const target = this.enemies.get(bolt.id);
        if (target) { bolt.x = target.x; bolt.z = target.z; }
        bolt.left -= TICK;
        if (bolt.left > 0) return true;
        // Popped before it got there? Then it takes whoever is standing in that spot now.
        const cell = this.cellAt(bolt.x, bolt.z);
        const hit = target || (cell && cell.find((e) => this.sees(e, bolt.unit, bolt.s)));
        if (hit && bolt.s.sharp && (hit.iron || this.shielded(hit, bolt.fromX, bolt.fromZ))) this.fire('c', 0, hit.id);
        else if (hit) this.hurt(hit, bolt.s.hit, bolt.unit, bolt.s);
        return false;
      });
    }

    // Gold and the count for `popped` layers, of which `fresh` were never popped before.
    reward(e, unit, fresh, popped) {
      const bank = this.bankOf(unit.slot);
      unit.pops += popped;
      if (this.show) return;
      bank.pops += popped;
      if (!unit.trap) this.tally.set(unit.type, (this.tally.get(unit.type) || 0) + popped);
      if (fresh > 0) { bank.gold += fresh * POP_PAY * (this.rules.splits ? 2 : 1) * (this.dare ? DARE_PAY : 1) * (TD.hasRelic(bank, 'toll') ? 1.5 : 1); e.low -= fresh; }
      // Somebody else showed it up, or slowed it down.
      if (e.traits & CAMO && e.seen > 0 && e.seenBy) this.assist(e.seenBy, unit);
      else if (e.chill > 0) this.assist(e.chillBy, unit);
    }

    // How much a hit of this unit counts on this enemy: more for every other kind of unit that hit it a
    // moment ago, more with a Grand Chord playing, and less when the doors have padded up against its kind.
    together(e, unit) {
      const struck = e.struck || (e.struck = []), now = this.age;
      let others = 0;
      for (let type = 0; type < struck.length; type++) if (type !== unit.type && now - struck[type] < TEAM_TIME) others++;
      struck[unit.type] = now;
      return (1 + TEAM * Math.min(TEAM_MOST, others)) * (1 + (unit.loud || 0)) * (unit.type === this.wise && !this.show ? PADDED : 1);
    }

    // A layer goes when its strength runs out, and the next one is there at once.
    // What is left of the blow stops there, so no layer is ever skipped.
    // unit: who did it, and gets the pop counted. s: its numbers, when the hit should fill its charge ring.
    // element: what sort of hit it is, for reactions; a unit's own unless told otherwise.
    hurt(e, amount, unit, s, element) {
      if (e.tier < 1) return;
      if (!unit.trap) amount *= this.together(e, unit);
      if (e.brittle > 0) amount++;
      if (e.ice > 0 || e.hold >= 0) amount *= 1 + FRAIL * TD.resonance(this.bankOf(unit.slot), EL.brine);
      if (s) { this.gain(unit, s, 1); amount *= s.power || 1; }
      const kind = element === undefined ? (s ? s.element : undefined) : element;
      if (kind !== undefined) amount += this.touch(e, kind, unit, amount);
      if (e.tier < 1) return; // what the reaction set off may have got it
      // A trap wears the last layer down, and never takes it: that is what units are for.
      if (unit.trap && e.tier === 1) { amount = Math.min(amount, e.hp - 1); if (amount < 0.5) return; }
      e.grow = 0;
      const n = Math.max(1, Math.round(Math.min(amount, e.hp))); // the number that floats up
      e.hp -= amount;
      if (e.hp > 0.01) { this.emit({ type: 'hurt', id: e.id, n }); return; }
      const tier = e.tier--, { crack } = KINDS[e.kind];
      if (e.low > e.born + 1) e.low = e.born + 1; // no layer popped yet
      this.reward(e, unit, tier < e.low ? 1 : 0, 1);
      e.fresh = FRESH;
      e.iron = false;
      this.emit({ type: 'pop', id: e.id, kind: e.kind, tier, n, dead: e.tier < 1 });
      const double = this.rules.splits && !this.show ? 2 : 1;
      if (e.kind === DOORMAN && tier === 3) this.bursts.push({ x: e.x, z: e.z, left: 0.09, id: e.id, after: this.ids, last: this.ids + crack.count * double, unit });
      if (e.tier > 0) e.hp = this.hpOf(e.kind, e.tier, e.traits);
      else {
        this.enemies.delete(e.id);
        if (e.traits & CROWN && !this.show) this.deal();
      }
      // A heavy shell cracks, and others run out of it. Against a full Bulwark, some get past.
      if (crack && tier >= crack.from) {
        // Out of an airship they drop onto the road from the same door, as far along as it has got.
        const drop = KINDS[e.kind].air, road = drop ? e.route * STATES + this.sluice : e.route, d = drop ? e.d / this.routeOf(e).length * this.ground[road].length : e.d;
        const count = (tier === 1 ? crack.last : crack.count) * double, inner = crack.kind === DOORMAN ? 3 : e.kind === BAILIFF || this.wave > 5 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const one = this.spawn(crack.kind, inner, road, d + (i - (count - 1) / 2) * (crack.kind === DOORMAN ? 0.3 : 0.12), crack.kind === SCAMP, e.traits & (CAMO | REGROW));
          if (one) one.trod = e.trod; // they come out on top of the trap that cracked it
        }
      }
    }

    // A Doorman's door breaks with a bang, which can break the next door, and so on.
    // It leaves the Scamps that were hiding behind it alone: they came out just after.
    burst() {
      if (!this.bursts.length) return;
      const now = this.bursts.filter((b) => (b.left -= TICK) <= 0);
      this.bursts = this.bursts.filter((b) => b.left > 0);
      for (const b of now) {
        for (const e of this.within(b.x, b.z, BURST_REACH)) {
          if (e.id === b.id || (e.id > b.after && e.id <= b.last)) continue;
          this.hurt(e, e.kind === DOORMAN ? 5 : 1, b.unit);
        }
      }
    }

    // ---- following (everyone else in a room) -------------------------------
    coast(seconds) {
      this.debt = 0;
      if (this.phase !== 'wave') return;
      this.time += seconds;
      this.spinIn = Math.max(0, this.spinIn - seconds);
      for (const cell of this.cells) cell.length = 0;
      for (const e of this.enemies.values()) {
        e.d = Math.max(0, Math.min(this.routeOf(e).length - HOME, e.d + e.v * seconds));
        this.place(e);
        const cell = this.cellAt(e.x, e.z);
        if (cell) cell.push(e);
      }
    }

    readBank(row) {
      if (!Array.isArray(row) || !Number.isInteger(row[0]) || row[0] < 0 || row[0] > 15) return;
      const [slot, bits, name, hue, crest, doctrine, gold, dp, relics, draft, left, owed, ...counts] = row;
      const num = (v, lo, hi, other) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : other);
      const bank = this.bankOf(slot);
      Object.assign(bank, {
        on: !!(bits & 1), ready: !!(bits & 2), paused: !!(bits & 4), rolled: !!(bits & 8), name: typeof name === 'string' ? name.slice(0, 14) : '',
        hue: Math.floor(num(hue, 0, 15, slot)), crest: Math.floor(num(crest, 0, 5, 0)), doctrine: Math.floor(num(doctrine, -1, TD.DOCTRINES.length - 1, -1)),
        gold: num(gold, 0, 1e7, 0), dp: num(dp, 0, DP_MOST, 0), relics: readLetters(relics), left: num(left, 0, 99, 0), owed: Math.floor(num(owed, 0, 99, 0)),
      });
      const offered = readLetters(draft);
      bank.draft = offered.length ? offered : null;
      COUNTS.forEach((count, i) => { bank[count] = num(counts[i], 0, 1e7, 0); });
      TD.signBank(bank);
    }

    snapshot() {
      let e = '';
      for (const one of this.enemies.values()) {
        e += pack(one.id, 3) + pack(one.d * DOTS, 2) + pack(one.route * 64 + one.kind * 4 + one.tier - 1, 2) + pack(Math.ceil(one.hp), 2)
          + pack(one.v < 0 ? 58 + Math.min(5, Math.round(-one.v * 3)) : Math.min(57, one.v * 15), 1) + pack(this.flagsOf(one), 2);
      }
      const f = this.shots;
      this.shots = '';
      return {
        s: [PHASES.indexOf(this.phase), this.wave, Number(this.time.toFixed(2)), this.next, this.lives, (this.show ? 1 : 0) | (this.dare ? 2 : 0) | (this.daring ? 4 : 0), this.heads,
          this.clockUsed ? 1 : 0, Number(this.still.toFixed(2)), this.flared ? 1 : 0, this.sluice, Math.ceil(this.sluiceWait), this.bellAt, Number(this.sweep.toFixed(2)), ...this.works],
        m: [...this.banks.values()].map(bankRow),
        t: [this.late, Number(this.shift.toFixed(2)), this.clockAt, this.wise, this.turns, Number(this.spinIn.toFixed(1))],
        // Each peel in 5 letters: its place as in fireAt, how many more it trips, and whether it burns.
        p: this.peels.map((peel) => pack(Math.round(peel.x * FINE) * ROW + Math.round(peel.z * FINE), 3) + pack(Math.min(63, peel.left), 1) + pack((peel.s.fry ? 32 : 0) + Math.ceil(peel.life), 1)).join(''),
        e, f,
      };
    }

    // Works out what must have happened since the last snapshot, so pops show here too.
    restore(snap) {
      if (!snap || !Array.isArray(snap.s) || typeof snap.e !== 'string') return;
      const [phase, wave, time, next, lives, show, heads, used, still, flared, sluice, sluiceWait, bellAt, sweep, ...works] = snap.s;
      if (!PHASES[phase] || ![wave, next, lives, heads].every((v) => Number.isInteger(v) && v >= 0) || !Number.isFinite(time)) return;
      const was = this.phase, before = this.enemies, last = this.wave, shown = this.show;
      this.phase = PHASES[phase];
      this.wave = Math.min(9999, wave); this.time = time; this.next = next; this.lives = Math.min(this.mostLives, lives); this.show = !!(show & 1); this.dare = !!(show & 2); this.daring = !!(show & 4);
      this.heads = Math.max(1, Math.min(16, heads));
      this.clockUsed = !!used; this.flared = !!flared;
      const [late, shift, clockAt, wise, turns, spinIn] = Array.isArray(snap.t) ? snap.t : [];
      if (Number.isInteger(turns) && turns >= 0 && turns < 64) this.turns = turns;
      if (Number.isFinite(spinIn)) this.spinIn = Math.max(0, Math.min(SPIN_TIME, spinIn));
      this.wise = Number.isInteger(wise) && TD.UNITS[wise] ? wise : -1;
      // Only to look at, and to carry on with if this player becomes the host: whose they were is forgotten.
      this.peels = [];
      if (typeof snap.p === 'string') {
        const nobody = { type: T.banana, level: 0, slot: 0, pops: 0, charge: 0, tile: this.board.tiles[0] };
        for (let i = 0; i + 5 <= snap.p.length && this.peels.length < PEELS; i += 5) {
          const at = unpack(snap.p, i, 3), look = unpack(snap.p, i + 4, 1);
          this.peels.push({ x: Math.floor(at / ROW) / FINE, z: at % ROW / FINE, left: unpack(snap.p, i + 3, 1), life: look & 31, unit: nobody, s: look & 32 ? FRIED : PLAIN });
        }
      }
      this.late = Number.isInteger(late) ? Math.max(0, Math.min(MAX, late)) : 0; this.tail = null;
      this.shift = Number.isFinite(shift) ? Math.max(0, shift) : 0;
      this.clockAt = Number.isInteger(clockAt) ? clockAt : 0;
      this.still = Number.isFinite(still) ? Math.max(0, Math.min(STILL, still)) : 0;
      this.sluice = Number.isInteger(sluice) ? sluice & 3 : 0;
      this.board.setSluices(this.sluice);
      this.sluiceWait = Number.isFinite(sluiceWait) ? Math.max(0, Math.min(SLUICE_REST, sluiceWait)) : 0;
      this.bellAt = Number.isInteger(bellAt) ? bellAt : 0;
      if (Number.isFinite(sweep)) this.sweep = sweep;
      this.works = this.board.works.map((work, k) => (Number.isFinite(works[k]) ? Math.max(0, Math.min(work.cost, works[k])) : 0));
      if (Array.isArray(snap.m)) {
        const slots = new Set(snap.m.map((row) => Array.isArray(row) && row[0]));
        for (const slot of this.banks.keys()) if (!slots.has(slot)) this.banks.delete(slot);
        for (const row of snap.m.slice(0, 16)) this.readBank(row);
      }
      if (was !== 'wave' && this.phase === 'wave') this.emit({ type: 'open' });
      else if (was === 'wave' && this.phase === 'wave' && !this.show && !shown && this.wave === last + 1) this.emit({ type: 'early' });

      if (typeof snap.f === 'string') {
        for (let i = 0; i + 6 <= snap.f.length && i < 1800; i += 6) {
          const letter = snap.f[i], a = unpack(snap.f, i + 1, 2);
          if (SHOTS[letter] && (SIZED.includes(letter) || this.board.tiles[a])) this.tell(letter, a, unpack(snap.f, i + 3, 3));
        }
      }

      const now = new Map();
      for (let i = 0; i + LETTERS <= snap.e.length && now.size < MAX; i += LETTERS) {
        const id = unpack(snap.e, i, 3), look = unpack(snap.e, i + 5, 2), hp = unpack(snap.e, i + 7, 2);
        const kind = (look >> 2) & 15, tier = (look & 3) + 1, route = look >> 6, flags = unpack(snap.e, i + 10, 2);
        if (!KINDS[kind] || tier > KINDS[kind].hp.length || !(KINDS[kind].air ? this.air : this.ground)[route]) continue;
        let e = before.get(id);
        if (e && e.kind === kind) {
          for (let t = e.tier; t > tier; t--) this.emit({ type: 'pop', id, kind, tier: t, n: t === e.tier ? Math.max(1, Math.ceil(e.hp)) : this.hpOf(kind, t, flags), dead: false });
          if (e.tier === tier && hp < e.hp) this.emit({ type: 'hurt', id, n: Math.max(1, Math.round(e.hp - hp)) });
        } else e = this.make(id, kind, route);
        e.route = route; // a sluice may have sent it another way
        e.tier = tier; e.hp = hp;
        e.born = Math.max(e.born, tier); e.low = Math.min(e.low, tier + 1);
        const walk = unpack(snap.e, i + 9, 1);
        e.v = walk > 57 ? (58 - walk) / 3 : walk / 15; // the last few are for those that walk back
        e.flags = flags;
        e.fast = !!(flags & FAST); e.iron = !!(flags & IRON);
        e.traits = flags & (CAMO | REGROW | CROWN);
        e.seen = flags & SEEN ? 0.3 : 0;
        e.d = unpack(snap.e, i + 3, 2) / DOTS;
        this.place(e);
        now.set(id, e);
        this.ids = Math.max(this.ids, id);
      }
      this.enemies = now;
      if (this.phase !== 'lost') {
        for (const e of before.values()) {
          if (now.has(e.id)) continue;
          if (this.routeOf(e).length - e.d < HOME + 0.35) this.emit({ type: 'leak', id: e.id, kind: e.kind });
          else this.emit({ type: 'pop', id: e.id, kind: e.kind, tier: e.tier, n: Math.max(1, Math.ceil(e.hp)), dead: true });
        }
      }
      if (was === 'wave' && this.phase === 'calm') this.emit({ type: 'clear' });
      if (was === 'wave' && this.phase === 'lost') this.emit({ type: 'lost' });
    }
  }

  Object.assign(Sim, {
    FINAL, DP_MOST, DP_REST, DP_RATE, SURGE_DP, SURGE_REST, SURGE_TIME, SURGE_CHARGE, REWIND_DP, REWIND_WAVES, REROLL, MENDS, BREATH, BOLT_SPEED, FLIGHT, FUSE, DRIVE_REACH, BURST_REACH, MAX, CALL_DP, CHIP, SLUICE_DP, SLUICE_REST, BELL_WAVES, DRAFT_TIME, BEAM_HALF,
    KITE, AIRSHIP, isHuge, wavePay, DARE_MORE, DARE_PACE, DARE_PAY, PADDED, TEAM, PEEL_LIFE, EARLY, powerOf, SPIN_TIME, STATES, FORK_FROM, MIST_SIGHT,
    FLAGS: { FAST, COLD, ICE, HELD, CAMO, IRON, REGROW, SEEN, CROWN, PRIME },
    NAMES: KINDS.map((kind) => kind.name),
    COSTS: KINDS.map((kind) => kind.cost),
  });
  TD.Sim = Sim;
})(window);
