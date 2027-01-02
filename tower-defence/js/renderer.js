// Draws a board. Reads board state, never changes it.
// Every solid thing is an instance of one of three shapes (block, drum, gem), so the whole
// board is one draw call per shape. There are two shadow maps: a fine one for the town, drawn once
// and kept until the sun or a model changes, and a small one for whatever moves, drawn every frame.
// Units that are only planned go in a third set of lists, `ghost`, drawn as holograms.
// Units, landmarks and gates are named in TD.assets (assets.js), which says how each one looks right
// now. Built looks come from the recipes in here; anything else is drawn by drawCasts().
// post.js then adds glow and sharpens. Only things with glow power above the glow
// threshold (TD.look) bloom: give projectiles and tower cores a power of 2 or more.
(function (root) {
  const TD = root.TD = root.TD || {};
  const M = TD.M, LAYER = TD.LAYER;
  const SHADOW_SIZE = 2048, CAST_SHADOW = 1024; // the town's, and the one for what moves (half as fine: see keyShadow)
  // What the Graphics choice in the Look panel means: looks per dot along edges, texture sharpness at a
  // slant, raindrops, and most steps a look may take down into the relief of a floor (20 is the shader's
  // limit). lean: without the small extras, as on a device that turned out to be slow: floors are flat then.
  const GRAPHICS = {
    fast: { samples: 0, slant: 2, rain: 120, steps: 0, lean: true },
    balanced: { samples: 2, slant: 4, rain: 240, steps: 10 },
    high: { samples: 4, slant: 8, rain: 420, steps: 20 },
  };
  const MAX_GLOWS = 3200, GLOW_SIZE = 16;
  const SPUN = 0.55, TABLE = 1.13; // seconds a turntable takes for a quarter turn, and how wide it is from its middle
  const UNIT_LAMPS = 8;               // units whose cores light up the ground round them
  const TOWN_LAMPS = 14, MOST_SPOTS = 10; // most lamps and spark spots any map may have
  const FOLK = 14;                    // townspeople out for a stroll between waves
  const CHARGE_BITS = 12;             // pieces in the charge ring round a unit
  const DUST = 240, FEW_DROPS = 120, SPARKS = 34; // sparks are per gate and per goal
  const PLINTH = 1.35;               // plinths are drawn this much bigger than their recipe says
  const UNIT_SIZE = 1.6, UNIT_MOST = 1.95; // and what stands on them: with the whole board in view on a big screen, and on a phone
  const RIM = [1, 0.95, 0.86], RIM_DOTS = 1.7; // the line round every unit, and how many dots wide it is
  const OWN = [[1, 0.5, 0.1], [0.2, 0.46, 1], [0.12, 0.92, 0.5], [1, 0.26, 0.08], [0.5, 0.3, 1], [0.08, 0.7, 1], [1, 0.78, 0.06], [0.95, 0.86, 0.66], [1, 0.3, 0.7]]; // the light of each unit's own colour, by TD.TYPE
  const CASTS = 80, CAST_SIZE = 12;  // most swapped-in models of one sort, numbers for each
  const KIND = { prop: 0, ground: 1, high: 2, lane: 3, gate: 4, goal: 5, unit: 6, table: 7 };
  const TILE_LAYER = { lane: LAYER.plate, gate: LAYER.plate, goal: LAYER.metal };
  // By district: the high and low floors.
  const FLOORS = [null, [LAYER.brick, LAYER.ash], [LAYER.glaze, LAYER.moss], [LAYER.mosaic, LAYER.salt], [LAYER.chart, LAYER.starglass]];
  const clearOf = TD.clearOf;
  const TINT = TD.TINT; // paint for props, as numbered in the scene shader
  const NOWHERE = { add() {} }; // a list that keeps nothing
  const PLAIN = {}, NO_MORE = [0, 0, 1, 0];
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const RED = [1, 0.10, 0.06], BLUE = [0.12, 0.5, 1], AMBER = [1, 0.55, 0.2], WARN = [1, 0.36, 0.05], CYAN = [0.2, 0.75, 0.9];
  const EMBER = [1, 0.34, 0.08], PAPER = [1, 0.74, 0.44], PEAR = [0.85, 0.85, 0.22];
  const PLAN = [0.1, 0.62, 1]; // what a unit covers, where no enemy walks
  const GOLD = [1, 0.62, 0.12], FROST = [0.42, 0.82, 1], SEA = [0.14, 0.6, 1];
  const DARK = { layer: LAYER.concrete, tint: TINT.ink, seed: 0.5 }, PALE = { layer: LAYER.concrete, tint: TINT.ivory, seed: 0.2 };
  // Traps: one light each, in its element's colour. The looks are filled in again for every piece, so nothing is made per frame.
  const TRAP_LIGHT = [EMBER, SEA, [0.3, 0.92, 0.7]];
  const LIT = { glow: EMBER, power: 1, bevel: 0.01 }, ASH = { layer: LAYER.concrete, tint: TINT.ink, seed: 0.5, bevel: 0.006 };
  const HOLO = { glow: EMBER, power: 1, bevel: 0.01 };
  const SPIKES = [[0, 0], [-0.23, -0.2], [0.22, -0.21], [-0.21, 0.22], [0.24, 0.2]]; // where five caltrops lie on a tile
  const lot = (seed, i) => { const v = Math.sin(seed * 91.7 + i * 12.9898) * 43758.5453; return v - Math.floor(v); };
  const BRASS = { tint: TINT.brass, seed: 0.4 }, COPPER = { tint: TINT.copper, seed: 0.7 };
  // Which way a unit's shot can be told apart from everything else that happens on its tile.
  const SHOOTS = new Set(['bolt', 'rail', 'slam', 'jab', 'lob', 'pulse', 'drive', 'gust', 'toss', 'harpoon', 'chime']);
  const T = TD.TYPE;
  const RISE = 2.1, CHANGE = 1.55, LANDED = 1.45; // seconds the show lasts when a unit is upgraded, the change itself, and when it drops back on its plinth
  const FADE = [9, 8, 13, 7, 5, 6, 7, 5, 4];   // by kind of unit: how fast the kick of a shot dies away

  // ---- shapes ------------------------------------------------------------
  // A vertex is: corner direction, bevel direction, normal, and a flag that asks for the
  // normal to be stretched along with the shape. 10 numbers.
  function shape() {
    const data = [], index = [];
    const at = (p) => [0, 1, 2].map((i) => p.c[i] - p.i[i] * 0.2);
    // Points of one flat convex face; winding is fixed up to match its normal.
    const face = (points, normal, stretch) => {
      const first = data.length / 10;
      for (const p of points) data.push(...p.c, ...p.i, ...(p.n || normal), stretch ? 1 : 0);
      for (let k = 1; k + 1 < points.length; k++) {
        const a = at(points[0]), b = at(points[k]), c = at(points[k + 1]);
        const turn = M.cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
        if (M.dot(turn, normal) >= 0) index.push(first, first + k, first + k + 1);
        else index.push(first, first + k + 1, first + k);
      }
    };
    return { data, index, face };
  }

  function blockShape() {
    const s = shape();
    // The corner point that lies on the face looking along `axis`.
    const corner = (axis, signs) => ({ c: signs.slice(), i: signs.map((v, k) => (k === axis ? 0 : v)) });
    const signsOf = (pairs) => { const v = [0, 0, 0]; for (const [k, x] of pairs) v[k] = x; return v; };
    for (let axis = 0; axis < 3; axis++) {
      const a = (axis + 1) % 3, b = (axis + 2) % 3;
      for (const side of [-1, 1]) {
        s.face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => corner(axis, signsOf([[axis, side], [a, x], [b, y]]))),
          signsOf([[axis, side]]));
      }
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        const lo = signsOf([[axis, -1], [a, x], [b, y]]), hi = signsOf([[axis, 1], [a, x], [b, y]]);
        s.face([corner(a, lo), corner(a, hi), corner(b, hi), corner(b, lo)], M.norm(signsOf([[a, x], [b, y]])));
      }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      s.face([corner(0, [x, y, z]), corner(1, [x, y, z]), corner(2, [x, y, z])], M.norm([x, y, z]));
    }
    return s;
  }

  function drumShape(sides) {
    const s = shape();
    for (let k = 0; k < sides; k++) {
      const dirs = [k, k + 1].map((n) => [Math.cos(n / sides * Math.PI * 2), Math.sin(n / sides * Math.PI * 2)]);
      const mid = M.norm([dirs[0][0] + dirs[1][0], 0, dirs[0][1] + dirs[1][1]]);
      const wall = ([x, z], y) => ({ c: [x, y, z], i: [0, y, 0], n: [x, 0, z] });
      const rim = ([x, z], y) => ({ c: [x, y, z], i: [x, 0, z] });
      const slant = (p, [x, z], y) => ({ c: p.c, i: p.i, n: M.norm([x, y, z]) });
      s.face([wall(dirs[0], -1), wall(dirs[1], -1), wall(dirs[1], 1), wall(dirs[0], 1)], mid);
      for (const y of [-1, 1]) {
        s.face([slant(wall(dirs[0], y), dirs[0], y), slant(wall(dirs[1], y), dirs[1], y),
          slant(rim(dirs[1], y), dirs[1], y), slant(rim(dirs[0], y), dirs[0], y)], M.norm([mid[0], y, mid[2]]));
        s.face([{ c: [0, y, 0], i: [0, 0, 0] }, rim(dirs[0], y), rim(dirs[1], y)], [0, y, 0]);
      }
    }
    return s;
  }

  function gemShape() {
    const s = shape();
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      s.face([[x, 0, 0], [0, y, 0], [0, 0, z]].map((c) => ({ c, i: [0, 0, 0] })), M.norm([x, y, z]), true);
    }
    return s;
  }

  // Two plain shapes without bevels, for the houses round the edge: there are thousands of those bits.
  function boxShape() {
    const s = shape(), p = (...c) => ({ c, i: [0, 0, 0] });
    for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
      const normal = [0, 0, 0]; normal[axis] = side;
      s.face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const c = [0, 0, 0]; c[axis] = side; c[(axis + 1) % 3] = x; c[(axis + 2) % 3] = y; return p(...c); }), normal);
    }
    return s;
  }
  // Half a roof: upright at the back (-z), sloping down to the front.
  function wedgeShape() {
    const s = shape(), p = (...c) => ({ c, i: [0, 0, 0] }), slope = Math.SQRT1_2;
    s.face([p(-1, 1, -1), p(1, 1, -1), p(1, -1, 1), p(-1, -1, 1)], [0, slope, slope], true);
    s.face([p(-1, -1, -1), p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1)], [0, 0, -1]);
    s.face([p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)], [0, -1, 0]);
    for (const x of [-1, 1]) s.face([p(x, -1, -1), p(x, 1, -1), p(x, -1, 1)], [x, 0, 0]);
    return s;
  }

  // Flat fronts for windows, seen from +z only: one with a round arch on top, one all round. They have their
  // own outline so that the scene shader never has to throw dots away, which would cost it on every surface.
  // The arch is as wide as the window: give it a bevel of half its width.
  function paneShape(round) {
    const s = shape(), edge = [], n = round ? 24 : 12;
    for (let i = 0; i <= (round ? n - 1 : n); i++) {
      const t = i / n * Math.PI * (round ? 2 : 1), x = Math.cos(t), y = Math.sin(t);
      edge.push(round ? { c: [x, y, 1], i: [0, 0, 0] } : { c: [x, 1, 1], i: [0, 1 - y, 0] });
    }
    if (!round) edge.push({ c: [-1, -1, 1], i: [0, 0, 0] }, { c: [1, -1, 1], i: [0, 0, 0] });
    s.face(edge, [0, 0, 1]);
    return s;
  }

  const TOWN_LISTS = ['box', 'wedge', 'arch', 'disc', 'post', 'knob'];

  // The enamel of a unit, and its light tone: the colours of its card in the dock. Nothing in the town wears them.
  const own = (type, more) => Object.assign({ layer: LAYER.concrete, tint: TINT.own + type, seed: 0.4 }, more);
  const light = (type, more) => Object.assign({ layer: LAYER.concrete, tint: TINT.light + type, seed: 0.4 }, more);

  // A unit doing nothing, facing DIRS[dir].
  function resting(dir) {
    const angle = Math.atan2(-TD.DIRS[dir][1], TD.DIRS[dir][0]);
    return { angle, head: angle, wind: 0, kick: 0 };
  }

  // ---- built looks -------------------------------------------------------
  // add(shape, place, half size, look) puts a part on the half that aims, foot(...) on the half that
  // does not. Local x is forwards. The plinth fills the bottom 0.09. The pose also carries the tiers
  // bought on the unit's two paths, a and b (0 to 4, see units.js), and, for a Lookout, shots so far and
  // shots to a beam.
  const paint = (look, more) => Object.assign({}, look, more);
  TD.assets.define('lamplighter', 'Lamplighter', (add, foot, { wind, kick, a = 0, b = 0 }, colour, time, bob) => {
    // A small figure in a long coat and a tall hat, swinging a lantern on a pole at whoever comes along.
    const swing = 0.17 * kick - 0.09 * wind, body = -0.07 + swing * 0.35, up = 0.015 * wind;
    const coat = own(T.lamplighter), bright = 2.6 + 2.2 * Math.max(wind, Math.min(1, kick));
    for (const t of [-1, 1]) foot('block', -0.02, 0.12, t * 0.075, 0.075, 0.035, 0.045, paint(DARK, { bevel: 0.014 }));
    add('drum', body, 0.23 + up, 0, 0.145, 0.09, 0.145, paint(coat, { bevel: 0.03 }));
    add('drum', body, 0.35 + up, 0, 0.115, 0.06, 0.115, paint(coat, { bevel: 0.03 }));
    add('block', body + 0.115, 0.29 + up, 0, 0.012, 0.11, 0.014, paint(BRASS, { bevel: 0.004 })); // buttons
    for (const t of [-1, 1]) add('block', body + 0.05 + swing * 0.4, 0.36 + up, t * 0.125, 0.075, 0.03, 0.03, paint(coat, { bevel: 0.012 }));
    add('drum', body, 0.42 + up, 0, 0.1, 0.018, 0.1, light(T.lamplighter, { bevel: 0.008 })); // scarf
    add('drum', body, 0.48 + up, 0, 0.075, 0.05, 0.075, paint(PALE, { bevel: 0.025 }));
    add('drum', body, 0.535 + up, 0, 0.125, 0.011, 0.125, paint(DARK, { bevel: 0.005 }));
    add('drum', body, 0.59 + up, 0, 0.074, 0.05, 0.074, paint(DARK, { bevel: 0.01 }));
    add('drum', body, 0.556 + up, 0, 0.078, 0.01, 0.078, paint(BRASS, { bevel: 0.004 }));
    // The pole, and one lantern on it, or two.
    const px = 0.13 + swing, wick = 1 + a * 0.12;
    add('block', px, 0.4, 0.13, 0.013 + (b > 0 ? 0.005 : 0), 0.29, 0.013 + (b > 0 ? 0.005 : 0), paint(COPPER, { bevel: 0.004 }));
    add('block', px + 0.05, 0.69, 0.13, 0.1, 0.011, 0.011, paint(BRASS, { bevel: 0.004 }));
    for (const x of a >= 2 ? [px + 0.14, px - 0.06] : [px + 0.14]) {
      add('drum', x, 0.665, 0.13, 0.05, 0.01, 0.05, paint(BRASS, { bevel: 0.004 }));
      add('gem', x, 0.585, 0.13, 0.045 * wick, 0.068 * wick, 0.045 * wick, { glow: b >= 3 ? EMBER : AMBER, power: bright });
      add('drum', x, 0.51, 0.13, 0.042, 0.009, 0.042, paint(BRASS, { bevel: 0.004 }));
    }
    if (b >= 2) for (const t of [-1, 1]) add('block', body, 0.41 + up, t * 0.13, 0.07, 0.022, 0.045, paint(BRASS, { bevel: 0.01 })); // shoulder plates
    if (b >= 3) add('gem', px, 0.75 + bob, 0.13, 0.05, 0.09, 0.05, { glow: EMBER, power: bright, turn: time * 2 });
    add('gem', body, 0.76 + bob + up, 0, 0.05, 0.08, 0.05, { glow: colour, power: 2.6 + 2 * wind, turn: time });
  });
  TD.assets.define('lookout', 'Lookout', (add, foot, { wind, kick, a = 0, b = 0, shots = 0, every = 5 }, colour, time, bob) => {
    // A rail launcher on a crossed foot. The barrel draws in, then slams back past the body.
    const back = -0.05 * wind - 0.13 * kick, body = back * 0.35 - 0.03, long = 0.2 + 0.03 * b;
    for (const t of [-1, 1]) foot('block', 0, 0.115, 0, 0.22, 0.026, 0.05, { bevel: 0.012, seed: 0.5, turn: t * Math.PI / 4 });
    foot('drum', 0, 0.24, 0, 0.1, 0.13, 0.1, light(T.lookout, { bevel: 0.015 }));
    foot('drum', 0, 0.345, 0, 0.115, 0.012, 0.115, paint(BRASS, { bevel: 0.005 }));
    add('block', body, 0.46, 0, 0.17, 0.1, 0.135, own(T.lookout, { bevel: 0.035 }));
    add('block', body, 0.44, 0, 0.12, 0.05, 0.146, paint(DARK, { bevel: 0.01 }));
    add('block', body - 0.19, 0.45, 0, 0.055, 0.08, 0.105, paint(DARK, { bevel: 0.015 }));
    for (const t of [-1, 0, 1]) add('block', body - 0.26, 0.45, t * 0.06, 0.02, 0.062, 0.011, COPPER); // cooling fins
    for (const t of [-1, 1]) add('block', 0.1 + long + back, 0.47, t * 0.07, long, 0.038, 0.03, own(T.lookout, { bevel: 0.009 }));
    for (const [at, size] of [[0.17, 0.056], [0.1 + long, 0.05], [0.08 + long * 2, 0.06]]) add('block', at + back, 0.47, 0, 0.013, size, size + 0.05, paint(BRASS, { bevel: 0.005 }));
    // One shot before the beam the whole barrel turns gold.
    const armed = shots >= every - 1, hum = armed ? 3.6 + 0.8 * Math.sin(time * 14) : 2.2 + 2 * wind;
    add('block', 0.07 + long + back, 0.47, 0, long - 0.05, armed ? 0.02 : 0.014, armed ? 0.034 : 0.026, { glow: armed ? GOLD : colour, power: hum });
    if (armed) for (const at of [0.16, 0.16 + long]) add('block', at + back, 0.47, 0, 0.008, 0.064, 0.108, { glow: GOLD, power: 2.6 });
    if (a >= 3) {
      for (const t of [-1, 1]) {
        add('block', 0.21 + back, 0.45, t * 0.17, 0.16, 0.024, 0.024, paint(DARK, { bevel: 0.007, turn: -t * 0.16 }));
        add('block', 0.36 + back, 0.45, t * 0.195, 0.014, 0.032, 0.032, paint(BRASS, { bevel: 0.005 }));
      }
    }
    // The spyglass, in three steps, and an antenna.
    add('block', body + 0.01, 0.588, -0.075, 0.08, 0.026, 0.026, paint(DARK, { bevel: 0.008 }));
    add('block', body + 0.105, 0.588, -0.075, 0.02, 0.034, 0.034, paint(BRASS, { bevel: 0.008 }));
    add('block', body + 0.129, 0.588, -0.075, 0.005, a >= 2 ? 0.03 : 0.022, a >= 2 ? 0.03 : 0.022, { glow: CYAN, power: a >= 2 ? 2.6 : 1.3 });
    add('block', body - 0.18, 0.66, 0.085, 0.0055, 0.14, 0.0055, DARK);
    add('gem', body - 0.18, 0.81, 0.085, 0.017, 0.022, 0.017, { glow: colour, power: 2 });
    foot('block', -0.1, 0.27, 0.075, 0.011, 0.1, 0.011, paint(COPPER, { turn: 0.4 }));
    // One pip per shot. When all are lit, the next one is the beam.
    const lit = shots >= every - 1 ? every : shots;
    for (let i = 0; i < every; i++) {
      add('block', body - 0.12 + i * 0.24 / (every - 1), 0.572, 0.07, 0.016, 0.014, 0.026, i < lit ? { glow: lit === every ? GOLD : colour, power: 3 } : DARK);
    }
    add('gem', body, 0.7 + bob + 0.03 * wind, 0, 0.055 + 0.012 * wind, 0.085, 0.055 + 0.012 * wind, { glow: colour, power: 2.6 + 2 * wind, turn: time });
  });
  TD.assets.define('bulwark', 'Bulwark', (add, foot, { wind, kick, a = 0, b = 0 }, colour, time, bob) => {
    // A stout body behind a folded shield. It leans back and lifts, then drives the shield forwards.
    const push = 0.14 * kick - 0.08 * wind, up = 0.03 + 0.05 * wind, body = -0.08 + push * 0.4, wing = 0.1 + 0.02 * a;
    add('block', body, 0.25 + up * 0.5, 0, 0.13, 0.18, 0.15, own(T.bulwark, { bevel: 0.04 }));
    add('block', body - 0.12, 0.27 + up * 0.5, 0, 0.035, 0.12, 0.1, paint(DARK, { bevel: 0.012 }));
    for (const t of [-1, 1]) {
      add('block', body, 0.4 + up * 0.5, t * 0.15, 0.08, 0.035, 0.05, paint(DARK, { bevel: 0.014 })); // shoulders
      foot('block', -0.05, 0.12, t * 0.11, 0.1, 0.035, 0.045, paint(DARK, { bevel: 0.012 }));
    }
    add('drum', body, 0.46 + up * 0.5, 0, 0.088, 0.036, 0.088, light(T.bulwark, { bevel: 0.014 }));
    add('drum', body, 0.502 + up * 0.5, 0, 0.06, 0.009, 0.06, paint(BRASS, { bevel: 0.004 }));
    add('block', 0.2 + push, 0.31 + up, 0, 0.034, 0.24, 0.17, light(T.bulwark, { bevel: 0.014 }));
    for (const y of [0.13, 0.5]) add('block', 0.215 + push, y + up, 0, 0.034, 0.018, 0.178, paint(BRASS, { bevel: 0.006 })); // ribs
    for (const y of [0.22, 0.42]) for (const t of [-1, 1]) add('gem', 0.238 + push, y + up, t * 0.13, 0.016, 0.018, 0.018, BRASS);
    for (const t of [-1, 1]) {
      add('block', 0.145 + push, 0.29 + up, t * (0.14 + wing), 0.028, 0.2, wing, own(T.bulwark, { bevel: 0.012, turn: t * 0.55 }));
      add('block', 0.16 + push, 0.29 + up, t * (0.14 + wing), 0.028, 0.016, wing + 0.004, paint(COPPER, { bevel: 0.005, turn: t * 0.55 }));
    }
    if (a >= 2) for (const t of [-1, 0, 1]) add('block', 0.2 + push, 0.57 + up, t * 0.11, 0.03, 0.035, 0.035, light(T.bulwark, { bevel: 0.01 })); // battlements
    if (b >= 2) for (const t of [-1, 1]) add('gem', 0.27 + push, 0.2 + up, t * 0.09, 0.11, 0.05, 0.05, BRASS); // ram's horns
    add('block', 0.238 + push, 0.33 + up, 0, 0.007, 0.15, 0.02, { glow: colour, power: 2.2 + 2 * wind });
    add('block', 0.238 + push, 0.39 + up, 0, 0.007, 0.018, 0.1, { glow: colour, power: 2.2 + 2 * wind });
    add('block', body - 0.13, 0.55 + up, 0.09, 0.0055, 0.13, 0.0055, DARK);
    add('gem', body, 0.63 + bob + up, 0, 0.06, 0.09, 0.06, { glow: colour, power: 2.6 + 2 * wind, turn: time });
  });
  TD.assets.define('mortar', 'Kiln Mortar', (add, foot, { wind, kick, a = 0, b = 0 }, colour, time, bob) => {
    // A brick oven with a fat clay barrel leaning out of it. It swells, then sits down hard.
    const sink = 0.02 * wind - 0.07 * kick, brick = { layer: LAYER.brick, seed: 0.3 };
    foot('drum', 0, 0.15, 0, 0.21, 0.065, 0.21, paint(brick, { bevel: 0.02 }));
    foot('drum', 0, 0.215, 0, 0.215, 0.012, 0.215, paint(BRASS, { bevel: 0.005 }));
    for (let i = 0; i < 4; i++) { const at = i * Math.PI / 2 + Math.PI / 4; foot('block', Math.cos(at) * 0.2, 0.13, -Math.sin(at) * 0.2, 0.03, 0.055, 0.035, paint(DARK, { bevel: 0.01, turn: at })); }
    add('block', -0.2, 0.15, 0, 0.02, 0.04, 0.05, { glow: EMBER, power: 1.8 + 1.5 * wind }); // the fire door
    const rings = a >= 2 ? 6 : 5;
    for (let i = 0; i < rings; i++) {
      const wide = 0.15 - i * 0.008 + (i === rings - 1 ? 0.022 : 0) + 0.008 * wind;
      add('drum', -0.04 + i * 0.034, 0.26 + i * 0.062 + sink, 0, wide, 0.038, wide, i === rings - 1 ? paint(BRASS, { bevel: 0.012 }) : i === 2 ? light(T.mortar, { bevel: 0.01 }) : own(T.mortar, { bevel: 0.012 }));
    }
    const top = [-0.04 + (rings - 1) * 0.034, 0.26 + (rings - 1) * 0.062 + sink + 0.036];
    add('drum', top[0], top[1], 0, 0.095, 0.006, 0.095, { glow: EMBER, power: 2.2 + 2.5 * Math.max(wind, kick) });
    for (const t of [-1, 1]) add('block', 0.02, 0.33 + sink, t * 0.165, 0.045, 0.1, 0.016, paint(DARK, { bevel: 0.008 })); // the cradle
    add('block', -0.16, 0.36, 0.09, 0.011, 0.12, 0.011, COPPER);
    if (b >= 2) {
      for (const t of [-1, 1]) {
        add('drum', 0.12, 0.28, t * 0.19, 0.05, 0.06, 0.05, own(T.mortar, { bevel: 0.012 }));
        add('drum', 0.12, 0.343, t * 0.19, 0.036, 0.005, 0.036, { glow: EMBER, power: 2 });
      }
    }
    add('gem', -0.17, 0.62 + bob, 0, 0.05, 0.08, 0.05, { glow: colour, power: 2.6 + 2 * wind, turn: time });
  });
  TD.assets.define('stargazer', 'Stargazer', (add, foot, { wind, kick, a = 0, b = 0 }, colour, time, bob) => {
    // A brass telescope on three thin legs, with a lens of frost glass that turns ahead of it. The glass
    // pears it heals with hang from the legs, one more for every tier.
    const lift = 0.02 * wind + 0.03 * kick, long = b >= 3 ? 1 : 0;
    for (let i = 0; i < 3; i++) {
      const at = i * Math.PI * 2 / 3;
      foot('block', Math.cos(at) * 0.12, 0.2, -Math.sin(at) * 0.12, 0.02, 0.12, 0.02, own(T.stargazer, { turn: at, bevel: 0.004 }));
      foot('drum', Math.cos(at) * 0.16, 0.098, -Math.sin(at) * 0.16, 0.034, 0.012, 0.034, paint(DARK, { bevel: 0.004 }));
    }
    for (let i = 0; i <= Math.min(3, a); i++) {
      const at = i * Math.PI / 2 + Math.PI / 3;
      foot('gem', Math.cos(at) * 0.15, 0.26, -Math.sin(at) * 0.15, 0.032, 0.052, 0.032, { glow: PEAR, power: 1.5 + 1.5 * Math.min(1, kick) });
    }
    foot('drum', 0, 0.32, 0, 0.13, 0.022, 0.13, own(T.stargazer, { bevel: 0.008 }));
    foot('drum', 0, 0.35, 0, 0.085, 0.012, 0.085, paint(BRASS, { bevel: 0.004 }));
    for (let i = 0; i < 4 + long; i++) {
      const size = 0.05 + i * 0.011;
      add('block', -0.16 + i * 0.09, 0.4 + i * 0.026 + lift, 0, 0.05, size, size, i % 2 ? light(T.stargazer, { bevel: 0.014 }) : own(T.stargazer, { bevel: 0.014 }));
    }
    const x = 0.2 + long * 0.09, y = 0.49 + long * 0.026 + lift;
    add('block', x - 0.02, y, 0, 0.012, 0.105, 0.105, paint(DARK, { bevel: 0.02 }));
    add('gem', x + 0.05, y, 0, 0.035 + 0.02 * kick, 0.1, 0.1, { glow: FROST, power: 1.7 + 2 * Math.max(wind, kick) });
    if (b >= 2) for (let i = 0; i < 4; i++) { const at = i * Math.PI / 2 + time * 0.8; add('gem', x + 0.05, y + Math.sin(at) * 0.17, Math.cos(at) * 0.17,0.022, 0.034, 0.022, { layer: LAYER.glaze, tint: TINT.teal }); }
    add('block', -0.2, 0.46, 0, 0.012, 0.03, 0.03, paint(DARK, { bevel: 0.008 }));
    add('block', -0.06, 0.62, 0, 0.006, 0.13, 0.006, BRASS);
    // A small orrery round the core.
    for (let i = 0; i < 2; i++) { const at = time * (0.9 - i * 1.5) + i * 2; add('gem', -0.06 + Math.cos(at) * 0.12, 0.76 + i * 0.05, Math.sin(at) * 0.12,0.022, 0.022, 0.022, i ? { layer: LAYER.concrete, tint: TINT.rose } : BRASS); }
    add('gem', -0.06, 0.78 + bob, 0, 0.055, 0.085, 0.055, { glow: colour, power: 2.6 + 2 * wind, turn: time });
  });
  TD.assets.define('tide', 'Tide Pusher', (add, foot, { wind, kick, a = 0, b = 0 }, colour, time, bob) => {
    // Gale in a yellowed oilskin, behind a brass wind wheel taller than she is, with two tanks of brine.
    const push = 0.1 * kick - 0.07 * wind, body = -0.1 + push * 0.4, spin = time * (2 + 1.5 * b) + kick * 5, wide = 0.17 + 0.012 * a, hub = 0.17 + push;
    for (const t of [-1, 1]) {
      foot('block', -0.06, 0.115, t * 0.08, 0.09, 0.03, 0.04, paint(DARK, { bevel: 0.012 }));
      add('drum', body - 0.08, 0.3, t * 0.12, 0.055, 0.1, 0.055, own(T.tide, { bevel: 0.02 }));
      add('drum', body - 0.08, 0.41, t * 0.12, 0.038, 0.014, 0.038, paint(BRASS, { bevel: 0.005 }));
      add('block', 0.06 + push * 0.7, 0.33, t * 0.1, 0.1, 0.013, 0.013, paint(COPPER, { bevel: 0.004 })); // the arms of the wheel
    }
    add('drum', body, 0.25, 0, 0.115, 0.11, 0.115, own(T.tide, { bevel: 0.03 }));
    add('drum', body, 0.365, 0, 0.085, 0.02, 0.085, light(T.tide, { bevel: 0.008 })); // scarf
    add('drum', body, 0.435, 0, 0.072, 0.05, 0.072, paint(PALE, { bevel: 0.025 }));
    add('drum', body - 0.01, 0.49, 0, 0.115, 0.014, 0.105, own(T.tide, { bevel: 0.006 })); // sou'wester
    add('drum', body - 0.005, 0.52, 0, 0.07, 0.028, 0.07, own(T.tide, { bevel: 0.02 }));
    for (let i = 0; i < 10; i++) {
      const at = i * Math.PI / 5;
      add('block', hub, 0.34 + Math.sin(at) * wide, Math.cos(at) * wide, 0.022, 0.024, 0.036, own(T.tide, { bevel: 0.006 }));
    }
    const blades = a >= 3 ? 6 : 4;
    for (let i = 0; i < blades; i++) {
      const at = spin + i * Math.PI * 2 / blades, far = wide * 0.5;
      add('gem', hub, 0.34 + Math.sin(at) * far, Math.cos(at) * far, 0.014, 0.03 + 0.045 * Math.abs(Math.sin(at)), 0.03 + 0.045 * Math.abs(Math.cos(at)), light(T.tide));
    }
    add('gem', hub + 0.03, 0.34, 0, 0.03, 0.036, 0.036, { glow: SEA, power: 1.8 + 3 * Math.max(wind, Math.min(1, kick)) });
    if (b >= 2) for (const t of [-1, 1]) add('gem', hub - 0.02, 0.34 + wide + 0.03, t * 0.07, 0.05, 0.07, 0.016, { layer: LAYER.glaze, tint: TINT.verdigris }); // fins
    add('gem', body, 0.66 + bob, 0, 0.05, 0.08, 0.05, { glow: colour, power: 2.6 + 2 * wind, turn: time });
  });
  // A banana lying along x, its ends up: size 1 is about 0.2 long.
  function banana(add, x, y, z, size, look, turn = 0) {
    const c = Math.cos(turn), s = Math.sin(turn);
    for (let i = -2; i <= 2; i++) {
      const at = i * 0.04 * size, wide = (0.026 - 0.004 * Math.abs(i)) * size;
      add('block', x + c * at, y + i * i * 0.013 * size, z - s * at, 0.025 * size, wide, wide, paint(look, { bevel: wide * 0.4, turn }));
    }
    for (const i of [-2.7, 2.7]) add('block', x + c * i * 0.04 * size, y + 0.095 * size, z - s * i * 0.04 * size, 0.009 * size, 0.014 * size, 0.01 * size, paint(DARK, { bevel: 0.002, turn }));
  }
  TD.assets.define('banana', 'Banana Thrower', (add, foot, { wind, kick, a = 0, b = 0 }, colour, time, bob) => {
    // Pip under a wide straw hat, beside a wooden spoon as long as he is tall, with a banana in it.
    const swing = Math.min(1, kick), arm = -0.22 + 0.42 * swing - 0.05 * wind, high = 0.5 - 0.1 * wind + 0.14 * swing * (1 - swing) * 4;
    for (const t of [-1, 1]) {
      foot('block', 0, 0.13, t * 0.13, 0.2, 0.03, 0.022, own(T.banana, { bevel: 0.01 })); // the frame
      foot('block', 0, 0.24, t * 0.13, 0.03, 0.12, 0.018, paint(DARK, { bevel: 0.008 }));
      for (const x of [-0.16, 0.16]) foot('drum', x, 0.115, t * 0.155, 0.045, 0.014, 0.045, paint(BRASS, { bevel: 0.005 }));
    }
    foot('block', 0, 0.35, 0, 0.02, 0.018, 0.15, paint(BRASS, { bevel: 0.006 })); // the axle
    // The spoon, in four pieces from the axle to the bowl.
    for (let i = 0; i < 4; i++) { const k = (i + 0.5) / 4; add('block', arm * k, 0.35 + (high - 0.35) * k, 0, 0.036, 0.022, 0.024, light(T.banana, { bevel: 0.007 })); }
    add('drum', arm * 1.15, high + 0.01, 0, 0.085, 0.018, 0.085, own(T.banana, { bevel: 0.007 }));
    if (kick < 0.45) banana(add, arm * 1.15, high + 0.05, 0, 1 + 0.12 * a, { glow: [1, 0.72, 0.08], power: 1.2 + 1.6 * wind });
    // Pip himself, behind it all.
    const hop = 0.03 * swing;
    foot('drum', -0.05, 0.22 + hop, -0.24, 0.07, 0.09, 0.07, own(T.banana, { bevel: 0.022 }));
    foot('drum', -0.05, 0.345 + hop, -0.24, 0.055, 0.042, 0.055, paint(PALE, { bevel: 0.02 }));
    foot('drum', -0.05, 0.39 + hop, -0.24, 0.12, 0.01, 0.12, light(T.banana, { bevel: 0.004 }));
    foot('drum', -0.05, 0.415 + hop, -0.24, 0.06, 0.026, 0.06, light(T.banana, { bevel: 0.012 }));
    // A crate with the rest of them.
    foot('block', -0.03, 0.17, 0.25, 0.1, 0.06, 0.06, paint(COPPER, { bevel: 0.008 }));
    for (let i = 0; i < 2 + b; i++) banana(foot, -0.03, 0.235 + i * 0.026, 0.25 + (i % 2 ? 0.02 : -0.02), 0.8, own(T.banana), i * 0.35);
    add('gem', 0, 0.76 + bob, 0, 0.05, 0.08, 0.05, { glow: colour, power: 2.6 + 2 * wind, turn: time });
  });
  TD.assets.define('harpooner', 'Harpooner', (add, foot, { wind, kick, a = 0, b = 0 }, colour, time, bob) => {
    // A whalebone crossbow on a heavy post, with a harpoon longer than the unit that carries it.
    const shot = Math.min(1, kick), back = -0.1 * wind - 0.1 * shot, size = 1 + 0.12 * a, away = shot > 0.35;
    foot('drum', 0, 0.13, 0, 0.16, 0.045, 0.16, paint(DARK, { bevel: 0.016 }));
    foot('drum', 0, 0.25, 0, 0.065, 0.11, 0.065, own(T.harpooner, { bevel: 0.016 }));
    for (let i = 0; i < 4; i++) { const at = i * Math.PI / 2 + Math.PI / 4; foot('block', Math.cos(at) * 0.17, 0.11, -Math.sin(at) * 0.17, 0.07, 0.022, 0.028, own(T.harpooner, { bevel: 0.008, turn: at })); }
    add('block', -0.06 + back, 0.42, 0, 0.19, 0.05, 0.065, own(T.harpooner, { bevel: 0.02 }));
    add('block', -0.25 + back, 0.41, 0, 0.04, 0.075, 0.09, paint(DARK, { bevel: 0.016 }));
    // The bow: two ribs that bend back as it is drawn.
    for (const t of [-1, 1]) for (let i = 0; i < 4; i++) {
      const out = 0.07 + i * 0.065, bend = 0.1 - i * i * (0.014 + 0.01 * wind);
      add('block', bend + back * 0.5, 0.43 + i * 0.008, t * out, 0.022 - i * 0.003, 0.03 - i * 0.004, 0.038, light(T.harpooner, { bevel: 0.008, turn: t * (0.12 + i * 0.1) }));
    }
    for (const t of [-1, 1]) add('block', -0.06 - 0.1 * wind, 0.445, t * 0.13, 0.09, 0.005, 0.005, { glow: colour, power: 0.9 + 2 * wind, turn: t * 0.9 }); // the string
    if (!away) {
      add('block', 0.12 + back, 0.49, 0, 0.3, 0.014 * size, 0.014 * size, paint(BRASS, { bevel: 0.005 }));
      add('gem', 0.46 + back, 0.49, 0, 0.1 * size, 0.036 * size, 0.05 * size, { glow: SEA, power: 1.5 + 2.4 * wind });
      for (const t of [-1, 1]) add('block', 0.38 + back, 0.49, t * 0.035 * size, 0.035, 0.011, 0.014 * size, light(T.harpooner, { bevel: 0.003, turn: t * 0.6 }));
    }
    // The winch, with its rope on it.
    for (let i = 0; i < 3 + b; i++) foot('drum', -0.02, 0.17 + i * 0.03, 0.2, 0.075 - i % 2 * 0.012, 0.016, 0.075 - i % 2 * 0.012, i % 2 ? paint(COPPER, { bevel: 0.005 }) : light(T.harpooner, { bevel: 0.005 }));
    foot('block', -0.02 + Math.cos(time * (1 + 8 * wind)) * 0.05, 0.28 + b * 0.03, 0.2 + Math.sin(time * (1 + 8 * wind)) * 0.05, 0.012, 0.03, 0.012, paint(BRASS, { bevel: 0.004 }));
    add('gem', -0.1, 0.7 + bob, 0, 0.055, 0.085, 0.055, { glow: colour, power: 2.6 + 2 * wind, turn: time });
  });
  TD.assets.define('harmonica', 'Glass Harmonica', (add, foot, { wind, kick, a = 0, b = 0 }, colour, time, bob) => {
    // Seven glass bowls one inside the other, turning on a brass spindle, and two little hammers that ring them.
    const ring = Math.min(1, kick), glass = (type, more) => Object.assign({ layer: LAYER.glaze, tint: type, seed: 0.3 }, more);
    for (let i = 0; i < 3; i++) { const at = i * Math.PI * 2 / 3 + 0.5; foot('block', Math.cos(at) * 0.14, 0.13, -Math.sin(at) * 0.14, 0.09, 0.02, 0.024, own(T.harmonica, { bevel: 0.008, turn: at })); foot('gem', Math.cos(at) * 0.23, 0.11, -Math.sin(at) * 0.23, 0.03, 0.03, 0.03, BRASS); }
    foot('drum', 0, 0.2, 0, 0.036, 0.1, 0.036, paint(BRASS, { bevel: 0.01 }));
    foot('drum', 0, 0.285, 0, 0.07, 0.014, 0.07, own(T.harmonica, { bevel: 0.006 }));
    for (let i = 0; i < 5; i++) {
      const wide = (0.235 - i * 0.033) * (1 + 0.05 * ring * Math.sin(time * 40 + i)), y = 0.33 + i * 0.062;
      foot('drum', 0, y, 0, wide * 0.8, 0.018, wide * 0.8, i % 2 ? light(T.harmonica, { bevel: 0.008 }) : own(T.harmonica, { bevel: 0.008 }));
      foot('drum', 0, y + 0.024, 0, wide, 0.009, wide, { glow: i % 2 ? [1, 0.72, 0.9] : colour, power: 0.55 + 0.5 * wind + 1.9 * ring, bevel: 0.004 });
    }
    foot('drum', 0, 0.63, 0, 0.018, 0.04, 0.018, paint(BRASS, { bevel: 0.004 }));
    for (const t of [-1, 1]) {
      const at = time * 0.9 + (t > 0 ? 0 : Math.PI), near = 0.27 - 0.05 * ring;
      foot('block', Math.cos(at) * near, 0.44, -Math.sin(at) * near, 0.008, 0.1, 0.008, paint(BRASS, { bevel: 0.002 }));
      foot('gem', Math.cos(at) * (near - 0.02), 0.545, -Math.sin(at) * (near - 0.02), 0.026, 0.026, 0.026, { glow: GOLD, power: 1.4 + 2 * ring });
    }
    foot('gem', 0, 0.76 + bob, 0, 0.055, 0.085, 0.055, { glow: colour, power: 2.6 + 2 * Math.max(wind, ring), turn: time });
  });

  // ---- what upgrades add to a unit -----------------------------------------
  // DRESS[type][path][tier - 1](add, foot, pose, time) puts on everything that one tier brings with it, on top
  // of the small changes in the recipes above. Each tier is a thing of its own, so what somebody bought can be
  // read off the board: the first adds a tool, the second changes the outline, the third is a spectacle, and the
  // fourth (CROWNS, below) can be told from across the board.
  const round = (n, r, turn, each) => { for (let i = 0; i < n; i++) { const at = turn + i * Math.PI * 2 / n; each(Math.cos(at) * r, -Math.sin(at) * r, at, i); } };
  const VINE = [0.2, 1, 0.34], ICE_BLUE = [0.5, 0.86, 1], ROSY = [1, 0.5, 0.82];
  const DRESS = [
    [ // Lamplighter
      [
        (add) => { add('drum', -0.19, 0.3, 0, 0.055, 0.08, 0.055, paint(COPPER, { bevel: 0.014 })); add('block', -0.19, 0.3, 0, 0.06, 0.014, 0.06, { glow: GOLD, power: 1.3 }); add('block', -0.19, 0.41, 0, 0.015, 0.035, 0.015, paint(BRASS)); },
        (add, foot, pose, time) => { for (const t of [-1, 1]) for (let i = 0; i < 3; i++) foot('drum', -0.16 + i * 0.02, 0.105 + i * 0.024, t * 0.22, 0.05, 0.01, 0.05, { glow: GOLD, power: 1 + 0.3 * Math.sin(time * 3 + i), bevel: 0.004 }); },
        (add, foot, pose, time) => round(6, 0.27, time * 0.7, (x, z, at, i) => { const y = 0.66 + 0.04 * Math.sin(time * 2 + i); foot('gem', x, y, z, 0.034, 0.05, 0.034, { glow: i % 2 ? GOLD : AMBER, power: 2.6 }); foot('drum', x, y + 0.05, z, 0.026, 0.006, 0.026, BRASS); }),
      ],
      [
        (add) => { add('gem', 0.13, 0.13, 0.13, 0.062, 0.062, 0.062, paint(DARK)); add('drum', 0.13, 0.13, 0.13, 0.058, 0.01, 0.058, paint(BRASS, { bevel: 0.004 })); },
        (add, foot) => { for (const t of [-1, 1]) foot('block', 0, 0.13, t * 0.085, 0.1, 0.05, 0.055, paint(COPPER, { bevel: 0.016 })); add('block', -0.14, 0.27, 0, 0.018, 0.16, 0.15, own(T.lamplighter, { bevel: 0.008 })); add('block', -0.155, 0.27, 0, 0.012, 0.13, 0.03, paint(BRASS)); },
        (add, foot, pose, time) => {
          round(8, 0.27, 0.2, (x, z, at, i) => { const up = 0.5 + 0.5 * Math.sin(time * 9 + i * 2.3); foot('gem', x, 0.13 + 0.03 * up, z, 0.035, 0.07 + 0.045 * up, 0.035, { glow: i % 2 ? EMBER : AMBER, power: 1.8 + up, turn: at }); });
          for (let i = 0; i < 3; i++) { const t = (time * 0.9 + i / 3) % 1; add('gem', 0.13 + 0.03 * Math.sin(time * 5 + i), 0.72 + t * 0.26, 0.13, 0.04 * (1 - t), 0.07 * (1 - t), 0.04 * (1 - t), { glow: EMBER, power: 3 }); }
        },
      ],
    ],
    [ // Bulwark
      [
        (add, foot, { kick, wind }) => { const x = 0.25 + 0.14 * kick - 0.08 * wind; add('block', x, 0.3, 0, 0.018, 0.17, 0.125, own(T.bulwark, { bevel: 0.01 })); for (const y of [0.18, 0.42]) for (const t of [-1, 1]) add('gem', x + 0.02, y, t * 0.09, 0.018, 0.022, 0.022, { glow: GOLD, power: 1.2 }); },
        (add, foot) => { for (const t of [-1, 1]) { foot('drum', -0.04, 0.27, t * 0.285, 0.065, 0.18, 0.065, own(T.bulwark, { bevel: 0.01 })); foot('drum', -0.04, 0.46, t * 0.285, 0.08, 0.022, 0.08, light(T.bulwark, { bevel: 0.008 })); for (let i = 0; i < 4; i++) { const at = i * Math.PI / 2; foot('block', -0.04 + Math.cos(at) * 0.06, 0.5, t * 0.285 + Math.sin(at) * 0.06, 0.02, 0.025, 0.02, light(T.bulwark, { bevel: 0.005 })); } } },
        (add, foot, { kick, wind }, time) => { const x = 0.27 + 0.14 * kick - 0.08 * wind, beat = 1.6 + 0.9 * Math.sin(time * 3); add('block', x, 0.32, 0, 0.012, 0.12, 0.034, { glow: VINE, power: beat }); add('block', x, 0.34, 0, 0.012, 0.034, 0.1, { glow: VINE, power: beat }); round(8, 0.285, time * 0.3, (px, pz, at, i) => foot('gem', px, 0.14 + 0.07 * (i % 3), pz, 0.035, 0.05, 0.035, i % 2 ? { layer: LAYER.glaze, tint: TINT.verdigris, turn: at } : { glow: VINE, power: 1.2, turn: at })); },
      ],
      [
        (add, foot, { kick }) => { add('block', 0.02 + 0.2 * kick, 0.4, 0.27, 0.15, 0.018, 0.018, paint(COPPER, { bevel: 0.006 })); add('block', 0.17 + 0.2 * kick, 0.4, 0.27, 0.05, 0.075, 0.055, paint(DARK, { bevel: 0.014 })); add('block', 0.225 + 0.2 * kick, 0.4, 0.27, 0.01, 0.06, 0.045, { glow: GOLD, power: 1.2 }); },
        (add, foot, { kick }) => { for (const [x, z, h] of [[0.33, 0, 0.1], [0.3, 0.13, 0.075], [0.3, -0.13, 0.075]]) foot('gem', x, 0.1 + 0.05 * kick, z, 0.045, h * (1 + 0.6 * kick), 0.045, light(T.bulwark)); },
        (add, foot, { kick, wind }, time) => { const s = Math.min(1, kick), x = -0.16 + 0.42 * s, y = 0.78 + 0.08 * wind - 0.34 * s; add('block', (x - 0.16) / 2, (y + 0.3) / 2, 0, 0.018, (y - 0.3) / 2 + 0.02, 0.018, paint(COPPER, { bevel: 0.006 })); add('block', x, y, 0, 0.17, 0.075, 0.1, paint(DARK, { bevel: 0.022 })); for (const t of [-1, 1]) { add('block', x + t * 0.16, y, 0, 0.022, 0.09, 0.115, own(T.bulwark, { bevel: 0.01 })); add('block', x + t * 0.09, y, 0, 0.014, 0.079, 0.104, { glow: GOLD, power: 2 + 0.8 * Math.sin(time * 5) + 3 * s }); } },
      ],
    ],
    [ // Lookout
      [
        (add, foot, pose, time) => { add('drum', -0.03, 0.44, -0.19, 0.07, 0.045, 0.07, paint(DARK, { bevel: 0.012 })); round(5, 0.05, time * 3, (x, z) => add('gem', -0.03 + x, 0.5, -0.19 + z, 0.014, 0.022, 0.014, { glow: GOLD, power: 1.4 })); },
        (add) => { add('block', 0.02, 0.67, -0.02, 0.13, 0.035, 0.035, own(T.lookout, { bevel: 0.012 })); add('block', 0.15, 0.67, -0.02, 0.022, 0.058, 0.058, paint(BRASS, { bevel: 0.014 })); add('gem', 0.175, 0.67, -0.02, 0.03, 0.05, 0.05, { glow: CYAN, power: 2.6 }); for (const t of [-1, 1]) add('gem', -0.08, 0.72, -0.02 + t * 0.075, 0.03, 0.075, 0.014, light(T.lookout)); },
        (add, foot, { kick, wind }) => { const back = -0.05 * wind - 0.13 * kick; for (const t of [-1, 1]) { add('block', 0.14 + back, 0.43, t * 0.245, 0.27, 0.036, 0.036, own(T.lookout, { bevel: 0.01, turn: -t * 0.12 })); add('block', 0.15 + back, 0.47, t * 0.244, 0.24, 0.009, 0.014, { glow: GOLD, power: 1.8 + 2 * wind, turn: -t * 0.12 }); add('block', 0.41 + back, 0.43, t * 0.215, 0.018, 0.05, 0.05, paint(BRASS, { bevel: 0.008 })); add('block', -0.05, 0.43, t * 0.18, 0.04, 0.03, 0.06, paint(DARK, { bevel: 0.008 })); } },
      ],
      [
        (add, foot, { kick, wind, b }) => { const x = 0.15 + 2 * (0.2 + 0.03 * b) - 0.05 * wind - 0.13 * kick; add('block', x, 0.47, 0, 0.035, 0.052, 0.1, own(T.lookout, { bevel: 0.01 })); for (const t of [-1, 1]) add('block', x, 0.47, t * 0.085, 0.022, 0.06, 0.008, { glow: CYAN, power: 1.4 }); },
        (add, foot, { kick, wind }, time) => { const back = -0.05 * wind - 0.13 * kick; for (let i = 0; i < 3; i++) { const size = 0.088 + 0.007 * Math.sin(time * 6 - i * 1.4); for (const t of [-1, 1]) { add('block', 0.18 + i * 0.13 + back, 0.47 + t * size, 0, 0.014, 0.009, size, { glow: CYAN, power: 1.8 + 2 * wind }); add('block', 0.18 + i * 0.13 + back, 0.47, t * size, 0.014, size, 0.009, { glow: CYAN, power: 1.8 + 2 * wind }); } } },
        (add, foot, { kick, wind, b }, time) => { const x = 0.24 + 2 * (0.2 + 0.03 * b) - 0.05 * wind - 0.13 * kick; add('gem', x, 0.47, 0, 0.13, 0.075, 0.075, { glow: GOLD, power: 2.4 + 2.5 * wind }); for (const t of [-1, 1]) { add('gem', x - 0.08, 0.47, t * 0.1, 0.11, 0.02, 0.055, { glow: GOLD, power: 1.5 }); add('gem', -0.2, 0.6, t * 0.16, 0.14, 0.13, 0.016, light(T.lookout, { turn: t * 0.5 })); add('gem', -0.24, 0.72, t * 0.2, 0.05, 0.09, 0.014, { glow: CYAN, power: 1.6, turn: t * 0.5 }); } round(3, 0.16, time * 3, (px, pz) => add('gem', x - 0.22, 0.47 + px, pz, 0.022, 0.022, 0.022, { glow: GOLD, power: 3 })); },
      ],
    ],
    [ // Kiln Mortar
      [
        (add, foot, { wind }, time) => round(6, 0.213, 0.5, (x, z, at, i) => foot('block', x, 0.155, z, 0.008, 0.034, 0.034, { glow: EMBER, power: 1.2 + 1.6 * wind + 0.5 * Math.sin(time * 4 + i), turn: at })),
        (add, foot) => { for (const t of [-1, 1]) { foot('drum', -0.17, 0.17, t * 0.22, 0.075, 0.075, 0.075, own(T.mortar, { bevel: 0.03 })); foot('drum', -0.17, 0.25, t * 0.22, 0.045, 0.014, 0.045, light(T.mortar, { bevel: 0.006 })); foot('gem', -0.17, 0.28, t * 0.22, 0.03, 0.03, 0.03, { glow: EMBER, power: 1.6 }); } },
        (add, foot, pose, time) => { foot('drum', 0, 0.1, 0, 0.285, 0.014, 0.285, { glow: EMBER, power: 1.1 + 0.3 * Math.sin(time * 2.4), bevel: 0.006 }); round(7, 0.275, time * 0.25, (x, z, at) => foot('block', x, 0.108, z, 0.045, 0.022, 0.04, paint(DARK, { bevel: 0.008, turn: at }))); for (let i = 0; i < 4; i++) { const t = (time * 0.55 + i / 4) % 1, at = i * 1.9; foot('gem', Math.cos(at) * 0.25, 0.14 + t * 0.5, Math.sin(at) * 0.25, 0.026 * (1 - t), 0.045 * (1 - t), 0.026 * (1 - t), { glow: EMBER, power: 3 }); } },
      ],
      [
        (add, foot, { wind }, time) => { for (let i = 0; i < 4; i++) add('block', -0.24 - 0.01 * i, 0.24 + i * 0.05, -0.05 + 0.02 * (i % 2), 0.012, 0.03, 0.012, light(T.mortar, { bevel: 0.004 })); const s = 0.03 + 0.012 * Math.sin(time * 21); add('gem', -0.28, 0.45, -0.04, s, s, s, { glow: GOLD, power: 3 + 2 * wind, turn: time * 9 }); },
        (add, foot) => { for (const t of [-1, 1]) { add('drum', 0.02, 0.27, t * 0.26, 0.045, 0.075, 0.045, own(T.mortar, { bevel: 0.01 })); add('drum', 0.02, 0.35, t * 0.26, 0.055, 0.012, 0.055, paint(BRASS, { bevel: 0.005 })); add('drum', 0.02, 0.364, t * 0.26, 0.033, 0.004, 0.033, { glow: EMBER, power: 2 }); } },
        (add, foot, { kick }, time) => { foot('drum', 0, 0.24, 0, 0.3, 0.014, 0.3, paint(BRASS, { bevel: 0.005 })); round(6, 0.27, time * 0.9 + kick, (x, z, at, i) => { foot('drum', x, 0.31, z, 0.042, 0.075, 0.042, i % 2 ? light(T.mortar, { bevel: 0.01 }) : own(T.mortar, { bevel: 0.01 })); foot('drum', x, 0.39, z, 0.031, 0.006, 0.031, { glow: EMBER, power: 2.2 + 2 * kick }); }); },
      ],
    ],
    [ // Stargazer
      [
        (add, foot, pose, time) => { foot('drum', 0.2, 0.12, -0.15, 0.085, 0.022, 0.085, paint(BRASS, { bevel: 0.008 })); round(3, 0.04, 0.4, (x, z, at, i) => foot('gem', 0.2 + x, 0.17, -0.15 + z, 0.032, 0.046, 0.032, { glow: PEAR, power: 1.3 + 0.4 * Math.sin(time * 2 + i) })); },
        (add, foot, pose, time) => round(7, 0.2, time * 0.25, (x, z, at, i) => { foot('gem', x, 0.34 + 0.015 * Math.sin(time * 2 + i), z, 0.095, 0.02, 0.05, { glow: ROSY, power: 0.8, turn: at }); foot('gem', x * 1.3, 0.36, z * 1.3, 0.024, 0.024, 0.024, { glow: PEAR, power: 1.8 }); }),
        (add, foot, pose, time) => { const y = 0.97 + 0.02 * Math.sin(time * 1.7); foot('gem', 0, y, 0, 0.1, 0.1, 0.1, { glow: PEAR, power: 1.9, turn: time * 0.6 }); foot('gem', 0, y + 0.1, 0, 0.055, 0.08, 0.055, { glow: PEAR, power: 1.9, turn: time * 0.6 }); round(5, 0.24, -time * 0.8, (x, z, at, i) => foot('gem', x, y - 0.05 + 0.05 * Math.sin(time * 2 + i * 1.3), z, 0.03, 0.044, 0.03, { glow: i % 2 ? PEAR : ROSY, power: 2.2 })); },
      ],
      [
        (add, foot, pose, time) => round(6, 0.13, time * 0.5, (x, z) => add('gem', 0.24, 0.49 + x, z, 0.014, 0.026, 0.026, { glow: ICE_BLUE, power: 1.8 })),
        (add, foot, { kick }, time) => { for (const [x, y, z, s] of [[0.38, 0.6, 0.09, 0.05], [0.42, 0.42, -0.1, 0.045], [0.44, 0.53, -0.03, 0.06], [0.36, 0.37, 0.1, 0.035]]) add('gem', x + 0.07 * kick, y + 0.015 * Math.sin(time * 2 + x * 30), z, s * 0.35, s * 1.5, s * 0.7, { glow: ICE_BLUE, power: 1.1 + 1.8 * kick, turn: time * 0.8 + z * 20 }); },
        (add, foot, { kick }, time) => { round(9, 0.27, 0, (x, z, at, i) => foot('gem', x, 0.17, z, 0.034, (0.1 + 0.05 * (i % 3)) * (1 + 0.25 * kick), 0.034, { glow: FROST, power: 1 + kick, turn: at })); round(6, 0.2, -time * 0.6, (x, z) => add('block', 0.3, 0.52 + x, z, 0.007, 0.03, 0.03, { glow: FROST, power: 2 })); },
      ],
    ],
    [ // Tide Pusher
      [
        (add, foot, { kick }, time) => { for (let i = -1; i <= 1; i++) foot('gem', 0.3 + 0.05 * kick, 0.12 + 0.015 * Math.sin(time * 4 + i * 2), i * 0.11, 0.055, 0.055, 0.06, { glow: SEA, power: 1.2 + kick }); },
        (add, foot, pose, time) => { round(10, 0.285, time * 0.9, (x, z, at, i) => foot('gem', x, 0.12 + 0.025 * Math.sin(at * 3 + time * 3), z, 0.05, 0.03, 0.03, { glow: i % 2 ? SEA : ICE_BLUE, power: 1.4, turn: at })); for (const t of [-1, 1]) add('drum', -0.2, 0.52, t * 0.12, 0.045, 0.06, 0.045, { glow: SEA, power: 1 }); },
        (add, foot, { kick }, time) => { const y = 0.34, x = 0.28 + 0.1 * kick; add('block', x, y, 0, 0.02, 0.17, 0.022, paint(DARK, { bevel: 0.006 })); add('block', x, y + 0.1, 0, 0.018, 0.018, 0.1, paint(DARK, { bevel: 0.006 })); for (const t of [-1, 1]) { add('gem', x, y - 0.12, t * 0.1, 0.03, 0.05, 0.085, light(T.tide)); add('gem', x, y - 0.06, t * 0.18, 0.024, 0.06, 0.03, { glow: SEA, power: 2 }); } add('gem', x + 0.03, y, 0, 0.026, 0.045, 0.045, { glow: GOLD, power: 2.4 }); round(6, 0.3, -time * 1.5, (px, pz, at, i) => foot('gem', px, 0.5 + 0.1 * Math.sin(time * 2 + i), pz, 0.028, 0.045, 0.028, { glow: SEA, power: 2.4 })); },
      ],
      [
        (add) => { for (const t of [-1, 1]) add('gem', -0.18, 0.42, t * 0.17, 0.12, 0.1, 0.014, light(T.tide, { turn: t * 0.6 })); },
        (add, foot, { kick, wind }, time) => { for (const t of [-1, 1]) { add('block', 0.18, 0.22, t * 0.19, 0.09, 0.024, 0.024, paint(BRASS, { bevel: 0.008 })); for (let i = 0; i < 3; i++) { const go = (time * 1.6 + i / 3) % 1; add('gem', 0.28 + go * 0.16, 0.22 + 0.03 * Math.sin(i * 4), t * 0.19, 0.022 * (1 - go), 0.022 * (1 - go), 0.022 * (1 - go), { glow: ICE_BLUE, power: 1.6 + 2 * kick }); } } },
        (add, foot, { kick }, time) => { for (let i = 0; i < 6; i++) { const at = -time * 6 - kick * 6 + i * Math.PI / 3; add('gem', -0.25, 0.44 + Math.sin(at) * 0.13, Math.cos(at) * 0.13, 0.014, 0.03 + 0.075 * Math.abs(Math.sin(at)), 0.03 + 0.075 * Math.abs(Math.cos(at)), i % 2 ? light(T.tide) : { glow: SEA, power: 1.5 }); } for (let i = 0; i < 12; i++) { const at = i * Math.PI / 6; add('block', -0.25, 0.44 + Math.sin(at) * 0.25, Math.cos(at) * 0.25, 0.018, 0.026, 0.036, paint(BRASS, { bevel: 0.006 })); } add('gem', -0.27, 0.44, 0, 0.03, 0.045, 0.045, { glow: GOLD, power: 2.4 }); },
      ],
    ],
    [ // Banana Thrower
      [
        (add, foot, pose, time) => { for (const t of [-1, 1]) banana(foot, 0.14, 0.19, t * 0.2, 1, { glow: [1, 0.7, 0.06], power: 0.9 }, t * 0.5 + 0.1 * Math.sin(time * 2)); },
        (add) => { add('block', -0.17, 0.3, 0, 0.022, 0.16, 0.1, own(T.banana, { bevel: 0.01 })); for (let i = 0; i < 4; i++) add('drum', -0.17, 0.2 + i * 0.065, 0, 0.055, 0.012, 0.055, paint(BRASS, { bevel: 0.005 })); add('block', -0.17, 0.48, 0, 0.03, 0.022, 0.15, light(T.banana, { bevel: 0.008 })); },
        (add, foot, { kick }, time) => round(7, 0.26, time * 1.1 + kick, (x, z, at, i) => banana(foot, x, 0.62 + 0.05 * Math.sin(time * 2.4 + i * 1.7), z, 0.95, i % 2 ? own(T.banana) : { glow: [1, 0.72, 0.08], power: 1.6 }, at + Math.PI / 2)),
      ],
      [
        (add, foot) => round(4, 0.27, 0.8, (x, z, at) => { foot('drum', x, 0.105, z, 0.03, 0.012, 0.03, light(T.banana, { bevel: 0.004 })); for (let k = 0; k < 3; k++) { const way = at + k * 2.1; foot('block', x + Math.cos(way) * 0.045, 0.102, z - Math.sin(way) * 0.045, 0.036, 0.008, 0.018, own(T.banana, { bevel: 0.003, turn: way })); } }),
        (add, foot, pose, time) => { for (const t of [-1, 1]) for (let i = 0; i < 3; i++) { const go = (time * 0.8 + i / 3) % 1; foot('block', 0.02 + go * 0.3, 0.12, t * 0.24, 0.045, 0.01, 0.016, { glow: [1, 0.8, 0.2], power: 1.7 * (1 - go), turn: -t * 0.5 }); foot('block', 0.02 + go * 0.3, 0.12, t * 0.21, 0.045, 0.01, 0.016, { glow: [1, 0.8, 0.2], power: 1.7 * (1 - go), turn: t * 0.5 }); } foot('block', 0.2, 0.15, 0, 0.1, 0.012, 0.09, light(T.banana, { bevel: 0.005 })); },
        (add, foot, { kick }, time) => round(9, 0.28, -time * 0.4, (x, z, at, i) => { const up = 0.5 + 0.5 * Math.sin(time * 10 + i * 2.1); foot('gem', x, 0.14 + 0.03 * up, z, 0.034, 0.075 + 0.05 * up + 0.05 * kick, 0.034, { glow: i % 3 ? EMBER : [1, 0.75, 0.1], power: 2 + up }); }),
      ],
    ],
    [ // Harpooner
      [
        (add, foot, { kick }) => { if (kick < 0.35) for (const t of [-1, 1]) add('gem', 0.42, 0.49, t * 0.075, 0.08, 0.016, 0.036, { glow: SEA, power: 1.5, turn: -t * 0.5 }); for (const t of [-1, 1]) add('gem', -0.24, 0.5, t * 0.07, 0.04, 0.05, 0.03, light(T.harpooner)); },
        (add, foot, pose, time) => { for (const t of [-1, 1]) { const y = 0.24 + 0.012 * Math.sin(time * 2 + t); foot('block', 0.1, y + 0.07, t * 0.24, 0.012, 0.07, 0.012, paint(BRASS, { bevel: 0.004 })); foot('block', 0.13, y, t * 0.24, 0.04, 0.014, 0.014, paint(BRASS, { bevel: 0.004 })); foot('gem', 0.17, y + 0.035, t * 0.24, 0.016, 0.045, 0.016, { glow: GOLD, power: 1.5 }); } add('block', 0.02, 0.5, 0, 0.1, 0.03, 0.08, own(T.harpooner, { bevel: 0.01 })); },
        (add, foot, { wind, kick }, time) => { // the jaws of something very large, and a light deep inside them
          const open = 0.05 * wind + 0.05 * kick;
          for (const t of [-1, 1]) for (let i = 0; i < 5; i++) { add('gem', 0.02 + i * 0.075, 0.6 + open + i * 0.008, t * (0.15 - i * 0.018), 0.026, 0.075, 0.022, light(T.harpooner)); add('gem', 0.02 + i * 0.075, 0.33 - open * 0.5, t * (0.17 - i * 0.018), 0.022, 0.05, 0.02, light(T.harpooner)); }
          add('gem', -0.02, 0.72 + open, 0, 0.2, 0.07, 0.15, own(T.harpooner)); for (const t of [-1, 1]) add('gem', 0.1, 0.74 + open, t * 0.1, 0.03, 0.034, 0.03, { glow: SEA, power: 3.2 + Math.sin(time * 3) });
          add('gem', -0.3, 0.5, 0, 0.1, 0.05, 0.18, own(T.harpooner)); },
      ],
      [
        (add, foot, { wind }, time) => { foot('drum', -0.06, 0.2, -0.22, 0.085, 0.016, 0.085, paint(BRASS, { bevel: 0.005 })); round(4, 0.085, time * (1.2 + 7 * wind), (x, z, at) => foot('block', -0.06 + x, 0.2, -0.22 + z, 0.03, 0.013, 0.014, light(T.harpooner, { bevel: 0.004, turn: at }))); foot('gem', -0.06, 0.235, -0.22, 0.03, 0.03, 0.03, { glow: GOLD, power: 1.3 }); },
        (add, foot, { kick }) => { if (kick < 0.35) for (const t of [-1, 1]) { add('block', 0.12, 0.44, t * 0.115, 0.24, 0.011, 0.011, paint(BRASS, { bevel: 0.004 })); add('gem', 0.38, 0.44, t * 0.115, 0.07, 0.026, 0.034, { glow: SEA, power: 1.5 }); } round(8, 0.265, 0, (x, z, at, i) => foot('block', x, 0.105 + 0.012 * (i % 2), z, 0.014, 0.013, 0.1, light(T.harpooner, { bevel: 0.005, turn: at }))); },
        (add, foot, { kick }, time) => { // a net of light in the air round it, with the catch in it
          for (let k = 0; k < 2; k++) round(8, 0.3 - 0.05 * k, time * (k ? -0.5 : 0.5), (x, z, at, i) => { foot('block', x, 0.34 + 0.24 * k + 0.02 * Math.sin(time * 2 + i), z, 0.007, 0.007, 0.11 - 0.02 * k, { glow: SEA, power: 1.9 + 2 * kick, turn: at }); foot('gem', x, 0.34 + 0.24 * k, z, 0.02, 0.02, 0.02, { glow: GOLD, power: 1.8 }); });
          round(3, 0.17, time * 1.3, (x, z, at, i) => foot('gem', x, 0.84 + 0.03 * Math.sin(time * 3 + i), z, 0.06, 0.03, 0.02, { glow: i % 2 ? ICE_BLUE : SEA, power: 2, turn: at + Math.PI / 2 })); },
      ],
    ],
    [ // Glass Harmonica
      [
        (add, foot) => { for (const [x, z, h] of [[0.2, 0.18, 0.07], [-0.2, 0.18, 0.1], [0.02, -0.27, 0.085]]) { foot('drum', x, 0.105, z, 0.045, 0.008, 0.045, light(T.harmonica, { bevel: 0.003 })); foot('drum', x, 0.105 + h / 2, z, 0.01, h / 2, 0.01, light(T.harmonica, { bevel: 0.002 })); foot('drum', x, 0.105 + h + 0.03, z, 0.045, 0.035, 0.045, { glow: ROSY, power: 1, bevel: 0.01 }); } },
        (add, foot, { kick }, time) => round(6, 0.285, 0.3, (x, z, at, i) => { const h = 0.09 + 0.03 * i + 0.03 * Math.max(0, Math.sin(time * 3 - i)) + 0.03 * kick; foot('drum', x, 0.09 + h, z, 0.026, h, 0.026, i % 2 ? own(T.harmonica, { bevel: 0.007 }) : light(T.harmonica, { bevel: 0.007 })); foot('drum', x, 0.095 + 2 * h, z, 0.03, 0.008, 0.03, { glow: GOLD, power: 1.5 + 2 * kick, bevel: 0.003 }); }), // organ pipes
        (add, foot, { kick }, time) => round(5, 0.29, time * 0.8, (x, z, at, i) => { // notes that dance round it
          const y = 0.74 + 0.09 * Math.sin(time * 2.2 + i * 1.3) + 0.05 * kick; foot('gem', x, y, z, 0.042, 0.03, 0.032, { glow: i % 2 ? GOLD : ROSY, power: 2.6, turn: at }); foot('block', x + Math.cos(at) * 0.03, y + 0.065, z - Math.sin(at) * 0.03, 0.007, 0.065, 0.007, { glow: i % 2 ? GOLD : ROSY, power: 2, turn: at }); foot('block', x + Math.cos(at) * 0.055, y + 0.125, z - Math.sin(at) * 0.055, 0.03, 0.012, 0.007, { glow: i % 2 ? GOLD : ROSY, power: 2, turn: at }); }),
      ],
      [
        (add, foot, { kick }, time) => round(8, 0.255, -time * 0.5, (x, z, at) => foot('block', x, 0.35, z, 0.008, 0.012, 0.085, { glow: GOLD, power: 1.1 + 2.5 * kick, turn: at })),
        (add, foot, { kick }) => round(4, 0.25, Math.PI / 4, (x, z, at) => { foot('block', x, 0.17, z, 0.016, 0.08, 0.016, paint(BRASS, { bevel: 0.005 })); for (let i = 0; i < 3; i++) foot('drum', x * (1 + i * 0.09), 0.26 + i * 0.03, z * (1 + i * 0.09), 0.03 + i * 0.022, 0.014, 0.03 + i * 0.022, i === 2 ? { glow: ROSY, power: 1 + 2 * kick, bevel: 0.005 } : own(T.harmonica, { bevel: 0.005 })); }), // four horns
        (add, foot, { kick }, time) => { const y = 1.02 + 0.03 * Math.sin(time * 1.8); foot('gem', 0, y, 0, 0.1, 0.19, 0.1, { glow: ROSY, power: 1.9 + 3 * kick, turn: time * 0.9 }); round(6, 0.19, -time * 1.2, (x, z, at, i) => foot('gem', x, y - 0.06 + 0.04 * (i % 2), z, 0.026, 0.075, 0.026, { glow: i % 2 ? ICE_BLUE : ROSY, power: 2.2, turn: at })); },
      ],
    ],
  ];
  // The fourth tier of both paths, by type: the biggest thing a unit can wear, to be known from across the board.
  const CROWNS = [
    [ // Lamplighter: a ring of lanterns on four tall poles; the head of a dragon that breathes fire
      (add, foot, pose, time) => {
        round(4, 0.29, Math.PI / 4, (x, z) => { foot('block', x, 0.45, z, 0.012, 0.36, 0.012, paint(COPPER, { bevel: 0.004 })); foot('gem', x, 0.84, z, 0.03, 0.045, 0.03, BRASS); });
        round(8, 0.29, time * 0.35, (x, z, at, i) => { const y = 0.74 + 0.03 * Math.sin(time * 2 + i * 1.6); foot('drum', x, y + 0.055, z, 0.032, 0.008, 0.032, own(T.lamplighter, { bevel: 0.003 })); foot('drum', x, y, z, 0.04, 0.045, 0.04, { glow: i % 2 ? ROSY : GOLD, power: 1.9, bevel: 0.018 }); });
        add('gem', 0, 1.02, 0, 0.1, 0.13, 0.1, { glow: GOLD, power: 2.8 + 0.5 * Math.sin(time * 4), turn: time });
      },
      (add, foot, { kick }, time) => {
        const jaw = 0.02 + 0.05 * Math.min(1, kick);
        add('block', 0.2, 0.86, 0, 0.13, 0.055, 0.085, own(T.lamplighter, { bevel: 0.022 }));
        add('block', 0.24, 0.79 - jaw, 0, 0.1, 0.02, 0.07, light(T.lamplighter, { bevel: 0.01 }));
        for (const t of [-1, 1]) { add('gem', 0.19, 0.9, t * 0.075, 0.03, 0.03, 0.02, { glow: EMBER, power: 3.4 }); add('gem', 0.06, 0.96, t * 0.07, 0.1, 0.03, 0.022, light(T.lamplighter, { turn: t * 0.4 })); }
        for (let i = 0; i < 4; i++) add('gem', 0.05 - i * 0.075, 0.9 - i * 0.07, 0, 0.045, 0.08 - i * 0.01, 0.018, { glow: EMBER, power: 1.5 });
        for (let i = 0; i < 4; i++) { const go = (time * 1.5 + i / 4) % 1; add('gem', 0.34 + go * 0.24, 0.82 - go * 0.06, 0.05 * Math.sin(i * 2 + time * 7), 0.07 * (1 - go) + 0.01, 0.055 * (1 - go) + 0.01, 0.055 * (1 - go) + 0.01, { glow: i % 2 ? EMBER : AMBER, power: 3 }); }
      },
    ],
    [ // Bulwark: a gatehouse with its bars down; two fists as big as itself
      (add, foot, { kick, wind }, time) => {
        const x = 0.24 + 0.1 * kick - 0.06 * wind;
        for (const t of [-1, 1]) { add('block', x, 0.44, t * 0.27, 0.06, 0.36, 0.06, own(T.bulwark, { bevel: 0.014 })); add('block', x, 0.82, t * 0.27, 0.075, 0.022, 0.075, light(T.bulwark, { bevel: 0.008 })); add('gem', x, 0.93, t * 0.27, 0.06, 0.11, 0.06, { glow: GOLD, power: 1.5 }); }
        add('block', x, 0.72, 0, 0.045, 0.05, 0.22, light(T.bulwark, { bevel: 0.012 }));
        for (let i = -2; i <= 2; i++) add('block', x + 0.02, 0.4, i * 0.08, 0.01, 0.28, 0.01, { glow: i % 2 ? VINE : GOLD, power: 1.1 + 0.4 * Math.sin(time * 3 + i) });
      },
      (add, foot, { kick, wind }, time) => {
        const s = Math.min(1, kick), x = 0.2 - 0.1 * wind + 0.2 * s, y = 0.5 + 0.12 * wind - 0.28 * s;
        for (const t of [-1, 1]) {
          add('block', x, y, t * 0.31, 0.12, 0.11, 0.09, own(T.bulwark, { bevel: 0.03 }));
          for (let i = -1; i <= 1; i++) add('gem', x + 0.12, y + i * 0.06, t * 0.31, 0.035, 0.032, 0.07, { glow: GOLD, power: 1.5 + 3 * s });
          add('block', x - 0.17, y - 0.02, t * 0.28, 0.08, 0.04, 0.04, paint(COPPER, { bevel: 0.012 }));
        }
        round(7, 0.33, time * 0.5, (px, pz, at, i) => foot('gem', px, 0.13 + 0.05 * s + 0.02 * Math.sin(time * 3 + i), pz, 0.05, 0.05 + 0.05 * s, 0.03, i % 2 ? light(T.bulwark, { turn: at }) : { glow: GOLD, power: 1.4, turn: at }));
      },
    ],
    [ // Lookout: seven eyes in the air round it; a second rail above and below, with a comet in its mouth
      (add, foot, { wind }, time) => round(7, 0.3, time * 0.8, (x, z, at, i) => {
        const y = 0.78 + 0.12 * Math.sin(time * 1.6 + i * 1.9);
        foot('gem', x, y, z, 0.05, 0.05, 0.05, own(T.lookout, { turn: at })); foot('gem', x * 1.14, y, z * 1.14, 0.022, 0.032, 0.032, { glow: i % 2 ? GOLD : CYAN, power: 2.6 + 2 * wind, turn: at });
        foot('block', x, y + 0.06, z, 0.004, 0.03, 0.05, light(T.lookout, { turn: at }));
      }),
      (add, foot, { kick, wind, b }, time) => {
        const back = -0.05 * wind - 0.16 * kick, long = 0.24 + 0.03 * b, tip = 0.14 + 2 * long + back;
        for (const t of [-1, 1]) { add('block', 0.12 + long + back, 0.47 + t * 0.13, 0, long, 0.022, 0.04, own(T.lookout, { bevel: 0.01 })); add('block', 0.12 + long + back, 0.47 + t * 0.102, 0, long * 0.95, 0.006, 0.022, { glow: CYAN, power: 2 + 2 * wind }); }
        add('gem', tip, 0.47, 0, 0.1, 0.1, 0.1, { glow: GOLD, power: 2.6 + 3 * wind, turn: time * 2 });
        for (let i = 0; i < 5; i++) { const go = (time * 1.2 + i / 5) % 1; add('gem', tip - 0.1 - go * 0.5, 0.47 + 0.14 * Math.sin(i * 2.5), 0.14 * Math.cos(i * 2.5), 0.06 * (1 - go), 0.018 * (1 - go), 0.018 * (1 - go), { glow: i % 2 ? CYAN : GOLD, power: 2.6 }); }
      },
    ],
    [ // Kiln Mortar: the cone of a volcano; a crown of rockets
      (add, foot, { wind, kick }, time) => {
        for (let i = 0; i < 4; i++) foot('drum', 0, 0.13 + i * 0.07, 0, 0.32 - i * 0.03, 0.036, 0.32 - i * 0.03, paint(i % 2 ? DARK : { layer: LAYER.brick, seed: 0.3 }, { bevel: 0.016 }));
        round(6, 0.275, 0.3, (x, z, at, i) => { for (let k = 0; k < 3; k++) foot('block', x * (1.1 - k * 0.1), 0.14 + k * 0.08, z * (1.1 - k * 0.1), 0.014, 0.036, 0.024, { glow: k ? AMBER : EMBER, power: 1.8 + 0.8 * Math.sin(time * 2.6 + i + k) + 1.5 * wind, turn: at, bevel: 0.004 }); });
        for (let i = 0; i < 7; i++) { const go = (time * 0.7 + i / 7) % 1, at = i * 2.4, r = 0.06 + 0.26 * go; foot('gem', 0.1 + Math.cos(at) * r, 0.68 + 1.5 * go * (1 - go) + 0.1 * kick, Math.sin(at) * r, 0.045 * (1 - go), 0.045 * (1 - go), 0.045 * (1 - go), { glow: i % 2 ? EMBER : AMBER, power: 3.2 }); }
      },
      (add, foot, { kick }, time) => {
        round(8, 0.3, time * 0.3 + kick * 0.4, (x, z, at, i) => {
          const y = 0.5 + 0.02 * Math.sin(time * 3 + i) + 0.06 * Math.min(1, kick);
          foot('drum', x, y, z, 0.032, 0.11, 0.032, i % 2 ? own(T.mortar, { bevel: 0.01 }) : light(T.mortar, { bevel: 0.01 })); foot('gem', x, y + 0.14, z, 0.036, 0.06, 0.036, { glow: [GOLD, ROSY, ICE_BLUE, EMBER][i % 4], power: 1.8 });
          foot('gem', x, y - 0.14 - 0.01 * Math.sin(time * 20 + i), z, 0.018, 0.04, 0.018, { glow: EMBER, power: 2.8 });
        });
        for (let i = 0; i < 9; i++) { const go = (time * 0.6 + (i % 3) / 3) % 1, at = i * 2.1; foot('gem', Math.cos(at) * 0.34 * go, 0.98 + 0.12 * Math.sin(i) * go, Math.sin(at) * 0.34 * go, 0.026 * (1 - go), 0.026 * (1 - go), 0.026 * (1 - go), { glow: [GOLD, ROSY, ICE_BLUE][i % 3], power: 3 }); }
      },
    ],
    [ // Stargazer: a crescent moon hung with pears; a crown of ice behind a snowflake
      (add, foot, pose, time) => {
        for (let i = 0; i <= 10; i++) { const at = Math.PI * (0.35 + i * 0.13), thick = 0.05 * Math.sin((i + 0.6) / 11.2 * Math.PI) + 0.012; foot('block', -0.1, 1.06 + Math.sin(at) * 0.25, Math.cos(at) * 0.25, 0.03, thick, thick, { glow: PEAR, power: 1.7, bevel: 0.01 }); }
        round(5, 0.3, time * 0.4, (x, z, at, i) => { const y = 0.62 + 0.03 * Math.sin(time * 1.8 + i); foot('block', x, y + 0.1, z, 0.004, 0.07, 0.004, BRASS); foot('gem', x, y, z, 0.045, 0.07, 0.045, { glow: i % 2 ? ROSY : PEAR, power: 2.1, turn: at }); });
      },
      (add, foot, { kick }, time) => {
        round(8, 0.28, time * 0.2, (x, z, at, i) => foot('gem', x, 0.74 + 0.04 * (i % 2), z, 0.036, (i % 2 ? 0.13 : 0.2) * (1 + 0.15 * kick), 0.036, { glow: i % 2 ? ICE_BLUE : FROST, power: 1.3 + kick, turn: at }));
        for (let i = 0; i < 6; i++) { const at = i * Math.PI / 3 + time * 0.4; for (let k = 1; k <= 3; k++) { const r = k * 0.062, s = 0.034 - k * 0.006; add('gem', 0.42 + 0.04 * kick, 0.52 + Math.sin(at) * r, Math.cos(at) * r, 0.012, s, s, { glow: FROST, power: 1.8 + 1.6 * kick }); } }
      },
    ],
    [ // Tide Pusher: a wave that curls over its head; a whirlwind it stands in
      (add, foot, { kick }, time) => {
        const go = Math.min(1, kick);
        for (let i = -2; i <= 2; i++) for (let k = 0; k < 5; k++) {
          const at = 0.5 + k * 0.52 + 0.06 * Math.sin(time * 2 + i), r = 0.34 - 0.025 * k, s = 0.085 - 0.008 * k;
          add('gem', 0.02 - Math.cos(at) * r + 0.12 * go, 0.36 + Math.sin(at) * (0.42 + 0.03 * Math.sin(time * 2.4 + i * 1.3)) + k * 0.05, i * 0.125, s, s, 0.075, k === 4 ? { glow: FROST, power: 1.9 } : i % 2 ? own(T.tide) : { glow: SEA, power: 0.9 + 0.2 * k });
        }
      },
      (add, foot, { kick }, time) => {
        for (let k = 0; k < 6; k++) round(6, 0.16 + 0.036 * k, time * (5 - 0.55 * k) + kick * 3 + k * 0.5, (x, z, at, i) => foot('block', x, 0.16 + k * 0.165, z, 0.011, 0.016, 0.05 + 0.007 * k, { glow: i % 3 ? ICE_BLUE : SEA, power: 1.3 + 0.16 * k + kick, turn: at, bevel: 0.004 }));
        add('gem', 0, 1.12, 0, 0.07, 0.07, 0.07, { glow: GOLD, power: 2.6, turn: time * 2 });
      },
    ],
    [ // Banana Thrower: a whole tree of them; a banana split with a cherry on top
      (add, foot, { kick }, time) => {
        foot('drum', -0.2, 0.6, 0, 0.032, 0.48, 0.032, paint(COPPER, { bevel: 0.01 }));
        for (let i = 0; i < 7; i++) { const at = i * Math.PI * 2 / 7 + 0.05 * Math.sin(time * 1.7 + i); for (let k = 1; k <= 3; k++) foot('gem', -0.2 + Math.cos(at) * k * 0.11, 1.1 - k * k * 0.014 + 0.02 * k, -Math.sin(at) * k * 0.11, 0.085, 0.014, 0.036, { layer: LAYER.glaze, tint: TINT.verdigris, turn: at }); }
        round(6, 0.13, time * 0.5 + kick, (x, z, at, i) => banana(foot, -0.2 + x, 0.94 - 0.04 * (i % 2), z, 1.35, i % 2 ? own(T.banana) : { glow: [1, 0.72, 0.08], power: 1.4 }, at));
      },
      (add, foot, { kick }, time) => {
        const y = 0.86 + 0.02 * Math.sin(time * 1.9) + 0.04 * Math.min(1, kick);
        foot('drum', 0, y - 0.12, 0, 0.05, 0.05, 0.05, light(T.banana, { bevel: 0.012 })); foot('drum', 0, y - 0.05, 0, 0.26, 0.03, 0.14, light(T.banana, { bevel: 0.014 }));
        [ROSY, [1, 0.92, 0.72], [0.55, 0.3, 0.16]].forEach((glow, i) => foot('gem', (i - 1) * 0.14, y + 0.06, 0, 0.1, 0.1, 0.1, { glow, power: 1 }));
        for (const t of [-1, 1]) banana(foot, 0, y, t * 0.13, 2.6, { glow: [1, 0.72, 0.08], power: 1.2 });
        foot('gem', 0, y + 0.19, 0, 0.045, 0.045, 0.045, { glow: [1, 0.06, 0.05], power: 2.6 });
        round(6, 0.3, -time, (x, z, at, i) => foot('gem', x, y - 0.1 + 0.06 * Math.sin(time * 3 + i * 2), z, 0.02, 0.03, 0.02, { glow: i % 2 ? EMBER : GOLD, power: 2.6, turn: at }));
      },
    ],
    [ // Harpooner: an anchor with a moon in it; a fan of harpoons and a net of floats
      (add, foot, { wind, kick }, time) => {
        const y = 0.86 + 0.02 * Math.sin(time * 1.5);
        add('block', -0.2, y, 0, 0.028, 0.3, 0.035, own(T.harpooner, { bevel: 0.01 })); add('block', -0.2, y + 0.2, 0, 0.024, 0.024, 0.16, paint(BRASS, { bevel: 0.008 }));
        for (let i = -4; i <= 4; i++) { const at = i * 0.27; add('block', -0.2, y - 0.3 + (1 - Math.cos(at)) * 0.24, Math.sin(at) * 0.28, 0.026, 0.034, 0.046, i % 2 ? light(T.harpooner, { bevel: 0.01 }) : own(T.harpooner, { bevel: 0.01 })); }
        for (const t of [-1, 1]) add('gem', -0.2, y - 0.1, t * 0.27, 0.03, 0.09, 0.055, { glow: SEA, power: 2 + 2 * wind });
        add('gem', -0.17, y + 0.33, 0, 0.05, 0.08, 0.08, { glow: [0.9, 0.94, 1], power: 2 + 2 * wind + kick });
      },
      (add, foot, { kick }, time) => {
        if (kick < 0.35) for (const t of [-1, 1]) for (let i = 1; i <= 2; i++) { add('block', 0.06, 0.52 + i * 0.07, t * i * 0.08, 0.24, 0.011, 0.011, paint(BRASS, { bevel: 0.004, turn: -t * i * 0.13 })); add('gem', 0.32 - i * 0.02, 0.52 + i * 0.07, t * (i * 0.08 + 0.035 * i), 0.075, 0.026, 0.036, { glow: SEA, power: 1.8, turn: -t * i * 0.13 }); }
        for (let k = 0; k < 3; k++) round(8, 0.32 - 0.07 * k * k * 0.5, time * 0.35 + k * 0.39, (x, z, at, i) => { foot('gem', x, 0.66 + 0.15 * k + 0.02 * Math.sin(time * 2 + i), z, 0.026, 0.026, 0.026, i % 2 ? light(T.harpooner) : { glow: GOLD, power: 1.9 }); foot('block', x, 0.66 + 0.15 * k, z, 0.006, 0.006, 0.1 - 0.02 * k, { glow: SEA, power: 1.5 + kick, turn: at }); });
      },
    ],
    [ // Glass Harmonica: an organ as high as a house; rings of sound that never fade
      (add, foot, { kick, wind }, time) => {
        for (let i = -4; i <= 4; i++) { const at = Math.PI + i * 0.27, high = 0.44 - 0.045 * Math.abs(i) + 0.03 * Math.max(0, Math.sin(time * 4 - i)) * (0.4 + Math.min(1, kick)), x = Math.cos(at) * 0.31, z = -Math.sin(at) * 0.31; foot('drum', x, 0.12 + high, z, 0.034, high, 0.034, i % 2 ? own(T.harmonica, { bevel: 0.01 }) : light(T.harmonica, { bevel: 0.01 })); foot('drum', x, 0.13 + 2 * high, z, 0.04, 0.01, 0.04, { glow: GOLD, power: 1.7 + 2 * kick, bevel: 0.003 }); foot('gem', x, 0.22 + 2 * high, z, 0.02, 0.035, 0.02, { glow: i % 2 ? ROSY : GOLD, power: 2.2 + 2 * wind }); }
      },
      (add, foot, { kick }, time) => {
        for (let k = 0; k < 4; k++) { const go = (time * 0.28 + k / 4) % 1, r = 0.12 + 0.24 * go; round(12, r, time * (k % 2 ? 0.7 : -0.7), (x, z, at, i) => foot('block', x, 0.62 + 0.55 * go, z, 0.007, 0.01, r * 0.24, { glow: i % 3 ? ROSY : ICE_BLUE, power: (1.6 + 2.4 * Math.min(1, kick)) * (1 - go * go), turn: at, bevel: 0.002 })); }
        for (let i = 0; i < 3; i++) foot('gem', 0, 1.02 + 0.1 * i, 0, 0.07 - 0.016 * i, 0.07, 0.07 - 0.016 * i, { glow: i % 2 ? GOLD : ROSY, power: 2.2 + 2 * kick, turn: time * (i % 2 ? 1 : -1) });
      },
    ],
  ];
  CROWNS.forEach((two, type) => two.forEach((put, path) => DRESS[type][path].push(put)));

  // ---- upgrading: a unit takes itself apart and locks together as something more --------------------
  // By type, how its parts move while it is open: out from the middle, sideways, ahead and back, up, how far round
  // it they swing (1 is a quarter turn), and whether flat ones turn over.
  const MORPH = [
    { out: 0.05, side: 0.02, ahead: 0, up: 0.7, round: 1, flip: 1 },          // Lamplighter: a telescope, upwards
    { out: 0.02, side: 0.2, ahead: 0.03, up: 0.1, round: 0, flip: 1 },        // Bulwark: splits down the middle like a gate
    { out: 0, side: 0.05, ahead: 0.2, up: 0.25, round: 0, flip: 1 },          // Lookout: the barrel runs out both ways
    { out: 0.15, side: 0, ahead: 0, up: 0.45, round: 1, flip: 0 },            // Kiln Mortar: the rings come off one by one
    { out: 0.13, side: 0, ahead: 0, up: 0.35, round: 2, flip: 1 },            // Stargazer: everything swings round the lens
    { out: 0.04, side: 0.14, ahead: 0.08, up: 0.2, round: 1, flip: 1 },       // Tide Pusher: the wheel opens like a flower
    { out: 0.03, side: 0.11, ahead: 0.1, up: 0.5, round: 0, flip: 1 },        // Banana Thrower: the spoon folds out of its crate
    { out: 0, side: 0.16, ahead: 0.12, up: 0.3, round: 0, flip: 1 },          // Harpooner: the bow spreads
    { out: 0.03, side: 0, ahead: 0, up: 1.05, round: 2, flip: 0 },            // Glass Harmonica: the bowls lift off, each turning its own way
  ];
  const share = (v) => Math.max(0, Math.min(1, v)), glide = (v) => { const s = share(v); return s * s * (3 - 2 * s); };
  // From 0 to 1 in n clicks: a quick move, a stop, the next quick move.
  const clicks = (v, n) => { const f = share(v) * n, i = Math.min(n - 1, Math.floor(f)); return (i + glide((f - i) * 1.8)) / n; };
  // Puts parts where they are at moment t (0 to 1) of the change: each unlocks in its turn, slides out, turns over in
  // two clicks, and shuts again, the last ones just before the end.
  function morphed(put, type, t) {
    const m = MORPH[type];
    let n = 0;
    return (shape, x, y, z, hx, hy, hz, look) => {
      const i = n++, late = i * 0.618 % 1, k = glide((t - 0.02 - 0.16 * late) / 0.14) * (1 - glide((t - 0.58 - 0.22 * late) / 0.13));
      const over = m.flip && i % 3 !== 1 ? clicks((t - 0.16 - 0.12 * late) / 0.48, 2) * Math.PI : 0, c = Math.abs(Math.cos(over)), s = Math.abs(Math.sin(over));
      if (k <= 0 && s < 0.001) { put(shape, x, y, z, hx, hy, hz, look); return; }
      const far = Math.hypot(x, z), odd = i % 2 ? 1 : -1, dx = far > 0.03 ? x / far : odd * 0.7, dz = far > 0.03 ? z / far : (i % 4 < 2 ? 0.7 : -0.7);
      const swing = k * m.round * odd * Math.PI / 2, cs = Math.cos(swing), sn = Math.sin(swing);
      const px = x * cs + z * sn + (dx * m.out + (x < 0 ? -1 : 1) * m.ahead * (0.4 + 1.4 * Math.abs(x))) * k, pz = z * cs - x * sn + (dz * m.out + (z < -0.01 ? -1 : z > 0.01 ? 1 : odd) * m.side) * k;
      put(shape, px, 0.09 + (y - 0.09) * (1 + m.up * k), pz, hx * (1 - 0.1 * k), hy * c + hz * s, hz * c + hy * s, swing ? Object.assign({}, look, { turn: (look.turn || 0) + swing }) : look);
    };
  }
  // What is new folds out of the middle part by part: first long, then wide, then thick, a little too far, and in.
  function unfolding(put, t) {
    let n = 0;
    return (shape, x, y, z, hx, hy, hz, look) => {
      const at = share((t - 0.4 - Math.min(0.26, n++ * 0.022)) / 0.24);
      if (at <= 0) return;
      const u = at - 1, snap = 1 + 2.7 * u * u * u + 1.7 * u * u, out = glide(at * 1.25);
      put(shape, x * (0.15 + 0.85 * out) * (0.9 + 0.1 * snap), 0.3 + (y - 0.3) * out, z * (0.15 + 0.85 * out) * (0.9 + 0.1 * snap), Math.max(0.002, hx * share(at * 2.2)), Math.max(0.002, hy * Math.max(0, snap)), Math.max(0.002, hz * share(at * 1.5)), look);
    };
  }

  // Everything a unit has bought, on the unit. fresh: [path, tier] for what it is getting right now, and morph: how
  // far it is with that, 0 to 1. What it has already moves along with the rest of it.
  function dress(type, add, foot, pose, time) {
    const { a = 0, b = 0, fresh, morph } = pose;
    [a, b].forEach((tiers, path) => {
      for (let tier = 1; tier <= tiers; tier++) {
        const isNew = morph && fresh && fresh[0] === path && fresh[1] === tier;
        DRESS[type][path][tier - 1](isNew ? unfolding(add, morph) : morph ? morphed(add, type, morph) : add, isNew ? unfolding(foot, morph) : morph ? morphed(foot, type, morph) : foot, pose, time);
      }
    });
  }

  TD.assets.define('gate', 'Red doors', (scene, tile, x, z) => scene.addGate(tile, x, z));
  for (const [name, label] of [['kiln', 'First Kiln'], ['ear', 'The Ear'], ['tree', 'Glass Pear Tree'], ['clock', 'Sky Clock'], ['lamp', "Lamplighter's Post"], ['boat', 'Salt Boat'],
    ['lighthouse', 'Harbour Lighthouse'], ['bell', 'Flood Bell']]) {
    TD.assets.define(name, label, (scene, tile, x, z) => scene.quietly(() => scene.addLandmark(tile, x, z)));
  }

  // ---- instance list -----------------------------------------------------
  class Instances {
    constructor(capacity) { this.capacity = capacity; this.data = new Float32Array(capacity * 16); this.count = 0; }
    // turn and kind, when given, count instead of the ones in look. Runs hundreds of times a frame, so
    // it makes nothing that has to be cleaned up.
    add(x, y, z, hx, hy, hz, look, turn, kind) {
      if (this.count >= this.capacity) return;
      const o = look || PLAIN, d = this.data, i = this.count++ * 16, glow = o.glow, power = o.power === undefined ? 1 : o.power;
      d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = turn === undefined ? o.turn || 0 : turn;
      d[i + 4] = hx; d[i + 5] = hy; d[i + 6] = hz; d[i + 7] = o.bevel === undefined ? Math.min(0.015, hx * 0.4, hy * 0.4, hz * 0.4) : o.bevel;
      d[i + 8] = o.layer === undefined ? LAYER.metal : o.layer; d[i + 9] = kind === undefined ? o.kind || 0 : kind;
      d[i + 10] = o.seed || 0; d[i + 11] = o.edges || 0;
      d[i + 12] = glow ? glow[0] * power : 0; d[i + 13] = glow ? glow[1] * power : 0; d[i + 14] = glow ? glow[2] * power : 0;
      d[i + 15] = o.tint || 0; // a TINT on props, the district on tiles
    }
  }

  // ---- swapped-in models and pictures --------------------------------------
  // iForm: how wide, how tall, -1 to mirror. A picture (uFlat 1) stands upright along uAcross: across
  // your view for the picture, across the sunlight for its shadow, so both show its whole outline.
  const CAST_VS = TD.GLSL.HEAD + `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec3 aTone;
layout(location = 4) in vec4 iPos;
layout(location = 5) in vec4 iForm;
layout(location = 6) in vec4 iCell;
uniform mat4 uViewProj;
uniform mat4 uLight;
uniform vec3 uAcross;
uniform vec3 uKey;
uniform float uFlat;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vShadow;
out vec3 vTone;
out vec2 vUv;
void main() {
  vec3 p, n;
  if (uFlat > 0.5) {
    p = uAcross * (aPos.x * iForm.x * iForm.z) + vec3(0.0, aPos.y * iForm.y, 0.0);
    n = vec3(0.0, 1.0, 0.0);
  } else {
    float c = cos(iPos.w), s = sin(iPos.w);
    p = vec3(c * aPos.x + s * aPos.z, aPos.y, -s * aPos.x + c * aPos.z) * iForm.y;
    n = vec3(c * aNormal.x + s * aNormal.z, aNormal.y, -s * aNormal.x + c * aNormal.z);
  }
  vWorld = p + iPos.xyz;
  // A picture is lit as one piece, from just in front of it, or its own shadow would cut it in half.
  vec3 from = uFlat > 0.5 ? iPos.xyz + vec3(0.0, 0.35, 0.0) + uKey * 0.6 : vWorld + n * 0.03;
  vShadow = (uLight * vec4(from, 1.0)).xyz * 0.5 + 0.5;
  vNormal = n;
  vTone = aTone;
  vUv = mix(iCell.xy, iCell.zw, aUv);
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;
  const CAST_SHADOW_FS = TD.GLSL.HEAD + `
