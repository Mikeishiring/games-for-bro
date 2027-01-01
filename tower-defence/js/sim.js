// The battle itself: waves, enemies, shooting, units on the lane, and the star's health.
// Knows nothing about drawing, input or the network. One copy decides (yours when alone, the
// host's when online). Everyone else restores its snapshots and coasts in between.
// What happened is left in `events` for the picture and the sound to pick up.
(function (root) {
  const TD = root.TD = root.TD || {};
  const T = TD.TYPE;
  const TICK = 1 / 30;
  const MAX = 480;          // most enemies on the board at once
  const LIVES = 20;
  const FINAL = 20;         // holding this wave wins the run; after it comes freeplay
  const BREATH = 1.7;       // the doors breathe in this long before anything comes out
  const HOME = 0.3;         // this close to the star counts as reaching it
  const BOLT_SPEED = 11, FLIGHT = 0.75; // tiles a second; seconds a shell is in the air
  const BURST_REACH = 0.9;  // how far a Doorman's breaking door pops things
  const PURSE = 30, POP_PAY = 1, wavePay = (n) => 10 + 2 * n; // gold: at the start, per layer, per wave held
  // DP: at the start, the most there can be, and where it stops filling up while no wave is on.
  const DP_START = 24, DP_MOST = 99, DP_REST = 30;
  const RUSH = 1.3, FRESH = 3, BRINE = 0.8; // what falls out runs this much faster; brine slows the freshly split
  const STILL = 2;          // seconds the Sky Clock stops everyone
  const DRIVE_REACH = 7;    // a Lookout's Overdrive beam
  const BITE = 1;           // seconds between two blows of an enemy that is held
  const GROW = 3;           // seconds without a hit until a Regrow enemy grows a layer back
  const KNOCKS = 8;         // knocks of a Lamplighter's pole that wear a layer of iron off
  const FLARE = 5;         // seconds a Lamplighter's flare shows every Camo enemy
  const PHASES = ['calm', 'wave', 'lost'];

  // What the picture is told about an enemy besides its layers, as bits.
  const FAST = 1, COLD = 2, ICE = 4, HELD = 8, CAMO = 16, IRON = 32, REGROW = 64, SEEN = 128;

  // hp: one number per layer, innermost first. An enemy's `tier` is how many layers it has left.
  // cost: health the star loses. sway: how far from the middle of the lane it may walk.
  // weight: how many places it takes on a unit that holds; 0 cannot be held. hit: what one blow of it does.
  // crack: from which layer on something falls out, what, how many, and how many out of the last one.
  // hard: the layer a Stargazer strips. big: hardly slowed, never thrown back.
  const SCAMP = 0, DOORMAN = 1, KITE = 2, BAILIFF = 3, AIRSHIP = 4;
  const KINDS = [
    { name: 'Scamp', speed: 1.3, hp: [1, 1, 1, 1], cost: 1, sway: 0.22, weight: 1, hit: 1 },
    { name: 'Doorman', speed: 0.72, hp: [3, 4, 8], cost: 3, sway: 0.1, weight: 1, hit: 4, crack: { from: 3, kind: SCAMP, count: 3, last: 3 }, hard: 3 },
    { name: 'Kite', speed: 1.0, hp: [1, 2], cost: 2, sway: 0.2, air: true, weight: 0, hit: 0 },
    { name: 'Bailiff', speed: 0.42, hp: [20, 22, 26, 32], cost: 10, sway: 0, weight: 2, hit: 10, crack: { from: 1, kind: SCAMP, count: 4, last: 4 }, hard: 4 },
    { name: 'Landlord', speed: 0.34, hp: [80, 85, 90, 95], cost: 15, sway: 0, weight: 0, hit: 0, big: true, crack: { from: 1, kind: DOORMAN, count: 1, last: 4 }, hard: 4 },
  ];

  // Kites fly over the roofs, one way per gate. In tiles, as [x, z].
  const AIR = [
    [[0.35, 1.5], [2.6, 1.2], [4.6, 3.2], [7.2, 3.9], [9.3, 2.2], [10.6, 3.2], [11.5, 4.5]],
    [[0.35, 5.5], [2.5, 5.9], [4.6, 5.2], [6.6, 6.4], [8.8, 5.6], [10.4, 5.4], [11.5, 4.5]],
  ];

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
  function planWave(n, show) {
    const rows = [];
    // gate: 0 north, 1 south, -1 both in turn
    const add = (kind, tier, count, from, gap, gate, traits) => {
      for (let i = 0; i < count; i++) rows.push({ at: BREATH + from + i * gap, kind, tier, route: gate < 0 ? i % 2 : gate, traits: traits || 0 });
    };
    if (show) {
      // The parade: everything at once, and none of it hurts the star.
      add(SCAMP, 4, 220, 0, 0.024, -1);
      add(DOORMAN, 3, 58, 0.2, 0.09, -1);
      add(KITE, 2, 80, 0.4, 0.06, -1);
      add(BAILIFF, 4, 2, 0.8, 0.4, -1);
    } else {
      // Something new nearly every wave: Doormen on 3, Kites 5, Camo 6, the Bailiff 7, iron 8, Regrow 9,
      // and the Landlord's airship on 10 and 20.
      const both = n > 3 ? -1 : (n + 1) % 2, tier = Math.min(4, 2 + Math.floor((n - 1) / 4)), boss = n % 10 === 0;
      const crowd = Math.min(300, Math.round((8 + n * 3 + n * n * 0.25) * (boss ? 0.6 : 1))), gap = Math.max(0.07, 0.64 - n * 0.035);
      const first = Math.round(crowd * 0.4);
      add(SCAMP, tier - 1, first, 0, gap, both);
      add(SCAMP, tier, crowd - first, first * gap + 1.2, gap, both);
      if (n >= 3) add(DOORMAN, 3, Math.min(44, Math.floor((n - 1) / 2)), 1.5, Math.max(0.4, 2.2 - n * 0.07), both);
      if (n >= 5) {
        const kites = Math.min(70, 2 * (n - 3)), ghosts = n >= 16 ? Math.floor(kites / 4) : 0;
        add(KITE, n > 8 ? 2 : 1, kites - ghosts, 3, Math.max(0.12, 0.9 - n * 0.03), both);
        add(KITE, 2, ghosts, 5, 0.5, both, CAMO);
      }
      if (n >= 6) add(SCAMP, Math.min(3, tier), Math.min(40, Math.round((n - 4) * 1.5)), 2, Math.max(0.2, 1.1 - n * 0.04), both, CAMO);
      if (n >= 8) add(SCAMP, tier, Math.min(40, Math.round((n - 6) * 1.6)), 4, Math.max(0.25, 1.2 - n * 0.04), both, IRON);
      if (n >= 9) add(SCAMP, tier, Math.min(50, (n - 7) * 2), 1, Math.max(0.2, 1 - n * 0.035), both, REGROW);
      if (n >= 14) add(DOORMAN, 3, Math.min(20, Math.floor((n - 12) / 2)), 6, 1.4, both, CAMO);
      if (n >= 18) add(SCAMP, 4, Math.min(40, n - 12), 7, 0.3, both, IRON | REGROW);
      if (n >= 7 && n % 5 === 2) add(BAILIFF, 4, Math.min(8, (n - 2) / 5), 2.5, 4, both);
      if (boss) add(AIRSHIP, 4, Math.min(5, n / 10), 3, 9, both);
    }
    return rows.sort((a, b) => a.at - b.at);
  }

  // What a wave brings, for the preview: kinds is [{ kind, tier, count }], tier being the thickest one,
  // and traits all the traits in it as bits.
  function forecast(n) {
    const out = new Map();
    let traits = 0;
    for (const row of planWave(n, false)) {
      const seen = out.get(row.kind) || { kind: row.kind, tier: 0, count: 0 };
      seen.tier = Math.max(seen.tier, row.tier); seen.count++;
      out.set(row.kind, seen);
      traits |= row.traits;
    }
    return { kinds: [...out.values()].sort((a, b) => a.kind - b.kind), traits };
  }

  // Which doors a wave comes out of: 0 north, 1 south.
  const doorsOf = (n) => [...new Set(planWave(n, false).map((row) => row.route))];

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
  const LETTERS = 11; // one enemy in a snapshot
  // Everything that can be seen happening, one letter each. After the letter come two numbers: a tile
  // and an enemy, or a tile and an amount (jab, wound, fall, dew, heal), or for SPOTTED ones a tile (lob)
  // or a size in hundredths, and a place on the board.
  const SHOTS = {
    b: 'bolt', r: 'rail', s: 'slam', p: 'pulse', o: 'drive', c: 'clink', l: 'slip', z: 'clock', m: 'lob', k: 'blast', e: 'ember',
    j: 'jab', h: 'wound', x: 'fall', d: 'dew', i: 'heal',
  };
  const SPOTTED = 'mke';

  class Sim {
    constructor(board) {
      this.board = board;
      const goal = board.ofKind('goal')[0];
      this.ground = board.ofKind('gate').map((gate) => {
        const points = [[gate.c + 0.5 - gate.dirX * 0.4, gate.r + 0.5 - gate.dirZ * 0.4]];
        for (let tile = gate; tile && tile !== goal; tile = board.at(tile.c + tile.dirX, tile.r + tile.dirZ)) points.push([tile.c + 0.5, tile.r + 0.5]);
        points.push([goal.c + 0.5, goal.r + 0.5]);
        return new Route(points);
      });
      this.air = AIR.map((points) => new Route(points));
      this.cells = board.tiles.map(() => []);
      this.covers = new Map(); // what a unit reaches, by tile, facing, kind and level
      this.lines = new Map();  // where on a route a tile's middle is, for holding enemies there
      this.spot = {}; this.nose = {};
      this.crew = new Map();   // the units, as handed over for the step under way
      this.fallen = [];        // units beaten off the board, for the session to deal with
      this.events = [];
      this.reset();
    }

    reset() {
      this.phase = 'calm';
      this.wave = 0;        // the last wave that was started
      this.show = false;    // the harmless parade
      this.lives = LIVES;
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
      this.guns = new Map(); // tile -> { type, wait, eye, lamp }; eye: how long it has had something to do
      this.still = 0;        // seconds everyone stands still, under the Sky Clock
      this.fallen = [];
    }
    newRun() { this.wave = 0; this.lives = LIVES; this.purse = PURSE; this.dp = DP_START; this.clockUsed = false; }

    // Small things may be dropped in a crush, but never the start or end of a wave.
    emit(event) { if (this.events.length < 400 || event.id === undefined) this.events.push(event); }

    get plan() {
      const key = this.show ? 'show' : this.wave;
      if (this.planKey !== key) { this.planKey = key; this.planned = planWave(this.wave, this.show); }
      return this.planned;
    }

    // Enemies still to be dealt with in this wave.
    get left() { return this.enemies.size + (this.phase === 'wave' ? Math.max(0, this.plan.length - this.next) : 0); }

    // The biggest thing on the board, for the bar at the top: { name, share }, or null.
    get boss() {
      if (this.show || this.phase !== 'wave') return null;
      let best = null;
      for (const e of this.enemies.values()) {
        if (e.kind >= BAILIFF && (!best || e.kind > best.kind || (e.kind === best.kind && e.d > best.d))) best = e;
      }
      if (!best) return null;
      let all = 0, left = best.hp;
      for (let t = 1; t <= KINDS[best.kind].hp.length; t++) {
        const hp = this.hpOf(best.kind, t);
        all += hp;
        if (t < best.tier) left += hp;
      }
      return { name: best.kind === AIRSHIP ? "The Landlord's airship" : 'The Bailiff', share: Math.max(0, Math.min(1, left / all)) };
    }

    // DP fills up by itself, all the way in a wave and only so far between waves.
    drip(seconds, rate) {
      const most = this.phase === 'wave' && !this.show ? DP_MOST : DP_REST;
      if (this.phase !== 'lost' && this.dp < most) this.dp = Math.min(most, this.dp + seconds * rate);
    }

    indexOf(tile) { return tile.r * this.board.cols + tile.c; }
    routeOf(e) { return (KINDS[e.kind].air ? this.air : this.ground)[e.route]; }
    speedOf(e) { return e.v; }
    // How fast it walks right now, with everything that slows or stops it.
    paceOf(e) {
      if (this.still > 0 || e.ice > 0 || e.hold >= 0) return 0;
      const { speed, air, big } = KINDS[e.kind];
      let v = speed * (0.92 + 0.08 * e.tier) * (this.show ? 1 : 1 + Math.min(0.6, this.wave * 0.014));
      if (e.fast) v *= RUSH;
      if (e.chill > 0) v *= 1 - e.cold * (big ? 0.5 : 1);
      if (e.fresh > 0 && !air) {
        const tile = this.board.at(Math.floor(e.x), Math.floor(e.z));
        if (tile && tile.zone === 3) v *= BRINE; // the Salt Market's lanes
      }
      return v;
    }
    offsetOf(e) { return e.off; }
    hpOf(kind, tier) {
      const n = this.wave;
      const grow = this.show ? 1 : kind === AIRSHIP ? 1 + Math.max(0, n - 10) * 0.12 : kind === BAILIFF ? 0.5 + n * 0.1 : kind === DOORMAN ? 1 + n * 0.03
        : 1 + Math.floor(Math.max(0, n - FINAL) / 6); // in freeplay even the small ones toughen up
      return Math.min(4000, Math.round(KINDS[kind].hp[tier - 1] * grow));
    }

    // 'go' opens the doors for the next wave (from the first one again after a loss), 'show' sends the parade.
    start(what) {
      if (this.phase === 'wave') return false;
      if (this.phase === 'lost') this.newRun();
      this.show = what === 'show';
      if (!this.show) this.wave++;
      this.phase = 'wave';
      this.time = 0; this.next = 0; this.debt = 0;
      this.enemies.clear();
      this.tidy();
      this.emit({ type: 'open' });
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
    // middle of the lane it walks, always the same for the same id.
    make(id, kind, route) {
      const lot = Math.sin(id * 12.9898) * 43758.5453, off = (lot - Math.floor(lot) - 0.5) * 2 * KINDS[kind].sway;
      return {
        id, kind, route, off, tier: 1, hp: 1, d: 0, x: 0, z: 0, v: 0, flags: 0, traits: 0, iron: false, fast: false, hold: -1, past: -1, bite: 0,
        born: 1, low: 9, grow: 0, chill: 0, cold: 0, ice: 0, brittle: 0, fresh: 0, seen: 0, knocks: 0,
      };
    }

    spawn(kind, tier, route, d, fast, traits) {
      if (this.enemies.size >= MAX) return;
      this.ids = (this.ids + 1) % 262144;
      const e = this.make(this.ids, kind, route);
      e.tier = e.born = tier; e.hp = this.hpOf(kind, tier); e.d = Math.max(0, d);
      e.traits = traits & (CAMO | REGROW); e.iron = !!(traits & IRON);
      if (fast) { e.fast = true; e.fresh = FRESH; }
      this.place(e);
      this.enemies.set(e.id, e);
    }

    // ---- deciding (you when alone, or the host) ----------------------------
    // units may lose members: those that are beaten are taken out and put in `fallen`.
    advance(seconds, units) {
      if (this.phase !== 'wave') { this.debt = 0; return; }
      this.debt += seconds;
      while (this.debt >= TICK && this.phase === 'wave') { this.debt -= TICK; this.step(units); }
    }

    step(units) {
      this.time += TICK;
      this.crew = units;
      const plan = this.plan;
      while (this.next < plan.length && plan[this.next].at <= this.time && this.enemies.size < MAX) {
        const row = plan[this.next++];
        this.spawn(row.kind, row.tier, row.route, 0, false, row.traits);
      }
      const walls = this.wallsOf(units);
      for (const cell of this.cells) cell.length = 0;
      for (const e of this.enemies.values()) {
        if (e.chill > 0) e.chill -= TICK;
        if (e.ice > 0) e.ice -= TICK;
        if (e.brittle > 0) e.brittle -= TICK;
        if (e.fresh > 0) e.fresh -= TICK;
        if (e.seen > 0) e.seen -= TICK;
        this.regrow(e);
        this.halt(e, walls);
        e.v = this.paceOf(e);
        e.flags = this.flagsOf(e);
        e.d += e.v * TICK;
        if (e.d >= this.routeOf(e).length - HOME) {
          this.arrive(e);
          if (this.phase !== 'wave') return;
          continue;
        }
        this.place(e);
        const cell = this.cellAt(e.x, e.z);
        if (cell) cell.push(e);
      }
      this.still = Math.max(0, this.still - TICK);
      for (const unit of units.values()) this.work(unit);
      this.fly();
      this.land();
      this.burst();
      if (this.next >= plan.length && !this.enemies.size) {
        this.phase = 'calm';
        const fallen = this.fallen;
        this.tidy();
        this.fallen = fallen;
        for (const unit of units.values()) unit.hp = TD.statsOf(unit.type, unit.level, unit.tile).hp; // everyone mends between waves
        if (!this.show) { this.lives = Math.min(LIVES, this.lives + 1); this.purse += wavePay(this.wave); }
        this.emit({ type: 'clear' });
      }
    }

    flagsOf(e) {
      return (e.fast ? FAST : 0) | (e.chill > 0 ? COLD : 0) | (e.ice > 0 || this.still > 0 ? ICE : 0) | (e.hold >= 0 ? HELD : 0)
        | e.traits | (e.iron ? IRON : 0) | (e.seen > 0 ? SEEN : 0);
    }

    // A Regrow enemy that is left alone gets its popped layers back, one at a time.
    regrow(e) {
      if (!(e.traits & REGROW) || e.tier >= e.born || e.ice > 0 || this.still > 0) return;
      e.grow += TICK;
      if (e.grow < GROW) return;
      e.grow = 0;
      e.tier++;
      e.hp = this.hpOf(e.kind, e.tier);
    }

    // ---- holding the lane --------------------------------------------------
    // Every lane tile with a unit on it that holds enemies, and how full it is: tile -> { cap, held, count, unit }.
    wallsOf(units) {
      const walls = new Map();
      for (const unit of units.values()) {
        const s = TD.statsOf(unit.type, unit.level, unit.tile);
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
        if (this.still > 0 || e.ice > 0 || this.show) return;
        e.bite -= TICK;
        if (e.bite > 0) return;
        e.bite = BITE;
        this.wound(walls.get(e.hold).unit, hit + (e.kind === SCAMP && e.tier > 2 ? 1 : 0));
        return;
      }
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
      unit.hp = Math.max(0, unit.hp - amount);
      this.fire('h', at, amount);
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
      if (this.lives) return;
      this.phase = 'lost';
      this.enemies.clear();
      this.tidy();
      this.emit({ type: 'lost' });
    }

    // ---- units at work -----------------------------------------------------
    // What a unit covers: the enemy lists of those tiles, and the tiles themselves.
    coverOf(unit, s) {
      const key = (unit.type * 16 + unit.level) * 1000 + this.indexOf(unit.tile) * 4 + unit.dir;
      let cover = this.covers.get(key);
      if (!cover) {
        const tiles = this.board.reach(unit.tile, unit.dir, s);
        cover = { cells: tiles.map((t) => this.cells[this.indexOf(t)]), tiles: new Set(tiles) };
        this.covers.set(key, cover);
      }
      return cover;
    }

    // Whether an enemy still carries its door, and carries it towards this spot. Bolts bounce off it.
    shielded(e, x, z) {
      if (e.kind !== DOORMAN || e.tier !== 3) return false;
      const way = this.routeOf(e).at(e.d, this.nose), dx = x - e.x, dz = z - e.z;
      return dx * way.dx + dz * way.dz > 0.35 * (Math.hypot(dx, dz) || 1);
    }

    // Whether a unit can go for this enemy at all. A unit always notices whom it is holding.
    sees(e, unit, s) {
      if (e.tier < 1 || (KINDS[e.kind].air && !s.air)) return false;
      return !(e.traits & CAMO) || e.seen > 0 || !!s.camo || e.hold === this.indexOf(unit.tile);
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
        const most = TD.statsOf(other.type, other.level, other.tile).hp;
        if (other.hp > 0 && other.hp < most && cover.tiles.has(other.tile)) out.push([other.hp / most, other]);
      }
      return out.sort((a, b) => a[0] - b[0]).map((row) => row[1]);
    }
    mend(unit, amount) {
      const most = TD.statsOf(unit.type, unit.level, unit.tile).hp, got = Math.min(amount, most - unit.hp);
      if (!(got > 0)) return;
      unit.hp += got;
      this.fire('i', this.indexOf(unit.tile), Math.ceil(got));
    }
    earn(amount, at) {
      this.dp = Math.min(DP_MOST, this.dp + amount);
      this.fire('d', at, amount);
    }

    // One unit looks for something to do.
    work(unit) {
      const { tile, type } = unit, s = TD.statsOf(type, unit.level, tile), at = this.indexOf(tile);
      let gun = this.guns.get(tile);
      if (!gun || gun.type !== type) { gun = { type, wait: tile.seed * 0.4, eye: 0, lamp: 0 }; this.guns.set(tile, gun); }
      gun.wait = Math.max(0, gun.wait - TICK);
      if (s.mend && unit.hp < s.hp) unit.hp = Math.min(s.hp, unit.hp + s.mend * TICK);
      if (s.dp && !this.show) {
        gun.lamp += TICK;
        if (gun.lamp >= s.dpWait) { gun.lamp = 0; this.earn(s.dp, at); }
      }
      if (gun.wait && !s.slow) return;
      const cover = this.coverOf(unit, s), all = [];
      for (const cell of cover.cells) for (const e of cell) if (this.sees(e, unit, s)) all.push(e);
      // Stargazer: its cold light never stops, and nobody hides in it.
      if (s.slow) for (const e of all) { this.chill(e, s.slow, 0.2); e.seen = Math.max(e.seen, 0.3); if (s.brittle) e.brittle = 0.2; }
      if (gun.wait) return;
      const hurt = s.heal ? this.hurtNear(unit, cover) : [];
      gun.eye = all.length || hurt.length ? gun.eye + TICK : 0;
      if (gun.eye < s.aim) return;
      gun.wait = s.wait;

      if (type === T.stargazer) {
        this.fire('p', at, 0);
        for (const e of all) if (e.tier === KINDS[e.kind].hard) this.hurt(e, s.strip, unit);
        const healed = s.healAll ? hurt : hurt.slice(0, 1);
        for (const other of healed) this.mend(other, s.heal);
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
        for (const e of all) { if (s.numb) this.chill(e, 0.5, s.numb); this.hurt(e, s.hit, unit, s); }
      } else if (type === T.mortar) {
        const [best] = this.sight(unit, s, 1);
        if (best) this.lob(unit, s, this.ahead(best), 0);
      } else this.shoot(unit, s, at);
    }

    chill(e, much, seconds) {
      e.cold = e.chill > 0 ? Math.max(e.cold, much) : much;
      e.chill = Math.max(e.chill, seconds);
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

    // Where an enemy will be when a shell comes down.
    ahead(e) {
      const s = this.routeOf(e).at(e.d + e.v * FLIGHT, this.spot);
      return [s.x, s.z];
    }
    // wait: seconds before it is thrown. free: out of an Overdrive, so it does not fill the ring again.
    lob(unit, s, [x, z], wait, free) { this.shells.push({ x, z, wait, left: FLIGHT, thrown: false, tile: unit.tile, unit, s, free: !!free, small: false }); }

    // Shells come down, and coals burn.
    land() {
      if (this.shells.length) {
        const flying = this.shells, down = [];
        this.shells = [];
        for (const shell of flying) {
          if (shell.wait > 0) { shell.wait -= TICK; this.shells.push(shell); continue; }
          if (!shell.thrown) {
            shell.thrown = true;
            if (!shell.small) this.fireAt('m', this.indexOf(shell.tile), shell.x, shell.z);
          }
          shell.left -= TICK;
          (shell.left > 0 ? this.shells : down).push(shell);
        }
        for (const { x, z, unit, s, small, free } of down) {
          const wide = small ? s.blast * 0.7 : s.blast;
          this.blast(x, z, wide, small ? 1 : s.hit, unit, free ? null : s, 'k');
          if (s.split && !small) {
            for (let i = 0; i < s.split; i++) {
              const a = i / s.split * Math.PI * 2 + x * 9;
              this.shells.push({ x: x + Math.cos(a) * 0.6, z: z + Math.sin(a) * 0.6, wait: 0.12 + i * 0.05, left: 0.16, thrown: false, tile: unit.tile, unit, s, free, small: true });
            }
          }
          if (s.embers && !small && this.embers.length < 24) { this.embers.push({ x, z, left: s.embers, next: 0.6, unit, s, free }); this.fireAt('e', s.blast * 100, x, z); }
        }
      }
      if (!this.embers.length) return;
      this.embers = this.embers.filter((pool) => {
        pool.left -= TICK; pool.next -= TICK;
        if (pool.next <= 0) { pool.next = 0.6; this.blast(pool.x, pool.z, pool.s.blast, 1, pool.unit, pool.free ? null : pool.s, ''); }
        return pool.left > 0;
      });
    }

    blast(x, z, wide, hit, unit, s, letter) {
      if (letter) this.fireAt(letter, wide * 100, x, z);
      for (const e of this.within(x, z, wide)) if (!KINDS[e.kind].air) this.hurt(e, hit, unit, s);
    }

    // ---- Overdrive and the Sky Clock ---------------------------------------
    gain(unit, s, hits) { unit.charge = Math.min(1, unit.charge + hits * s.gain / s.full); }

    // A full ring, let go all at once.
    drive(unit) {
      if (this.phase !== 'wave' || unit.charge < 1) return false;
      unit.charge = 0;
      const { tile, type, dir } = unit, s = TD.statsOf(type, unit.level, tile), [dx, dz] = TD.DIRS[dir], at = this.indexOf(tile);
      const tilesTo = (deep) => this.board.reach(tile, dir, Object.assign({}, s, { near: 1, deep }));
      const standing = (deep) => tilesTo(deep)
        .flatMap((t) => this.cells[this.indexOf(t)]).filter((e) => e.tier > 0 && (s.air || !KINDS[e.kind].air));
      this.fire('o', at, 0);
      if (type === T.lookout) {
        for (const e of this.inLine(tile.c + 0.5, tile.r + 0.5, dx, dz, DRIVE_REACH, 0.6)) for (let i = 0; i < 3; i++) this.hurt(e, 3 + s.hit, unit);
      } else if (type === T.lamplighter) {
        if (!this.show) this.earn(s.flare, at);
        for (const e of this.enemies.values()) e.seen = FLARE;
        for (const e of standing(2)) this.hurt(e, 2 + s.hit, unit);
      } else if (type === T.bulwark) {
        for (const e of standing(3)) {
          if (!KINDS[e.kind].big) {
            e.d = Math.max(0, e.d - 0.9); e.hold = -1; e.past = -1;
            this.place(e);
          }
          this.hurt(e, 4, unit); this.hurt(e, 3 + s.hit, unit);
        }
      } else if (type === T.mortar) {
        const spots = this.sight(unit, s, 6).map((e) => this.ahead(e));
        const lanes = this.board.reach(tile, dir, s).filter((t) => t.kind === 'lane');
        for (let i = 0; i < 6; i++) {
          const spare = lanes.length ? lanes[i % lanes.length] : tile;
          this.lob(unit, s, spots[i] || (spots.length ? spots[i % spots.length] : [spare.c + 0.5, spare.r + 0.5]), i * 0.13, true);
        }
      } else {
        for (const e of standing(s.deep + 1)) {
          e.ice = KINDS[e.kind].big ? 1 : 2.5;
          if (e.tier === KINDS[e.kind].hard) this.hurt(e, 12, unit);
        }
        const near = new Set(tilesTo(s.deep + 1));
        for (const other of this.crew.values()) if (near.has(other.tile)) this.mend(other, 40);
      }
      return true;
    }

    // Once a run, the Sky Clock stops everyone where they stand.
    freeze() {
      if (this.phase !== 'wave' || this.clockUsed) return false;
      this.clockUsed = true;
      this.still = STILL;
      this.fire('z', 0, 0);
      return true;
    }

    // ---- telling what happened ---------------------------------------------
    tell(letter, a, b) {
      const event = { type: SHOTS[letter], id: b };
      if (!SPOTTED.includes(letter)) event.tile = this.board.tiles[a];
      else {
        event.x = Math.floor(b / 300) / 32; event.z = b % 300 / 32;
        if (letter === 'm') event.tile = this.board.tiles[a]; else event.size = a / 100;
      }
      this.emit(event);
    }
    fire(letter, at, id) {
      if (this.shots.length < 1800) this.shots += letter + pack(at, 2) + pack(id, 3);
      this.tell(letter, at, id);
    }
    fireAt(letter, value, x, z) {
      const snug = (v, most) => Math.max(0, Math.min(most, Math.round(v * 32)));
      this.fire(letter, Math.round(value), snug(x, 384) * 300 + snug(z, 256));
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

    // A layer goes when its strength runs out, and the next one is there at once.
    // What is left of the blow stops there, so no layer is ever skipped.
    // unit: who did it, and gets the pop counted. s: its numbers, when the hit should fill its charge ring.
    hurt(e, amount, unit, s) {
      if (e.tier < 1) return;
      if (e.brittle > 0) amount++;
      if (unit && s) this.gain(unit, s, 1);
      e.grow = 0;
      const n = Math.min(amount, e.hp); // the number that floats up
      e.hp -= amount;
      if (e.hp > 0) { this.emit({ type: 'hurt', id: e.id, n }); return; }
      const tier = e.tier--, { crack } = KINDS[e.kind];
      e.fresh = FRESH;
      e.iron = false;
      if (unit) unit.pops++;
      if (!this.show && tier < e.low) { this.purse += POP_PAY; e.low = tier; }
      this.emit({ type: 'pop', id: e.id, kind: e.kind, tier, n, dead: e.tier < 1 });
      if (e.kind === DOORMAN && tier === 3) this.bursts.push({ x: e.x, z: e.z, left: 0.09, id: e.id, last: this.ids + crack.count, unit });
      if (e.tier > 0) e.hp = this.hpOf(e.kind, e.tier);
      else this.enemies.delete(e.id);
      // A heavy shell cracks, and others run out of it. Against a full Bulwark, some get past.
      if (crack && tier >= crack.from) {
        const count = tier === 1 ? crack.last : crack.count, inner = crack.kind === DOORMAN ? 3 : e.kind === BAILIFF || this.wave > 5 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          this.spawn(crack.kind, inner, e.route, e.d + (i - (count - 1) / 2) * (crack.kind === DOORMAN ? 0.3 : 0.12), crack.kind === SCAMP, e.traits);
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
          if (e.id === b.id || (e.id > b.last - KINDS[DOORMAN].crack.count && e.id <= b.last)) continue;
          this.hurt(e, e.kind === DOORMAN ? 5 : 1, b.unit);
        }
      }
    }

    // ---- following (everyone else in a room) -------------------------------
    coast(seconds) {
      this.debt = 0;
      if (this.phase !== 'wave') return;
      this.time += seconds;
      for (const cell of this.cells) cell.length = 0;
      for (const e of this.enemies.values()) {
        e.d = Math.min(this.routeOf(e).length - HOME, e.d + e.v * seconds);
        this.place(e);
        const cell = this.cellAt(e.x, e.z);
        if (cell) cell.push(e);
      }
    }

    snapshot() {
      let e = '';
      for (const one of this.enemies.values()) {
        e += pack(one.id, 3) + pack(one.d * 128, 2) + pack(one.route * 32 + one.kind * 4 + one.tier - 1, 1) + pack(one.hp, 2)
          + pack(Math.min(63, one.v * 16), 1) + pack(this.flagsOf(one), 2);
      }
      const f = this.shots;
      this.shots = '';
      return {
        s: [PHASES.indexOf(this.phase), this.wave, Number(this.time.toFixed(2)), this.next, this.lives, this.show ? 1 : 0,
          Number(this.purse.toFixed(1)), this.clockUsed ? 1 : 0, Number(this.still.toFixed(2)), Number(this.dp.toFixed(2))],
        e, f,
      };
    }

    // Works out what must have happened since the last snapshot, so pops show here too.
    restore(snap) {
      if (!snap || !Array.isArray(snap.s) || typeof snap.e !== 'string') return;
      const [phase, wave, time, next, lives, show, purse, used, still, dp] = snap.s;
      if (!PHASES[phase] || ![wave, next, lives].every((v) => Number.isInteger(v) && v >= 0) || !Number.isFinite(time)) return;
      const was = this.phase, before = this.enemies;
      this.phase = PHASES[phase];
      this.wave = Math.min(9999, wave); this.time = time; this.next = next; this.lives = Math.min(LIVES, lives); this.show = !!show;
      if (Number.isFinite(purse)) this.purse = Math.max(0, purse);
      if (Number.isFinite(dp)) this.dp = Math.max(0, Math.min(DP_MOST, dp));
      this.clockUsed = !!used;
      this.still = Number.isFinite(still) ? Math.max(0, Math.min(STILL, still)) : 0;
      if (was !== 'wave' && this.phase === 'wave') this.emit({ type: 'open' });

      if (typeof snap.f === 'string') {
        for (let i = 0; i + 6 <= snap.f.length && i < 1800; i += 6) {
          const letter = snap.f[i], a = unpack(snap.f, i + 1, 2);
          if (SHOTS[letter] && ('ke'.includes(letter) || this.board.tiles[a])) this.tell(letter, a, unpack(snap.f, i + 3, 3));
        }
      }

      const now = new Map();
      for (let i = 0; i + LETTERS <= snap.e.length && now.size < MAX; i += LETTERS) {
        const id = unpack(snap.e, i, 3), look = unpack(snap.e, i + 5, 1), hp = unpack(snap.e, i + 6, 2);
        const kind = (look >> 2) & 7, tier = (look & 3) + 1, route = look >> 5;
        if (!KINDS[kind] || tier > KINDS[kind].hp.length) continue;
        let e = before.get(id);
        if (e && e.kind === kind && e.route === route) {
          for (let t = e.tier; t > tier; t--) this.emit({ type: 'pop', id, kind, tier: t, n: t === e.tier ? e.hp : this.hpOf(kind, t), dead: false });
          if (e.tier === tier && hp < e.hp) this.emit({ type: 'hurt', id, n: e.hp - hp });
        } else e = this.make(id, kind, route);
        e.tier = tier; e.hp = hp;
        e.born = Math.max(e.born, tier); e.low = Math.min(e.low, tier + 1);
        e.v = unpack(snap.e, i + 8, 1) / 16;
        e.flags = unpack(snap.e, i + 9, 2);
        e.fast = !!(e.flags & FAST); e.iron = !!(e.flags & IRON);
        e.traits = e.flags & (CAMO | REGROW);
        e.seen = e.flags & SEEN ? 0.3 : 0;
        e.d = unpack(snap.e, i + 3, 2) / 128;
        this.place(e);
        now.set(id, e);
        this.ids = Math.max(this.ids, id);
      }
      this.enemies = now;
      if (this.phase !== 'lost') {
        for (const e of before.values()) {
          if (now.has(e.id)) continue;
          if (this.routeOf(e).length - e.d < HOME + 0.35) this.emit({ type: 'leak', id: e.id, kind: e.kind });
          else this.emit({ type: 'pop', id: e.id, kind: e.kind, tier: e.tier, n: e.hp, dead: true });
        }
      }
      if (was === 'wave' && this.phase === 'calm') this.emit({ type: 'clear' });
      if (was === 'wave' && this.phase === 'lost') this.emit({ type: 'lost' });
    }
  }

  Sim.LIVES = LIVES;
  Sim.FINAL = FINAL;
  Sim.DP_MOST = DP_MOST;
  Sim.DP_REST = DP_REST;
  Sim.BREATH = BREATH;
  Sim.BOLT_SPEED = BOLT_SPEED;
  Sim.FLIGHT = FLIGHT;
  Sim.DRIVE_REACH = DRIVE_REACH;
  Sim.BURST_REACH = BURST_REACH;
  Sim.MAX = MAX;
  Sim.NAMES = KINDS.map((kind) => kind.name);
  Sim.COSTS = KINDS.map((kind) => kind.cost);
  Sim.FLAGS = { FAST, COLD, ICE, HELD, CAMO, IRON, REGROW, SEEN };
  Sim.wavePay = wavePay;
  Sim.forecast = forecast;
  Sim.doorsOf = doorsOf;
  TD.Sim = Sim;
})(window);
