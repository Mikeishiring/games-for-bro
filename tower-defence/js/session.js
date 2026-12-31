// Who is on the board, which tile each person is looking at, and recent pings.
// One copy decides everything (yours when alone, the host's when online);
// everyone else restores from its snapshots.
(function (root) {
  const TD = root.TD = root.TD || {};
  const MAX_PLAYERS = 16;
  const PING_LIFE = 1.5; // seconds

  const cleanName = (name) =>
    String(name == null ? '' : name).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 14) || 'Player';

  class Session {
    constructor(board) {
      this.board = board;
      this.players = new Map();
      this.pings = [];
      this.pingSeq = 0;
      this.units = new Map(); // tile -> { tile, dir, slot }; slot is the placer's colour
      this.sim = new TD.Sim(board); // the battle
    }

    // Forgets the people, not the units: those stay on the board between rooms.
    clear() { this.players.clear(); this.pings = []; this.pingSeq = 0; }

    unitAt(tile) { return (tile && this.units.get(tile)) || null; }

    // row is [what, column, row, facing], what being place, turn or take.
    // Or just ['go'] for the next wave, ['show'] for the parade.
    // Returns true when it changed something.
    order(id, row) {
      const player = this.players.get(id);
      if (!player || !Array.isArray(row)) return false;
      const [what, c, r, dir] = row;
      if (what === 'go' || what === 'show') return this.sim.start(what);
      const tile = this.validTile([c, r]);
      if (!TD.unitFor(tile)) return false;
      const unit = this.units.get(tile), facing = Number.isInteger(dir) && dir >= 0 && dir < 4;
      if (what === 'take' && unit) this.units.delete(tile);
      else if (what === 'turn' && unit && facing) unit.dir = dir;
      else if (what === 'place' && !unit && facing) this.units.set(tile, { tile, dir, slot: player.slot });
      else return false;
      return true;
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
        u: [...this.units.values()].map((u) => [u.tile.c, u.tile.r, u.dir, u.slot]),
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
      if (Array.isArray(snap.u) && !keepUnits) {
        const units = new Map();
        for (const row of snap.u.slice(0, this.board.tiles.length)) {
          if (!Array.isArray(row)) continue;
          const [c, r, dir, slot] = row, tile = this.validTile([c, r]);
          if (!TD.unitFor(tile) || !Number.isInteger(dir) || dir < 0 || dir > 3) continue;
          units.set(tile, { tile, dir, slot: Number.isInteger(slot) ? Math.max(0, Math.min(MAX_PLAYERS - 1, slot)) : 0 });
        }
        this.units = units;
      }
      this.sim.restore(snap.b);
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
