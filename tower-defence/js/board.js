// Pure board state: what each tile is, how high it sits, where the lanes lead.
// Nothing in here knows about drawing, input or the network.
(function (root) {
  const TD = root.TD = root.TD || {};

  // H high ground, G low ground, . lane, S enemy gate, B goal, X machinery
  const MAP = [
    'XHHGGHHHGGHX',
    'S...HGG....H',
    'HHG.HXH.HH.G',
    'GGX.....HG.G',
    'HGHGHGGHHG.B',
    'S....HGHH..G',
    'XHGH......GX',
    'HHHGGGGGGHHH',
  ];
  // Which district each tile belongs to: K kilns, O orchard, M market, S stargazers.
  const DISTRICTS = [
    'KKKOOOOOSSSS',
    'KKKOOOOOSSSS',
    'KKKOOOOOSSSS',
    'KKKOOOOOSSSS',
    'KKKMMMMSSSSS',
    'KKKMMMMMSSSS',
    'KKKMMMMMMMMM',
    'KKKMMMMMMMMM',
  ];
  const ZONE = { K: 1, O: 2, M: 3, S: 4 };
  // What stands on each blocked tile, by column and row.
  const LANDMARKS = { '0,0': 'kiln', '2,3': 'ear', '5,2': 'tree', '11,0': 'clock', '0,6': 'lamp', '11,6': 'boat' };
  const KIND = { H: 'high', G: 'ground', '.': 'lane', S: 'gate', B: 'goal', X: 'blocked' };
  const HEIGHT = { high: 0.46, blocked: 0.46, ground: 0.2, lane: 0, gate: 0, goal: 0 };
  const SIDES = [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]; // dc, dr, bit
  const FLOOR = -1;

  // The four ways a unit can face, as [columns, rows]. Turning steps through them clockwise.
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  // Which unit fits which tile. deep and wide: tiles covered ahead and to each side.
  // climb: highest tile it can reach. reach and slope: the cone drawn on the ground.
  const UNITS = {
    high: { name: 'Lookout', deep: 3, wide: 1, climb: 9, reach: 3.45 },
    ground: { name: 'Bulwark', deep: 1, wide: 1, climb: 0.3, reach: 1.45 },
  };
  const unitFor = (tile) => (tile && UNITS[tile.kind]) || null;

  const walkable = (tile) => !!tile && (tile.kind === 'lane' || tile.kind === 'gate' || tile.kind === 'goal');
  const hash = (c, r) => {
    const v = Math.sin(c * 12.9898 + r * 78.233 + 4.1) * 43758.5453;
    return v - Math.floor(v);
  };

  class Board {
    constructor(map) {
      this.rows = map.length;
      this.cols = map[0].length;
      this.floor = FLOOR;
      this.tiles = [];
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const kind = KIND[map[r][c]];
          this.tiles.push({
            c, r, kind, height: HEIGHT[kind], seed: hash(c, r),
            zone: ZONE[DISTRICTS[r][c]], landmark: LANDMARKS[c + ',' + r] || null,
            edges: 0, toGoal: -1, dirX: 1, dirZ: 0,
          });
        }
      }
      this.solveLanes();
    }

    at(c, r) {
      if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return null;
      return this.tiles[r * this.cols + c];
    }

    ofKind(kind) { return this.tiles.filter((tile) => tile.kind === kind); }

    // Spread out from the goal so every lane tile knows its distance and next step.
    solveLanes() {
      const queue = this.ofKind('goal');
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
    reach(tile, dir) {
      const unit = unitFor(tile);
      if (!unit) return [];
      const [dx, dz] = DIRS[dir], out = [tile];
      for (let f = 1; f <= unit.deep; f++) {
        for (let s = -unit.wide; s <= unit.wide; s++) {
          const next = this.at(tile.c + dx * f - dz * s, tile.r + dz * f + dx * s);
          if (next && next.kind !== 'blocked' && next.height <= unit.climb) out.push(next);
        }
      }
      return out;
    }

    // The way to face that covers the most lane.
    bestFacing(tile) {
      let best = 0, most = -1;
      for (let dir = 0; dir < 4; dir++) {
        const lanes = this.reach(tile, dir).filter((t) => t.kind === 'lane').length;
        if (lanes > most) { most = lanes; best = dir; }
      }
      return best;
    }

    // One route per gate, gate first. A later route stops where it joins an earlier one.
    // far and near are the distances to the goal at its two ends.
    paths() {
      const used = new Set();
      return this.ofKind('gate').filter((gate) => gate.toGoal > 0).map((gate) => {
        const tiles = [gate];
        let tile = gate;
        while (tile.toGoal > 0 && !used.has(tile)) {
          used.add(tile);
          tile = this.at(tile.c + tile.dirX, tile.r + tile.dirZ);
          tiles.push(tile);
        }
        return { tiles, far: gate.toGoal, near: tile.toGoal };
      });
    }

    // First tile block hit by a ray, or null. Tile (c, r) fills x c..c+1, z r..r+1.
    raycast(o, d) {
      let best = null, bestT = Infinity;
      for (const tile of this.tiles) {
        const lo = [tile.c, this.floor, tile.r];
        const hi = [tile.c + 1, tile.height + (tile.landmark ? 0.5 : 0), tile.r + 1]; // a landmark can be hit too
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
      }
      return best;
    }
  }

  TD.DIRS = DIRS;
  TD.unitFor = unitFor;
  TD.createBoard = () => new Board(MAP);
})(window);