in vec2 vUv;
uniform sampler2D uImage;
void main() { if (texture(uImage, vUv).a < 0.5) discard; }`;
  const CAST_FS = TD.GLSL.HEAD + `
precision highp sampler2DShadow;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vShadow;
in vec3 vTone;
in vec2 vUv;
uniform sampler2D uImage;
uniform sampler2DShadow uShadow;
uniform vec3 uKey;
uniform vec3 uEye;
uniform float uFlat;
out vec4 outColour;
` + TD.GLSL.FINISH + `
void main() {
  vec4 c = texture(uImage, vUv);
  if (c.a < 0.5) discard;
  vec3 base = pow(c.rgb / c.a, vec3(2.2)) * vTone;
  vec3 N = normalize(vNormal), V = normalize(uEye - vWorld);
  if (dot(N, V) < 0.0) N = -N;
  float sun = textureLod(uShadow, vec3(vShadow.xy, vShadow.z - 0.001), 0.0) * (uFlat > 0.5 ? 0.5 : max(dot(N, uKey), 0.0));
  vec3 light = base * (vec3(1.0, 0.92, 0.84) * 2.2 * sun + mix(vec3(0.30, 0.24, 0.34), vec3(0.62, 0.66, 0.84), N.y * 0.5 + 0.5));
  if (uFlat < 0.5) light += vec3(0.62, 0.72, 0.90) * pow(max(1.0 - dot(N, V), 0.0), 3.0) * 0.4;
  outColour = vec4(finish(light), 0.0);
}`;
  // Two triangles, one tile wide and tall, feet at 0. Same layout as a model: place, normal, uv, tone.
  const CARD = new Float32Array([[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].flatMap(([x, y]) => [x - 0.5, y, 0, 0, 1, 0, x, 1 - y, 1, 1, 1]));

  // Counts every draw call the game makes, for the corner counter.
  function countCalls(gl) {
    if (gl.tally) return gl.tally;
    const tally = gl.tally = { calls: 0 };
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const draw = gl[name].bind(gl);
      gl[name] = (...args) => { tally.calls++; draw(...args); };
    }
    return tally;
  }

  function build(gl, vertex, fragment) {
    const make = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const vs = make(gl.VERTEX_SHADER, vertex), fs = make(gl.FRAGMENT_SHADER, fragment);
    const program = gl.createProgram();
    gl.attachShader(program, vs); gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error('Shader problem: ' + (gl.getShaderInfoLog(vs) || '') + (gl.getShaderInfoLog(fs) || '') + (gl.getProgramInfoLog(program) || ''));
    }
    const at = {};
    const total = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < total; i++) {
      const name = gl.getActiveUniform(program, i).name;
      at[name.replace('[0]', '')] = gl.getUniformLocation(program, name);
    }
    return { program, at };
  }

  class SceneRenderer {
    constructor(canvas, board) {
      // Edges are smoothed off screen, in post.js.
      const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL 2 is not available');
      this.canvas = canvas; this.gl = gl; this.board = board;
      this.tally = countCalls(gl);
      this.drawCalls = 0;         // in the last picture
      this.unitSize = UNIT_SIZE;
      this.casts = new Map();     // image -> a swapped-in model on the graphics chip
      this.props = [];            // landmarks and gates that are swapped
      this.assetsAt = TD.assets.version;
      this.lamps = [];
      this.markers = new Map();
      // The first six are for the houses round the edge (town.js) only, and have a program of their own.
      this.solid = { box: new Instances(11000), wedge: new Instances(900), arch: new Instances(1100), disc: new Instances(400), post: new Instances(1300), knob: new Instances(2600), block: new Instances(3200), drum: new Instances(1200), gem: new Instances(2200) };
      this.moving = { block: new Instances(8000), drum: new Instances(3600), gem: new Instances(4200) };
      this.ghost = { block: new Instances(700), drum: new Instances(400), gem: new Instances(300) };
      this.turns = -1; this.turnedAt = -100; // how often the turntables have turned, and when they last did
      this.glows = new Float32Array(MAX_GLOWS * GLOW_SIZE); this.glowCount = 0;
      this.unitLamps = [];
      this.airGlows = [];
      this.sparkSpots = [];       // where sparks rise from
      this.unitViews = new Map(); // tile -> how its unit is shown right now
      this.trapViews = new Map(); // tile -> its trap: which sort, since when it lies there, when it last went off
      this.since = {};            // when the hologram and the brackets last changed tile
      this.paths = board.paths();
      this.laid = board.version;  // which way the sluices stood when the lanes were laid out
      this.barriers = [];         // by sluice: which way it stands, and since when
      this.rungAt = -100;         // when the Flood Bell was last rung
      this.out = 1;               // 1 while the townspeople are out, 0 once they have run inside
      this.lastTime = 0;
      this.busy = 0;             // eases to 1 while a wave is on
      this.frugal = false;        // set on slow devices: fewer looks at each texture, less light in the air, less rain
      this.lean = false;          // frugal, or the Graphics choice asks for the same
      this.smooth = true;         // whether edges are smoothed at all
      this.baked = false;         // whether the town's shadows are up to date
      // A browser without the graphics card does all of this on the processor, which is slow whatever we leave out.
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      this.software = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
      this.layOut();
      this.setUp();
    }

    // ---- turn board state into static shapes ------------------------------
    layOut() {
      const board = this.board, block = this.solid.block;
      const w = board.cols, d = board.rows;

      // Nearest first, so what they hide behind them is never painted.
      for (const tile of board.tiles.slice().reverse()) {
        const x = tile.c + 0.5, z = tile.r + 0.5;
        const table = tile.spins >= 0, top = table ? tile.height - 0.14 : tile.height; // the plate of a turntable lies on it, see drawTables
        const middle = (top + board.floor) / 2, half = (top - board.floor) / 2, pit = tile.kind === 'pit';
        const road = tile.kind === 'lane', wide = road ? 0.5 : 0.485; // the lanes have no gaps: they are one road
        block.add(x, middle, z, wide, half, wide, {
          bevel: road ? 0.004 : 0.045,
          layer: pit ? LAYER.slate : TILE_LAYER[tile.kind] || FLOORS[tile.zone][tile.kind === 'ground' ? 1 : 0],
          kind: KIND[pit ? 'ground' : tile.kind === 'blocked' ? 'high' : tile.kind],
          seed: tile.seed, edges: tile.edges, tint: pit ? 0 : tile.zone,
          glow: [tile.dirX, tile.dirZ, tile.toGoal],
        });
        if (tile.kind === 'gate') this.addProp('gate', tile, x, z);
        if (tile.kind === 'goal') this.addGoal(x, z);
        if (tile.landmark) this.addProp(tile.landmark, tile, x, z);
        if (!table && (tile.kind === 'high' || tile.kind === 'blocked')) this.addTrims(tile, x, z);
        if (pit) this.addPit(x, z);
      }
      for (const sluice of board.sluices) this.addSluice(sluice);

      // The houses round the edge, the quay below them and the roofs behind.
      TD.layTown(board, this.solid, this.airGlows);

      // The mist underneath. Kept last: the shadow pass leaves it out.
      this.solid.box.add(w / 2, -1.5, d / 2, 40, 0.2, 40, { bevel: 0, layer: LAYER.slate, kind: KIND.table });
    }

    // A landmark or gate, by its name in the registry.
    addProp(name, tile, x, z) {
      const asset = TD.assets.get(name);
      if (asset.kind === 'built') { asset.make(this, tile, x, z); return; }
      // Swapped: keep its lights and sparks, leave out its blocks.
      const solid = this.solid;
      this.solid = { box: NOWHERE, wedge: NOWHERE, arch: NOWHERE, disc: NOWHERE, post: NOWHERE, knob: NOWHERE, block: NOWHERE, drum: NOWHERE, gem: NOWHERE };
      TD.assets.built(name)(this, tile, x, z);
      this.solid = solid;
      if (name === 'clock') this.clockSpot = null;
      this.props.push({ asset, x, y: tile.height, z, angle: name === 'gate' ? 0 : -Math.PI / 4 }); // landmarks face the viewer
    }

    // Someone picked another look: lay the board out again, and forget the old models.
    takeAssets() {
      if (this.assetsAt === TD.assets.version) return;
      this.assetsAt = TD.assets.version;
      this.baked = false;
      const gl = this.gl;
      this.layAgain();
      for (const cast of this.casts.values()) {
        gl.deleteVertexArray(cast.vao); gl.deleteTexture(cast.texture);
        gl.deleteBuffer(cast.mesh); gl.deleteBuffer(cast.buffer);
      }
      this.casts.clear();
    }

    layAgain() {
      const gl = this.gl;
      for (const list of Object.values(this.solid)) list.count = 0;
      this.lamps = []; this.airGlows = []; this.sparkSpots = []; this.props = [];
      this.paths = this.board.paths();
      this.laid = this.board.version;
      this.layOut();
      for (const batch of this.batches) {
        if (!batch.still) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.list.data);
      }
    }

    // Another map, drawn by the same programs and into the same buffers.
    setBoard(board) {
      this.board = board;
      this.unitViews.clear(); this.trapViews.clear(); this.markers.clear();
      this.turns = -1; this.turnedAt = -100;
      this.since = {}; this.barriers = []; this.unitLamps = [];
      this.clockSpot = this.goalSpot = null;
      this.rungAt = -100;
      this.sunAt = ''; this.baked = false; // the sunlight has to fit another slab
      this.mapHeights();
      this.layAgain();
      this.swarm.setBoard(board);
    }

    // Puts a swapped-in model or picture on the graphics chip, the first time it is needed.
    castOf(asset) {
      const image = asset.image, known = this.casts.get(image);
      if (known) return known;
      const gl = this.gl, flat = asset.kind === 'sheet', data = flat ? CARD : asset.vertices;
      const cast = { flat, corners: data.length / 11, data: new Float32Array(CASTS * CAST_SIZE), count: 0 };
      const attach = (sizes, first, each) => {
        let offset = 0;
        const stride = sizes.reduce((a, b) => a + b, 0) * 4;
        sizes.forEach((size, i) => {
          gl.enableVertexAttribArray(first + i);
          gl.vertexAttribPointer(first + i, size, gl.FLOAT, false, stride, offset);
          gl.vertexAttribDivisor(first + i, each);
          offset += size * 4;
        });
      };
      cast.vao = gl.createVertexArray();
      gl.bindVertexArray(cast.vao);
      cast.mesh = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, cast.mesh);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      attach([3, 3, 2, 3], 0, 0);
      cast.buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, cast.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, cast.data, gl.DYNAMIC_DRAW);
      attach([4, 4, 4], 4, 1);
      gl.bindVertexArray(null);

      cast.texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, cast.texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.plain(gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 3); // further down, neighbours in the sheet run together
      this.casts.set(image, cast);
      return cast;
    }

    // One swapped-in thing for this picture. pose: 0 resting, 1 drawing back, 2 firing.
    addCast(asset, x, y, z, angle, pose) {
      const cast = this.castOf(asset), d = cast.data;
      if (cast.count >= CASTS) return;
      let wide = 1, tall = 1, mirror = 1, cell = [0, 0, 1, 1];
      if (cast.flat) {
        const { right, fwd } = this.rig, ax = Math.cos(angle), az = -Math.sin(angle); // the way it faces
        const back = ax * fwd[0] + az * fwd[2] > 0.05, column = Math.min(asset.columns - 1, pose), row = asset.from + (back && asset.sides > 1 ? 1 : 0);
        wide = asset.wide; tall = asset.tall;
        mirror = ax * right[0] + az * right[2] < -0.02 ? -1 : 1;
        cell = [column / asset.columns, row / asset.rows, (column + 1) / asset.columns, (row + 1) / asset.rows];
      }
      d.set([x, y, z, angle, wide, tall, mirror, 0, ...cell], cast.count++ * CAST_SIZE);
    }

    // shadows: into the shadow map, standing across the sunlight instead of across the view.
    drawCasts(rig, shadows, exposure) {
      const gl = this.gl;
      if (![...this.casts.values()].some((cast) => cast.count)) return;
      const { program, at } = shadows ? this.prog.castShadow : this.prog.cast;
      gl.useProgram(program);
      gl.disable(gl.CULL_FACE);
      gl.uniformMatrix4fv(at.uViewProj, false, shadows ? this.lightMatrix : rig.viewProj);
      gl.uniform3fv(at.uAcross, shadows ? M.norm([this.key[2], 0, -this.key[0]]) : rig.right);
      if (!shadows) {
        gl.uniformMatrix4fv(at.uLight, false, this.lightMatrix);
        gl.uniform3fv(at.uKey, this.key);
        gl.uniform3fv(at.uEye, rig.eye);
        gl.uniform2f(at.uRes, this.canvas.width, this.canvas.height);
        gl.uniform1f(at.uExposure, exposure);
        gl.uniform1i(at.uShadow, 2);
      }
      gl.uniform1i(at.uImage, 5);
      gl.activeTexture(gl.TEXTURE5);
      for (const cast of this.casts.values()) {
        if (!cast.count) continue;
        gl.bindTexture(gl.TEXTURE_2D, cast.texture);
        gl.uniform1f(at.uFlat, cast.flat ? 1 : 0);
        gl.bindVertexArray(cast.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, cast.corners, cast.count);
      }
      gl.bindVertexArray(null);
      gl.enable(gl.CULL_FACE);
    }

    addGate(tile, x, z) {
      const block = this.solid.block, drum = this.solid.drum, gx = x - 0.28;
      for (const s of [-1, 1]) {
        block.add(gx, 0.5, z + s * 0.4, 0.09, 0.52, 0.07, { bevel: 0.022, seed: tile.seed + s * 0.2 });
        block.add(gx + 0.02, 0.06, z + s * 0.4, 0.13, 0.08, 0.08, { bevel: 0.02, layer: LAYER.concrete, seed: 0.5 });
        block.add(gx + 0.094, 0.56, z + s * 0.4, 0.01, 0.36, 0.018, { glow: RED, power: 4 });
        drum.add(gx, 1.24, z + s * 0.34, 0.045, 0.05, 0.045, { glow: RED, power: 3 });
      }
      block.add(gx, 1.1, z, 0.12, 0.09, 0.478, { bevel: 0.025, layer: LAYER.hazard, seed: 0.1 });
      // A keystone, bolts, and the cable that nobody remembers plugging in.
      block.add(gx + 0.02, 1.13, z, 0.13, 0.12, 0.09, { bevel: 0.03, ...DARK });
      block.add(gx + 0.155, 1.13, z, 0.006, 0.05, 0.04, { glow: RED, power: 3 });
      for (const s of [-1, 1]) {
        for (const y of [0.24, 0.9]) block.add(gx + 0.01, y, z + s * 0.4, 0.105, 0.02, 0.085, { bevel: 0.006, tint: TINT.copper });
        block.add(gx - 0.1, 0.55, z + s * 0.3, 0.012, 0.5, 0.012, { ...DARK });
        block.add(gx, 1.33, z + s * 0.2, 0.007, 0.14, 0.007, { ...DARK });
      }
      this.lamps.push({ at: [x + 0.15, 0.5, z], colour: [1.7, 0.15, 0.08] });
      this.airGlows.push([gx, 0.52, z, 3, 0.33, 0.49, 0, ...RED, 0.42]);
      this.airGlows.push([x, 0.5, z, 0, 1.25, 1.25, 0, ...RED, 0.30]);
      this.sparkSpots.push({ at: [gx + 0.05, 0.05, z, 0], colour: [1, 0.24, 0.08] });
    }

    addGoal(x, z) {
      const block = this.solid.block, drum = this.solid.drum;
      drum.add(x, 0.03, z, 0.33, 0.05, 0.33, { bevel: 0.02, seed: 0.3 });
      drum.add(x, 0.09, z, 0.265, 0.025, 0.265, { glow: BLUE, power: 2.6 });
      drum.add(x, 0.13, z, 0.235, 0.035, 0.235, { bevel: 0.015, seed: 0.6 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        block.add(x + sx * 0.4, 0.13, z + sz * 0.4, 0.05, 0.16, 0.05, { bevel: 0.014, seed: 0.4 });
        block.add(x + sx * 0.4, 0.305, z + sz * 0.4, 0.034, 0.02, 0.034, { glow: BLUE, power: 3 });
      }
      this.goalSpot = [x, z];
      this.lamps.push({ at: [x, 0.62, z], colour: [0.2, 0.85, 1.9] });
      this.airGlows.push([x, 0.1, z, 2, 0.36, 1.3, 0, ...BLUE, 0.45]);
      this.airGlows.push([x, 0.6, z, 0, 1.35, 1.35, 0, ...BLUE, 0.34]);
      this.airGlows.push([x, 0.03, z, 4, 1.5, 1.5, 0, ...BLUE, 0.25]);
      this.sparkSpots.push({ at: [x, 0.12, z, 1], colour: [0.25, 0.65, 1] });
    }

    // A hole in the harbour floor, with a striped rim and a little light from far below.
    addPit(x, z) {
      for (const s of [-1, 1]) {
        this.solid.block.add(x, -0.035, z + s * 0.455, 0.485, 0.03, 0.028, { bevel: 0.008, layer: LAYER.hazard, seed: 0.3 });
        this.solid.block.add(x + s * 0.455, -0.035, z, 0.028, 0.03, 0.43, { bevel: 0.008, layer: LAYER.hazard, seed: 0.7 });
        for (const t of [-1, 1]) this.solid.block.add(x + s * 0.44, -0.3, z + t * 0.44, 0.03, 0.27, 0.03, { bevel: 0.006, ...DARK });
      }
      this.airGlows.push([x, -0.52, z, 4, 0.62, 0.62, 0, ...SEA, 0.5]);
    }

    // The frame of a sluice: a post beside each of the two ways out, and a track between them.
    addSluice({ tile, ways }) {
      const { block, drum } = this.solid, x = tile.c + 0.5, z = tile.r + 0.5;
      for (const [dx, dz] of ways) {
        for (const s of [-1, 1]) {
          const px = x + dx * 0.47 - dz * s * 0.455, pz = z + dz * 0.47 + dx * s * 0.455;
          block.add(px, 0.2, pz, 0.038, 0.2, 0.038, { bevel: 0.01, tint: TINT.verdigris, seed: 0.4 });
          drum.add(px, 0.42, pz, 0.045, 0.02, 0.045, { bevel: 0.008, tint: TINT.brass });
        }
        block.add(x + dx * 0.47, 0.008, z + dz * 0.47, dx ? 0.02 : 0.42, 0.012, dx ? 0.42 : 0.02, { bevel: 0.004, tint: TINT.brass });
      }
    }

    // The places the story happens in, and what a harbour has. Each fills one blocked tile.
    // Whatever is added in here belongs to the town: it steps back with the trim of the houses until you come
    // close, so nobody takes a landmark for a unit.
    quietly(add) {
      const lists = [this.solid.block, this.solid.drum, this.solid.gem], from = lists.map((list) => list.count);
      add();
      lists.forEach((list, i) => { for (let k = from[i]; k < list.count; k++) list.data[k * 16 + 11] = 1; });
    }

    addLandmark(tile, x, z) {
      const { block, drum, gem } = this.solid, y = tile.height, out = Math.SQRT1_2; // out: towards the viewer
      const facing = -Math.PI / 4; // turns a shape's own x towards the viewer

      if (tile.landmark === 'kiln') {
        // A beehive of brick, never allowed to go cold.
        const brick = LAYER.brick;
        drum.add(x, y + 0.15, z, 0.36, 0.16, 0.36, { bevel: 0.03, layer: brick, seed: 0.2 });
        drum.add(x, y + 0.38, z, 0.3, 0.1, 0.3, { bevel: 0.05, layer: brick, seed: 0.7 });
        drum.add(x, y + 0.53, z, 0.21, 0.07, 0.21, { bevel: 0.04, layer: brick, seed: 0.4 });
        drum.add(x, y + 0.73, z, 0.085, 0.16, 0.085, { bevel: 0.012, layer: brick, seed: 0.9 });
        drum.add(x, y + 0.89, z, 0.105, 0.02, 0.105, { bevel: 0.008, tint: TINT.copper });
        drum.add(x, y + 0.29, z, 0.365, 0.014, 0.365, { bevel: 0.005, tint: TINT.copper });
        block.add(x + 0.35 * out, y + 0.13, z + 0.35 * out, 0.03, 0.12, 0.12, { turn: facing, layer: brick, seed: 0.5 });
        block.add(x + 0.365 * out, y + 0.12, z + 0.365 * out, 0.025, 0.08, 0.075, { turn: facing, glow: EMBER, power: 2.8 });
        // Iron straps down the dome, a grate over the fire, a rake left leaning.
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4 + 0.39;
          block.add(x + Math.cos(a) * 0.3, y + 0.4, z - Math.sin(a) * 0.3, 0.012, 0.1, 0.02, { turn: a, ...DARK });
          gem.add(x + Math.cos(a) * 0.367, y + 0.29, z - Math.sin(a) * 0.367, 0.014, 0.018, 0.014, { tint: TINT.brass });
        }
        for (const s of [-1, 0, 1]) block.add(x + 0.4 * out + s * 0.03, y + 0.12, z + 0.4 * out - s * 0.03, 0.006, 0.085, 0.006, { turn: facing, ...DARK });
        for (const h of [0.66, 0.78]) drum.add(x, y + h, z, 0.092, 0.01, 0.092, { bevel: 0.004, tint: TINT.copper });
        block.add(x - 0.02, y + 0.2, z + 0.4, 0.008, 0.2, 0.008, { tint: TINT.copper });
        this.lamps.push({ at: [x + 0.42, y + 0.2, z + 0.42], colour: [1.5, 0.5, 0.13] });
        this.airGlows.push([x + 0.3, y + 0.14, z + 0.3, 0, 0.5, 0.5, 0, ...EMBER, 0.3]);
        this.sparkSpots.push({ at: [x, y + 0.92, z, 2], colour: [1, 0.42, 0.1] });
      } else if (tile.landmark === 'lamp') {
        // The lamplighter's post, with somewhere to sit and a bowl of soup.
        block.add(x - 0.27, y + 0.55, z - 0.24, 0.024, 0.55, 0.024, { bevel: 0.008, tint: TINT.verdigris });
        drum.add(x - 0.27, y + 0.05, z - 0.24, 0.085, 0.05, 0.085, { tint: TINT.verdigris });
        block.add(x - 0.15, y + 1.07, z - 0.24, 0.15, 0.018, 0.024, { bevel: 0.008, tint: TINT.verdigris });
        drum.add(x - 0.03, y + 1.02, z - 0.24, 0.085, 0.022, 0.085, { bevel: 0.01, tint: TINT.brass });
        gem.add(x - 0.03, y + 0.93, z - 0.24, 0.05, 0.085, 0.05, { glow: AMBER, power: 4 });
        // The lantern's cage, its little roof, and a brace under the arm.
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) block.add(x - 0.03 + sx * 0.052, y + 0.92, z - 0.24 + sz * 0.052, 0.005, 0.09, 0.005, { ...DARK });
        drum.add(x - 0.03, y + 0.825, z - 0.24, 0.075, 0.01, 0.075, { bevel: 0.004, tint: TINT.brass });
        gem.add(x - 0.03, y + 1.05, z - 0.24, 0.05, 0.06, 0.05, { tint: TINT.brass });
        for (const h of [0.3, 0.6, 0.9]) block.add(x - 0.27, y + h, z - 0.24, 0.034, 0.012, 0.034, { bevel: 0.005, tint: TINT.brass });
        gem.add(x - 0.27, y + 1.14, z - 0.24, 0.028, 0.05, 0.028, { tint: TINT.brass });
        block.add(x + 0.06, y + 0.17, z + 0.06, 0.26, 0.022, 0.12, { turn: Math.PI / 4, layer: LAYER.mosaic, seed: 0.3 });
        for (const s of [-1, 1]) block.add(x + 0.06 + s * 0.13, y + 0.08, z + 0.06 - s * 0.13, 0.024, 0.08, 0.09, { turn: Math.PI / 4, tint: TINT.copper });
        drum.add(x + 0.14, y + 0.215, z - 0.02, 0.055, 0.025, 0.055, { bevel: 0.01, layer: LAYER.concrete, tint: TINT.cream });
        drum.add(x + 0.14, y + 0.238, z - 0.02, 0.042, 0.004, 0.042, { layer: LAYER.concrete, tint: TINT.rose });
        this.lamps.push({ at: [x - 0.03, y + 0.75, z - 0.2], colour: [1.25, 0.65, 0.22] });
        this.airGlows.push([x - 0.03, y + 0.92, z - 0.24, 0, 0.5, 0.5, 0, ...AMBER, 0.6]);
      } else if (tile.landmark === 'ear') {
        // A brass horn, wide end towards the doors.
        drum.add(x, y + 0.035, z, 0.24, 0.035, 0.24, { tint: TINT.verdigris });
        block.add(x + 0.04, y + 0.27, z, 0.035, 0.24, 0.035, { tint: TINT.verdigris });
        for (let i = 0; i < 8; i++) {
          const wide = 0.045 + 0.225 * Math.pow(i / 7, 1.7);
          block.add(x + 0.22 - i * 0.076, y + 0.52, z, 0.04, wide, wide, { bevel: Math.min(0.03, wide * 0.4), tint: i === 7 ? TINT.copper : TINT.brass, seed: i * 0.13 });
        }
        for (const s of [-1, 1]) {
          block.add(x + 0.04, y + 0.2, z + s * 0.1, 0.014, 0.17, 0.014, { tint: TINT.copper });
          gem.add(x + 0.04, y + 0.38, z + s * 0.1, 0.024, 0.024, 0.024, { tint: TINT.brass });
        }
        block.add(x + 0.3, y + 0.33, z + 0.12, 0.009, 0.16, 0.009, { ...DARK }); // the listening tube
        drum.add(x + 0.3, y + 0.52, z, 0.045, 0.045, 0.045, { tint: TINT.copper });
        drum.add(x + 0.3, y + 0.1, z + 0.27, 0.085, 0.1, 0.085, { bevel: 0.02, layer: LAYER.concrete, tint: TINT.rose });
      } else if (tile.landmark === 'tree') {
        // Everything on it is glass, and the pears are lit.
        block.add(x, y + 0.26, z, 0.045, 0.27, 0.045, { turn: 0.5, layer: LAYER.glaze, tint: TINT.copper });
        block.add(x + 0.09, y + 0.4, z + 0.05, 0.1, 0.02, 0.02, { turn: -0.5, layer: LAYER.glaze, tint: TINT.copper });
        const crown = [[0, 0.78, 0, 0.3, 0.24], [0.2, 0.62, 0.14, 0.2, 0.17], [-0.19, 0.64, 0.16, 0.2, 0.18], [0.1, 0.6, -0.21, 0.2, 0.17], [-0.17, 0.62, -0.17, 0.18, 0.16], [0.02, 1.0, 0.01, 0.17, 0.19]];
        crown.forEach(([lx, ly, lz, w, h], i) => gem.add(x + lx, y + ly, z + lz, w, h, w, { turn: i * 0.7, layer: LAYER.glaze, seed: i * 0.17, tint: i % 3 === 2 ? TINT.rose : i % 3 ? TINT.teal : TINT.verdigris }));
        for (const [lx, ly, lz] of [[0.3, 0.47, 0.1], [0.08, 0.46, 0.3], [-0.2, 0.45, 0.3], [0.28, 0.45, -0.16], [0.19, 0.7, 0.27]]) {
          gem.add(x + lx, y + ly, z + lz, 0.036, 0.058, 0.036, { glow: PEAR, power: 1.8 });
        }
        this.airGlows.push([x + 0.1, y + 0.55, z + 0.1, 0, 0.6, 0.6, 0, ...PEAR, 0.16]);
      } else if (tile.landmark === 'clock') {
        // Its arms turn in animate(). This one never does: it points at the core.
        drum.add(x, y + 0.05, z, 0.35, 0.05, 0.35, { bevel: 0.015, layer: LAYER.chart, seed: 0.3 });
        drum.add(x, y + 0.12, z, 0.27, 0.025, 0.27, { bevel: 0.01, tint: TINT.brass });
        for (let i = 0; i < 12; i++) { // the hours
          const a = i * Math.PI / 6;
          block.add(x + Math.cos(a) * 0.225, y + 0.15, z - Math.sin(a) * 0.225, i % 3 ? 0.014 : 0.03, 0.008, 0.007, { turn: a, ...DARK });
        }
        drum.add(x, y + 0.4, z, 0.028, 0.28, 0.028, { bevel: 0.006, tint: TINT.brass });
        gem.add(x, y + 0.75, z, 0.08, 0.1, 0.08, { tint: TINT.brass });
        block.add(x, y + 0.36, z + 0.18, 0.011, 0.009, 0.18, { tint: TINT.copper });
        drum.add(x, y + 0.375, z + 0.36, 0.04, 0.012, 0.04, { tint: TINT.copper });
        this.clockSpot = [x, y, z];
      } else if (tile.landmark === 'boat') {
        // Moored on dry salt, broadside to the viewer.
        const a = Math.PI / 4, add = (list, lx, ly, lz, hx, hy, hz, look) =>
          list.add(x + out * (lx + lz), y + ly, z + out * (lz - lx), hx, hy, hz, Object.assign({ turn: a }, look));
        const hull = { layer: LAYER.concrete, tint: TINT.teal };
        add(block, 0, 0.12, 0, 0.21, 0.08, 0.11, { bevel: 0.03, ...hull });
        add(gem, 0.2, 0.14, 0, 0.19, 0.11, 0.11, hull);
        add(gem, -0.2, 0.14, 0, 0.17, 0.1, 0.11, hull);
        add(block, 0, 0.205, 0, 0.22, 0.013, 0.12, { layer: LAYER.concrete, tint: TINT.cream });
        add(block, 0.02, 0.5, 0, 0.012, 0.3, 0.012, { tint: TINT.copper });
        add(block, 0.02, 0.5, 0.02, 0.17, 0.2, 0.008, { layer: LAYER.mosaic, seed: 0.62 });
        for (const ly of [0.29, 0.71]) add(block, 0.02, ly, 0.02, 0.185, 0.011, 0.014, { tint: TINT.brass });
        add(block, -0.25, 0.32, 0, 0.008, 0.11, 0.008, { tint: TINT.copper });
        add(gem, -0.25, 0.46, 0, 0.032, 0.048, 0.032, { glow: AMBER, power: 3.4 });
        for (const s of [-1, 1]) add(block, -0.25, 0.46, s * 0.04, 0.005, 0.055, 0.005, DARK);
        add(gem, -0.25, 0.53, 0, 0.045, 0.028, 0.045, { tint: TINT.brass });
        add(block, 0, 0.17, 0.115, 0.2, 0.009, 0.008, { tint: TINT.brass }); // rubbing strake
        for (const lx of [-0.12, 0.02, 0.16]) add(drum, lx, 0.115, 0.12, 0.022, 0.022, 0.022, { bevel: 0.006, layer: LAYER.concrete, tint: TINT.cream });
        for (const [lx, lz, s] of [[0.26, 0.24, 0.1], [-0.12, 0.33, 0.08], [0.05, -0.3, 0.09]]) {
          add(gem, lx, 0.01, lz, s, s, s, { layer: LAYER.salt, seed: s * 7 });
        }
        this.lamps.push({ at: [x - 0.1, y + 0.5, z + 0.32], colour: [0.85, 0.42, 0.14] });
        this.airGlows.push([x - 0.177, y + 0.46, z + 0.177, 0, 0.36, 0.36, 0, ...AMBER, 0.5]);
      } else if (tile.landmark === 'lighthouse') {
        // Striped like a stick of rock. Its lamp is dark until it is paid for (see drawWorks).
        drum.add(x, y + 0.05, z, 0.36, 0.05, 0.36, { bevel: 0.02, layer: LAYER.concrete, seed: 0.4 });
        for (let i = 0; i < 6; i++) {
          const wide = 0.25 - i * 0.02;
          drum.add(x, y + 0.18 + i * 0.16, z, wide, 0.082, wide, { bevel: 0.012, layer: LAYER.concrete, tint: i % 2 ? TINT.cream : TINT.rose, seed: i * 0.15 });
        }
        drum.add(x, y + 1.1, z, 0.21, 0.02, 0.21, { bevel: 0.008, tint: TINT.brass });
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          block.add(x + Math.cos(a) * 0.19, y + 1.16, z - Math.sin(a) * 0.19, 0.007, 0.05, 0.007, { turn: a, ...DARK });
          if (i % 2) block.add(x + Math.cos(a) * 0.1, y + 1.24, z - Math.sin(a) * 0.1, 0.007, 0.12, 0.007, { turn: a, tint: TINT.brass });
        }
        drum.add(x, y + 1.21, z, 0.195, 0.007, 0.195, { bevel: 0.003, tint: TINT.brass });
        drum.add(x, y + 1.38, z, 0.14, 0.02, 0.14, { bevel: 0.008, tint: TINT.verdigris });
        gem.add(x, y + 1.4, z, 0.12, 0.12, 0.12, { tint: TINT.verdigris });
        block.add(x + 0.18 * out, y + 0.18, z + 0.18 * out, 0.06, 0.09, 0.05, { turn: facing, glow: AMBER, power: 1.2 });
      } else if (tile.landmark === 'bell') {
        // The Flood Bell, in a frame of old ship's timber.
        drum.add(x, y + 0.04, z, 0.34, 0.04, 0.34, { bevel: 0.015, layer: LAYER.concrete, seed: 0.6 });
        for (const s of [-1, 1]) {
          const px = x + s * 0.25 * out, pz = z - s * 0.25 * out; // across the view
          block.add(px, y + 0.46, pz, 0.035, 0.42, 0.045, { turn: facing, bevel: 0.01, tint: TINT.copper, seed: 0.3 });
          gem.add(px, y + 0.93, pz, 0.045, 0.07, 0.045, { tint: TINT.brass });
        }
        block.add(x, y + 0.85, z, 0.04, 0.035, 0.3, { turn: facing, bevel: 0.012, tint: TINT.copper });
        drum.add(x, y + 0.74, z, 0.07, 0.05, 0.07, { bevel: 0.02, tint: TINT.brass });
        drum.add(x, y + 0.63, z, 0.13, 0.08, 0.13, { bevel: 0.035, tint: TINT.brass, seed: 0.5 });
        drum.add(x, y + 0.53, z, 0.18, 0.03, 0.18, { bevel: 0.012, tint: TINT.brass, seed: 0.8 });
      }
    }

    // What hangs on a house front, on the sides the viewer sees. Nothing stands on a roof: that is for units.
    addTrims(tile, x, z) {
      const { block, drum, gem } = this.solid, y = tile.height;
      const dice = (n) => { const v = tile.seed * n; return v - Math.floor(v); };
      [[1, 0], [0, 1]].forEach(([dx, dz], side) => {
        const next = this.board.at(tile.c + dx, tile.r + dz), drop = y - Math.max(-0.35, next ? next.height : -0.35);
        if (drop < 0.24) return;
        // along: sideways on that face. out: away from the middle.
        if (!next) return; // that side is one of the houses in town.js
        const put = (list, along, up, out, ha, hy, ho, look) =>
          list.add(x + dx * out + dz * along, up, z + dz * out + dx * along, dx ? ho : ha, hy, dx ? ha : ho, { ...look, edges: 1 });
        if (tile.zone === 3 && drop > 0.4) { // a striped awning over the shop window, in three steps
          for (let i = 0; i < 7; i++) {
            const look = { layer: LAYER.concrete, tint: i % 2 ? TINT.cream : dice(7.7) > 0.5 ? TINT.rose : TINT.teal, bevel: 0.006, seed: 0.4 };
            for (let k = 0; k < 2; k++) put(block, (i - 3) * 0.112, y - 0.155 - k * 0.022, 0.515 + k * 0.045, 0.055, 0.012, 0.026, look);
          }
        } else if (tile.zone === 1 && dice(11.3 + side * 5) < 0.7) { // copper pipes up the wall, with a valve
          const at = dice(3.1 + side * 7) > 0.5 ? 0.44 : -0.44, half = (drop - 0.04) / 2;
          put(block, at, y - 0.02 - half, 0.505, 0.016, half, 0.016, { tint: TINT.copper, bevel: 0.006 });
          put(block, at - Math.sign(at) * 0.045, y - 0.02 - half * 0.8, 0.5, 0.01, half * 0.8, 0.01, { tint: TINT.copper, bevel: 0.004, seed: 0.8 });
          put(block, at, y - 0.06, 0.508, 0.026, 0.012, 0.022, { tint: TINT.brass, bevel: 0.004 });
          put(gem, at, y - drop * 0.55, 0.53, 0.024, 0.024, 0.012, { layer: LAYER.concrete, tint: TINT.rose });
        }
      });
    }

    // ---- graphics resources -----------------------------------------------
    setUp() {
      const gl = this.gl, S = TD.SHADERS;
      this.prog = {
        shadow: build(gl, ...S.shadow),
        scene: build(gl, ...S.scene(TOWN_LAMPS + UNIT_LAMPS, false)),
        town: build(gl, ...S.scene(TOWN_LAMPS + UNIT_LAMPS, true)),
        back: build(gl, ...S.back),
        glow: build(gl, ...S.glow),
        holo: build(gl, ...S.holo),
        rim: build(gl, ...S.rim),
        speck: build(gl, ...S.speck(MOST_SPOTS)),
        cast: build(gl, CAST_VS, CAST_FS),
        castShadow: build(gl, CAST_VS, CAST_SHADOW_FS),
      };

      const shapes = { box: boxShape(), wedge: wedgeShape(), arch: paneShape(false), disc: paneShape(true), post: drumShape(12), knob: gemShape(), block: blockShape(), drum: drumShape(24), gem: gemShape() };
      this.batches = [];
      for (const [name, s] of Object.entries(shapes)) {
        const vertices = gl.createBuffer(), indices = gl.createBuffer();
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(s.data), gl.STATIC_DRAW);
        for (const list of [this.solid[name], this.moving[name], this.ghost[name]].filter(Boolean)) {
          const still = list === this.solid[name];
          const vao = gl.createVertexArray(), buffer = gl.createBuffer();
          gl.bindVertexArray(vao);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
          if (still) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(s.index), gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
          [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([slot, size, offset]) => {
            gl.enableVertexAttribArray(slot);
            gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 40, offset);
          });
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.bufferData(gl.ARRAY_BUFFER, list.data, still ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW);
          for (let k = 0; k < 4; k++) {
            gl.enableVertexAttribArray(3 + k);
            gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, 64, k * 16);
            gl.vertexAttribDivisor(3 + k, 1);
          }
          gl.bindVertexArray(null);
          this.batches.push({ vao, buffer, list, still, indexCount: s.index.length, town: TOWN_LISTS.includes(name), desk: name === 'box', ghost: list === this.ghost[name] });
        }
      }

      this.emptyVao = gl.createVertexArray();
      this.glowVao = gl.createVertexArray();
      gl.bindVertexArray(this.glowVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.glowBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.glows, gl.DYNAMIC_DRAW);
      for (let k = 0; k < 4; k++) {
        gl.enableVertexAttribArray(1 + k);
        gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, GLOW_SIZE * 4, k * 16);
        gl.vertexAttribDivisor(1 + k, 1);
      }
      gl.bindVertexArray(null);

      this.setUpTextures();
      this.setUpShadow();
      this.swarm = new TD.Swarm(gl, build, this.board);
      this.swarm.heads = this.unitViews;
      try { this.post = new TD.Post(gl, build, this.emptyVao); }
      catch (error) { this.post = null; console.warn('Glow is off on this device.', error); }
    }

    setUpTextures() {
      const gl = this.gl;
      const art = TD.paintTextures(512);
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      const stack = (format, data, parts) => {
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
        gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, format, art.size, art.size, art.count, 0, parts || gl.RGBA, gl.UNSIGNED_BYTE, data);
        gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
        return texture;
      };
      this.colourMap = stack(gl.SRGB8_ALPHA8, art.colour);
      this.detailMap = stack(gl.RGBA8, art.detail);
      this.reliefMap = stack(gl.R8, art.relief, gl.RED);
      this.slantTo = (much) => {
        if (!aniso || this.slant === much) return;
        this.slant = much;
        gl.activeTexture(gl.TEXTURE0);
        for (const map of [this.colourMap, this.detailMap]) {
          gl.bindTexture(gl.TEXTURE_2D_ARRAY, map);
          gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(much, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        }
      };

      this.heightMap = gl.createTexture();
      this.mapHeights();
    }

    // Tile heights with a one-tile border, for the contact shading and the house fronts.
    mapHeights() {
      const gl = this.gl, w = this.board.cols + 2, h = this.board.rows + 2;
      const heights = new Float32Array(w * h).fill(-5);
      for (const tile of this.board.tiles) heights[(tile.r + 1) * w + tile.c + 1] = tile.height;
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.heightMap);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, w, h, 0, gl.RED, gl.FLOAT, heights);
      this.plain(gl.NEAREST);
    }

    plain(filter) {
      const gl = this.gl;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    setUpShadow() {
      const gl = this.gl;
      const make = (size) => {
        const map = gl.createTexture(), target = gl.createFramebuffer();
        gl.bindTexture(gl.TEXTURE_2D, map);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
        this.plain(gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
        gl.drawBuffers([gl.NONE]);
        gl.readBuffer(gl.NONE);
        return { size, map, target };
      };
      this.townShadow = make(SHADOW_SIZE);
      this.quickShadow = make(CAST_SHADOW);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // Draws one shadow map afresh: the town's, or that of everything that moves.
    castShadows(shadow, town) {
      const gl = this.gl, { program, at } = this.prog.shadow;
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.target);
      gl.viewport(0, 0, shadow.size, shadow.size);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniformMatrix4fv(at.uLight, false, this.lightMatrix);
      this.drawBatches((batch) => !batch.ghost && batch.still === town, true);
      if (!town) this.drawCasts(this.rig, true);
    }

    // Points the key light, then fits its view tightly round the board.
    aimSun(direction, height) {
      if (this.sunAt === direction + ',' + height) return;
      this.sunAt = direction + ',' + height;
      this.baked = false;
      const a = direction * Math.PI / 180, e = height * Math.PI / 180;
      this.key = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
      const b = M.basis(this.key.map((v) => -v));
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const x of [-0.6, this.board.cols + 0.6]) for (const y of [-1.35, 2.1]) for (const z of [-0.6, this.board.rows + 0.6]) {
        [b.right, b.up, b.fwd].forEach((axis, i) => {
          const v = M.dot(axis, [x, y, z]);
          lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v);
        });
      }
      this.lightMatrix = M.mul(
        M.ortho(lo[0], hi[0], lo[1], hi[1], lo[2] - 0.5, hi[2] + 5),
        M.view([0, 0, 0], b.right, b.up, b.fwd));
    }

    resize(width, height) {
      const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
      if (this.canvas.width !== w) this.canvas.width = w;
      if (this.canvas.height !== h) this.canvas.height = h;
    }

    // ---- per frame --------------------------------------------------------
    // more and reach are only for range tiles and chevrons; see the glow shader.
    glow(x, y, z, type, w, h, phase, r, g, b, strength, more, reach) {
      if (this.glowCount >= MAX_GLOWS) return;
      const i = this.glowCount++ * GLOW_SIZE, d = this.glows, m = more || NO_MORE;
      d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = type; d[i + 4] = w; d[i + 5] = h; d[i + 6] = phase; d[i + 7] = reach || 0;
      d[i + 8] = r; d[i + 9] = g; d[i + 10] = b; d[i + 11] = strength;
      d[i + 12] = m[0]; d[i + 13] = m[1]; d[i + 14] = m[2]; d[i + 15] = m[3];
    }

    // Seconds since `what` ("carry" or "hover") moved to this tile.
    ageOf(what, tile, time) {
      const s = this.since[what];
      if (!s || s.tile !== tile) this.since[what] = { tile, at: time };
      return time - this.since[what].at;
    }

    // One unit. Every unit stands on the same plinth, a disc of its own colour in a ring of light; what is
    // on top comes from the registry. pose: angle (the way it faces), head (where it aims), wind
    // (0 to 1, drawing back before a shot), kick (1 at the shot, dying away), and its tiers a and b. While it
    // is being upgraded also swell (how much bigger than usual), fresh and morph (see dress), lift (how far it is
    // jacked up) and was (the tiers it had before).
    // beam: hologram only, how high it is built.
    addUnit(type, seed, x, y, z, pose, colour, time, beam) {
      const name = TD.UNITS[type].id, real = beam === undefined;
      const lists = real ? this.moving : this.ghost;
      // size: how much bigger than its recipe. Everything above the plinth grows from the top of it.
      // team: in a room the enamel of every unit is its owner's, whatever kind it is. Only the brass, the glow and
      // the shapes stay its own.
      const { team = -1, morph = 0, lift = 0 } = pose;
      const part = (angle, size, raised = 0) => {
        const c = Math.cos(angle) * size, s = Math.sin(angle) * size, up = y + raised + 0.088 * (PLINTH - size);
        return (shape, lx, ly, lz, hx, hy, hz, look) => {
          const list = lists[shape], at = list.count;
          list.add(x + c * lx + s * lz, up + ly * size, z - s * lx + c * lz, hx * size, hy * size, hz * size,
            real ? look : { bevel: look.bevel, glow: colour, power: look.glow ? 1.8 : 1 }, angle + (look.turn || 0), real ? KIND.unit : beam);
          if (!real || list.count <= at) return;
          list.data[at * 16 + 11] = 1; // it gets a line round it
          if (team < 0) return;
          const tint = list.data[at * 16 + 15];
          if (tint >= TINT.own && tint < TINT.team) list.data[at * 16 + 15] = (tint < TINT.light ? TINT.team : TINT.teamLight) + team;
        };
      };
      const grown = Math.max(pose.a || 0, pose.b || 0), S = this.unitSize * (1 + 0.02 * ((pose.a || 0) + (pose.b || 0)) + (pose.swell || 0)), base = part(pose.angle, PLINTH), foot = part(pose.angle, S, lift), ink = { layer: LAYER.concrete, tint: TINT.ink };
      base('drum', 0, 0.032, 0, 0.3, 0.032, 0.3, { bevel: 0.016, seed: 0.3, ...ink });
      base('drum', 0, 0.066, 0, 0.268, 0.01, 0.268, { bevel: 0.004, glow: colour, power: 1.1 });
      base('drum', 0, 0.074, 0, 0.236, 0.014, 0.236, own(type, { bevel: 0.008 }));
      // A gold stud along the back of the plinth for every upgrade.
      const studs = (pose.a || 0) + (pose.b || 0);
      for (let i = 0; i < studs; i++) {
        const at = Math.PI + (i - (studs - 1) / 2) * 0.36;
        base('gem', Math.cos(at) * 0.255, 0.082, Math.sin(at) * 0.255, 0.028, 0.024, 0.028, { glow: GOLD, power: 1.8 });
      }
      // While it changes it stands on a jack, and the plinth has four arms out.
      if (real && morph) {
        const out = glide(morph / 0.12) * (1 - glide((morph - 0.84) / 0.12)), way = clicks((morph - 0.1) / 0.7, 4) * Math.PI / 2;
        if (lift > 0.005) { base('drum', 0, 0.085 + lift / 2, 0, 0.085, lift / 2 + 0.01, 0.085, paint(BRASS, { bevel: 0.006 })); base('drum', 0, 0.085 + lift * 0.3, 0, 0.12, lift * 0.3 + 0.01, 0.12, paint(DARK, { bevel: 0.008 })); }
        if (out > 0) round(4, 0.27 + 0.13 * out, Math.PI / 4 + way, (px, pz, at) => { base('block', px, 0.06, pz, 0.02 + 0.09 * out, 0.022, 0.05, paint(DARK, { bevel: 0.008, turn: at })); base('block', px * 1.2, 0.09, pz * 1.2, 0.02, 0.05 * out + 0.004, 0.06, light(type, { bevel: 0.006, turn: at })); base('gem', px * 1.2, 0.15 * out, pz * 1.2, 0.02, 0.02, 0.02, { glow: GOLD, power: 2.6 }); });
      }
      // From the second tier on the plinth has claws, which the third turns gold; round a finished path goes a gold ring.
      if (real && grown > 1) round(4, 0.3, Math.PI / 4, (px, pz, at) => base('gem', px, 0.06, pz, 0.07, 0.055, 0.04, grown > 2 ? { glow: GOLD, power: 1.5, turn: at } : light(type, { turn: at })));
      if (real && grown > 3) round(12, 0.318, time * 0.8, (px, pz, at, i) => base('block', px, 0.1, pz, 0.012, i % 3 ? 0.008 : 0.022, 0.05, { glow: i % 3 ? GOLD : colour, power: 2.2, turn: at, bevel: 0.003 }));

      const asset = TD.assets.get(name);
      if (real && asset.kind !== 'built') {
        const slide = (name === 'bulwark' ? -0.07 * pose.wind + 0.15 * pose.kick : -0.07 * pose.wind - 0.13 * pose.kick) * S;
        this.addCast(asset, x + Math.cos(pose.head) * slide, y + 0.115, z - Math.sin(pose.head) * slide, pose.head,
          pose.kick > 0.3 ? 2 : pose.wind > 0.35 ? 1 : 0);
        return;
      }
      const add = part(pose.head, S, lift), bob = Math.sin(time * 2 + seed * 9) * 0.02;
      // Until half way through a change its body is still what it was before.
      if (morph) TD.assets.built(name)(morphed(add, type, morph), morphed(foot, type, morph), morph < 0.5 ? Object.assign({}, pose, { a: pose.was[0], b: pose.was[1] }) : pose, colour, time, bob);
      else TD.assets.built(name)(add, foot, pose, colour, time, bob);
      dress(type, add, foot, pose, time);
    }

    // An upgrade goes on: the plinth puts out its arms and jacks the unit up, which comes apart, turns a quarter at a
    // time, each with a click and a flash, and locks together again with the new piece folded out of it. Then it drops
    // back, rings run out and splinters of its colour spiral up. Every tier is a bigger show than the one before, and
    // the last ends in a burst of gold. Returns how it is posed meanwhile.
    drawRise(v, x, y, z, type, colour, time) {
      const age = time - v.upAt, t = age / RISE, tier = v.upTier, gold = tier > 3, morph = Math.min(1, age / CHANGE), turns = gold ? 8 : 4;
      const fade = Math.max(0, 1 - t), { gem } = this.moving, tall = 1.6 + 0.8 * tier;
      this.glow(x, y, z, 2, 0.42 + 0.1 * tier, tall, 0, ...colour, (1.5 + 0.5 * tier) * fade * fade);
      if (gold) this.glow(x, y, z, 2, 0.26, tall * 1.2, 0, ...GOLD, 3 * fade * fade);
      for (let i = 0; i <= tier; i++) {
        const at = (age - LANDED - i * 0.09) / 0.5; // from when it lands
        if (at > 0 && at < 1) this.glow(x, y + 0.05 + i * 0.01, z, 1, 1.1 + 0.55 * tier, 1.1 + 0.55 * tier, at, ...(i % 2 || gold ? GOLD : colour), 2.4 * (1 - at));
      }
      const many = 8 + 7 * tier;
      for (let i = 0; i < many; i++) {
        const go = (age - LANDED + 0.25) * 1.5 - lot(v.upAt + 0.37, i) * 0.35;
        if (go <= 0 || go >= 1) continue;
        const turn = i * 2.4 + go * 5, far = (0.34 + 0.16 * lot(0.7, i) + (gold ? 0.35 * go : 0.1 * go)), size = 0.05 * (1 - go) * (0.7 + 0.6 * lot(0.3, i));
        gem.add(x + Math.cos(turn) * far, y + 0.1 + go * (0.9 + 0.35 * tier), z + Math.sin(turn) * far, size, size * 1.9, size, { glow: i % 3 ? colour : GOLD, power: 3, turn: turn * 2 }, undefined, KIND.unit);
      }
      const flash = Math.max(0, 1 - Math.abs(age - LANDED) / 0.2);
      if (flash) this.glow(x, y + 0.6, z, 0, 1 + 0.4 * tier, 1 + 0.4 * tier, 0, ...(gold ? GOLD : colour), (0.9 + 0.4 * tier) * flash);
      // Every click of the turn: a short ring round the plinth, and sparks from under it.
      const turning = (morph - 0.1) / 0.72;
      if (turning > 0 && turning < 1) {
        const n = Math.floor(turning * turns), since = (turning * turns - n - 0.56) / turns * 0.72 * CHANGE; // seconds since this one locked
        if (since > 0 && since < 0.16) {
          const dim = 1 - since / 0.16;
          this.glow(x, y + 0.1, z, 1, 0.95, 0.95, 0.35 + 0.3 * (1 - dim), ...(n % 2 ? GOLD : colour), 1.8 * dim);
          for (let i = 0; i < 4; i++) { const at = i * Math.PI / 2 + n * 0.8 + Math.PI / 4, far = 0.36 + since * 2.2; gem.add(x + Math.cos(at) * far, y + 0.14 + since * 0.9, z + Math.sin(at) * far, 0.02 * dim, 0.03 * dim, 0.02 * dim, { glow: GOLD, power: 3.4, turn: at }, undefined, KIND.unit); }
        }
      }
      const spin = clicks(turning, turns) * Math.PI * turns / 2, since = age - LANDED, land = since > 0 ? Math.exp(-since * 8) * Math.sin(since * 26) : 0; // it wobbles as it lands
      return Object.assign({}, v, {
        angle: v.angle + spin, head: v.head + spin, swell: 0.1 * land, morph: morph < 1 ? Math.max(0.001, morph) : 0, was: v.was, fresh: [v.upPath, tier],
        lift: glide(morph / 0.12) * (1 - glide((morph - 0.86) / 0.1)) * (0.14 + 0.04 * tier),
      });
    }

    // The ring round a unit's plinth that its hits fill up. Full, it beats and sends out waves.
    drawCharge(x, y, z, charge, time, calm) {
      const lit = Math.floor(charge * CHARGE_BITS + 0.001), full = charge >= 1, beat = full && !calm ? 0.5 + 0.5 * Math.sin(time * 6) : 0.5;
      for (let i = 0; i < CHARGE_BITS; i++) {
        const a = i / CHARGE_BITS * Math.PI * 2 + Math.PI / 4;
        this.moving.block.add(x + Math.cos(a) * 0.445, y + 0.03 + (full ? 0.03 * beat : 0), z - Math.sin(a) * 0.445, 0.013, 0.016, 0.088,
          i < lit ? { turn: a, kind: KIND.unit, glow: GOLD, power: full ? 2.4 + 1.6 * beat : 1.3 } : { turn: a, kind: KIND.unit, ...DARK });
      }
      if (!full) return;
      this.glow(x, y + 0.05, z, 1, 1.15, 1.15, calm ? 0.4 : (time * 0.9) % 1, ...GOLD, 1);
      this.glow(x, y + 0.02, z, 4, 0.8, 0.8, 0, ...GOLD, 0.4);
    }

    // Units that are really there: they drop in, swing round when turned, follow their target,
    // draw back just before each shot and kick with it. Aiming runs on the battle's clock.
    drawUnits({ units, time, calm, beat, step, events, sim }, dt) {
      const far = this.swarm.pixel; // the smaller a tile is on the screen, the more of it its unit fills
      this.unitSize = Math.min(UNIT_MOST, UNIT_SIZE + Math.max(0, far - 0.015) * 16);
      this.swarm.over = 0.13 + 0.79 * this.unitSize; // just above its head
      const seen = new Set();
      for (const event of events) {
        const v = event.tile && SHOOTS.has(event.type) && this.unitViews.get(event.tile);
        if (!v) continue;
        v.shot = beat; v.wind = 0;
        v.force = event.type === 'drive' ? (event.id < 100 ? 1.3 : 2.2) : event.type === 'rail' ? 1.6 : 1;
        if (event.id && (event.type === 'bolt' || event.type === 'rail' || event.type === 'harpoon')) v.target = event.id;
      }
      this.unitLamps = [];
      const swing = this.swingOf(time, calm);
      for (const unit of units) {
        const { tile, dir, type, stats } = unit, colour = unit.glow || OWN[type], still = type === T.bulwark || type === T.harmonica; // these two never look round
        seen.add(tile);
        const aim = Math.atan2(-TD.DIRS[dir][1], TD.DIRS[dir][0]), riding = swing && tile.spins >= 0;
        let x = tile.c + 0.5, z = tile.r + 0.5;
        if (riding) { // on its way round with the turntable
          const [mx, mz] = this.board.tables[tile.spins].mid, rx = x - mx, rz = z - mz, c = Math.cos(swing), s = Math.sin(swing);
          x = mx + rx * c + rz * s; z = mz + rz * c - rx * s;
        }
        let v = this.unitViews.get(tile);
        if (!v || v.type !== type) { v = { type, angle: aim, head: aim, start: time, shot: -100, force: 1, wind: 0, kick: 0, target: 0, look: 0 }; this.unitViews.set(tile, v); }
        if (riding) v.angle = aim + swing; else v.angle += wrap(aim - v.angle) * (calm ? 1 : 1 - Math.exp(-dt * 14));
        const [hadA, hadB, had] = [v.a, v.b, v.level];
        [v.a, v.b] = TD.pathsOf(unit.level); v.level = unit.level;
        if (had !== undefined && had < unit.level && !calm) { v.upPath = v.a > hadA ? 0 : 1; v.upTier = v.a > hadA ? v.a : Math.max(hadB, v.b); v.was = [hadA, hadB]; v.upAt = time; }
        v.team = unit.team;
        v.shots = unit.shots; v.every = stats.every; v.full = unit.charge >= 1;

        if (beat >= v.look) {
          const [foe] = sim.phase === 'wave' ? sim.sight(unit, stats, 1) : [];
          v.look = beat + 0.1 + tile.seed * 0.04;
          v.target = foe ? foe.id : 0;
        }
        const foe = v.target ? sim.enemies.get(v.target) : null;
        const idle = calm ? 0 : Math.sin(time * 0.5 + tile.seed * 20) * 0.14; // nothing about: it looks around
        const want = still ? v.angle : foe ? Math.atan2(z - foe.z, foe.x - x) : v.angle + idle;
        v.head += wrap(want - v.head) * (foe ? 1 - Math.exp(-step * 15) : 1 - Math.exp(-dt * 5));
        if (still) v.head = v.angle;

        const lead = stats.aim, soon = foe && beat - v.shot > stats.wait - lead;
        v.wind = soon ? Math.min(1, v.wind + step / lead) : Math.max(0, v.wind - step * 8);
        v.kick = Math.exp(-(beat - v.shot) * FADE[type]) * v.force * (calm ? 0.35 : 1);

        // Dropped in from above, down a shaft of its owner's light.
        const age = time - v.start, t = calm ? 1 : Math.min(1, age / 0.24);
        const rise = v.upAt !== undefined && time - v.upAt < RISE && !calm ? this.drawRise(v, x, tile.height, z, type, colour, time) : null;
        this.addUnit(type, tile.seed, x, tile.height + (1 - t * t) * 2.2, z, rise || v, colour, calm ? 0 : time);
        // A third tier warms the floor under it, and a finished path never stops shining.
        if (Math.max(v.a, v.b) === 3) this.glow(x, tile.height + 0.02, z, 4, 0.95, 0.95, 0, ...colour, 0.35);
        if (Math.max(v.a, v.b) > 3) { this.glow(x, tile.height + 0.02, z, 4, 1.05, 1.05, 0, ...colour, calm ? 0.6 : 0.55 + 0.15 * Math.sin(time * 2.2 + tile.seed * 9)); this.glow(x, tile.height, z, 2, 0.4, 1.5, 0, ...colour, 0.28); }
        // In tune with a Glass Harmonica: a thin rosy ring that beats with it.
        if (unit.tune > 0) this.glow(x, tile.height + 0.05, z, 1, 0.95, 0.95, calm ? 0.5 : (time * 0.7 + tile.seed) % 1, ...ROSY, 0.9);
        if (age < 0.6 && !calm) this.glow(x, tile.height, z, 2, 0.34, 2.4, 0, ...colour, 1.1 * (1 - age / 0.6));
        if (t === 1) this.drawCharge(x, tile.height, z, unit.charge, time, calm);
        // Fresh off the airship, and quicker for it.
        if (unit.rush > 0) this.glow(x, tile.height, z, 2, 0.3, 0.7, 0, ...GOLD, calm ? 0.5 : 0.5 + 0.25 * Math.sin(time * 18));
        // Nearly down: the floor under it beats red. swarm.js draws the ring round it.
        if (sim.phase === 'wave' && unit.hp < stats.hp * TD.LOW_HP) {
          this.glow(x, tile.height + 0.03, z, 4, 0.8, 0.8, 0, ...RED, calm ? 0.7 : 0.6 + 0.4 * Math.sin(time * 7));
          this.glow(x, tile.height + 0.06, z, 1, 0.62, 0.62, calm ? 0.5 : (time * 1.1) % 1, ...RED, 1.6);
        }
        if (age > 0.22 && age < 0.9) this.glow(x, tile.height + 0.04, z, 1, 1.1, 1.1, (age - 0.22) / 0.68, ...colour, 0.9);
        if (this.unitLamps.length < UNIT_LAMPS) this.unitLamps.push({ at: [x, tile.height + 0.95, z], colour: colour.map((c) => c * (0.32 + 0.5 * v.wind + 0.6 * Math.min(1, v.kick))) });
      }
      for (const tile of [...this.unitViews.keys()]) if (!seen.has(tile)) this.unitViews.delete(tile);
    }

    drawGhost(type, tile, dir, colour, strength, age, calm, time) {
      const beam = calm ? tile.height + 9 : tile.height + 0.02 + age * 3;
      this.addUnit(type, tile.seed, tile.c + 0.5, tile.height + 0.015, tile.r + 0.5, resting(dir), colour.map((v) => v * strength), calm ? 0 : time, beam);
    }

    // A unit on its way from the dock: every tile it could stand on lights up, all over the board, and it
    // hangs under the pointer until it is over one of them. (swarm.js dims and crosses out the landmarks.)
    // Once it is pinned to a tile, main.js lays the wheel with the four ways it can face over it.
    drawCarry({ type, trap, tile, dir, spot, ok, match, pinned, colour, tiles, stats }, time, calm) {
      const beat = pinned ? 0.1 : ok ? 0.22 : calm ? 0.8 : 0.8 + 0.12 * Math.sin(time * 4);
      if (trap >= 0) {
        // A trap in the hand: every lane tile it may lie on, and the trap itself where it would go.
        for (const free of tiles) {
          if (free === tile && ok) continue;
          this.glow(free.c + 0.5, free.height + 0.016, free.r + 0.5, 8, 0.485, 0.485, 0, ...colour, beat * 2.2);
          if (!ok) this.frame(free, colour, 1.3 * beat);
        }
        if (ok) {
          const age = this.ageOf('carry', tile, time), grow = calm ? 1 : Math.min(1, 0.55 + age * 4);
          this.frame(tile, GOLD, 2.4);
          this.addTrap(trap, tile.c + 0.5, tile.height + 0.015, tile.r + 0.5, tile.seed, TD.TRAPS[trap].uses, time, grow, 0, colour.map((v) => v * 1.2));
          return;
        }
        this.since.carry = null;
        if (tile) this.frame(tile, RED, 1.4);
        if (spot) this.addTrap(trap, spot[0], spot[1], spot[2], 0.3, TD.TRAPS[trap].uses, time, 1, 0, colour);
        return;
      }
      // Over a tile it fits on, what it would cover is what counts, and the other free tiles step back.
      // The lanes are one even road, so there it is brighter, with a frame of light round every tile.
      const covered = ok ? new Set(this.board.reach(tile, dir, stats)) : null;
      for (const free of tiles) {
        if (covered && covered.has(free)) continue;
        const lane = free.kind === 'lane';
        this.glow(free.c + 0.5, free.height + 0.016, free.r + 0.5, 8, 0.485, 0.485, 0, ...colour, beat * (lane ? 1.4 : 1));
        if (lane && !ok) this.frame(free, colour, 1.3 * beat);
      }
      if (ok) {
        this.drawGrid(tile, dir, stats, 1);
        this.drawGhost(type, tile, dir, colour, 1.2, this.ageOf('carry', tile, time) + 0.25, calm, time);
        if (match) this.drawMatch(tile, time, calm);
        return;
      }
      this.since.carry = null;
      if (tile) this.frame(tile, RED, 1.4);
      if (spot) this.addUnit(type, 0, spot[0], spot[1], spot[2], resting(0), colour, calm ? 0 : time, spot[1] + 9);
    }

    // This district suits the unit in hand: a warm border, with sparkles that run along it.
    drawMatch(tile, time, calm) {
      const x = tile.c + 0.5, z = tile.r + 0.5, y = tile.height + 0.05;
      this.frame(tile, GOLD, 2.6);
      for (let i = 0; i < 6; i++) {
        const at = ((calm ? 0 : time * 0.22) + i / 6) % 1 * 4, side = Math.floor(at), s = (at - side) * 0.92 - 0.46;
        const [dx, dz] = [[s, -0.46], [0.46, s], [-s, 0.46], [-0.46, -s]][side], blink = calm ? 0.8 : 0.55 + 0.45 * Math.sin(time * 9 + i * 2.1);
        this.glow(x + dx, y, z + dz, 0, 0.15, 0.15, 0, 1, 0.78, 0.36, 2.4 * blink);
      }
    }

    // The tiles a unit covers, each lit at its own height, with the cone it faces along.
    drawRange(tile, dir, colour, strength, stats) {
      const tiles = this.board.reach(tile, dir, stats), inside = new Set(tiles);
      const x = tile.c + 0.5, z = tile.r + 0.5, [dx, dz] = TD.DIRS[dir], reach = stats.reach;
      for (const t of tiles) {
        let outer = 0;
        for (const [dc, dr, bit] of [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]) {
          if (!inside.has(this.board.at(t.c + dc, t.r + dr))) outer |= bit;
        }
        this.glow(t.c + 0.5, t.height + 0.016, t.r + 0.5, 5, 0.485, 0.485, outer, ...colour,
          strength * (t.kind === 'lane' ? 1.2 : 0.8), [x, z, dx, dz], stats.near < 0 ? 0 : reach); // no cone for who reaches all round
      }
      if (stats.near >= 0) this.glow(x + dx * 0.39, tile.height + 0.03, z + dz * 0.39, 6, 0.1, 0.13, 0, ...colour, strength, [0, 0, dx, dz]);
    }

    // The same as a plan to read at a glance, for a unit in the hand and for the chosen one: cold blue panes
    // over what it covers, gold over every lane tile among them, and a big arrow the way it faces. The frames
    // are solid, so they show on the pale roofs too. fresh: tiles it would only reach with an upgrade.
    drawGrid(tile, dir, stats, strength, fresh, beat) {
      const tiles = this.board.reach(tile, dir, stats), inside = new Set(tiles), [dx, dz] = TD.DIRS[dir];
      for (const t of tiles) {
        let outer = 0;
        for (const [dc, dr, bit] of [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]) {
          if (!inside.has(this.board.at(t.c + dc, t.r + dr))) outer |= bit;
        }
        const lane = t.kind === 'lane' || t.kind === 'gate', colour = lane ? GOLD : PLAN, power = strength * (fresh && fresh.has(t) ? beat : 1);
        // Its own tile only gets the frame, so that the light never drowns the unit itself.
        if (t !== tile) this.glow(t.c + 0.5, t.height + 0.016, t.r + 0.5, 11, 0.485, 0.485, outer, ...colour, power * (lane ? 1.15 : 0.8));
        this.frame(t, colour, power * (t === tile ? 0.7 : lane ? 1.9 : 1.1));
      }
      if (stats.near >= 0) this.glow(tile.c + 0.5 + dx * 0.62, tile.height + 0.07, tile.r + 0.5 + dz * 0.62, 6, 0.17, 0.24, 0, 1, 0.9, 0.7, 0.9 * strength, [0, 0, dx, dz]);
    }

    // What the chosen unit would reach with the upgrade that is pointed at, its new tiles beating, and for a
    // Mortar how wide its burst would be, out where its shells land.
    drawUpgrade({ tile, dir, stats: now }, stats, time, calm) {
      const had = new Set(this.board.reach(tile, dir, now)), fresh = new Set(this.board.reach(tile, dir, stats).filter((t) => !had.has(t)));
      this.drawGrid(tile, dir, stats, 1, fresh, calm ? 1.6 : 1.5 + 0.5 * Math.sin(time * 7));
      if (!stats.blast) return;
      const lanes = this.board.reach(tile, dir, stats).filter((t) => t.kind === 'lane');
      const at = lanes.length ? lanes[Math.floor(lanes.length / 2)] : this.board.ahead(tile, dir) || tile, wide = stats.blast / 0.705; // a ring half spread has its light there
      for (const grow of calm ? [0.5] : [0.5, 0.5 + 0.06 * Math.sin(time * 5)]) this.glow(at.c + 0.5, at.height + 0.06, at.r + 0.5, 1, wide, wide, grow, ...EMBER, 2.6);
      this.glow(at.c + 0.5, at.height + 0.05, at.r + 0.5, 4, stats.blast, stats.blast, 0, ...EMBER, 0.5);
    }

    // The way each of the next wave's doors leads, as a ribbon with a pulse running along it: red over the
    // ground, and blue through the air when there are Kites among them.
    drawRibbons({ doors, kites, sim, calm }) {
      const gates = this.board.ofKind('gate'), spot = {}, PIECE = 0.6;
      const taken = new Map(); // lane tile -> the first ribbon over it, so that where lanes join it does not get three times as bright
      const run = (route, up, colour, power) => {
        for (let d = 0.5; d < route.length - 0.5; d += PIECE) {
          route.at(d, spot);
          if (up < 1) {
            const key = Math.floor(spot.z) * 100 + Math.floor(spot.x);
            if (!taken.has(key)) taken.set(key, route);
            if (taken.get(key) !== route) continue;
          }
          const fade = Math.min(1, d * 0.8, (route.length - d) * 0.8);
          this.glow(spot.x, up, spot.z, 10, PIECE / 2, 0.075, calm ? 0.9 : d / 7, ...colour, power * fade, [0, 0, spot.dx, spot.dz]);
        }
      };
      for (const gate of doors) {
        const g = gates.indexOf(gate);
        if (g < 0) continue;
        const home = g * TD.Sim.STATES + sim.sluice;
        run(sim.ground[home], 0.075, [1, 0.2, 0.09], 1.5);
        // And the long roads, once somebody will take them.
        if (sim.wave + 1 >= TD.Sim.FORK_FROM) for (const k of sim.forksOf[g]) run(sim.ground[home | 1 << (TD.FORK_BIT + k)], 0.075, [1, 0.42, 0.1], 1.1);
        if (kites) run(sim.air[g], 1.12, [0.25, 0.7, 1], 1.1);
      }
    }

    // How much of the last quarter turn a turntable still has to go, as an angle: 0 when it stands still.
    swingOf(time, calm) {
      const t = calm ? 1 : Math.min(1, (time - this.turnedAt) / SPUN);
      return t >= 1 ? 0 : (1 - (1 - Math.cos(t * Math.PI)) / 2) * Math.PI / 2;
    }
    // Notices that the tables have turned, and takes what it knows of whoever stands on them along.
    followTables(sim, time) {
      if (sim.turns === this.turns) return;
      const by = this.turns < 0 ? 0 : (sim.turns - this.turns + 64) % 64;
      this.turns = sim.turns;
      if (!by || !this.board.tables.length) return;
      this.turnedAt = time;
      for (const { tiles } of this.board.tables) {
        const views = tiles.map((tile) => this.unitViews.get(tile));
        tiles.forEach((tile, i) => { const from = views[(i + 4 - by % 4) % 4]; if (from) this.unitViews.set(tile, from); else this.unitViews.delete(tile); });
      }
    }
    // The plates themselves: brass and slate, with a bright arrow on each quarter that says which way round. Just
    // before they turn a gold ring beats round them.
    drawTables(sim, time, calm) {
      const left = this.swingOf(time, calm), { drum, block, gem } = this.moving;
      for (const { mid: [x, z], tiles } of this.board.tables) {
        const y = tiles[0].height, soon = sim.phase === 'wave' && !sim.show && sim.spinIn < 1.6, beat = calm ? 0.7 : 0.6 + 0.4 * Math.sin(time * 12);
        drum.add(x, y - 0.1, z, 0.62, 0.045, 0.62, DARK, 0);
        drum.add(x, y - 0.045, z, TABLE, 0.028, TABLE, { layer: LAYER.metal, tint: TINT.brass, seed: 0.3, bevel: 0.01 }, left);
        drum.add(x, y - 0.012, z, TABLE - 0.07, 0.012, TABLE - 0.07, { layer: LAYER.concrete, tint: TINT.slate, seed: 0.6, bevel: 0.005 }, left);
        drum.add(x, y + 0.03, z, 0.1, 0.04, 0.1, { layer: LAYER.metal, tint: TINT.brass, seed: 0.3, bevel: 0.012 }, left);
        gem.add(x, y + 0.11, z, 0.05, 0.06, 0.05, { glow: GOLD, power: soon ? 3 * beat + 1 : 1.6 }, time);
        for (let i = 0; i < 4; i++) {
          const at = left + i * Math.PI / 2, c = Math.cos(at), s = -Math.sin(at);
          block.add(x + c * 0.58, y + 0.003, z + s * 0.58, 0.44, 0.005, 0.016, { layer: LAYER.metal, tint: TINT.brass, bevel: 0.002 }, at);
          // The arrow on the rim, pointing clockwise.
          for (const t of [-1, 1]) { const on = at + Math.PI / 4 - 0.07, far = 0.98 + t * 0.04; block.add(x + Math.cos(on) * far, y + 0.006, z - Math.sin(on) * far, 0.014, 0.006, 0.062, { glow: GOLD, power: soon ? 1.4 + 2 * beat : 1.1, bevel: 0.003 }, on - t * 0.7); }
        }
        if (soon) { this.glow(x, y + 0.05, z, 1, 1.45, 1.45, calm ? 0.6 : (time * 1.4) % 1, ...GOLD, 1.6); this.glow(x, y + 0.03, z, 4, 1.3, 1.3, 0, ...GOLD, 0.35 * beat); }
      }
    }

    // A sluice's barrier: bars that rise across the way that is shut, with a curtain of light between them.
    drawSluices(sim, time, calm) {
      for (const { k, tile, ways, state } of this.board.sluices) {
        let b = this.barriers[k];
        if (!b || b.state !== state) b = this.barriers[k] = { state, at: b ? time : -100 };
        const up = calm ? 1 : Math.min(1, (time - b.at) / 0.45), ease = up * up * (3 - 2 * up), x = tile.c + 0.5, z = tile.r + 0.5;
        ways.forEach(([dx, dz], i) => {
          const shut = i !== state, rise = shut ? ease : 1 - ease, px = x + dx * 0.47, pz = z + dz * 0.47;
          if (rise < 0.02) return;
          const ready = sim.sluiceWait <= 0, beat = calm ? 0.7 : 0.7 + 0.3 * Math.sin(time * 3 + k * 2);
          for (const h of [0.1, 0.24]) this.moving.block.add(px, h * rise, pz, dx ? 0.018 : 0.43, 0.018, dx ? 0.43 : 0.018, { bevel: 0.005, glow: SEA, power: 1.6 + beat });
          for (const s of [-0.3, 0, 0.3]) this.moving.block.add(px - dz * s, 0.17 * rise, pz + dx * s, 0.02, 0.17 * rise, 0.02, { bevel: 0.005, tint: TINT.verdigris });
          this.glow(px, 0.3 * rise, pz, 3, 0.43, 0.3 * rise, dz ? 1 : 0, ...SEA, (ready ? 0.7 : 0.4) * beat + 0.15);
          this.glow(px, 0.03, pz, 4, 0.6, 0.6, 0, ...SEA, 0.4);
        });
      }
    }

    // One trap, flat on its lane tile, so that whoever walks over it still shows. What is left of it is what
    // is still there: a coal that glows, a caltrop that stands, as much of the puddle as has not dried up.
    // grow: 0 to 1 as it is laid. flash: 1 as it goes off, dying away. tone: for a hologram, its colour.
    addTrap(kind, x, y, z, seed, left, time, grow, flash, tone) {
      const lists = tone ? this.ghost : this.moving, beam = tone ? y + 9 : undefined, light = TRAP_LIGHT[kind], uses = TD.TRAPS[kind].uses;
      const put = (shape, px, py, pz, hx, hy, hz, power, turn) => {
        const look = tone ? HOLO : power ? LIT : ASH;
        if (tone) { HOLO.glow = tone; HOLO.power = power ? 1.8 : 1; } else if (power) { LIT.glow = light; LIT.power = power; }
        lists[shape].add(x + px * grow, y + py, z + pz * grow, hx * grow, hy * grow, hz * grow, look, turn || 0, beam);
      };
      if (kind === 0) {
        // A dark bed in a ring of pale ash, so it stands out from a warm road by more than its warmth,
        // and on it a coal for every walker it still has in it.
        if (!tone) lists.drum.add(x, y + 0.004, z, 0.43 * grow, 0.004, 0.43 * grow, PALE, 0);
        put('drum', 0, 0.012, 0, 0.37, 0.012, 0.37, 0);
        for (let i = 0; i < uses; i++) {
          const a = i < 7 ? i / 7 * Math.PI * 2 + seed * 6 : 0, far = i < 7 ? 0.21 + 0.06 * lot(seed, i) : 0, size = 0.048 + 0.022 * lot(seed, i + 9);
          const hot = i < left ? (1.5 + 0.7 * Math.sin(time * (3.5 + 3 * lot(seed, i + 3)) + i * 2.1)) * (1 + 2.2 * flash) : 0;
          put('block', Math.cos(a) * far, 0.02 + size * 0.8, Math.sin(a) * far, size, size * 0.8, size * 0.9, hot, lot(seed, i + 5) * 3);
        }
      } else if (kind === 1) {
        // A puddle in three overlapping rounds, and the light on it. It dries up from the edge.
        const wide = 0.17 + 0.25 * Math.sqrt(left / uses), a = seed * 6, swell = 1 + 0.25 * flash;
        put('drum', 0, 0.006, 0, wide * swell, 0.006, wide * swell, 0.34 + 0.9 * flash);
        put('drum', Math.cos(a) * wide * 0.55, 0.005, Math.sin(a) * wide * 0.55, wide * 0.62, 0.005, wide * 0.62, 0.3 + 0.9 * flash);
        put('drum', Math.cos(a + 2.4) * wide * 0.5, 0.004, Math.sin(a + 2.4) * wide * 0.5, wide * 0.5, 0.004, wide * 0.5, 0.27 + 0.9 * flash);
        for (let i = 0; i < 3; i++) {
          const b = a + 1 + i * 2.1 + Math.sin(time * 0.7 + i) * 0.25, far = wide * (0.28 + 0.14 * i);
          put('drum', Math.cos(b) * far, 0.014, Math.sin(b) * far, wide * (0.2 - 0.04 * i), 0.003, wide * (0.1 - 0.02 * i), 1 + 0.3 * Math.sin(time * 2 + i * 2) + 2 * flash, b);
        }
      } else {
        // Caltrops: a spike that stands on two crossed ones. The trodden ones lie flat and dark.
        for (let i = 0; i < uses; i++) {
          const [sx, sz] = SPIKES[i % SPIKES.length], turn = lot(seed, i) * 3, up = i < left;
          const shine = up ? (1.5 + 0.8 * Math.sin(time * 2.6 + i * 1.9 + seed * 9)) * (1 + 2.2 * flash) : 0;
          put('block', sx, 0.012, sz, 0.1, 0.008, 0.014, up ? 0.8 : 0, turn);
          put('block', sx, 0.012, sz, 0.014, 0.008, 0.1, up ? 0.8 : 0, turn);
          if (up) put('gem', sx, 0.075, sz, 0.042, 0.07, 0.042, shine, turn);
        }
      }
      if (!tone) this.glow(x, y + 0.03, z, 4, 0.55, 0.55, 0, ...light, (0.12 + 0.3 * left / uses) * grow + 0.9 * flash);
    }

    // The traps on the lanes. In a room each has a thin frame in its owner's colour.
    drawTraps({ traps, events, together }, time, calm) {
      const views = this.trapViews;
      for (const event of events) if (event.type === 'spring') { const view = views.get(event.tile); if (view) view.hit = time; }
      for (const view of views.values()) view.seen = false;
      for (const { tile, kind, left, colour } of traps) {
        let view = views.get(tile);
        if (!view || view.kind !== kind) views.set(tile, view = { kind, born: time, hit: -100, seen: true });
        view.seen = true;
        const grow = calm ? 1 : Math.min(1, (time - view.born) / 0.22), flash = calm ? 0 : Math.max(0, 1 - (time - view.hit) / 0.3);
        this.addTrap(kind, tile.c + 0.5, tile.height, tile.r + 0.5, tile.seed, left, time, grow * (2 - grow), flash * flash);
        if (together) this.frame(tile, colour, 0.5);
      }
      for (const [tile, view] of views) if (!view.seen) views.delete(tile);
    }

    // Banana peels: four flaps lying on the lane round a pale middle, and little flames if they burn. They
    // shrivel up in their last second.
    drawPeels(sim, time, calm) {
      const { block, drum, gem } = this.moving, skin = own(T.banana), flesh = light(T.banana);
      for (const { x, z, life, s } of sim.peels) {
        const size = Math.min(1, 0.25 + life * 0.75), turn = x * 7 + z * 3;
        for (let i = 0; i < 4; i++) {
          const at = turn + i * Math.PI / 2 + 0.25 * (i % 2), c = Math.cos(at), n = Math.sin(at);
          block.add(x + c * 0.1 * size, 0.016, z - n * 0.1 * size, 0.085 * size, 0.011, 0.038 * size, skin, at, KIND.unit);
          block.add(x + c * 0.08 * size, 0.029, z - n * 0.08 * size, 0.055 * size, 0.004, 0.02 * size, flesh, at, KIND.unit);
        }
        drum.add(x, 0.035, z, 0.034 * size, 0.022, 0.034 * size, skin, 0, KIND.unit);
        this.glow(x, 0.03, z, 4, 0.5 * size, 0.5 * size, 0, ...OWN[T.banana], s.fry ? 0.2 : 0.42);
        if (!s.fry) continue;
        for (let i = 0; i < 3; i++) { const at = turn + i * 2.1, up = calm ? 0.5 : 0.5 + 0.5 * Math.sin(time * 11 + i * 2 + turn); gem.add(x + Math.cos(at) * 0.07, 0.07 + 0.02 * up, z + Math.sin(at) * 0.07, 0.026 * size, (0.05 + 0.04 * up) * size, 0.026 * size, { glow: EMBER, power: 2.2 + up }); }
        this.glow(x, 0.04, z, 4, 0.55, 0.55, 0, ...EMBER, 0.6);
      }
    }

    // The team's landmarks: a ring that fills with gold as they are paid for, and then what they do.
    drawWorks(sim, time, calm) {
      for (const { k, what, cost, tile } of this.board.works) {
        const x = tile.c + 0.5, z = tile.r + 0.5, y = tile.height, share = sim.works[k] / cost, done = share >= 1;
        const bits = 20;
        for (let i = 0; i < bits && !done; i++) {
          const a = i / bits * Math.PI * 2 + Math.PI / 4, lit = i < Math.round(share * bits);
          this.moving.block.add(x + Math.cos(a) * 0.44, y + 0.02, z - Math.sin(a) * 0.44, 0.014, 0.02, 0.05, lit ? { turn: a, glow: GOLD, power: 2.2 } : { turn: a, ...DARK });
        }
        if (what === 'lighthouse') {
          const top = y + 1.25;
          this.moving.gem.add(x, top, z, 0.075, 0.1, 0.075, done ? { glow: [1, 0.86, 0.5], power: 4, turn: time } : { layer: LAYER.glaze, tint: TINT.teal });
          const lamp = done && sim.lamp;
          if (!lamp) continue;
          const dx = Math.cos(lamp.angle), dz = Math.sin(lamp.angle), half = Math.hypot(this.board.cols, this.board.rows) * 0.42;
          // The beam itself up in the air, and the light it throws on the town.
          this.glow(x + dx * half, top - 0.2, z + dz * half, 9, half, half * 2 * Math.tan(TD.Sim.BEAM_HALF), 0, 1, 0.82, 0.42, 0.34, [0, 0, dx, dz]);
          this.glow(x + dx * half, 0.06, z + dz * half, 9, half, half * 2 * Math.tan(TD.Sim.BEAM_HALF), 0, 1, 0.74, 0.36, 0.5, [0, 0, dx, dz]);
          this.glow(x, top, z, 0, 0.9, 0.9, 0, 1, 0.8, 0.4, 0.9);
        } else {
          const age = time - this.rungAt, swing = calm ? 0 : Math.exp(-age * 1.1) * Math.sin(age * 11) * 0.09;
          this.moving.gem.add(x + swing, y + 0.47, z + swing, 0.04, 0.055, 0.04, done ? { glow: SEA, power: sim.bellReady ? 3 : 0.8 } : DARK);
          if (sim.bellReady) this.glow(x, y + 0.6, z, 0, 0.6, 0.6, 0, ...SEA, calm ? 0.5 : 0.45 + 0.2 * Math.sin(time * 4));
        }
      }
    }

    // Tiny townspeople stroll along the kerbs between waves. When the doors breathe in they run for the
    // nearest doorway, and nobody is about while there is fighting.
    drawFolk({ sim, calm }, dt, time) {
      const inside = sim.phase === 'wave', was = this.out;
      this.out = Math.max(0, Math.min(1, this.out + (inside ? -dt / 1.1 : dt / 1.6)));
      if (this.out <= 0) return;
      const spot = {}, hurry = inside && !calm;
      for (let i = 0; i < FOLK; i++) {
        const lot = (n) => { const v = Math.sin((i + 1) * n) * 43758.5; return v - Math.floor(v); };
        const route = sim.ground[i % this.board.ofKind('gate').length * TD.Sim.STATES + sim.sluice], room = route.length - 3.4;
        // Each has a stretch of kerb of their own, and walks up and down it.
        const stretch = Math.min(room, 2.5 + lot(7.7) * 3), from = 1.4 + lot(12.9) * (room - stretch);
        const walk = ((calm ? 0 : time * (0.16 + 0.1 * lot(3.3))) + lot(5.1) * stretch * 2) % (stretch * 2), back = walk > stretch;
        route.at(from + (back ? stretch * 2 - walk : walk), spot);
        const side = lot(9.4) > 0.5 ? 1 : -1, home = 1 - this.out, off = side * (0.34 + 0.2 * home), size = was < 1 || inside ? Math.min(1, this.out * 3) : 1;
        const x = spot.x - spot.dz * off, z = spot.z + spot.dx * off, step = calm ? 0 : Math.abs(Math.sin(time * (hurry ? 22 : 7) + i)) * 0.012;
        const turn = hurry ? Math.atan2(-spot.dx * side, -spot.dz * side) : Math.atan2(-spot.dz, spot.dx) + (back ? Math.PI : 0);
        this.person(i, x, step, z, size, turn);
      }
      // The same along the quay, in front of the houses. They go indoors too.
      const { cols, rows } = this.board, { y: quay } = TD.QUAY, long = cols + rows, many = Math.round(long * 0.7);
      for (let i = 0; i < many; i++) {
        const lot = (n) => { const v = Math.sin((i + 31) * n) * 43758.5; return v - Math.floor(v); };
        const stretch = 1.5 + lot(7.7) * 3, from = 0.3 + lot(12.9) * (long - 0.6 - stretch);
        const walk = ((calm ? 0 : time * (0.13 + 0.1 * lot(3.3))) + lot(5.1) * stretch * 2) % (stretch * 2), back = walk > stretch;
        const at = from + (back ? stretch * 2 - walk : walk), left = at < cols, off = (0.2 + 0.1 * lot(9.4)) * (0.3 + 0.7 * this.out);
        const step = calm ? 0 : Math.abs(Math.sin(time * (hurry ? 22 : 7) + i)) * 0.014, size = 1.45 * (was < 1 || inside ? Math.min(1, this.out * 3) : 1);
        // The corner is walked round at its outside, so nobody goes through the tower.
        const turn = hurry ? (left ? Math.PI / 2 : Math.PI) : (left ? 0 : Math.PI / 2) + (back ? Math.PI : 0);
        this.person(i, left ? at : cols + off, quay + step, left ? rows + off : rows - (at - cols), size, turn);
      }
    }
    // One of the townspeople: a coat, a head and a hat.
    person(i, x, y, z, size, turn) {
      const { block, drum, gem } = this.moving, coat = [TINT.rose, TINT.teal, TINT.cream, TINT.violet, TINT.copper][i % 5];
      drum.add(x, y + 0.042 * size, z, 0.02 * size, 0.036 * size, 0.02 * size, { layer: LAYER.concrete, tint: coat, bevel: 0.006 }, turn);
      gem.add(x, y + 0.094 * size, z, 0.02 * size, 0.022 * size, 0.02 * size, { layer: LAYER.concrete, tint: TINT.ivory }, turn);
      block.add(x, y + 0.116 * size, z, (i % 3 ? 0.02 : 0.026) * size, 0.008 * size, 0.02 * size, { layer: LAYER.concrete, tint: i % 3 ? TINT.ink : TINT.rose, bevel: 0.002 }, turn);
    }

    // Chevrons of light that run from each gate to the goal while nothing is attacking.
    drawFlow(time, calm) {
      const gap = 0.8, shift = calm ? 0 : (time * 0.9) % gap;
      for (const { tiles, far, near } of this.paths) {
        for (let k = Math.ceil((near + 0.45 + shift) / gap); k * gap - shift < far - 0.1; k++) {
          const d = k * gap - shift, along = far - d;
          const i = Math.min(tiles.length - 2, Math.floor(along)), t = along - i;
          const a = tiles[i], b = tiles[i + 1], h = [b.c - a.c, b.r - a.r];
          // Lean into corners instead of snapping round them.
          const next = t > 0.7 ? tiles[i + 2] : null, prev = t < 0.3 ? tiles[i - 1] : null;
          if (next) { const m = (t - 0.7) / 0.6; h[0] += (next.c - b.c - h[0]) * m; h[1] += (next.r - b.r - h[1]) * m; }
          if (prev) { const m = (0.3 - t) / 0.6; h[0] += (a.c - prev.c - h[0]) * m; h[1] += (a.r - prev.r - h[1]) * m; }
          const l = Math.hypot(h[0], h[1]) || 1;
          const beat = 0.5 + 0.5 * Math.sin(d * 1.05 + (calm ? 0 : time * 2.4));
          const fade = Math.min(1, (d - near - 0.35) * 2, (far - d) * 2);
          this.glow(a.c + 0.5 + (b.c - a.c) * t, 0.05, a.r + 0.5 + (b.r - a.r) * t, 6, 0.2, 0.17, 0,
            1, 0.26, 0.10, Math.max(0, fade) * (0.4 + 0.8 * beat * beat * beat), [0, 0, h[0] / l, h[1] / l]);
        }
      }
    }

    // The doors the next wave comes out of beat red until someone starts it: outwards, not in.
    drawDoors(doors, time, calm) {
      const beat = calm ? 0.6 : 0.5 + 0.5 * Math.sin(time * 3.6);
      for (const gate of doors) {
        const x = gate.c + 0.5, z = gate.r + 0.5;
        this.frame(gate, RED, 1 + 2.4 * beat);
        for (const lag of calm ? [0] : [0, 0.5]) this.glow(x + 0.1, 0.05, z, 1, 1.7, 1.7, calm ? 0.45 : (time * 0.7 + lag) % 1, ...RED, 1.6);
        this.glow(x - 0.28, 0.52, z, 3, 0.33, 0.49, 0, ...RED, 0.15 + 0.7 * beat);
        this.glow(x - 0.1, 0.6, z, 0, 1 + 0.4 * beat, 1 + 0.4 * beat, 0, ...RED, 0.2 + 0.6 * beat);
        this.glow(x - 0.28, 1.3, z, 2, 0.34, 0.65, 0, ...RED, 0.25 + 0.6 * beat);
      }
    }

    // The doors the coming wave uses.
    opening(sim) {
      const gates = this.board.ofKind('gate');
      return sim.show ? gates : sim.forecast(sim.wave).doors.map((i) => gates[i]).filter(Boolean);
    }

    // The doors this wave comes out of breathe in before they open: rings close on each gate and it swells,
    // and amber chevrons run out over the first two tiles of its lane. t runs 0 to 1.
    drawBreath(t, sim, calm) {
      for (const gate of this.opening(sim)) {
        const way = this.board.trail(gate, sim.sluice), rise = Math.min(1, t * 4) * Math.min(1, (1 - t) * 6), beat = calm ? 1 : 0.65 + 0.35 * Math.sin(t * 24);
        this.frame(gate, RED, 2.4 * rise * beat);
        for (let k = 0; k < 4; k++) {
          const d = 0.8 + k * 0.5, i = Math.floor(d), a = way[i], b = way[i + 1];
          if (!b) break;
          const hx = b.c - a.c, hz = b.r - a.r, lit = calm ? 1 : Math.max(0, 1 - Math.abs((t * 3.2 % 1) * 5 - 0.5 - k) * 0.7);
          const px = a.c + 0.5 + hx * (d - i), pz = a.r + 0.5 + hz * (d - i);
          for (const s of [-1, 1]) {
            const ux = -hx * 0.24 - hz * 0.3 * s, uz = -hz * 0.24 + hx * 0.3 * s; // from the tip back along one arm
            this.moving.block.add(px + hx * 0.12 + ux / 2, 0.035, pz + hz * 0.12 + uz / 2, 0.2, 0.014, 0.05, paint(DARK, { turn: Math.atan2(-uz, ux), glow: WARN, power: rise * (0.8 + 2.6 * lit) }));
          }
        }
        for (const t of way.slice(1, 3)) {
          this.glow(t.c + 0.5, t.height + 0.016, t.r + 0.5, 11, 0.485, 0.485, 15, ...WARN, 0.85 * rise * beat);
          this.frame(t, WARN, 1.7 * rise * beat);
        }
        const x = gate.c + 0.5, z = gate.r + 0.5;
        for (const lag of [0, 0.3, 0.6]) {
          const k = (t * 1.6 + lag) % 1;
          this.glow(x, 0.06, z, 1, 1.5, 1.5, 1 - k, ...RED, 1.5 * Math.min(1, t * 3));
        }
        this.glow(x - 0.1, 0.5, z, 0, 0.7 + t * 0.7, 0.7 + t * 0.7, 0, ...RED, 0.9 * t);
      }
    }

    // The sky clock's turning arms. Its still arm holds a small star once every page is found.
    drawClock(time, complete) {
      if (!this.clockSpot) return;
      const [x, y, z] = this.clockSpot;
      [[0.3, 0.46, 0.35, TINT.rose], [0.25, 0.54, -0.55, TINT.teal], [0.19, 0.62, 0.9, TINT.violet]].forEach(([long, up, speed, tint], i) => {
        const a = time * speed + i * 2.1, c = Math.cos(a), s = Math.sin(a);
        this.moving.block.add(x + c * long / 2, y + up, z - s * long / 2, long / 2, 0.008, 0.01, { turn: a, tint: TINT.brass });
        this.moving.gem.add(x + c * long, y + up + 0.03, z - s * long, 0.05, 0.05, 0.05, { turn: a, layer: LAYER.glaze, tint });
      });
      if (complete) {
        this.moving.gem.add(x, y + 0.48 + Math.sin(time * 1.8) * 0.015, z + 0.36, 0.045, 0.075, 0.045, { glow: BLUE, power: 2.6, turn: time });
        this.glow(x, y + 0.48, z + 0.36, 0, 0.4, 0.4, 0, ...BLUE, 0.5);
      }
    }

    // Where the loose page over this tile hangs.
    pageSpot(tile) { return [tile.c + 0.5, tile.height + clearOf(tile) + 0.12, tile.r + 0.5]; }

    // Loose pages of the story, lit like paper lanterns. A page that was just found flies off.
    drawPages(pages, time, calm) {
      for (const { tile, age } of pages) {
        const [x, up, z] = this.pageSpot(tile), gone = Math.max(0, age), size = 1 - gone;
        const sway = calm ? 0 : time + tile.seed * 20;
        const y = up + Math.sin(sway * 1.4) * 0.03 + gone * gone * 1.1;
        this.moving.block.add(x, y, z, 0.075 * size, 0.1 * size, 0.005, { bevel: 0.002, glow: PAPER, power: 1.5, turn: Math.PI / 4 + Math.sin(sway * 0.8) * 0.6 + gone * 7 });
        this.glow(x, y, z, 0, 0.42, 0.42, 0, ...PAPER, 0.16 * size);
        if (gone) this.glow(x, tile.height + 0.05, z, 1, 1.3, 1.3, gone, ...PAPER, 1.1);
      }
    }

    // The gold bolt over a charged unit, for clicking it: where it hangs, and half its size on the screen.
    badgeAt(tile) { return { spot: this.swarm.badgeSpot(tile), half: this.swarm.badge / this.swarm.pixel / 2 }; }

    // Where a player's marker floats right now (used for name tags).
    markerSpot(id) { const m = this.markers.get(id); return m ? m.spot : null; }

    animate(scene) {
      const { time, calm, hover, plan, carry } = scene;
      const dt = Math.max(0, Math.min(0.1, time - this.lastTime));
      this.lastTime = time;
      const gems = this.moving.gem;
      for (const batch of this.batches) if (!batch.still) batch.list.count = 0;
      this.glowCount = 0;
      for (const cast of this.casts.values()) cast.count = 0;
      for (const { asset, x, y, z, angle } of this.props) this.addCast(asset, x, y, z, angle, 0);

      const sim = scene.sim, wave = sim.phase === 'wave', breath = wave && sim.time < TD.Sim.BREATH;
      // While some doors breathe in, the others go dark.
      const opening = breath ? this.opening(sim) : [], asleep = breath ? this.board.ofKind('gate').filter((gate) => !opening.includes(gate)) : [];
      const sleepy = 1 - 0.8 * Math.min(1, sim.time * 5, (TD.Sim.BREATH - sim.time) * 5);
      // Real bloom does part of the work of the painted-on halos.
      for (const g of this.airGlows) {
        this.glow(...g);
        const at = (this.glowCount - 1) * GLOW_SIZE + 11;
        if (this.post && (g[3] === 0 || g[3] === 4)) this.glows[at] *= 0.65;
        if (asleep.some((gate) => Math.hypot(g[0] - gate.c - 0.5, g[2] - gate.r - 0.5) < 1.2)) this.glows[at] *= sleepy;
      }
      this.busy += ((wave ? 1 : 0) - this.busy) * (1 - Math.exp(-dt * 3));
      for (const event of scene.events) if (event.type === 'bell') this.rungAt = time;
      if (!wave) { this.drawFlow(time, calm); this.drawDoors(scene.doors, time, calm); this.drawRibbons(scene); }
      else if (breath) this.drawBreath(sim.time / TD.Sim.BREATH, sim, calm);
      this.drawSluices(sim, time, calm);
      this.drawWorks(sim, time, calm);
      this.drawTraps(scene, time, calm);
      this.drawPeels(sim, time, calm);
      this.drawFolk(scene, dt, time);
      this.followTables(sim, time);
      this.drawTables(sim, time, calm);
      this.drawUnits(scene, dt);
      this.swarm.update(scene, scene.step, this.rig, this.lean);
      if (carry) this.drawCarry(carry, time, calm);
      else this.since.carry = null;

      // What friends are holding, as holograms in their own colours.
      for (const { type, trap, tile, dir, colour, stats } of scene.ghosts) {
        if (trap >= 0) { this.addTrap(trap, tile.c + 0.5, tile.height + 0.015, tile.r + 0.5, tile.seed, TD.TRAPS[trap].uses, time, 1, 0, colour.map((v) => v * 0.75)); continue; }
        this.drawGhost(type, tile, dir, colour, 0.75, 9, calm, time);
        this.drawRange(tile, dir, colour, 0.35, stats);
      }

      // The chosen unit's cone, or what an upgrade would make of it.
      if (plan && scene.preview) this.drawUpgrade(plan, scene.preview, time, calm);
      else if (plan) this.drawGrid(plan.tile, plan.dir, plan.stats, 0.85);

      // The star at the goal. It dims as it is hurt, and loses the three shards circling it.
      if (this.goalSpot) {
        const [x, z] = this.goalSpot, bob = Math.sin(time * 1.5) * 0.035, health = sim.lives / sim.mostLives;
        // From 10 down it flickers and a crack opens; from 5 down it is full of them, and they glow red.
        const hurt = sim.lives > 10 || health >= 1 ? 0 : sim.lives > 5 ? 1 : 2, noise = Math.sin(time * 31) * Math.sin(time * 17.3) * Math.sin(time * 7.1);
        const flicker = calm || !hurt ? 1 : 1 - (hurt === 2 ? 0.55 : 0.3) * Math.max(0, noise + 0.25);
        gems.add(x, 0.66 + bob, z, 0.17, 0.3, 0.17, { glow: BLUE, power: (0.5 + 1.9 * health) * flicker, turn: time * 0.6 });
        for (let i = 0; i < [0, 4, 11][hurt]; i++) { // cracks: dark splinters just proud of its faces
          const a = time * 0.6 + Math.PI / 4 + Math.floor(i / 3) * Math.PI / 2, up = (i % 3 - 1) * 0.085, out = 0.124 * (1 - Math.abs(up) / 0.3);
          this.moving.block.add(x + Math.cos(a + (i % 2 ? 0.3 : -0.25)) * out, 0.66 + bob + up, z - Math.sin(a + (i % 2 ? 0.3 : -0.25)) * out, 0.012, 0.05, 0.008,
            { turn: a + (i % 2 ? 0.7 : -0.6), bevel: 0.002, ...(hurt === 2 ? { glow: RED, power: 3 } : DARK) });
        }
        if (hurt === 2) this.glow(x, 0.66, z, 0, 0.9, 0.9, 0, ...RED, 0.55 * flicker);
        for (let i = 0; i < Math.ceil(health * 3); i++) {
          const a = -time * 0.9 + i * Math.PI * 2 / 3;
          gems.add(x + Math.cos(a) * 0.32, 0.6 + Math.sin(time * 1.3 + i * 2) * 0.09, z + Math.sin(a) * 0.32,
            0.04, 0.075, 0.04, { glow: BLUE, power: 3, turn: a });
        }
      }

      this.drawClock(calm ? 0 : time, scene.complete);
      this.drawPages(scene.pages, time, calm);

      if (hover) {
        const { tile } = hover, age = this.ageOf('hover', tile, time);
        if (tile.kind !== 'high' && tile.kind !== 'ground' && !hover.stats) this.frame(tile, [0.34, 0.5, 0.62], 0.8);
        else {
          this.glow(tile.c + 0.5, tile.height + 0.02, tile.r + 0.5, 7, 0.62, 0.62, calm ? 9 : age, ...hover.colour, 1);
          if (hover.stats) this.drawRange(tile, hover.dir, hover.colour, 0.4, hover.stats);
        }
      } else this.since.hover = null;
      this.drawMarkers(scene);

      for (const ping of scene.pings) {
        const age = time - ping.at, t = age / 1.5;
        const x = ping.tile.c + 0.5, z = ping.tile.r + 0.5, y = ping.tile.height + 0.05, k = ping.colour;
        if (ping.kind >= TD.Session.PING.call) { // a call stays for three seconds: a beam, a frame, and a ring every second
          const left = TD.Session.lifeOf(ping.kind) - age, fade = Math.min(1, left * 2, age * 8);
          if (left <= 0) continue;
          this.frame(ping.tile, k, 2.2 * fade);
          this.glow(x, y, z, 1, 1.8, 1.8, calm ? 0.4 : age % 1, ...k, 1.5 * fade);
          this.glow(x, y, z, 2, 0.3, 1.5, 0, ...k, 0.9 * fade);
          continue;
        }
        if (t < 0 || t >= 1) continue;
        this.glow(x, y, z, 1, 1.9, 1.9, t, ...k, 1.3);
        this.glow(x, y + 0.01, z, 1, 1.4, 1.4, t * 1.35 - 0.2, ...k, 1);
        this.glow(x, y, z, 2, 0.24, 1.2, 0, ...k, 1.2 * (1 - t) * (1 - t));
      }
    }

    frame(tile, colour, power) {
      const x = tile.c + 0.5, z = tile.r + 0.5, y = tile.height + 0.012;
      for (const s of [-1, 1]) {
        this.moving.block.add(x, y, z + s * 0.455, 0.47, 0.008, 0.009, { glow: colour, power });
        this.moving.block.add(x + s * 0.455, y, z, 0.009, 0.008, 0.44, { glow: colour, power });
      }
    }

    drawMarkers({ time, players, calm }) {
      const seen = new Set(), sharing = new Map();
      for (const player of players) {
        if (!player.tile) continue;
        seen.add(player.id);
        const tile = player.tile;
        let m = this.markers.get(player.id);
        // Float clear of a unit, and of the gold bolt over a charged one.
        const view = this.unitViews.get(tile), lift = !view ? clearOf(tile) : this.swarm.over + (view.full ? 0.24 + this.swarm.badge : 0.2);
        if (!m) { m = { tile: null, from: null, start: time, spot: null, lift }; this.markers.set(player.id, m); }
        if (m.tile !== tile) { m.from = m.spot; m.tile = tile; m.start = time; m.lift = lift; }
        m.lift += (lift - m.lift) * 0.16;

        // Several people on one tile spread out in a small ring.
        const place = sharing.get(tile) || 0;
        sharing.set(tile, place + 1);
        const spread = place ? 0.3 : 0, angle = place * 2.4;
        const end = [tile.c + 0.5 + Math.cos(angle) * spread, tile.height + m.lift, tile.r + 0.5 + Math.sin(angle) * spread];
        const from = m.from || [end[0], end[1] + 0.8, end[2]];
        const age = time - m.start;
        const t = calm ? 1 : Math.max(0, Math.min(1, age / 0.32)), ease = t * t * (3 - 2 * t);
        m.spot = [0, 1, 2].map((i) => from[i] + (end[i] - from[i]) * ease);
        m.spot[1] += Math.sin(t * Math.PI) * 0.45;
        const bob = calm ? 0 : Math.sin(time * 2.6 + player.id) * 0.03;
        const colour = player.colour;
        this.moving.gem.add(m.spot[0], m.spot[1] + bob, m.spot[2], 0.1, 0.17, 0.1, { glow: colour, power: 1.7, turn: time * 1.4 });
        this.glow(m.spot[0], m.spot[1] + bob, m.spot[2], 0, 0.42, 0.42, 0, ...colour, 0.45);

        // Corner brackets that snap in around the tile.
        const k = 0.455 + place * 0.02 + (calm ? 0 : 0.25 * Math.exp(-age * 11));
        const y = tile.height + 0.022 + place * 0.012;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const cx = tile.c + 0.5 + sx * k, cz = tile.r + 0.5 + sz * k;
          this.moving.block.add(cx - sx * 0.085, y, cz, 0.1, 0.014, 0.015, { glow: colour, power: 2 });
          this.moving.block.add(cx, y, cz - sz * 0.1, 0.015, 0.014, 0.085, { glow: colour, power: 2 });
        }
      }
      for (const id of [...this.markers.keys()]) if (!seen.has(id)) this.markers.delete(id);
    }

    // which: says yes to the lists wanted. shadows: leave the desk out.
    // mute: only when drawing the board itself, [uniform, how far the town is drained of colour].
    drawBatches(which, shadows, mute) {
      const gl = this.gl;
      for (const batch of this.batches) {
        if (!which(batch)) continue;
        const count = batch.list.count - (shadows && batch.desk ? 1 : 0);
        if (count <= 0) continue;
        if (mute) gl.uniform1f(mute[0], batch.still ? mute[1] : 0);
        gl.bindVertexArray(batch.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, batch.indexCount, gl.UNSIGNED_SHORT, 0, count);
      }
    }

    render(rig, scene) {
      const gl = this.gl;
      if (gl.isContextLost()) return;
      const look = scene.look, w = this.canvas.width, h = this.canvas.height, grade = GRAPHICS[look.graphics] || GRAPHICS.balanced;
      this.slantTo(grade.slant);
      this.lean = this.frugal || !!grade.lean;
      if (this.post) {
        try { this.post.fit(w, h, this.smooth ? grade.samples : 0); } catch (error) { this.post = null; console.warn('Glow is off on this device.', error); }
      }
      this.tally.calls = 0;
      this.rig = rig;
      this.takeAssets();
      if (this.laid !== this.board.version) this.layAgain(); // a sluice was thrown: the arrows point another way, the shadows stay
      this.aimSun(look.sun, look.height);
      this.animate(scene);

      for (const batch of this.batches) {
        if (batch.still || !batch.list.count) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.list.data, 0, batch.list.count * 16);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.glows, 0, this.glowCount * GLOW_SIZE);
      for (const cast of this.casts.values()) {
        if (!cast.count) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, cast.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, cast.data, 0, cast.count * CAST_SIZE);
      }

      // 1. Shadows from the key light. The town's are kept from one picture to the next.
      for (const unit of [gl.TEXTURE2, gl.TEXTURE6]) { gl.activeTexture(unit); gl.bindTexture(gl.TEXTURE_2D, null); }
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      if (!this.baked) { this.castShadows(this.townShadow, true); this.baked = true; }
      this.castShadows(this.quickShadow, false);
      gl.disable(gl.POLYGON_OFFSET_FILL);

      // 2. The board.
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.post ? this.post.canvas : null);
      gl.viewport(0, 0, w, h);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.colourMap);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.detailMap);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.townShadow.map);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.heightMap);
      gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.quickShadow.map);
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.reliefMap);
      const lamps = [...this.lamps.slice(0, TOWN_LAMPS), ...this.unitLamps], { cols, rows } = this.board;
      const closer = Math.max(0, Math.min(1, (0.9 - rig.now.zoom) / 0.35));
      // First the board and what stands on it, which hides most of the quay, then the houses round it.
      for (const { program, at } of [this.prog.scene, this.prog.town]) {
        const town = program === this.prog.town.program;
        gl.useProgram(program);
        gl.uniform1i(at.uColour, 0); gl.uniform1i(at.uDetail, 1);
        gl.uniform1i(at.uShadow, 2); gl.uniform1i(at.uHeights, 3); gl.uniform1i(at.uCast, 6);
        gl.uniform1i(at.uRelief, 7);
        gl.uniform1f(at.uRich, this.lean ? 0 : 1);
        gl.uniform1f(at.uSteps, this.lean || look.relief < 0.01 ? 0 : grade.steps);
        gl.uniform1f(at.uDepth, look.relief);
        gl.uniformMatrix4fv(at.uViewProj, false, rig.viewProj);
        gl.uniformMatrix4fv(at.uLight, false, this.lightMatrix);
        gl.uniform2f(at.uRes, w, h);
        gl.uniform3fv(at.uEye, rig.eye);
        gl.uniform3fv(at.uForward, rig.fwd);
        gl.uniform1f(at.uFocus, rig.dist);
        gl.uniform1f(at.uTime, scene.calm ? 0 : scene.time);
        gl.uniform3fv(at.uKey, this.key);
        gl.uniform1f(at.uExposure, look.exposure);
        gl.uniform1f(at.uFog, look.fog);
        gl.uniform1f(at.uWet, scene.rain);
        gl.uniform1f(at.uTexel, 1 / SHADOW_SIZE);
        gl.uniform2f(at.uBoard, cols, rows);
        gl.uniform1i(at.uLampCount, lamps.length);
        gl.uniform3fv(at.uLampPos, lamps.flatMap((lamp) => lamp.at));
        gl.uniform3fv(at.uLampCol, lamps.flatMap((lamp) => lamp.colour));
        gl.uniform1f(at.uBusy, this.busy);
        gl.uniform1f(at.uNear, closer * closer * (3 - 2 * closer));
        this.drawBatches((batch) => !batch.ghost && batch.town === town, false, [at.uMute, 1 - look.colour * (1 - 0.6 * this.busy)]);
      }
      this.drawCasts(rig, false, look.exposure);
      // The line round every unit.
      const rim = this.prog.rim;
      gl.useProgram(rim.program);
      gl.cullFace(gl.FRONT);
      gl.uniformMatrix4fv(rim.at.uViewProj, false, rig.viewProj);
      gl.uniform3fv(rim.at.uForward, rig.fwd);
      gl.uniform2f(rim.at.uRes, w, h);
      gl.uniform1f(rim.at.uExposure, look.exposure);
      gl.uniform1f(rim.at.uThick, Math.min(0.034, Math.max(0.014, this.swarm.pixel * RIM_DOTS))); // on a phone a full line would hide the unit's own colour
      gl.uniform3fv(rim.at.uTone, RIM);
      this.drawBatches((batch) => !batch.ghost && !batch.still);
      gl.cullFace(gl.BACK);

      // 3. The backdrop, wherever nothing else is, and then the battle.
      gl.useProgram(this.prog.back.program);
      gl.uniform2f(this.prog.back.at.uRes, w, h);
      gl.uniform1f(this.prog.back.at.uExposure, look.exposure);
      gl.bindVertexArray(this.emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.swarm.drawSolid(rig, { w, h, exposure: look.exposure, key: this.key, light: this.lightMatrix });

      // 4. Holograms, then light in the air and on the ground, then dust, rain and sparks.
      const time = scene.calm ? 0 : scene.time;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      const holo = this.prog.holo;
      gl.useProgram(holo.program);
      gl.uniformMatrix4fv(holo.at.uViewProj, false, rig.viewProj);
      gl.uniform3fv(holo.at.uEye, rig.eye);
      gl.uniform1f(holo.at.uTime, time);
      this.drawBatches((batch) => batch.ghost);

      gl.disable(gl.CULL_FACE);
      const air = this.prog.glow, speck = this.prog.speck;
      for (const { program: light, at: spot } of [air, speck]) {
        gl.useProgram(light);
        gl.uniformMatrix4fv(spot.uViewProj, false, rig.viewProj);
        gl.uniform3fv(spot.uRight, rig.right);
        gl.uniform3fv(spot.uUp, rig.up);
        gl.uniform1f(spot.uTime, time);
        if (light === air.program) {
          gl.bindVertexArray(this.glowVao);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.glowCount);
        }
      }
      gl.bindVertexArray(this.emptyVao);
      gl.uniform1i(speck.at.uHeights, 3);
      gl.uniform1f(speck.at.uPixel, 2 * rig.dist * rig.lens / h);
      gl.uniform1f(speck.at.uAmount, scene.rain);
      const spots = this.sparkSpots.slice(0, MOST_SPOTS);
      gl.uniform2f(speck.at.uBoard, cols, rows);
      gl.uniform1i(speck.at.uSpotCount, spots.length);
      gl.uniform4fv(speck.at.uSpots, spots.flatMap((spot) => spot.at));
      gl.uniform3fv(speck.at.uTints, spots.flatMap((spot) => spot.colour));
      const drops = scene.rain > 0.01 ? (this.lean ? FEW_DROPS : grade.rain) : 0;
      gl.uniform2f(speck.at.uCounts, DUST, drops);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, DUST + drops + SPARKS * spots.length);
      this.swarm.drawLight(rig);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);

      // 5. Glow, sharpening and vignette, onto the screen.
      if (this.post) this.post.finish(look, scene.slow);
      this.drawCalls = this.tally.calls;
    }
  }

  TD.SceneRenderer = SceneRenderer;
})(window);
