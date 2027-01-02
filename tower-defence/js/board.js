// Pure board state: what each tile is, how high it sits, where the lanes lead.
// Nothing in here knows about drawing, input or the network.
(function (root) {
  const TD = root.TD = root.TD || {};

  // The maps themselves, and what their letters mean, are in maps.js.
  const ZONE = { K: 1, O: 2, M: 3, S: 4 };
  const ARROW = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1] };
  const KIND = { H: 'high', C: 'high', G: 'ground', '.': 'lane', '>': 'lane', '<': 'lane', '^': 'lane', v: 'lane', S: 'gate', B: 'goal', X: 'blocked', T: 'blocked', P: 'pit', R: 'high' };
  const HEIGHT = { H: 0.46, X: 0.46, C: 0.62, T: 0.62, G: 0.2, P: -0.6, R: 0.52 }; // everything else lies at 0
  const FORK_BIT = 2; // in a route the sluices come first, two bits, then the forks, two more
  const SIDES = [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]; // dc, dr, bit
  const FLOOR = -1;

  // The four ways a unit can face, as [columns, rows]. Turning steps through them clockwise.
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  // How far above a tile things must float to clear what stands on it.
  const LIFT = { goal: 1.2, gate: 1.45, kiln: 1.2, lamp: 1.3, ear: 1.05, tree: 1.35, clock: 1.0, boat: 1.05, lighthouse: 1.6, bell: 1.25 };
  const clearOf = (tile) => LIFT[tile.landmark || tile.kind] || 0.55;

  const walkable = (tile) => !!tile && (tile.kind === 'lane' || tile.kind === 'gate' || tile.kind === 'goal');
  const hash = (c, r) => {
    const v = Math.sin(c * 12.9898 + r * 78.233 + 4.1) * 43758.5453;
    return v - Math.floor(v);
  };

  class Board {
    // map: an entry of TD.MAPS.
    constructor(map) {
      this.map = map;
      this.id = map.id;
      this.rows = map.rows.length;
      this.cols = map.rows[0].length;
      this.floor = FLOOR;
      this.version = 0; // goes up when a sluice sends the lanes another way
      this.tiles = [];
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const letter = map.rows[r][c], kind = KIND[letter], way = ARROW[letter] || null;
          this.tiles.push({
            c, r, kind, height: HEIGHT[letter] || 0, seed: hash(c, r),
            zone: ZONE[map.districts[r][c]], landmark: map.landmarks[c + ',' + r] || null,
            edges: 0, toGoal: -1, dirX: way ? way[0] : 1, dirZ: way ? way[1] : 0,
            sluice: -1, work: -1, story: !!map.story,
            fork: -1, road: '', spins: letter === 'R' ? 0 : -1, // road: 'wind' or 'mist', on the long way out of a fork
          });
        }
      }
      // The four tiles of each turntable, clockwise, and the corner they turn round.
      this.tables = [];
      for (const tile of this.tiles) {
        const four = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([c, r]) => this.at(tile.c + c, tile.r + r));
        if (!four.every((t) => t && t.spins >= 0) || this.tables.some((t) => t.tiles.includes(tile))) continue;
        for (const t of four) t.spins = this.tables.length;
        this.tables.push({ tiles: four, mid: [tile.c + 1, tile.r + 1] });
      }
      this.arrows = map.rows.some((row) => /[<>^v]/.test(row));
      // state: which of its two ways is open right now.
      this.sluices = (map.sluices || []).map((s, k) => {
        const tile = this.at(s.at[0], s.at[1]);
        tile.sluice = k;
        return { k, name: s.name, tile, ways: s.ways, state: 0 };
      });
      this.works = (map.works || []).map((w, k) => {
        const tile = this.at(w.at[0], w.at[1]);
        tile.work = k;
        return { k, name: w.name, what: w.what, cost: w.cost, tile };
      });
      // Where the enemies choose for themselves. The lanes drawn in the map lead down the town road.
      this.forks = (map.forks || []).map((f, k) => {
        const tile = this.at(f.at[0], f.at[1]);
        tile.fork = k;
        return { k, name: f.name, tile, ways: f.ways, road: f.road, tiles: [] };
      });
      this.solveLanes();
      for (const fork of this.forks) {
        const town = new Set(this.walk(fork.tile, 0));
        fork.tiles = this.walk(fork.tile, 1 << (FORK_BIT + fork.k)).filter((tile) => !town.has(tile));
        for (const tile of fork.tiles) tile.road = fork.road;
      }
    }

    // bits: one for each sluice. Returns whether anything changed.
    setSluices(bits) {
      let changed = false;
      for (const s of this.sluices) {
        const state = (bits >> s.k) & 1;
        if (state !== s.state) { s.state = state; changed = true; }
      }
      if (!changed) return false;
      this.solveLanes();
      this.version++;
      return true;
    }

    // Every tile an enemy walks from this gate to the star, both included. bits: how the sluices are set, and
    // from FORK_BIT up which way it takes at each fork.
    trail(gate, bits) { return this.walk(gate, bits); }
    walk(from, bits) {
      const out = [from];
      for (let tile = from; tile.kind !== 'goal' && out.length < 200;) {
        const way = tile.sluice >= 0 ? this.sluices[tile.sluice].ways[(bits >> tile.sluice) & 1]
          : tile.fork >= 0 ? this.forks[tile.fork].ways[(bits >> (FORK_BIT + tile.fork)) & 1] : [tile.dirX, tile.dirZ];
        tile = this.at(tile.c + way[0], tile.r + way[1]);
        if (!tile) break;
        out.push(tile);
      }
      return out;
    }

    // The way Kites fly from the i-th gate, as [x, z]: as the map says, or a lazy S over the roofs.
    airOf(i) {
      if (this.map.air) return this.map.air[i];
      const gate = this.ofKind('gate')[i], goal = this.ofKind('goal')[0], from = [gate.c + 0.35, gate.r + 0.5], to = [goal.c + 0.5, goal.r + 0.5], out = [from];
      for (let k = 1; k < 7; k++) {
        const t = k / 7, z = from[1] + (to[1] - from[1]) * t + Math.sin(t * Math.PI * 2 + i * 2.1) * 1.2 * (1 - t * 0.6);
        out.push([from[0] + (to[0] - from[0]) * t, Math.max(0.8, Math.min(this.rows - 0.8, z))]);
      }
      out.push(to);
      return out;
    }

    at(c, r) {
      if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return null;
      return this.tiles[r * this.cols + c];
    }

    ofKind(kind) { return this.tiles.filter((tile) => tile.kind === kind); }

    // Spread out from the goal so every lane tile knows its distance and next step.
    // On a map drawn with arrows the lanes already know; then it only follows them to count.
    solveLanes() {
      for (const tile of this.tiles) { tile.toGoal = -1; tile.edges = 0; }
      const queue = this.arrows ? [] : this.ofKind('goal');
      if (this.arrows) {
        for (const s of this.sluices) [s.tile.dirX, s.tile.dirZ] = s.ways[s.state];
        for (const tile of this.tiles) {
          if (!walkable(tile)) continue;
          let steps = 0, at = tile;
          while (at && at.kind !== 'goal' && steps < 200) { at = this.at(at.c + at.dirX, at.r + at.dirZ); steps++; }
          if (at && at.kind === 'goal') tile.toGoal = steps;
        }
      }
      queue.forEach((tile) => { tile.toGoal = 0; });
      for (let i = 0; i < queue.length; i++) {
        const tile = queue[i];
        for (const [dc, dr] of SIDES) {
          const next = this.at(tile.c + dc, tile.r + dr);
          if (!walkable(next) || next.toGoal >= 0) continue;
          next.toGoal = tile.toGoal + 1;
          next.dirX = -dc;
          next.dirZ = -dr;
          queue.push(next);
        }
      }
      for (const tile of this.tiles) {
        for (const [dc, dr, bit] of SIDES) {
          if (!walkable(this.at(tile.c + dc, tile.r + dr))) tile.edges |= bit;
        }
      }
    }

    // Tiles covered by a unit standing on `tile` and facing DIRS[dir], its own tile first.
    // stats: its numbers, from units.js.
    reach(tile, dir, stats) {
      const [dx, dz] = DIRS[dir], out = [tile];
      for (let f = stats.near; f <= stats.deep; f++) {
        for (let s = -stats.wide; s <= stats.wide; s++) {
          const next = this.at(tile.c + dx * f - dz * s, tile.r + dz * f + dx * s);
          if (next && next !== tile && next.kind !== 'blocked' && next.kind !== 'pit' && next.height <= stats.climb) out.push(next);
        }
      }
      return out;
    }

    // The tile right in front.
    ahead(tile, dir) { return this.at(tile.c + DIRS[dir][0], tile.r + DIRS[dir][1]); }

    // The way to face that covers the most lane. A unit standing on a lane looks where they come from.
    bestFacing(tile, stats) {
      let best = 0, most = -1;
      for (let dir = 0; dir < 4; dir++) {
        let lanes = this.reach(tile, dir, stats).filter((t) => t.kind === 'lane').length;
        const front = this.ahead(tile, dir);
        if (stats.block && walkable(front) && front.c + front.dirX === tile.c && front.r + front.dirZ === tile.r) lanes += 10;
        if (lanes > most) { most = lanes; best = dir; }
      }
      return best;
    }

    // One route per gate, gate first. A later route stops where it joins an earlier one.
    // far and near are the distances to the goal at its two ends.
    paths() {
      const used = new Set(), follow = (tiles, tile, far) => {
        while (tile.toGoal > 0 && !used.has(tile)) {
          used.add(tile);
          tile = this.at(tile.c + tile.dirX, tile.r + tile.dirZ);
          tiles.push(tile);
        }
        return { tiles, far, near: tile.toGoal };
      };
      const out = this.ofKind('gate').filter((gate) => gate.toGoal > 0).map((gate) => follow([gate], gate, gate.toGoal));
      // And the long way out of every fork, until it is back on one of those.
      for (const { tile, ways } of this.forks) {
        const next = this.at(tile.c + ways[1][0], tile.r + ways[1][1]);
        out.push(follow([tile, next], next, next.toGoal + 1));
      }
      return out;
    }

    // Where whoever stands on a turntable tile is after a quarter turn; any other tile stays itself.
    turned(tile) {
      if (!tile || tile.spins < 0) return tile;
      const { tiles } = this.tables[tile.spins];
      return tiles[(tiles.indexOf(tile) + 1) % 4];
    }

    // First tile hit by a ray, or null. Tile (c, r) fills x c..c+1, z r..r+1.
    // What stands on a tile counts as part of it: landmarks, gates and the core by themselves,
    // anything else through `raised`, a Map of tile -> how far up it reaches.
    // out: also says how far along the ray it is, as out.t and out.tile.
    raycast(o, d, raised, out) {
      let best = null, bestT = Infinity;
      const box = (tile, inset, top) => {
        const lo = [tile.c + inset, this.floor, tile.r + inset];
        const hi = [tile.c + 1 - inset, top, tile.r + 1 - inset];
        let near = 0, far = Infinity;
        for (let a = 0; a < 3; a++) {
          if (Math.abs(d[a]) < 1e-7) {
            if (o[a] < lo[a] || o[a] > hi[a]) { near = 1; far = 0; break; }
            continue;
          }
          const t1 = (lo[a] - o[a]) / d[a], t2 = (hi[a] - o[a]) / d[a];
          near = Math.max(near, Math.min(t1, t2));
          far = Math.min(far, Math.max(t1, t2));
        }
        if (near <= far && near < bestT) { bestT = near; best = tile; }
      };
      for (const tile of this.tiles) {
        // A pit is its whole opening, or a ray into it would find the wall of the tile behind it first.
        box(tile, 0, tile.kind === 'pit' ? 0 : tile.height);
        const own = tile.landmark || tile.kind === 'gate' || tile.kind === 'goal' ? clearOf(tile) - 0.15 : 0;
        const up = Math.max(own, (raised && raised.get(tile)) || 0);
        // Slimmer than the tile, so the tiles behind it can still be reached past its sides.
        if (up) box(tile, tile.kind === 'goal' ? 0.28 : 0.16, tile.height + up);
      }
      if (out) { out.t = bestT; out.tile = best; }
      return best;
    }
  }

  TD.DIRS = DIRS;
  TD.FORK_BIT = FORK_BIT;
  TD.clearOf = clearOf;
  TD.createBoard = (i) => new Board(TD.MAPS[i] || TD.MAPS[0]);
  TD.zoneAt = (map, c, r) => ZONE[map.districts[r][c]];
})(window);
