// The edge of the town: real houses on the two sides you look at, the quay they stand on, the kerb of pale
// stone that draws the outline of the map, and the rooftops behind it. None of it is played on and nothing in
// here moves (the people on the quay are in the renderer, with the other townspeople). It follows from the
// board by itself, so a new map gets its houses for free.
//
// Everything is built in the frame of one house front: a = to the right as you look at it, y = up, o = out
// of the wall towards you, with 0 at the face of the tiles. Nothing stands further in over a roof than a
// twentieth of a tile, or rises above the edge in front of one: that is where the units are.
(function (root) {
  const TD = root.TD = root.TD || {};
  const LAYER = TD.LAYER, TINT = TD.TINT;
  const QUAY = -0.93, WIDE = 0.5;   // how high the pavement lies, and how far it reaches out
  const WALL = 8, PANE = 9; // kinds the scene shader knows
  // What a wall is built of, as numbered in the scene shader.
  const BRICK = 1, ASHLAR = 2, PLANKS = 3, SLATES = 4, PAVING = 5, CHEQUER = 6;
  const AMBER = [1, 0.55, 0.2], EMBER = [1, 0.4, 0.12], CREAM = [1, 0.72, 0.4], NIGHT = [0.42, 0.45, 1], BLUE = [0.12, 0.5, 1], PEAR = [0.95, 0.85, 0.36];

  const wall = (made, tint, seed = 0.3, more) => Object.assign({ kind: WALL, layer: LAYER.concrete, edges: made, tint, seed, bevel: 0 }, more);
  const plain = (tint, seed = 0.3, more) => Object.assign({ layer: LAYER.concrete, tint, seed, bevel: 0.003 }, more);
  const STONE = plain(TINT.stone), INK = plain(TINT.ink), ROOF = wall(SLATES, TINT.slate), WOOD = plain(TINT.timber);
  const BRASS = { layer: LAYER.metal, tint: TINT.brass, seed: 0.4, bevel: 0.003 };
  const COPPER = { layer: LAYER.metal, tint: TINT.copper, seed: 0.7, bevel: 0.003 };
  const IRON = { layer: LAYER.metal, tint: TINT.ink, seed: 0.5, bevel: 0.003 };
  // The line that runs round the map: pale stone with a little light of its own, so it never sinks into the dark.
  const KERB = plain(TINT.stone, 0.2, { glow: [0.50, 0.58, 0.70], power: 0.28, bevel: 0.006 });
  const RIDGE = plain(TINT.stone, 0.2, { glow: [0.40, 0.50, 0.68], power: 0.14 }); // the same line, along the roofs behind

  const chance = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

  // One stretch of the edge. side 0 looks along +z (down and left on screen), 1 along +x (down and right).
  function front(solid, x, z, side, seed) {
    const turn = side ? Math.PI / 2 : 0, ax = side ? 0 : 1, az = side ? -1 : 0, ox = side ? 1 : 0, oz = side ? 0 : 1;
    const put = (list, a, y, o, ha, hy, ho, look, more) =>
      solid[list].add(x + ax * a + ox * o, y, z + az * a + oz * o, ha, hy, ho, look, turn + (more || 0));
    let n = 0;
    return {
      put, spot: (a, o) => [x + ax * a + ox * o, z + az * a + oz * o], seed,
      box: (a, y, o, ha, hy, ho, look) => put('box', a, y, o, ha, hy, ho, look),
      // from one height up to another, standing out from `from` to `to`
      slab: (a, low, top, ha, from, to, look) => put('box', a, (low + top) / 2, (from + to) / 2, ha, (top - low) / 2, (to - from) / 2, look),
      dice: () => chance(seed * 31.7 + ++n * 3.13),
    };
  }

  const FACE = 0.035; // how far the walls stand out from the tiles

  // A window: glass with a room behind it (see the shader). w, h: whole width and height of the glass.
  // shape: 0 square, 1 with an arch, 2 round, 3 the gate under the star. across, down: how many panes.
  // trim: paint for a flat surround that follows its shape; square ones get a proper one from surround().
  function pane(f, a, y, w, h, light, { shape = 0, across = 2, down = 2, lit = 0.68, out = FACE, trim = 0 } = {}) {
    const lot = f.dice(), on = f.dice() < lit ? 0.75 + lot * 0.35 : 0, t = trim ? 0.017 : 0, arch = shape === 1 || shape === 3;
    f.put(shape === 2 ? 'disc' : arch ? 'arch' : 'box', a, y + h / 2, out + (trim ? 0.008 : 0.004), w / 2 + t, h / 2 + t, 0.005, {
      kind: PANE, layer: shape, edges: across + down * 8, seed: lot, tint: trim, bevel: arch ? w / 2 + t : 0, glow: light, power: on });
  }
  const ledge = (f, a, y, w, look, out = FACE) => f.slab(a, y - 0.024, y, w / 2 + 0.035, out, out + 0.036, look);
  function surround(f, a, y, w, h, look, { sill = STONE, head = look, out = FACE } = {}) {
    const t = 0.014, top = y + h;
    for (const s of [-1, 1]) f.slab(a + s * (w / 2 + t), y, top, t, out, out + 0.018, look);
    ledge(f, a, y, w, sill, out);
    f.slab(a, top, top + 0.03, w / 2 + 0.034, out, out + 0.026, head);
    f.slab(a, top + 0.03, top + 0.04, w / 2 + 0.042, out, out + 0.036, sill);
  }
  const lantern = (f, a, y, o, light, size = 1) => {
    f.slab(a, y + 0.034 * size, y + 0.042 * size, 0.004, FACE, o + 0.006, IRON);
    f.box(a, y, o, 0.014 * size, 0.022 * size, 0.014 * size, { glow: light, power: 1.7, bevel: 0.004 });
    f.put('knob', a, y + 0.03 * size, o, 0.024 * size, 0.018 * size, 0.024 * size, IRON, Math.PI / 4);
    f.box(a, y - 0.026 * size, o, 0.017 * size, 0.004, 0.017 * size, IRON);
  };
  const steps = (f, a, w, many, look) => { for (let i = 0; i < many; i++) f.slab(a, QUAY, QUAY + 0.022 * (many - i), w + i * 0.012, FACE, FACE + 0.045 * (i + 1), look); };
  // A bush, a flower box or ivy: leaves with the odd flower.
  const leaves = (f, a, y, o, w, tall, many, flower) => {
    for (let i = 0; i < many; i++) {
      const at = a + (many > 1 ? (i / (many - 1) - 0.5) * 2 * w : 0), r = tall * (0.75 + f.dice() * 0.5);
      f.put('knob', at, y + r * 0.5, o, r * 0.8, r, r * 0.7, { layer: LAYER.moss, tint: TINT.leaf, seed: f.dice() }, f.dice() * 3);
      if (flower && i % 2 === 0) f.put('knob', at + 0.012, y + r * 1.25, o + 0.012, 0.011, 0.012, 0.011, plain(flower, 0.2), f.dice() * 3);
    }
  };
  const ivy = (f, a, low, top, w, out = FACE) => {
    for (let y = low; y < top; y += 0.045) {
      const near = w * (1 - (y - low) / (top - low) * 0.7);
      for (let k = 0; k < 2; k++) f.put('knob', a + (f.dice() - 0.5) * 2 * near, y, out + 0.006, 0.028, 0.032, 0.016, { layer: LAYER.moss, tint: TINT.leaf, seed: f.dice() }, f.dice() * 3);
    }
  };
  const door = (f, a, w, h, tint, light) => {
    surround(f, a, QUAY + 0.03, w, h, STONE);
    f.slab(a, QUAY + 0.03, QUAY + 0.03 + h * 0.76, w / 2, FACE, FACE + 0.008, wall(PLANKS, tint, 0.5));
    pane(f, a, QUAY + 0.03 + h * 0.79, w, h * 0.21, light, { across: 3, down: 1, lit: 1 });
    f.slab(a, QUAY + 0.03 + h * 0.76, QUAY + 0.03 + h * 0.79, w / 2, FACE, FACE + 0.014, STONE);
    f.put('knob', a + w * 0.32, QUAY + 0.03 + h * 0.36, FACE + 0.016, 0.009, 0.009, 0.009, BRASS);
  };
  // Where the floors of a house lie between the pavement and its cornice: [bottom, height] each.
  const floorsOf = (top) => {
    const first = QUAY + 0.47, room = top - 0.1 - first, many = room > 0.62 ? 2 : 1;
    return [...Array(many)].map((_, i) => [first + i * room / many, room / many]);
  };
  // The places for windows along a house: as many as fit `gap` apart.
  const rowOf = (half, gap, edge = 0.1) => { const many = Math.max(1, Math.round((half * 2 - edge * 2) / gap)), by = (half * 2 - edge * 2) / many; return [...Array(many)].map((_, i) => -half + edge + by * (i + 0.5)); };

  // ---- the four districts ------------------------------------------------
  let paint = 0; // the colours of the last house in the Market
  const HOUSES = {
    // The Kilns: brick warehouses. Arched windows, a coach door, a hoist with its load halfway up, copper pipes.
    1(f, half, top) {
      const brick = f.dice() > 0.5 ? TINT.brick : TINT.oxblood, wide = half > 0.7, floors = floorsOf(top), mid = wide ? 0 : f.dice() > 0.5 ? 0.2 : -0.2;
      const row = rowOf(half, 0.31), load = row.reduce((best, a) => (Math.abs(a - mid - 0.01) < Math.abs(best - mid - 0.01) ? a : best)); // load: the column the goods go up
      f.slab(0, QUAY, top - 0.02, half - 0.004, -0.03, FACE, wall(BRICK, brick, f.seed));
      f.slab(0, QUAY, QUAY + 0.07, half, FACE, FACE + 0.022, wall(ASHLAR, TINT.stone, 0.4));
      for (const a of wide ? [-half + 0.045, (row[1] + row[2]) / 2, (row[3] + row[4]) / 2, half - 0.045] : [-half + 0.045, half - 0.045]) {
        f.slab(a, QUAY + 0.07, top - 0.1, 0.032, FACE, FACE + 0.02, wall(BRICK, brick, f.seed + 0.1));
        f.slab(a, top - 0.13, top - 0.1, 0.042, FACE, FACE + 0.03, STONE);
      }
      // Ground floor: the coach door, and a row of small windows high up beside it.
      const w = wide ? 0.44 : 0.3, h = 0.34;
      f.slab(mid, QUAY + 0.01, QUAY + 0.01 + h, w / 2, FACE, FACE + 0.008, wall(PLANKS, TINT.timber, 0.5));
      for (const s of [-1, 1]) {
        f.slab(mid + s * (w / 2 + 0.022), QUAY, QUAY + h + 0.02, 0.022, FACE, FACE + 0.03, wall(ASHLAR, TINT.stone, 0.2));
        for (const y of [0.09, 0.26]) f.slab(mid + s * w * 0.27, QUAY + y, QUAY + y + 0.014, w * 0.2, FACE, FACE + 0.014, IRON);
        f.put('knob', mid + s * 0.025, QUAY + 0.17, FACE + 0.014, 0.01, 0.016, 0.01, BRASS);
      }
      f.slab(mid, QUAY + h + 0.01, QUAY + h + 0.06, w / 2 + 0.06, FACE, FACE + 0.035, IRON);
      f.slab(mid, QUAY + 0.01, QUAY + h, 0.003, FACE, FACE + 0.011, INK);
      for (const a of row) if (Math.abs(a - mid) > w / 2 + 0.11) { pane(f, a, QUAY + 0.17, 0.15, 0.17, EMBER, { across: 2, down: 2 }); surround(f, a, QUAY + 0.17, 0.15, 0.17, IRON); }
      lantern(f, mid + (wide ? w / 2 + 0.07 : -Math.sign(mid) * (w / 2 + 0.06)), QUAY + 0.33, FACE + 0.05, EMBER);
      for (const [y, tall] of floors) {
        f.slab(0, y - 0.016, y + 0.008, half, FACE, FACE + 0.016, STONE);
        for (const a of row) {
          const hatch = a === load, high = Math.min(0.31, tall - 0.11);
          if (hatch) { // where the goods go in
            f.slab(a, y + 0.02, y + 0.03 + high, 0.085, FACE, FACE + 0.007, wall(PLANKS, TINT.verdigris, 0.3));
            for (const s of [-1, 1]) f.slab(a + s * 0.095, y + 0.02, y + 0.05 + high, 0.012, FACE, FACE + 0.02, WOOD);
            f.slab(a, y + 0.03 + high, y + 0.055 + high, 0.11, FACE, FACE + 0.022, WOOD);
            f.slab(a, y + 0.006, y + 0.02, 0.11, FACE, FACE + 0.05, WOOD);
          } else {
            pane(f, a, y + 0.06, 0.16, high, EMBER, { shape: 1, across: 3, down: 4, trim: TINT.stone });
            ledge(f, a, y + 0.06, 0.16, IRON);
          }
        }
      }
      // The hoist under the cornice, with a crate on its rope.
      const low = QUAY + 0.62 + f.dice() * 0.24;
      f.slab(load, top - 0.13, top - 0.1, 0.014, FACE, FACE + 0.15, WOOD);
      f.slab(load, low, top - 0.13, 0.0025, FACE + 0.118, FACE + 0.123, IRON);
      f.slab(load, low - 0.085, low, 0.05, FACE + 0.075, FACE + 0.165, wall(PLANKS, TINT.timber, 0.8));
      f.slab(load, low - 0.05, low - 0.036, 0.052, FACE + 0.072, FACE + 0.168, IRON);
      // Copper pipes up one side, with a valve.
      const p = mid > 0 ? -half + 0.12 : half - 0.12;
      for (const [off, r] of [[0, 0.013], [0.036, 0.009]]) f.put('post', p + off, (QUAY + top - 0.14) / 2, FACE + 0.026, r, (top - 0.14 - QUAY) / 2, r, COPPER);
      for (const y of [QUAY + 0.2, QUAY + 0.72]) f.slab(p + 0.018, y, y + 0.014, 0.04, FACE, FACE + 0.046, BRASS);
      f.put('knob', p, QUAY + 0.46, FACE + 0.05, 0.022, 0.022, 0.01, plain(TINT.rose));
      // A toothed cornice.
      for (let at = -half + 0.03; at < half - 0.01; at += 0.06) f.slab(at, top - 0.096, top - 0.07, 0.015, FACE, FACE + 0.03, wall(BRICK, brick, 0.6));
      f.slab(0, top - 0.07, top - 0.035, half, FACE, FACE + 0.04, wall(BRICK, brick, 0.9));
    },

    // The Glass Orchard: bays of green glass between ribs of old copper, and things growing wherever they can.
    2(f, half, top) {
      const rib = plain(TINT.verdigris, 0.5);
      f.slab(0, QUAY, top - 0.02, half - 0.004, -0.03, FACE, wall(ASHLAR, TINT.verdigris, f.seed));
      f.slab(0, QUAY, QUAY + 0.1, half, FACE, FACE + 0.03, wall(ASHLAR, TINT.stone, 0.6));
      const bays = rowOf(half, 0.44, 0.05), mid = bays[Math.floor(f.dice() * bays.length)];
      for (const a of bays) {
        if (a === mid) { door(f, a, 0.18, 0.36, TINT.teal, PEAR); steps(f, a, 0.11, 2, STONE); } else { pane(f, a, QUAY + 0.12, 0.34, 0.28, PEAR, { across: 3, down: 2, lit: 0.9 }); surround(f, a, QUAY + 0.12, 0.34, 0.28, rib); }
      }
      for (const [y, tall] of floorsOf(top)) {
        f.slab(0, y - 0.02, y + 0.01, half, FACE, FACE + 0.055, rib);
        for (const a of bays) {
          const high = Math.min(0.42, tall - 0.1);
          pane(f, a, y + 0.05, 0.33, high, PEAR, { shape: 1, across: 4, down: 3, lit: 0.8, trim: TINT.copper });
          f.slab(a, y + 0.012, y + 0.04, 0.17, FACE + 0.01, FACE + 0.05, plain(TINT.copper));
          leaves(f, a, y + 0.04, FACE + 0.035, 0.14, 0.03, 6, f.dice() > 0.4 ? TINT.rose : TINT.ochre);
        }
      }
      for (const s of [-1, 1]) f.slab(s * (half - 0.03), QUAY, top - 0.04, 0.024, FACE, FACE + 0.03, rib);
      ivy(f, (f.dice() > 0.5 ? 1 : -1) * (half - 0.08), QUAY + 0.06, top - 0.16, 0.09);
      f.slab(0, top - 0.075, top - 0.035, half, FACE, FACE + 0.045, rib);
    },

    // The Salt Market: shop below, shutters and flower boxes above, every house another colour.
    3(f, half, top) {
      const coats = [[TINT.cream, TINT.brick], [TINT.ochre, TINT.lapis], [TINT.rose, TINT.teal], [TINT.cream, TINT.verdigris], [TINT.teal, TINT.ochre]];
      paint = (paint + 1) % coats.length; // never the same as next door
      const [coat, trim] = coats[paint], floors = floorsOf(top), wide = half > 0.7;
      f.slab(0, QUAY, top - 0.02, half - 0.004, -0.03, FACE, wall(0, coat, f.seed));
      for (const s of [-1, 1]) for (let y = QUAY + 0.47, i = 0; y < top - 0.13; y += 0.056, i++) f.slab(s * (half - (i % 2 ? 0.03 : 0.022)), y, y + 0.046, i % 2 ? 0.028 : 0.02, FACE, FACE + 0.01, STONE);
      // The shop: a wide window over chequered tiles, a door beside it, a striped awning and a sign.
      const sideOf = f.dice() > 0.5 ? 1 : -1, shops = wide ? [-0.5, 0.5] : [0];
      f.slab(0, QUAY, QUAY + 0.1, half - 0.004, FACE, FACE + 0.014, wall(CHEQUER, trim, 0.4));
      shops.forEach((at, k) => {
        const s = wide ? (k ? -sideOf : sideOf) : sideOf, shop = at - s * 0.12, in_ = at + s * 0.31, stripe = [trim, TINT.ivory];
        pane(f, shop, QUAY + 0.11, 0.5, 0.215, CREAM, { across: 3, down: 1, lit: 0.94 });
        surround(f, shop, QUAY + 0.11, 0.5, 0.215, plain(trim, 0.4), { sill: WOOD });
        door(f, in_, 0.17, 0.33, trim, CREAM);
        f.slab(in_, QUAY, QUAY + 0.026, 0.12, FACE, FACE + 0.07, STONE);
        f.slab(shop + s * 0.02, QUAY + 0.376, QUAY + 0.45, 0.3, FACE, FACE + 0.03, plain(trim, 0.7));
        f.slab(shop + s * 0.02, QUAY + 0.445, QUAY + 0.457, 0.315, FACE, FACE + 0.042, BRASS);
        for (let a = -0.2, i = 0; a < 0.2; i++) { const w = 0.008 + f.dice() * 0.014; if (i % 5 !== 4) f.slab(shop + s * 0.02 + a + w, QUAY + 0.398, QUAY + 0.428, w, FACE + 0.03, FACE + 0.035, BRASS); a += w * 2 + 0.01; } // what it says
        for (let i = 0; i < 9; i++) {
          const a = shop + (i - 4) * 0.064, look = plain(stripe[i % 2], 0.4);
          f.put('wedge', a, QUAY + 0.335, FACE + 0.085, 0.032, 0.04, 0.085, look);
          f.slab(a, QUAY + 0.272, QUAY + 0.297, 0.032, FACE + 0.162, FACE + 0.17, look);
        }
        // What is on offer today.
        const ware = [[TINT.ochre, TINT.ochre], [TINT.rose, TINT.ivory], [TINT.leaf, TINT.brick]][Math.floor(f.dice() * 3)];
        for (let i = 0; i < 3; i++) {
          const a = shop + (i - 1) * 0.13;
          f.slab(a, QUAY, QUAY + 0.05, 0.052, FACE + 0.05, FACE + 0.14, wall(PLANKS, TINT.timber, f.dice()));
          for (let k = 0; k < 4; k++) f.put('knob', a + (k % 2 - 0.5) * 0.05, QUAY + 0.056, FACE + 0.075 + (k >> 1) * 0.04, 0.024, 0.022, 0.022, plain(ware[i % 2], f.dice()), k);
        }
      });
      const hang = -sideOf * (half - 0.06);
      f.slab(hang, QUAY + 0.47, QUAY + 0.478, 0.004, FACE, FACE + 0.13, IRON);
      f.slab(hang, QUAY + 0.385, QUAY + 0.462, 0.006, FACE + 0.03, FACE + 0.12, plain(trim, 0.2));
      f.put('knob', hang, QUAY + 0.424, FACE + 0.075, 0.012, 0.026, 0.026, BRASS);
      // Upstairs: shutters, flowers, and now and then a bay that leans out over the street.
      floors.forEach(([y, tall], level) => {
        f.slab(0, y - 0.012, y + 0.01, half, FACE, FACE + 0.02, STONE);
        const row = rowOf(half, 0.46, 0.04), bay = level === 0 && f.dice() < 0.55 ? row[Math.floor(f.dice() * row.length)] : null, high = Math.min(0.3, tall - 0.14);
        for (const a of row) {
          if (a === bay) {
            f.slab(a, y + 0.035, y + 0.09 + high, 0.18, FACE, FACE + 0.085, plain(trim, 0.6));
            for (const k of [-1, 1]) { pane(f, a + k * 0.083, y + 0.085, 0.13, high - 0.01, CREAM, { across: 2, down: 3, lit: 0.9, out: FACE + 0.085 }); f.slab(a + k * 0.172, y + 0.06, y + 0.08 + high, 0.008, FACE + 0.085, FACE + 0.096, STONE); }
            f.slab(a, y + 0.06, y + 0.08, 0.19, FACE, FACE + 0.105, STONE);
            f.put('wedge', a, y + 0.12 + high, FACE + 0.056, 0.2, 0.03, 0.056, wall(SLATES, TINT.verdigris, 0.3));
            for (let i = 0; i < 3; i++) f.slab(a, y + 0.035 - 0.016 * (i + 1), y + 0.035 - 0.016 * i, 0.15 - i * 0.03, FACE, FACE + 0.068 - i * 0.02, STONE);
            continue;
          }
          pane(f, a, y + 0.07, 0.15, high, CREAM, { across: 2, down: 3 });
          surround(f, a, y + 0.07, 0.15, high, STONE);
          for (const s of [-1, 1]) f.slab(a + s * 0.143, y + 0.062, y + 0.078 + high, 0.036, FACE, FACE + 0.012, wall(PLANKS, trim, 0.2));
          if (f.dice() < 0.7) { f.slab(a, y + 0.022, y + 0.05, 0.085, FACE + 0.008, FACE + 0.056, WOOD); leaves(f, a, y + 0.05, FACE + 0.034, 0.07, 0.022, 5, f.dice() > 0.5 ? TINT.rose : TINT.ivory); }
        }
      });
      for (let a = -half + 0.05; a < half; a += 0.1) f.slab(a, top - 0.1, top - 0.062, 0.012, FACE, FACE + 0.036, STONE);
      f.slab(0, top - 0.064, top - 0.035, half, FACE, FACE + 0.046, STONE);
    },

    // Stargazers' Row: tall lapis town houses. Columns, a brass balcony, and a round window under the roof.
    4(f, half, top) {
      const coat = f.dice() > 0.35 ? TINT.lapis : TINT.violet, floors = floorsOf(top), first = floors[0][0], last = floors[floors.length - 1], row = rowOf(half, 0.3, 0.05);
      f.slab(0, first, top - 0.02, half - 0.004, -0.03, FACE, wall(ASHLAR, coat, f.seed));
      f.slab(0, QUAY, first, half - 0.004, -0.03, FACE + 0.012, wall(ASHLAR, TINT.stone, f.seed));
      f.slab(0, QUAY, QUAY + 0.06, half, FACE, FACE + 0.035, wall(ASHLAR, TINT.slate, 0.4));
      // The way in: three steps, two columns, a lamp on either side.
      const mid = half > 0.7 ? 0 : row[f.dice() > 0.5 ? 0 : row.length - 1];
      steps(f, mid, 0.12, 3, STONE);
      f.slab(mid, QUAY + 0.06, QUAY + 0.3, 0.075, FACE + 0.012, FACE + 0.02, wall(PLANKS, TINT.violet, 0.4));
      f.slab(mid, QUAY + 0.06, QUAY + 0.3, 0.003, FACE + 0.02, FACE + 0.024, BRASS);
      for (const s of [-1, 1]) f.put('knob', mid + s * 0.02, QUAY + 0.17, FACE + 0.026, 0.008, 0.012, 0.008, BRASS);
      pane(f, mid, QUAY + 0.31, 0.15, 0.075, AMBER, { shape: 1, across: 4, down: 1, lit: 1, out: FACE + 0.012 });
      for (const s of [-1, 1]) {
        f.put('post', mid + s * 0.115, QUAY + 0.225, FACE + 0.085, 0.017, 0.16, 0.017, STONE);
        f.box(mid + s * 0.115, QUAY + 0.395, FACE + 0.085, 0.026, 0.01, 0.026, BRASS);
        f.box(mid + s * 0.115, QUAY + 0.072, FACE + 0.085, 0.026, 0.012, 0.026, STONE);
      }
      f.slab(mid, QUAY + 0.405, QUAY + 0.45, 0.155, FACE, FACE + 0.12, STONE);
      f.slab(mid, QUAY + 0.45, QUAY + 0.46, 0.165, FACE, FACE + 0.13, BRASS);
      for (const a of row) if (Math.abs(a - mid) > 0.2) { pane(f, a, QUAY + 0.11, 0.12, 0.25, AMBER, { across: 2, down: 3, out: FACE + 0.012 }); surround(f, a, QUAY + 0.11, 0.12, 0.25, STONE, { out: FACE + 0.012 }); }
      lantern(f, mid + (mid > 0 ? -0.175 : 0.175), QUAY + 0.29, FACE + 0.06, AMBER);
      // A balcony right along the first floor.
      f.slab(0, first - 0.014, first + 0.014, half, FACE, FACE + 0.1, STONE);
      for (let a = -half + 0.02; a < half; a += 0.042) f.slab(a, first + 0.014, first + 0.085, 0.0035, FACE + 0.083, FACE + 0.09, BRASS);
      f.slab(0, first + 0.085, first + 0.094, half, FACE + 0.08, FACE + 0.093, BRASS);
      for (const a of row) f.slab(a + 0.15, first - 0.06, first - 0.014, 0.011, FACE, FACE + 0.06, STONE);
      floors.forEach(([y, tall], level) => {
        const high = Math.min(level ? 0.27 : 0.33, tall - 0.1), low = y + (level ? 0.055 : 0.03);
        for (const a of row) {
          pane(f, a, low, 0.125, high, f.dice() > 0.6 ? NIGHT : AMBER, { shape: level ? 0 : 1, across: 2, down: 4, trim: level ? 0 : TINT.stone });
          if (level) surround(f, a, low, 0.125, high, STONE, { sill: BRASS }); else ledge(f, a, low, 0.125, BRASS);
        }
        if (level) f.slab(0, y - 0.006, y + 0.008, half, FACE, FACE + 0.02, BRASS);
      });
      // Columns from the balcony up to the cornice.
      const pillars = [-half + 0.035, half - 0.035, ...(half > 0.7 ? [0] : [])].filter((a) => row.every((at) => Math.abs(at - a) > 0.08));
      for (const a of pillars) {
        f.put('post', a, (first + top - 0.1) / 2, FACE + 0.014, 0.024, (top - 0.1 - first) / 2, 0.024, STONE);
        f.slab(a, top - 0.13, top - 0.1, 0.034, FACE, FACE + 0.044, BRASS);
      }
      f.slab(0, top - 0.1, top - 0.084, half, FACE, FACE + 0.03, BRASS);
      for (const a of row) f.put('knob', a, top - 0.064, FACE + 0.02, 0.02, 0.02, 0.008, BRASS);
      f.slab(0, top - 0.046, top - 0.03, half, FACE, FACE + 0.046, STONE);
      if (last[1] > 0.5) for (const a of row) { // one tall floor: a round window over each of the others
        pane(f, a, top - 0.22, 0.075, 0.075, NIGHT, { shape: 2, across: 2, down: 2, lit: 0.9, trim: TINT.brass });
      }
    },
  };

  // Under the star: a water gate with its light falling out.
  function starGate(f, half, top) {
    const pale = wall(ASHLAR, TINT.stone, 0.3);
    f.slab(0, QUAY, top - 0.02, half - 0.004, -0.03, FACE, pale);
    for (const s of [-1, 1]) {
      f.slab(s * (half - 0.08), QUAY, top - 0.05, 0.07, FACE, FACE + 0.05, wall(ASHLAR, TINT.stone, 0.7));
      f.put('post', s * 0.315, (QUAY + top - 0.14) / 2, FACE + 0.06, 0.03, (top - 0.14 - QUAY) / 2, 0.03, STONE);
      f.slab(s * 0.315, top - 0.16, top - 0.13, 0.044, FACE, FACE + 0.1, BRASS);
      f.slab(s * 0.315, QUAY, QUAY + 0.05, 0.044, FACE, FACE + 0.1, STONE);
      f.slab(s * (half - 0.08), QUAY + 0.26, top - 0.2, 0.034, FACE + 0.05, FACE + 0.056, plain(TINT.lapis));
      f.put('knob', s * (half - 0.08), QUAY + 0.58, FACE + 0.06, 0.02, 0.034, 0.008, { glow: BLUE, power: 2.2 });
      lantern(f, s * (half - 0.08), QUAY + 0.2, FACE + 0.1, BLUE, 1.2);
    }
    pane(f, 0, QUAY + 0.075, 0.5, 0.63, BLUE, { shape: 3, across: 1, down: 1, lit: 1, trim: TINT.stone });
    // A raised portcullis, and a carpet of steps up to it.
    for (let i = -3; i <= 3; i++) { const a = i * 0.066, arch = QUAY + 0.455 + Math.sqrt(Math.max(0, 0.0625 - a * a)); f.slab(a, arch - 0.16, arch, 0.005, FACE + 0.006, FACE + 0.018, IRON); f.put('knob', a, arch - 0.165, FACE + 0.012, 0.01, 0.022, 0.008, BRASS); }
    for (const y of [0.50, 0.58]) f.slab(0, QUAY + y, QUAY + y + 0.008, y > 0.55 ? 0.2 : 0.24, FACE + 0.006, FACE + 0.016, IRON);
    steps(f, 0, 0.27, 3, STONE);
    for (let i = 0; i < 3; i++) f.slab(0, QUAY + 0.022 * (3 - i), QUAY + 0.022 * (3 - i) + 0.003, 0.09, FACE + 0.01, FACE + 0.045 * (i + 1) + 0.002, plain(TINT.lapis));
    f.slab(0, top - 0.13, top - 0.04, half, FACE, FACE + 0.085, pale);
    f.slab(0, top - 0.13, top - 0.118, half, FACE, FACE + 0.1, BRASS);
    f.put('knob', 0, top - 0.17, FACE + 0.05, 0.036, 0.06, 0.02, { glow: BLUE, power: 2.6 });
  }

  // ---- what stands behind --------------------------------------------------
  // Rooftops beyond the two far edges, low and quiet, so the map ends against something. o runs away from you
  // here: below 0.
  const BACKS = {
    1(f, half, top) {
      f.put('wedge', 0, top + 0.08, -0.13, half, 0.1, 0.1, ROOF);
      f.slab(0, top + 0.172, top + 0.19, half, -0.25, -0.215, RIDGE);
      const many = half > 0.7 ? 2 : 1;
      for (let i = 0; i < many; i++) {
        const a = many > 1 ? (i - 0.5) * 1.1 + (f.dice() - 0.5) * 0.3 : (f.dice() - 0.5) * 0.5, tall = 0.15 + f.dice() * 0.16;
        f.box(a, top + tall / 2 + 0.06, -0.17, 0.085, tall / 2 + 0.06, 0.05, wall(BRICK, TINT.oxblood, f.dice()));
        f.box(a, top + tall + 0.125, -0.17, 0.1, 0.012, 0.062, RIDGE);
        for (const s of [-1, 1]) f.put('post', a + s * 0.042, top + tall + 0.165, -0.17, 0.022, 0.034, 0.022, plain(TINT.copper));
      }
    },
    2(f, half, top) {
      // A glasshouse with a light on.
      f.put('wedge', 0, top + 0.115, -0.13, half, 0.075, 0.1, wall(SLATES, TINT.teal, 0.3));
      f.slab(0, top - 0.02, top + 0.06, half, -0.2, -0.045, plain(TINT.verdigris, 0.3));
      for (const a of rowOf(half, 0.2, 0.02)) f.put('box', a, top + 0.032, -0.04, 0.085, 0.022, 0.004, { kind: PANE, edges: 10, seed: f.dice(), glow: PEAR, power: f.dice() > 0.3 ? 0.9 : 0 });
      f.slab(0, top + 0.182, top + 0.198, half, -0.25, -0.215, RIDGE);
      f.put('knob', (f.dice() - 0.5) * half, top + 0.23, -0.23, 0.022, 0.05, 0.022, COPPER);
    },
    3(f, half, top) {
      f.put('wedge', 0, top + 0.06, -0.1, half, 0.085, 0.08, wall(SLATES, TINT.brick, 0.3));
      f.box((f.dice() - 0.5) * half, top + 0.14, -0.14, 0.06, 0.12, 0.05, plain(TINT.cream));
      for (const a of rowOf(half, 0.5)) f.put('box', a, top + 0.05, -0.05, 0.05, 0.045, 0.02, { kind: PANE, edges: 18, seed: f.dice(), glow: CREAM, power: f.dice() > 0.4 ? 0.8 : 0 });
    },
    4(f, half, top) {
      // A steep roof with lit dormers; now and then the dome of somebody who watches the sky.
      f.put('wedge', 0, top + 0.09, -0.12, half, 0.11, 0.09, ROOF);
      f.slab(0, top + 0.19, top + 0.208, half, -0.23, -0.195, RIDGE);
      for (const a of rowOf(half, 0.42)) {
        f.box(a, top + 0.07, -0.085, 0.062, 0.062, 0.05, plain(TINT.stone, 0.5));
        f.put('arch', a, top + 0.07, -0.032, 0.04, 0.045, 0.004, { kind: PANE, layer: 1, edges: 18, seed: f.dice(), bevel: 0.04, glow: f.dice() > 0.5 ? NIGHT : AMBER, power: f.dice() > 0.3 ? 0.95 : 0 });
        f.put('knob', a, top + 0.132, -0.085, 0.09, 0.05, 0.08, plain(TINT.slate), Math.PI / 4);
      }
      if (f.dice() < 0.5) {
        const a = (f.dice() - 0.5) * half;
        f.put('post', a, top + 0.17, -0.2, 0.12, 0.06, 0.12, plain(TINT.lapis, 0.4));
        f.put('knob', a, top + 0.23, -0.2, 0.15, 0.13, 0.15, plain(TINT.verdigris, 0.4));
        f.box(a, top + 0.38, -0.2, 0.004, 0.05, 0.004, BRASS);
      }
    },
  };

  // ---- the quay --------------------------------------------------------------
  function quay(solid, board, glows) {
    const w = board.cols, d = board.rows, { box } = solid, mid = (QUAY - 1.33) / 2, half = (QUAY + 1.33) / 2;
    box.add(w / 2, mid, d / 2, w / 2 + WIDE, half, d / 2 + WIDE, wall(PAVING, TINT.slate, 0.37, { bevel: 0.01 }));
    // Its kerb: the second line round the town, and a thin light below it.
    for (const [x, z, hx, hz] of [[w / 2, d + WIDE, w / 2 + WIDE + 0.02, 0.024], [w / 2, -WIDE, w / 2 + WIDE + 0.02, 0.024], [w + WIDE, d / 2, 0.024, d / 2 + WIDE - 0.02], [-WIDE, d / 2, 0.024, d / 2 + WIDE - 0.02]]) box.add(x, QUAY + 0.002, z, hx, 0.024, hz, KERB);
    box.add(w / 2, -1.2, d + WIDE + 0.004, w / 2 + WIDE - 0.1, 0.008, 0.006, { glow: [0.2, 0.75, 0.9], power: 1.5 });
    box.add(w + WIDE + 0.004, -1.2, d / 2, 0.006, 0.008, d / 2 + WIDE - 0.1, { glow: [0.2, 0.75, 0.9], power: 1.5 });

    for (const side of [0, 1]) {
      const long = side ? d : w;
      // a runs along the whole side here, from its left end.
      const f = side ? front(solid, w, d, 1, 7.7) : front(solid, 0, d, 0, 3.3);
      // In the wall below: cellar windows, iron rings, and a string course.
      f.slab(long / 2, QUAY - 0.085, QUAY - 0.07, long / 2 + WIDE, WIDE, WIDE + 0.012, plain(TINT.slate, 0.9));
      for (let a = 0; a < long + 0.3; a += 1) {
        pane(f, a + 0.02, QUAY - 0.265, 0.19, 0.145, AMBER, { shape: 1, across: 4, down: 1, lit: 0.6, out: WIDE, trim: TINT.oxblood });
        f.box(a + 0.5, QUAY - 0.15, WIDE + 0.008, 0.016, 0.016, 0.008, IRON); f.box(a + 0.5, QUAY - 0.185, WIDE + 0.012, 0.022, 0.022, 0.004, IRON);
      }

      for (let a = 0.2; a < long + 0.3; a += 0.4) { f.put('post', a, QUAY + 0.05, WIDE - 0.06, 0.016, 0.04, 0.016, IRON); f.put('knob', a, QUAY + 0.094, WIDE - 0.06, 0.02, 0.014, 0.02, BRASS); }
      for (let a = 1, i = 0; a < long; a += 1, i++) {
        const o = WIDE - 0.14, zone = side ? board.at(w - 1, Math.max(0, d - 1 - Math.floor(a))).zone : board.at(Math.floor(a), d - 1).zone;
        if (i % 2 === 1) { // a street lamp, and the light it throws on the stones
          f.put('post', a, QUAY + 0.17, o, 0.009, 0.17, 0.009, IRON); f.put('post', a, QUAY + 0.02, o, 0.02, 0.02, 0.02, IRON);
          f.box(a, QUAY + 0.335, o, 0.05, 0.004, 0.004, IRON);
          for (const s of [-1, 1]) { f.box(a + s * 0.045, QUAY + 0.305, o, 0.015, 0.022, 0.015, { glow: AMBER, power: 2, bevel: 0.004 }); f.put('knob', a + s * 0.045, QUAY + 0.332, o, 0.024, 0.016, 0.024, IRON, Math.PI / 4); }
          const [x, z] = f.spot(a, o);
          glows.push([x, QUAY + 0.3, z, 0, 0.42, 0.42, 0, ...AMBER, 0.34]);
          glows.push([x, QUAY + 0.012, z, 4, 0.62, 0.62, 0, ...AMBER, 0.2]);
          continue;
        }
        const pick = f.dice(), at = a + (f.dice() - 0.5) * 0.3;
        if (pick < 0.36) { // a tree in a tub
          f.box(at, QUAY + 0.035, o, 0.05, 0.035, 0.05, WOOD);
          f.put('post', at, QUAY + 0.13, o, 0.009, 0.07, 0.009, plain(TINT.timber));
          for (let k = 0; k < 15; k++) { // a round crown out of many small tufts
            const up = 1 - (k + 0.5) / 15 * 1.7, round = Math.sqrt(1 - up * up), way = k * 2.4, r = 0.036 + f.dice() * 0.012;
            f.put('knob', at + Math.cos(way) * round * 0.055, QUAY + 0.245 + up * 0.058, o + Math.sin(way) * round * 0.055, r, r, r, { layer: LAYER.moss, tint: TINT.leaf, seed: f.dice() }, f.dice() * 3);
          }
          if (zone === 2 || zone === 3) for (let k = 0; k < 4; k++) f.put('knob', at + (f.dice() - 0.5) * 0.13, QUAY + 0.2 + f.dice() * 0.09, o + 0.06, 0.012, 0.012, 0.012, plain(TINT.rose));
        } else if (pick < 0.68) { // goods waiting for a boat
          f.box(at, QUAY + 0.05, o, 0.06, 0.05, 0.05, wall(PLANKS, TINT.timber, 0.2)); f.box(at + 0.115, QUAY + 0.035, o + 0.01, 0.045, 0.035, 0.045, wall(PLANKS, TINT.ochre, 0.6));
          f.box(at + 0.02, QUAY + 0.13, o - 0.005, 0.042, 0.03, 0.04, wall(PLANKS, TINT.timber, 0.9));
          for (const s of [0, 1]) { f.put('post', at - 0.11 - s * 0.075, QUAY + 0.05, o, 0.032, 0.05, 0.032, WOOD); f.put('post', at - 0.11 - s * 0.075, QUAY + 0.05, o, 0.034, 0.006, 0.034, zone === 1 ? COPPER : IRON); }
        } else { // a bench and a flower bed
          f.box(at, QUAY + 0.05, o, 0.11, 0.006, 0.028, WOOD); f.box(at, QUAY + 0.085, o + 0.026, 0.11, 0.02, 0.005, WOOD);
          for (const s of [-1, 1]) f.box(at + s * 0.085, QUAY + 0.025, o, 0.006, 0.025, 0.024, IRON);
          f.box(at + 0.21, QUAY + 0.02, o, 0.07, 0.02, 0.04, STONE); leaves(f, at + 0.21, QUAY + 0.035, o, 0.05, 0.03, 4, zone === 1 ? TINT.ochre : TINT.rose);
        }
      }
    }
  }

  // Neighbours with the same height in the same district share a house now and then.
  function lotsOf(cells, by) {
    const out = [];
    for (let i = 0; i < cells.length;) {
      const one = cells[i], two = cells[i + 1], same = two && one.kind !== 'goal' && one.kind !== 'gate' && two.kind !== 'goal' && two.kind !== 'gate' && two.zone === one.zone && two.height === one.height;
      const many = same && chance(one.seed * 17 + by) < 0.6 ? 2 : 1;
      out.push({ tile: one, from: i, many });
      i += many;
    }
    return out;
  }

  // Lays it all into the lists of the renderer. glows: lights that hang in the air.
  TD.layTown = (board, solid, glows) => {
    const w = board.cols, d = board.rows, line = (c, r) => board.at(c, r);
    paint = 0;
    const column = (c) => [...Array(d)].map((_, i) => line(c, d - 1 - i)), row = (r) => [...Array(w)].map((_, i) => line(i, r));
    // The two sides in view, left to right as you stand before them.
    [[0, row(d - 1)], [1, column(w - 1)]].forEach(([side, cells]) => {
      for (const { tile, from, many } of lotsOf(cells, side)) {
        const half = many / 2, at = from + half, f = front(solid, side ? w - 0.015 : at, side ? d - at : d - 0.015, side, tile.seed + from * 0.37 + side), top = Math.max(0, tile.height);
        if (tile.kind === 'goal') starGate(f, half, top);
        else (HOUSES[tile.zone] || HOUSES[3])(f, half, top);
        f.slab(0, top - 0.035, top + 0.012, half + 0.001, -0.02, FACE + 0.05, KERB);
      }
    });
    // The two behind.
    [[0, row(0)], [1, column(0)]].forEach(([side, cells]) => {
      for (const { tile, from, many } of lotsOf(cells, side + 2)) {
        const half = many / 2, at = from + half, f = front(solid, side ? 0.015 : at, side ? d - at : 0.015, side, tile.seed + from * 0.53 + side), top = Math.max(0, tile.height);
        if (tile.kind === 'gate') continue; // the red door is all there is to see here
        f.slab(0, top - 0.06, top + 0.012, half + 0.001, -0.05, 0.02, KERB);
        if (!tile.landmark && top > 0) (BACKS[tile.zone] || BACKS[4])(f, half, top);
      }
    });
    // A round tower at each corner that shows, with a light on it.
    for (const [x, z, tile] of [[0, d, line(0, d - 1)], [w, d, line(w - 1, d - 1)], [w, 0, line(w - 1, 0)]]) {
      const top = Math.max(0, tile.height), mid = (QUAY + top) / 2, half = (top - QUAY) / 2;
      solid.post.add(x, mid, z, 0.085, half, 0.085, wall(ASHLAR, TINT.stone, 0.4));
      for (const y of [QUAY + 0.05, QUAY + 0.47, top - 0.07]) solid.post.add(x, y, z, 0.1, 0.022, 0.1, STONE);
      solid.post.add(x, top + 0.005, z, 0.112, 0.022, 0.112, KERB);
      solid.knob.add(x, top + 0.075, z, 0.032, 0.05, 0.032, { glow: [0.75, 0.88, 1], power: 2 });
      glows.push([x, top + 0.075, z, 0, 0.5, 0.5, 0, 0.6, 0.75, 1, 0.34]);
    }
    quay(solid, board, glows);
  };
  TD.QUAY = { y: QUAY, wide: WIDE, foot: -1.33 }; // foot: where the wall below it ends
})(window);
