// Who is on the board, which tile each person is looking at, recent pings, and the units.
// One copy decides everything (yours when alone, the host's when online);
// everyone else restores from its snapshots.
(function (root) {
  const TD = root.TD = root.TD || {};
  const MAX_PLAYERS = 16;
  const PING_LIFE = 1.5; // seconds
  const MOST_UNITS = 8;  // at once; a room gets one more for every extra player
  const REFUND = 0.7, COOLDOWN = 12; // retreating: share of the price back, seconds until that kind is ready again

  const cleanName = (name) =>
    String(name == null ? '' : name).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 14) || 'Player';
  const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

  class Session {
    constructor(board) {
      this.board = board;
      this.players = new Map();
      this.pings = [];
      this.pingSeq = 0;
      // tile -> { tile, type, dir, slot, level, aim, charge, shots, paid }. slot is the placer's colour,
      // aim is who it goes for (TD.PRIORITY), charge runs 0 to 1, shots counts up to its next beam.
      this.units = new Map();
      this.cool = new Map(); // slot * 4 + type -> seconds until that player can place that kind again
      this.sandbox = false;  // free units, no limit, no waiting
      this.fast = false;     // the battle runs at double speed
      this.sim = new TD.Sim(board); // the battle, and the purse
    }

    // Forgets the people, not the units: those stay on the board between rooms.
    clear() { this.players.clear(); this.pings = []; this.pingSeq = 0; }
    wipe() { this.units.clear(); this.cool.clear(); }
    restart() { this.wipe(); this.sim.reset(); }

    unitAt(tile) { return (tile && this.units.get(tile)) || null; }
    get cap() { return this.sandbox ? Infinity : MOST_UNITS + Math.max(0, this.players.size - 1); }
    waitFor(slot, type) { return this.sandbox ? 0 : this.cool.get(slot * 4 + type) || 0; }
    refund(unit) { return Math.floor(unit.paid * REFUND); }

    // Why this player cannot place one right now: '', 'full', 'wait' or 'cost'.
    snag(slot, type) {
      if (this.sandbox) return '';
      if (this.units.size >= this.cap) return 'full';
      if (this.waitFor(slot, type) > 0) return 'wait';
      return this.sim.purse < TD.UNITS[type].cost ? 'cost' : '';
    }
    // What a unit can grow into next, as levels.
    steps(unit) { return unit.level === 0 ? [1] : unit.level === 1 ? [2, 3] : []; }
    affords(cost) { return this.sandbox || this.sim.purse >= cost; }
    pay(cost) { if (this.sandbox) return 0; this.sim.purse -= cost; return cost; }

    // row is [what, column, row, value, type]. what is place (value: facing), turn (facing), take,
    // up (the next level), aim (who to go for) or drive (let its charge go).
    // Or ['go'] for the next wave, ['show'] for the parade, ['clock'] for the Sky Clock, ['fast', 0 or 1].
    // Returns true when it changed something.
    order(id, row) {
      const player = this.players.get(id);
      if (!player || !Array.isArray(row)) return false;
      const [what, c, r, value, type] = row, sim = this.sim;
      if (what === 'go' || what === 'show') {
        if (sim.phase === 'lost' && !this.sandbox) this.wipe(); // a new run starts from an empty board
        return sim.start(what);
      }
      if (what === 'clock') return sim.freeze();
      if (what === 'fast') { this.fast = !!c; return true; }
      const tile = this.validTile([c, r]), unit = this.unitAt(tile);
      if (what === 'place') {
        if (!tile || unit || !whole(value, 0, 3) || !whole(type, 0, 3) || !TD.fits(type, tile) || this.snag(player.slot, type)) return false;
        this.units.set(tile, { tile, type, dir: value, slot: player.slot, level: 0, aim: 0, charge: 0, shots: 0, paid: this.pay(TD.UNITS[type].cost) });
        return true;
      }
      if (!unit) return false;
      if (what === 'take') {
        this.units.delete(tile);
        sim.purse += this.refund(unit);
        if (!this.sandbox) this.cool.set(player.slot * 4 + unit.type, COOLDOWN);
      } else if (what === 'turn' && whole(value, 0, 3)) unit.dir = value;
      else if (what === 'aim' && whole(value, 0, 2)) unit.aim = value;
      else if (what === 'up' && this.steps(unit).includes(value)) {
        const cost = TD.UNITS[unit.type].up[value - 1].cost;
        if (!this.affords(cost)) return false;
        unit.paid += this.pay(cost);
        unit.level = value;
        unit.shots = 0;
      } else if (what === 'drive') return sim.drive(unit);
      else return false;
      return true;
    }

    // Time passing, on the battle's own clock. coasting: someone else decides, so only guess ahead.
    advance(seconds, coasting) {
      for (const [key, left] of this.cool) {
        if (left > seconds) this.cool.set(key, left - seconds); else this.cool.delete(key);
      }
      if (coasting) this.sim.coast(seconds); else this.sim.advance(seconds, this.units);
    }

    add(id, name) {
      const old = this.players.get(id);
      if (old) { old.name = cleanName(name); return old; }
      const taken = new Set([...this.players.values()].map((p) => p.slot));
      let slot = 0;
      while (taken.has(slot) && slot < MAX_PLAYERS - 1) slot++;
      const player = { id, name: cleanName(name), slot, tile: null };
      this.players.set(id, player);
      return player;
    }

    remove(id) { this.players.delete(id); }

    rename(id, name) {
      const player = this.players.get(id);
      if (player) player.name = cleanName(name);
    }

    validTile(spot) {
      if (!Array.isArray(spot) || !Number.isInteger(spot[0]) || !Number.isInteger(spot[1])) return null;
      return this.board.at(spot[0], spot[1]);
    }

    look(id, spot) {
      const player = this.players.get(id);
      if (player) player.tile = this.validTile(spot);
    }

    ping(id, spot, now) {
      const tile = this.validTile(spot);
      if (!tile || !this.players.has(id) || this.pings.length >= 24) return false;
      this.pings.push({ seq: ++this.pingSeq, id, tile, at: now });
      return true;
    }

    expire(now) { this.pings = this.pings.filter((ping) => now - ping.at < PING_LIFE); }

    snapshot() {
      return {
        k: 'state',
        s: this.pingSeq, // so a later host keeps counting from here
        p: [...this.players.values()].map((p) => [p.id, p.name, p.slot, p.tile ? p.tile.c : -1, p.tile ? p.tile.r : -1]),
        g: this.pings.map((g) => [g.seq, g.id, g.tile.c, g.tile.r]),
        u: [...this.units.values()].map((u) => [u.tile.c, u.tile.r, u.dir, u.slot, u.type, u.level, u.aim, Math.floor(u.charge * 100), u.shots, u.paid]),
        c: [...this.cool].map(([key, left]) => [key, Math.ceil(left)]),
        o: [this.sandbox ? 1 : 0, this.fast ? 1 : 0],
        b: this.sim.snapshot(),
      };
    }

    // keepId: a player whose newest choice has not reached the host yet.
    // keepUnits: the same for units this player has just changed.
    // Returns how many pings were new.
    restore(snap, now, keepId, keepUnits) {
      if (!snap || !Array.isArray(snap.p) || !Array.isArray(snap.g)) return 0;
      const players = new Map();
      for (const row of snap.p.slice(0, MAX_PLAYERS)) {
        if (!Array.isArray(row) || !Number.isInteger(row[0])) continue;
        const [id, name, slot, c, r] = row;
        const kept = id === keepId ? this.players.get(id) : null;
        players.set(id, {
          id,
          name: kept ? kept.name : cleanName(name),
          slot: Number.isInteger(slot) ? Math.max(0, Math.min(MAX_PLAYERS - 1, slot)) : 0,
          tile: kept ? kept.tile : this.validTile([c, r]),
        });
      }
      this.players = players;
      if (Array.isArray(snap.o)) { this.sandbox = !!snap.o[0]; this.fast = !!snap.o[1]; }
      const purse = this.sim.purse;
      this.sim.restore(snap.b);
      if (keepUnits) this.sim.purse = Math.min(purse, this.sim.purse); // what was just spent is not back yet
      else {
        if (Array.isArray(snap.u)) {
          const units = new Map();
          for (const row of snap.u.slice(0, this.board.tiles.length)) {
            if (!Array.isArray(row)) continue;
            const [c, r, dir, slot, type, level, aim, charge, shots, paid] = row, tile = this.validTile([c, r]);
            if (!tile || !whole(dir, 0, 3) || !whole(type, 0, 3) || !TD.fits(type, tile)) continue;
            units.set(tile, {
              tile, type, dir, slot: whole(slot, 0, MAX_PLAYERS - 1) ? slot : 0,
              level: whole(level, 0, 3) ? level : 0, aim: whole(aim, 0, 2) ? aim : 0,
              charge: whole(charge, 0, 100) ? charge / 100 : 0, shots: whole(shots, 0, 9) ? shots : 0, paid: whole(paid, 0, 999) ? paid : 0,
            });
          }
          this.units = units;
        }
        if (Array.isArray(snap.c)) {
          this.cool = new Map(snap.c.slice(0, 64).filter((row) => Array.isArray(row) && whole(row[0], 0, 63) && whole(row[1], 0, COOLDOWN)));
        }
      }
      let fresh = 0;
      for (const row of snap.g.slice(0, 24)) {
        if (!Array.isArray(row) || !Number.isInteger(row[0]) || row[0] <= this.pingSeq) continue;
        const tile = this.validTile([row[2], row[3]]);
        this.pingSeq = row[0];
        if (tile) { this.pings.push({ seq: row[0], id: row[1], tile, at: now }); fresh++; }
      }
      if (Number.isInteger(snap.s)) this.pingSeq = Math.max(this.pingSeq, snap.s);
      return fresh;
    }
  }

  Session.PING_LIFE = PING_LIFE;
  Session.COOLDOWN = COOLDOWN;
  Session.cleanName = cleanName;
  TD.Session = Session;
})(window);
