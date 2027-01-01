// Who is on the board, which tile each person is looking at, recent pings, and the units.
// One copy decides everything (yours when alone, the host's when online);
// everyone else restores from its snapshots.
(function (root) {
  const TD = root.TD = root.TD || {};
  const MAX_PLAYERS = 16;
  const PING_LIFE = 1.5; // seconds
  const MOST_UNITS = 8;  // at once; a room gets one more for every extra player
  const REFUND = 0.7;    // share of the gold in a unit's upgrades that comes back when it leaves
  const DP_BACK = 0.5;   // share of its DP that comes back when it is called back (not when it is beaten)
  const DP_EACH = 0.2;   // how much faster DP fills up for every extra player in a room
  const REST = 4;        // seconds between waves with Auto-start on
  const KINDS = 8;       // room for this many kinds of unit in a waiting-time key

  const cleanName = (name) =>
    String(name == null ? '' : name).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 14) || 'Player';
  const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const isKind = (type) => whole(type, 0, TD.UNITS.length - 1);

  class Session {
    constructor(board) {
      this.board = board;
      this.players = new Map();
      this.pings = [];
      this.pingSeq = 0;
      // tile -> { tile, type, dir, slot, level, aim, charge, shots, paid, hp, pops }. slot is the placer's
      // colour, level holds both upgrade paths (see units.js), aim is who it goes for (TD.PRIORITY), charge
      // runs 0 to 1, shots counts up to its next beam, paid is the gold in its upgrades.
      this.units = new Map();
      this.cool = new Map(); // slot * KINDS + type -> seconds until that player can place that kind again
      this.sandbox = false;  // free units, no limit, no waiting
      this.fast = false;     // the battle runs at double speed
      this.auto = false;     // the next wave starts by itself
      this.rest = 0;         // seconds since the last wave, while Auto-start is counting
      this.sim = new TD.Sim(board); // the battle, the gold and the DP
    }

    // Forgets the people, not the units: those stay on the board between rooms.
    clear() { this.players.clear(); this.pings = []; this.pingSeq = 0; }
    wipe() { this.units.clear(); this.cool.clear(); }
    restart() { this.wipe(); this.rest = 0; this.sim.reset(); }
    // After losing the star: a fresh run from an empty board (the sandbox keeps its units). The doors stay
    // shut, and Auto-start with them, until somebody opens wave 1.
    again() {
      if (this.sim.phase !== 'lost') return false;
      if (!this.sandbox) this.wipe();
      this.rest = 0;
      this.sim.reset();
      return true;
    }

    unitAt(tile) { return (tile && this.units.get(tile)) || null; }
    get cap() { return this.sandbox ? Infinity : MOST_UNITS + Math.max(0, this.players.size - 1); }
    waitFor(slot, type) { return this.sandbox ? 0 : this.cool.get(slot * KINDS + type) || 0; }
    goldBack(unit) { return Math.floor(unit.paid * REFUND); }
    dpBack(unit) { return this.sandbox ? 0 : Math.floor(TD.UNITS[unit.type].cost * DP_BACK); }

    // Why this player cannot place one right now: '', 'full', 'wait' or 'cost'.
    snag(slot, type) {
      if (this.sandbox) return '';
      if (this.units.size >= this.cap) return 'full';
      if (this.waitFor(slot, type) > 0) return 'wait';
      return this.sim.dp < TD.UNITS[type].cost ? 'cost' : '';
    }
    affords(cost) { return this.sandbox || this.sim.purse >= cost; }

    // Whether Auto-start is about to open the doors. It waits for a person at the start of a run and after
    // the last wave, so nobody misses winning.
    get counting() {
      const sim = this.sim;
      return this.auto && sim.phase === 'calm' && sim.wave > 0 && sim.wave !== TD.Sim.FINAL && !sim.show;
    }
    get countdown() { return Math.max(0, REST - this.rest); }

    // row is [what, column, row, value, type]. what is place (value: facing), turn (facing), take,
    // up (value: path * 4 + the tier to buy), aim (who to go for) or drive (let its charge go).
    // Or ['go'] for the next wave, ['again'] for a fresh run after a loss, ['show'] for the parade, ['clock']
    // for the Sky Clock, ['fast', 0 or 1], ['auto', 0 or 1]. Returns true when it changed something.
    order(id, row) {
      const player = this.players.get(id);
      if (!player || !Array.isArray(row)) return false;
      const [what, c, r, value, type] = row, sim = this.sim;
      if (what === 'again' || (what === 'go' && sim.phase === 'lost')) return this.again();
      if (what === 'go' || what === 'show') {
        if (sim.phase === 'lost' && !this.sandbox) this.wipe(); // a new run starts from an empty board
        this.rest = 0;
        return sim.start(what);
      }
      if (what === 'clock') return sim.freeze();
      if (what === 'fast') { this.fast = !!c; return true; }
      if (what === 'auto') { this.auto = !!c; this.rest = 0; return true; }
      const tile = this.validTile([c, r]), unit = this.unitAt(tile);
      if (what === 'place') {
        if (!tile || unit || !whole(value, 0, 3) || !isKind(type) || !TD.fits(type, tile) || this.snag(player.slot, type)) return false;
        if (!this.sandbox) sim.dp -= TD.UNITS[type].cost;
        this.units.set(tile, {
          tile, type, dir: value, slot: player.slot, level: 0, aim: 0, charge: 0, shots: 0, paid: 0, hp: TD.statsOf(type, 0, tile).hp, pops: 0,
        });
        return true;
      }
      if (!unit) return false;
      if (what === 'take') {
        this.units.delete(tile);
        sim.purse += this.goldBack(unit);
        sim.dp = Math.max(sim.dp, Math.min(TD.Sim.DP_MOST, sim.dp + this.dpBack(unit)));
        this.sendHome(unit, player.slot);
      } else if (what === 'turn' && whole(value, 0, 3)) unit.dir = value;
      else if (what === 'aim' && whole(value, 0, TD.PRIORITY.length - 1)) unit.aim = value;
      else if (what === 'up' && whole(value, 1, 7)) {
        const path = value >> 2, tier = value & 3;
        if (!tier || TD.nextTier(unit.level, path) !== tier) return false;
        const { cost } = TD.UNITS[unit.type].paths[path].up[tier - 1];
        if (!this.affords(cost)) return false;
        if (!this.sandbox) { sim.purse -= cost; unit.paid += cost; }
        const before = TD.statsOf(unit.type, unit.level, tile).hp;
        unit.level = TD.raise(unit.level, path);
        unit.hp += TD.statsOf(unit.type, unit.level, tile).hp - before;
        unit.shots = 0;
      } else if (what === 'drive') return sim.drive(unit);
      else return false;
      return true;
    }

    // That kind needs a while before it can be placed again.
    sendHome(unit, slot) { if (!this.sandbox) this.cool.set(slot * KINDS + unit.type, TD.UNITS[unit.type].redeploy); }

    // Time passing, on the battle's own clock. coasting: someone else decides, so only guess ahead.
    advance(seconds, coasting) {
      const sim = this.sim;
      for (const [key, left] of this.cool) {
        if (left > seconds) this.cool.set(key, left - seconds); else this.cool.delete(key);
      }
      sim.drip(seconds, 1 + DP_EACH * Math.max(0, this.players.size - 1));
      this.rest = this.counting ? this.rest + seconds : 0;
      if (coasting) { sim.coast(seconds); return; }
      if (this.counting && this.rest >= REST) { this.rest = 0; sim.start('go'); }
      sim.advance(seconds, this.units);
      // Beaten off the board: the upgrades pay back as usual, the DP is gone.
      for (const unit of sim.fallen.splice(0)) {
        sim.purse += this.goldBack(unit);
        this.sendHome(unit, unit.slot);
      }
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
        u: [...this.units.values()].map((u) => [u.tile.c, u.tile.r, u.dir, u.slot, u.type, u.level, u.aim, Math.floor(u.charge * 100), u.shots, u.paid,
          Math.ceil(u.hp), u.pops]),
        c: [...this.cool].map(([key, left]) => [key, Math.ceil(left)]),
        o: [this.sandbox ? 1 : 0, this.fast ? 1 : 0, this.auto ? 1 : 0],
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
      if (Array.isArray(snap.o)) { this.sandbox = !!snap.o[0]; this.fast = !!snap.o[1]; this.auto = !!snap.o[2]; }
      const { purse, dp } = this.sim; // as they were before the snapshot
      this.sim.restore(snap.b);
      if (keepUnits) { // what was just spent is not back yet
        this.sim.purse = Math.min(purse, this.sim.purse);
        this.sim.dp = Math.min(dp, this.sim.dp);
      } else {
        if (Array.isArray(snap.u)) {
          const units = new Map();
          for (const row of snap.u.slice(0, this.board.tiles.length)) {
            if (!Array.isArray(row)) continue;
            const [c, r, dir, slot, type, level, aim, charge, shots, paid, hp, pops] = row, tile = this.validTile([c, r]);
            if (!tile || !whole(dir, 0, 3) || !isKind(type) || !TD.fits(type, tile)) continue;
            const grown = TD.legalLevel(level) ? level : 0, most = TD.statsOf(type, grown, tile).hp;
            units.set(tile, {
              tile, type, dir, slot: whole(slot, 0, MAX_PLAYERS - 1) ? slot : 0,
              level: grown, aim: whole(aim, 0, TD.PRIORITY.length - 1) ? aim : 0,
              charge: whole(charge, 0, 100) ? charge / 100 : 0, shots: whole(shots, 0, 9) ? shots : 0, paid: whole(paid, 0, 9999) ? paid : 0,
              hp: whole(hp, 0, 9999) ? Math.min(most, hp) : most, pops: whole(pops, 0, 1e7) ? pops : 0,
            });
          }
          this.units = units;
        }
        if (Array.isArray(snap.c)) {
          this.cool = new Map(snap.c.slice(0, 128).filter((row) => Array.isArray(row) && whole(row[0], 0, MAX_PLAYERS * KINDS - 1) && whole(row[1], 0, 60)));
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
  Session.cleanName = cleanName;
  TD.Session = Session;
})(window);
