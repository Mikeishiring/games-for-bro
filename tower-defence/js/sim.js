// The battle itself: waves, enemies, shooting, and the star's health.
// Knows nothing about drawing, input or the network. One copy decides (yours when alone, the
// host's when online). Everyone else restores its snapshots and coasts in between.
// What happened is left in `events` for the picture and the sound to pick up.
(function (root) {
  const TD = root.TD = root.TD || {};
  const TICK = 1 / 30;
  const MAX = 480;          // most enemies on the board at once
  const LIVES = 20;
  const BREATH = 1.7;       // the doors breathe in this long before anything comes out
  const HOME = 0.3;         // this close to the star counts as reaching it
  const BOLT_SPEED = 11, RAIL_REACH = 3.6, RAIL_WIDE = 0.27, RAIL_EVERY = 5;
  const BURST_REACH = 0.9;  // how far a Doorman's breaking shield pops things
  // By the tile a unit stands on: seconds between shots, and how long an idle unit draws back
  // before its first one. The picture uses the same numbers to wind up in time.
  const WAIT = { high: 0.5, ground: 1.2 }, AIM = { high: 0.1, ground: 0.17 };
  const PHASES = ['calm', 'wave', 'lost'];

  // hp: one number per layer, innermost first. An enemy's `tier` is how many layers it has left.
  // cost: health the star loses. spill: [count, tier] of Scamps that fall out of the last layer.
  // sway: how far from the middle of the lane it may walk.
  const KINDS = [
    { name: 'Scamp', speed: 1.3, hp: [1, 1, 1, 1], cost: 1, sway: 0.22 },
    { name: 'Doorman', speed: 0.72, hp: [3, 4, 8], cost: 3, sway: 0.1, spill: [2, 2] },
    { name: 'Kite', speed: 1.0, hp: [1, 2], cost: 2, sway: 0.2, air: true },
    { name: 'Bailiff', speed: 0.42, hp: [26, 28, 32, 40], cost: 10, sway: 0, spill: [8, 3] },
  ];
  const SCAMP = 0, DOORMAN = 1, KITE = 2, BAILIFF = 3;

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
    }

    // Fills out with x, z, the heading dx, dz, and how sharply it bends there.
    at(d, out) {
      const f = Math.max(0, Math.min(1, d / this.length)) * this.last;
      const i = Math.min(this.last - 1, Math.floor(f)), t = f - i;
      for (const key of ['x', 'z', 'dx', 'dz', 'bend']) out[key] = this[key][i] + (this[key][i + 1] - this[key][i]) * t;
      const l = Math.hypot(out.dx, out.dz) || 1;
      out.dx /= l; out.dz /= l;
      return out;
    }
  }

  // Everything one wave sends, in order: when, what, and through which gate.
  function planWave(n, show) {
    const rows = [];
    // gate: 0 north, 1 south, -1 both in turn
    const add = (kind, tier, count, from, gap, gate) => {
      for (let i = 0; i < count; i++) rows.push({ at: BREATH + from + i * gap, kind, tier, route: gate < 0 ? i % 2 : gate });
    };
    if (show) {
      // The parade: everything at once, and none of it hurts the star.
      add(SCAMP, 4, 220, 0, 0.024, -1);
      add(DOORMAN, 3, 58, 0.2, 0.09, -1);
      add(KITE, 2, 80, 0.4, 0.06, -1);
      add(BAILIFF, 4, 2, 0.8, 0.4, -1);
    } else {
      const both = n > 3 ? -1 : (n + 1) % 2, tier = Math.min(4, 1 + Math.floor(n / 3));
      const crowd = Math.min(300, Math.round(8 + n * 4 + n * n * 0.35)), gap = Math.max(0.045, 0.6 - n * 0.045);
      const first = Math.round(crowd * 0.4);
      add(SCAMP, Math.max(1, tier - 1), first, 0, gap, both);
      add(SCAMP, tier, crowd - first, first * gap + 1.2, gap, both);
      if (n >= 3) add(DOORMAN, 3, Math.min(44, Math.floor((n - 1) / 2)), 1.5, Math.max(0.4, 1.7 - n * 0.06), both);
      if (n >= 4) add(KITE, n > 6 ? 2 : 1, Math.min(70, 2 * (n - 2)), 3, Math.max(0.12, 0.8 - n * 0.03), both);
      if (n % 5 === 0) add(BAILIFF, 4, Math.min(8, n / 5), 2.5, 4, both);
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
  const SHOTS = { b: 'bolt', r: 'rail', s: 'slam' };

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
      this.covers = new Map(); // tiles a unit reaches, by tile and facing
      this.spot = {};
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
      this.bolts = []; this.bursts = [];
      this.guns = new Map(); // tile -> { wait, shots, eye }; eye: how long it has had something in sight
      this.shots = '';       // fired since the last snapshot
    }

    // Small things may be dropped in a crush, but never the start or end of a wave.
    emit(event) { if (this.events.length < 400 || event.id === undefined) this.events.push(event); }

    get plan() {
      const key = this.show ? 'show' : this.wave;
      if (this.planKey !== key) { this.planKey = key; this.planned = planWave(this.wave, this.show); }
      return this.planned;
    }

    // Enemies still to be dealt with in this wave.
    get left() { return this.enemies.size + (this.phase === 'wave' ? Math.max(0, this.plan.length - this.next) : 0); }

    routeOf(e) { return (KINDS[e.kind].air ? this.air : this.ground)[e.route]; }
    speedOf(e) { return KINDS[e.kind].speed * (0.92 + 0.08 * e.tier) * (this.show ? 1 : 1 + Math.min(0.6, this.wave * 0.014)); }
    offsetOf(e) { const v = Math.sin(e.id * 12.9898) * 43758.5453; return (v - Math.floor(v) - 0.5) * 2 * KINDS[e.kind].sway; }
    hpOf(kind, tier) {
      const grow = this.show ? 1 : kind === BAILIFF ? 0.5 + this.wave * 0.1 : kind === DOORMAN ? 1 + this.wave * 0.03 : 1;
      return Math.min(4000, Math.round(KINDS[kind].hp[tier - 1] * grow));
    }

    // 'go' opens the doors for the next wave (from the first one again after a loss), 'show' sends the parade.
    start(what) {
      if (this.phase === 'wave') return false;
      if (this.phase === 'lost') { this.wave = 0; this.lives = LIVES; }
      this.show = what === 'show';
      if (!this.show) this.wave++;
      this.phase = 'wave';
      this.time = 0; this.next = 0; this.debt = 0;
      this.enemies.clear(); this.guns.clear();
      this.bolts = []; this.bursts = [];
      this.emit({ type: 'open' });
      return true;
    }

    place(e) {
      const s = this.routeOf(e).at(e.d, this.spot), off = this.offsetOf(e);
      e.x = s.x - s.dz * off;
      e.z = s.z + s.dx * off;
    }

    spawn(kind, tier, route, d) {
      if (this.enemies.size >= MAX) return;
      this.ids = (this.ids + 1) % 262144;
      const e = { id: this.ids, kind, tier, hp: this.hpOf(kind, tier), route, d: Math.max(0, d), x: 0, z: 0 };
      this.place(e);
      this.enemies.set(e.id, e);
    }

    // ---- deciding (you when alone, or the host) ----------------------------
    advance(seconds, units) {
      if (this.phase !== 'wave') { this.debt = 0; return; }
      this.debt += seconds;
      while (this.debt >= TICK && this.phase === 'wave') { this.debt -= TICK; this.step(units); }
    }

    step(units) {
      this.time += TICK;
      const plan = this.plan;
      while (this.next < plan.length && plan[this.next].at <= this.time && this.enemies.size < MAX) {
        const row = plan[this.next++];
        this.spawn(row.kind, row.tier, row.route, 0);
      }
      for (const cell of this.cells) cell.length = 0;
      for (const e of this.enemies.values()) {
        e.d += this.speedOf(e) * TICK;
        if (e.d >= this.routeOf(e).length - HOME) {
          this.arrive(e);
          if (this.phase !== 'wave') return;
          continue;
        }
        this.place(e);
        const cell = this.cellAt(e.x, e.z);
        if (cell) cell.push(e);
      }
      for (const unit of units.values()) this.work(unit);
      this.fly();
      this.burst();
      if (this.next >= plan.length && !this.enemies.size) {
        this.phase = 'calm';
        this.bolts = []; this.bursts = [];
        if (!this.show) this.lives = Math.min(LIVES, this.lives + 1);
        this.emit({ type: 'clear' });
      }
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
      this.bolts = []; this.bursts = [];
      this.emit({ type: 'lost' });
    }

    // One unit looks for something to do.
    work(unit) {
      const { tile, dir } = unit, at = tile.r * this.board.cols + tile.c;
      let gun = this.guns.get(tile);
      if (!gun) { gun = { wait: tile.seed * 0.4, shots: 0, eye: 0 }; this.guns.set(tile, gun); }
      gun.wait = Math.max(0, gun.wait - TICK);
      if (gun.wait) return;
      let cover = this.covers.get(at * 4 + dir);
      if (!cover) {
        cover = this.board.reach(tile, dir).map((t) => this.cells[t.r * this.board.cols + t.c]);
        this.covers.set(at * 4 + dir, cover);
      }

      if (tile.kind === 'ground') {
        // Bulwark: one slam pops a layer off everything on foot in front of it.
        const hit = [];
        for (const cell of cover) for (const e of cell) if (e.tier > 0 && !KINDS[e.kind].air) hit.push(e);
        gun.eye = hit.length ? gun.eye + TICK : 0;
        if (gun.eye < AIM.ground) return;
        gun.wait = WAIT.ground;
        this.fire('s', at, 0);
        for (const e of hit) this.hurt(e, 1);
        return;
      }

      // Lookout: aims at whoever is closest to the star.
      let best = null, near = Infinity;
      for (const cell of cover) for (const e of cell) {
        const togo = e.tier > 0 ? this.routeOf(e).length - e.d : Infinity;
        if (togo < near) { near = togo; best = e; }
      }
      gun.eye = best ? gun.eye + TICK : 0;
      if (gun.eye < AIM.high) return;
      gun.wait = WAIT.high;
      gun.shots++;
      const x = tile.c + 0.5, z = tile.r + 0.5, dx = best.x - x, dz = best.z - z, far = Math.hypot(dx, dz) || 1;
      if (gun.shots % RAIL_EVERY) {
        this.fire('b', at, best.id);
        this.bolts.push({ id: best.id, left: Math.max(0.08, far / BOLT_SPEED), x: best.x, z: best.z });
        return;
      }
      // Every fifth shot is a rail beam that goes straight through the lot of them.
      this.fire('r', at, best.id);
      for (const e of [...this.enemies.values()]) {
        const along = ((e.x - x) * dx + (e.z - z) * dz) / far, across = Math.abs((e.x - x) * dz - (e.z - z) * dx) / far;
        if (along > 0 && along < RAIL_REACH && across < RAIL_WIDE) this.hurt(e, 3);
      }
    }

    fire(letter, at, id) {
      if (this.shots.length < 1800) this.shots += letter + pack(at, 2) + pack(id, 3);
      this.emit({ type: SHOTS[letter], tile: this.board.tiles[at], id });
    }

    fly() {
      this.bolts = this.bolts.filter((bolt) => {
        const target = this.enemies.get(bolt.id);
        if (target) { bolt.x = target.x; bolt.z = target.z; }
        bolt.left -= TICK;
        if (bolt.left > 0) return true;
        // Popped before it got there? Then it takes whoever is standing in that spot now.
        const cell = this.cellAt(bolt.x, bolt.z);
        const hit = target || (cell && cell.find((e) => e.tier > 0));
        if (hit) this.hurt(hit, 1);
        return false;
      });
    }

    // A layer goes when its strength runs out, and the next one is there at once.
    // What is left of the blow stops there, so no layer is ever skipped.
    hurt(e, amount) {
      if (e.tier < 1) return;
      const n = Math.min(amount, e.hp); // the number that floats up
      e.hp -= amount;
      if (e.hp > 0) { this.emit({ type: 'hurt', id: e.id, n }); return; }
      const tier = e.tier--;
      this.emit({ type: 'pop', id: e.id, kind: e.kind, tier, n, dead: e.tier < 1 });
      if (e.kind === DOORMAN && tier === 3) this.bursts.push({ x: e.x, z: e.z, left: 0.09, id: e.id });
      if (e.tier > 0) { e.hp = this.hpOf(e.kind, e.tier); return; }
      this.enemies.delete(e.id);
      const spill = KINDS[e.kind].spill;
      if (spill) for (let i = 0; i < spill[0]; i++) this.spawn(SCAMP, spill[1], e.route, e.d + (i - (spill[0] - 1) / 2) * 0.13);
    }

    // A Doorman's shield breaks with a bang, which can break the next shield, and so on.
    burst() {
      if (!this.bursts.length) return;
      const now = this.bursts.filter((b) => (b.left -= TICK) <= 0);
      this.bursts = this.bursts.filter((b) => b.left > 0);
      for (const b of now) {
        for (const e of [...this.enemies.values()]) {
          if (e.id !== b.id && Math.hypot(e.x - b.x, e.z - b.z) < BURST_REACH) this.hurt(e, e.kind === DOORMAN ? 5 : 1);
        }
      }
    }

    // ---- following (everyone else in a room) -------------------------------
    coast(seconds) {
      this.debt = 0;
      if (this.phase !== 'wave') return;
      this.time += seconds;
      for (const e of this.enemies.values()) {
        e.d = Math.min(this.routeOf(e).length - HOME, e.d + this.speedOf(e) * seconds);
        this.place(e);
      }
    }

    snapshot() {
      let e = '';
      for (const one of this.enemies.values()) {
        e += pack(one.id, 3) + pack(one.d * 128, 2) + pack(one.route * 32 + one.kind * 8 + one.tier, 1) + pack(one.hp, 2);
      }
      const f = this.shots;
      this.shots = '';
      return { s: [PHASES.indexOf(this.phase), this.wave, Number(this.time.toFixed(2)), this.next, this.lives, this.show ? 1 : 0], e, f };
    }

    // Works out what must have happened since the last snapshot, so pops show here too.
    restore(snap) {
      if (!snap || !Array.isArray(snap.s) || typeof snap.e !== 'string') return;
      const [phase, wave, time, next, lives, show] = snap.s;
      if (!PHASES[phase] || ![wave, next, lives].every((v) => Number.isInteger(v) && v >= 0) || !Number.isFinite(time)) return;
      const was = this.phase, before = this.enemies;
      this.phase = PHASES[phase];
      this.wave = Math.min(9999, wave); this.time = time; this.next = next; this.lives = Math.min(LIVES, lives); this.show = !!show;
      if (was !== 'wave' && this.phase === 'wave') this.emit({ type: 'open' });

      if (typeof snap.f === 'string') {
        for (let i = 0; i + 6 <= snap.f.length && i < 1800; i += 6) {
          const type = SHOTS[snap.f[i]], tile = this.board.tiles[unpack(snap.f, i + 1, 2)];
          if (type && tile) this.emit({ type, tile, id: unpack(snap.f, i + 3, 3) });
        }
      }

      const now = new Map();
      for (let i = 0; i + 8 <= snap.e.length && now.size < MAX; i += 8) {
        const id = unpack(snap.e, i, 3), look = unpack(snap.e, i + 5, 1), hp = unpack(snap.e, i + 6, 2);
        const kind = (look >> 3) & 3, tier = look & 7, route = look >> 5;
        if (tier < 1 || tier > KINDS[kind].hp.length) continue;
        let e = before.get(id);
        if (e && e.kind === kind && e.route === route) {
          for (let t = e.tier; t > tier; t--) this.emit({ type: 'pop', id, kind, tier: t, n: t === e.tier ? e.hp : this.hpOf(kind, t), dead: false });
          if (e.tier === tier && hp < e.hp) this.emit({ type: 'hurt', id, n: e.hp - hp });
        } else e = { id, kind, route, x: 0, z: 0 };
        e.tier = tier; e.hp = hp;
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
  Sim.BREATH = BREATH;
  Sim.RAIL_REACH = RAIL_REACH;
  Sim.BOLT_SPEED = BOLT_SPEED;
  Sim.BURST_REACH = BURST_REACH;
  Sim.MAX = MAX;
  Sim.WAIT = WAIT;
  Sim.AIM = AIM;
  TD.Sim = Sim;
})(window);
