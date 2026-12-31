// Draws a board. Reads board state, never changes it.
// Every solid thing is an instance of one of three shapes (block, drum, gem), so the whole
// board is one draw call per shape, twice: once for the shadow map, once for the picture.
// Units that are only planned go in a third set of lists, `ghost`, drawn as holograms.
// post.js then adds contact shading and glow. Only things with glow power above the glow
// threshold (TD.look) bloom: give projectiles and tower cores a power of 2 or more.
(function (root) {
  const TD = root.TD = root.TD || {};
  const M = TD.M, LAYER = TD.LAYER;
  const SHADOW_SIZE = 2048;
  const MAX_GLOWS = 340, GLOW_SIZE = 16;
  const DUST = 240, RAIN = 420, SPARKS = 34; // sparks are per gate and per goal
  const KIND = { prop: 0, ground: 1, high: 2, lane: 3, gate: 4, goal: 5, table: 7 };
  const TILE_LAYER = { lane: LAYER.plate, gate: LAYER.plate, goal: LAYER.metal };
  // By district: the high and low floors, and the colour of the small lights in the walls.
  const FLOORS = [null, [LAYER.brick, LAYER.ash], [LAYER.glaze, LAYER.moss], [LAYER.mosaic, LAYER.salt], [LAYER.chart, LAYER.starglass]];
  const WALL_LIGHT = [null, [1, 0.42, 0.14], [0.22, 0.9, 0.58], [1, 0.72, 0.32], [0.52, 0.42, 1]];
  // How far above a tile things must float to clear what stands on it.
  const LIFT = { goal: 1.2, gate: 1.45, kiln: 1.2, lamp: 1.3, ear: 1.05, tree: 1.35, clock: 1.0, boat: 1.05 };
  const clearOf = (tile) => LIFT[tile.landmark || tile.kind] || 0.55;
  // Paint for props, as numbered in the scene shader.
  const TINT = { brass: 1, verdigris: 2, rose: 3, cream: 4, teal: 5, violet: 6, copper: 7 };
  const RED = [1, 0.10, 0.06], BLUE = [0.12, 0.5, 1], AMBER = [1, 0.55, 0.2], CYAN = [0.2, 0.75, 0.9];
  const EMBER = [1, 0.34, 0.08], PAPER = [1, 0.74, 0.44], PEAR = [0.85, 0.85, 0.22];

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

  // ---- instance list -----------------------------------------------------
  class Instances {
    constructor(capacity) { this.capacity = capacity; this.data = new Float32Array(capacity * 16); this.count = 0; }
    add(x, y, z, hx, hy, hz, look) {
      if (this.count >= this.capacity) return;
      const o = look || {}, glow = o.glow || [0, 0, 0], power = o.power === undefined ? 1 : o.power;
      this.data.set([
        x, y, z, o.turn || 0,
        hx, hy, hz, o.bevel === undefined ? Math.min(0.015, hx * 0.4, hy * 0.4, hz * 0.4) : o.bevel,
        o.layer === undefined ? LAYER.metal : o.layer, o.kind || 0, o.seed || 0, o.edges || 0,
        glow[0] * power, glow[1] * power, glow[2] * power, o.tint || 0, // tint: a TINT on props, the district on tiles
      ], this.count * 16);
      this.count++;
    }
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
      this.lamps = [];
      this.markers = new Map();
      this.solid = { block: new Instances(900), drum: new Instances(160), gem: new Instances(260) };
      this.moving = { block: new Instances(920), drum: new Instances(180), gem: new Instances(120) };
      this.ghost = { block: new Instances(32), drum: new Instances(8), gem: new Instances(4) };
      this.glows = new Float32Array(MAX_GLOWS * GLOW_SIZE); this.glowCount = 0;
      this.airGlows = [];
      this.sparkSpots = [];       // where sparks rise from
      this.unitViews = new Map(); // tile -> how its unit is shown right now
      this.since = {};            // when the hologram and the brackets last changed tile
      this.paths = board.paths();
      this.lastTime = 0;
      this.busy = 0;             // eases to 1 while a wave is on
      this.frugal = false;        // set on slow devices: skips contact shading
      this.layOut();
      this.setUp();
    }

    // ---- turn board state into static shapes ------------------------------
    layOut() {
      const board = this.board, block = this.solid.block;
      const w = board.cols, d = board.rows;

      for (const tile of board.tiles) {
        const x = tile.c + 0.5, z = tile.r + 0.5;
        const middle = (tile.height + board.floor) / 2, half = (tile.height - board.floor) / 2;
        block.add(x, middle, z, 0.485, half, 0.485, {
          bevel: tile.kind === 'lane' ? 0.028 : 0.045,
          layer: TILE_LAYER[tile.kind] || FLOORS[tile.zone][tile.kind === 'ground' ? 1 : 0],
          kind: KIND[tile.kind === 'blocked' ? 'high' : tile.kind],
          seed: tile.seed, edges: tile.edges, tint: tile.zone,
          glow: [tile.dirX, tile.dirZ, tile.toGoal],
        });
        if (tile.kind === 'gate') this.addGate(tile, x, z);
        if (tile.kind === 'goal') this.addGoal(x, z);
        if (tile.landmark) this.addLandmark(tile, x, z);
        if (tile.kind === 'high') this.addSlits(tile, x, z);
        if (tile.kind === 'high' || tile.kind === 'ground') this.addTrinkets(tile, x, z);
      }

      // The tray that holds the slab, with bumpers and an underlight.
      block.add(w / 2, -1.13, d / 2, w / 2 + 0.25, 0.2, d / 2 + 0.25, { bevel: 0.05, layer: LAYER.metal, seed: 0.37 });
      for (const x of [-0.12, w + 0.12]) for (const z of [-0.12, d + 0.12]) {
        block.add(x, -1.1, z, 0.24, 0.26, 0.24, { bevel: 0.05, layer: LAYER.hazard, seed: 0.2 });
      }
      block.add(w / 2, -1.14, d + 0.255, w / 2 - 0.6, 0.014, 0.012, { glow: CYAN, power: 1.5 });
      block.add(w + 0.255, -1.14, d / 2, 0.012, 0.014, d / 2 - 0.6, { glow: CYAN, power: 1.5 });
      for (let i = 1; i < w; i += 2) block.add(i, -0.8, d + 0.06, 0.05, 0.16, 0.06, { layer: LAYER.metal, seed: i / w });
      for (let i = 1; i < d; i += 2) block.add(w + 0.06, -0.8, i, 0.06, 0.16, 0.05, { layer: LAYER.metal, seed: i / d });

      // The desk underneath. Kept last: the shadow pass leaves it out.
      block.add(w / 2, -1.5, d / 2, 40, 0.2, 40, { bevel: 0, layer: LAYER.slate, kind: KIND.table });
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
      this.airGlows.push([x, 0.1, z, 2, 0.36, 1.3, 0, ...BLUE, 0.75]);
      this.airGlows.push([x, 0.6, z, 0, 1.35, 1.35, 0, ...BLUE, 0.42]);
      this.airGlows.push([x, 0.03, z, 4, 1.5, 1.5, 0, ...BLUE, 0.25]);
      this.sparkSpots.push({ at: [x, 0.12, z, 1], colour: [0.25, 0.65, 1] });
    }

    // The six places the story happens in. Each fills one blocked tile.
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
        this.lamps.push({ at: [x + 0.42, y + 0.2, z + 0.42], colour: [1.5, 0.5, 0.13] });
        this.airGlows.push([x + 0.3, y + 0.14, z + 0.3, 0, 0.5, 0.5, 0, ...EMBER, 0.5]);
        this.sparkSpots.push({ at: [x, y + 0.92, z, 2], colour: [1, 0.42, 0.1] });
      } else if (tile.landmark === 'lamp') {
        // The lamplighter's post, with somewhere to sit and a bowl of soup.
        block.add(x - 0.27, y + 0.55, z - 0.24, 0.024, 0.55, 0.024, { bevel: 0.008, tint: TINT.verdigris });
        drum.add(x - 0.27, y + 0.05, z - 0.24, 0.085, 0.05, 0.085, { tint: TINT.verdigris });
        block.add(x - 0.15, y + 1.07, z - 0.24, 0.15, 0.018, 0.024, { bevel: 0.008, tint: TINT.verdigris });
        drum.add(x - 0.03, y + 1.02, z - 0.24, 0.085, 0.022, 0.085, { bevel: 0.01, tint: TINT.brass });
        gem.add(x - 0.03, y + 0.93, z - 0.24, 0.05, 0.085, 0.05, { glow: AMBER, power: 4 });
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
        for (const [lx, lz, s] of [[0.26, 0.24, 0.1], [-0.12, 0.33, 0.08], [0.05, -0.3, 0.09]]) {
          add(gem, lx, 0.01, lz, s, s, s, { layer: LAYER.salt, seed: s * 7 });
        }
        this.lamps.push({ at: [x - 0.1, y + 0.5, z + 0.32], colour: [0.85, 0.42, 0.14] });
        this.airGlows.push([x - 0.177, y + 0.46, z + 0.177, 0, 0.36, 0.36, 0, ...AMBER, 0.5]);
      }
    }

    // Small lights set into walls that face the viewer over lower tiles.
    addSlits(tile, x, z) {
      const lower = (c, r) => { const t = this.board.at(c, r); return !t || t.height < tile.height - 0.1; };
      const y = tile.height - 0.2, look = { glow: WALL_LIGHT[tile.zone], power: 1.6 };
      if (tile.seed > 0.5 && lower(tile.c, tile.r + 1)) this.solid.block.add(x, y, z + 0.486, 0.11, 0.013, 0.008, look);
      if (tile.seed < 0.55 && lower(tile.c + 1, tile.r)) this.solid.block.add(x + 0.486, y, z, 0.008, 0.013, 0.11, look);
    }

    // Little things left in a corner, clear of where a unit stands.
    addTrinkets(tile, x, z) {
      const { block, drum, gem } = this.solid, y = tile.height, high = tile.kind === 'high';
      const dice = (n) => { const v = tile.seed * n; return v - Math.floor(v); };
      if (dice(41.3) > 0.62) return;
      const side = dice(23.9) > 0.5 ? 1 : -1, cx = x + side * 0.4, cz = z - side * 0.4; // left or right corner as seen
      if (tile.zone === 1) {
        if (!high) { // cinders swept into a heap
          gem.add(cx, y, cz, 0.08, 0.07, 0.08, { turn: 0.4, layer: LAYER.ash, seed: 0.3 });
          return;
        }
        drum.add(cx, y + 0.055, cz, 0.05, 0.055, 0.05, { bevel: 0.02, layer: LAYER.concrete, tint: dice(9.1) > 0.5 ? TINT.copper : TINT.teal });
        drum.add(cx, y + 0.12, cz, 0.03, 0.02, 0.03, { bevel: 0.008, layer: LAYER.concrete, tint: TINT.cream });
      } else if (tile.zone === 2) {
        for (let i = 0; i < 3; i++) {
          const lx = cx + (i - 1) * 0.045, lz = cz + (i % 2) * 0.05, tall = 0.06 + dice(13.1 + i * 7) * 0.05;
          block.add(lx, y + tall, lz, 0.006, tall, 0.006, { layer: LAYER.moss, seed: i * 0.3 });
          gem.add(lx, y + tall * 2, lz, 0.026, 0.036, 0.026, { turn: i, layer: LAYER.glaze, tint: high ? TINT.teal : TINT.rose });
        }
      } else if (tile.zone === 3) {
        if (high) {
          block.add(cx, y + 0.045, cz, 0.055, 0.045, 0.055, { turn: 0.35, layer: LAYER.mosaic, seed: dice(5.7) });
          gem.add(cx, y + 0.1, cz, 0.04, 0.035, 0.04, { layer: LAYER.concrete, tint: TINT.brass });
        } else {
          gem.add(cx, y, cz, 0.085, 0.13, 0.085, { turn: 0.3, layer: LAYER.salt, seed: 0.2 });
          gem.add(cx - side * 0.1, y, cz + 0.02, 0.05, 0.075, 0.05, { turn: 0.9, layer: LAYER.salt, seed: 0.6 });
        }
      } else if (high) { // a brass planet on a pin
        block.add(cx, y + 0.09, cz, 0.006, 0.09, 0.006, { tint: TINT.brass });
        gem.add(cx, y + 0.2, cz, 0.036, 0.036, 0.036, { tint: dice(5.7) > 0.5 ? TINT.brass : TINT.violet });
      } else {
        gem.add(cx, y + 0.02, cz, 0.04, 0.14, 0.04, { turn: 0.5, layer: LAYER.starglass, tint: TINT.violet });
        gem.add(cx - side * 0.06, y + 0.01, cz + side * 0.02, 0.028, 0.08, 0.028, { turn: 1.2, layer: LAYER.starglass, tint: TINT.teal });
      }
    }

    // ---- graphics resources -----------------------------------------------
    setUp() {
      const gl = this.gl, S = TD.SHADERS;
      this.prog = {
        shadow: build(gl, ...S.shadow),
        scene: build(gl, ...S.scene(this.lamps.length)),
        back: build(gl, ...S.back),
        glow: build(gl, ...S.glow),
        holo: build(gl, ...S.holo),
        speck: build(gl, ...S.speck(this.sparkSpots.length)),
      };

      const shapes = { block: blockShape(), drum: drumShape(24), gem: gemShape() };
      this.batches = [];
      for (const [name, s] of Object.entries(shapes)) {
        const vertices = gl.createBuffer(), indices = gl.createBuffer();
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(s.data), gl.STATIC_DRAW);
        for (const list of [this.solid[name], this.moving[name], this.ghost[name]]) {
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
          this.batches.push({ vao, buffer, list, still, indexCount: s.index.length, desk: still && name === 'block', ghost: list === this.ghost[name] });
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
      try { this.post = new TD.Post(gl, build, this.emptyVao); }
      catch (error) { this.post = null; console.warn('Glow is off on this device.', error); }
    }

    setUpTextures() {
      const gl = this.gl;
      const art = TD.paintTextures(512);
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      const stack = (format, data) => {
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
        gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, format, art.size, art.size, art.count, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
        gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
        if (aniso) {
          gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT,
            Math.min(4, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        }
        return texture;
      };
      this.colourMap = stack(gl.SRGB8_ALPHA8, art.colour);
      this.detailMap = stack(gl.RGBA8, art.detail);

      // Tile heights with a one-tile border, for the contact shading.
      const w = this.board.cols + 2, h = this.board.rows + 2;
      const heights = new Float32Array(w * h).fill(-5);
      for (const tile of this.board.tiles) heights[(tile.r + 1) * w + tile.c + 1] = tile.height;
      this.heightMap = gl.createTexture();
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
      this.shadowMap = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      this.plain(gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      this.shadowTarget = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowTarget);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowMap, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // Points the key light, then fits its view tightly round the board.
    aimSun(direction, height) {
      if (this.sunAt === direction + ',' + height) return;
      this.sunAt = direction + ',' + height;
      const a = direction * Math.PI / 180, e = height * Math.PI / 180;
      this.key = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
      const b = M.basis(this.key.map((v) => -v));
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const x of [-0.4, this.board.cols + 0.4]) for (const y of [-1.35, 2.1]) for (const z of [-0.4, this.board.rows + 0.4]) {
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
      const at = this.glowCount * GLOW_SIZE;
      this.glows.set([x, y, z, type, w, h, phase, reach || 0, r, g, b, strength], at);
      this.glows.set(more || [0, 0, 1, 0], at + 12);
      this.glowCount++;
    }

    // Seconds since `what` ("plan" or "hover") moved to this tile.
    ageOf(what, tile, time) {
      const s = this.since[what];
      if (!s || s.tile !== tile) this.since[what] = { tile, at: time };
      return time - this.since[what].at;
    }

    // One unit from its parts. Local x is forwards. beam: hologram only, how high it is built.
    addUnit(tile, x, y, z, angle, colour, time, beam) {
      const lists = beam === undefined ? this.moving : this.ghost;
      const c = Math.cos(angle), s = Math.sin(angle);
      const add = (shape, lx, ly, lz, hx, hy, hz, look) => {
        const turn = angle + (look.turn || 0);
        lists[shape].add(x + c * lx + s * lz, y + ly, z - s * lx + c * lz, hx, hy, hz, beam === undefined
          ? Object.assign({}, look, { turn })
          : { bevel: look.bevel, turn, kind: beam, glow: colour, power: look.glow ? 1.8 : 1 });
      };
      const bob = Math.sin(time * 2 + tile.seed * 9) * 0.02;
      const core = { glow: colour, power: 3 };
      add('drum', 0, 0.035, 0, 0.3, 0.035, 0.3, { bevel: 0.014, layer: LAYER.metal, seed: 0.3 });
      if (tile.kind === 'high') {
        // Lookout: a rail launcher on a crossed foot.
        for (const t of [-1, 1]) add('block', 0, 0.09, 0, 0.31, 0.024, 0.05, { bevel: 0.012, seed: 0.5, turn: t * Math.PI / 4 });
        add('drum', 0, 0.22, 0, 0.09, 0.13, 0.09, { bevel: 0.015, layer: LAYER.plate, seed: 0.7 });
        add('block', -0.03, 0.43, 0, 0.17, 0.095, 0.13, { bevel: 0.035, layer: LAYER.concrete, seed: 0.2 });
        add('block', -0.22, 0.42, 0, 0.055, 0.075, 0.1, { bevel: 0.015, layer: LAYER.hazard, seed: 0.4 });
        for (const t of [-1, 1]) add('block', 0.3, 0.44, t * 0.066, 0.2, 0.03, 0.022, { bevel: 0.009, seed: 0.6 });
        add('block', 0.27, 0.44, 0, 0.15, 0.012, 0.02, { glow: colour, power: 2.4 });
        add('gem', -0.03, 0.63 + bob, 0, 0.055, 0.085, 0.055, { ...core, turn: time });
      } else {
        // Bulwark: a stout body behind a folded shield.
        add('block', -0.08, 0.25, 0, 0.13, 0.18, 0.15, { bevel: 0.04, layer: LAYER.concrete, seed: 0.6 });
        add('drum', -0.08, 0.46, 0, 0.085, 0.035, 0.085, { bevel: 0.014, seed: 0.1 });
        add('block', 0.2, 0.3, 0, 0.032, 0.24, 0.17, { bevel: 0.014, layer: LAYER.metal, seed: 0.8 });
        for (const t of [-1, 1]) {
          add('block', 0.145, 0.28, t * 0.24, 0.028, 0.2, 0.1, { bevel: 0.012, layer: LAYER.hazard, seed: 0.3, turn: t * 0.55 });
        }
        add('block', 0.236, 0.32, 0, 0.007, 0.15, 0.018, { glow: colour, power: 2.4 });
        add('block', 0.236, 0.38, 0, 0.007, 0.016, 0.1, { glow: colour, power: 2.4 });
        add('gem', -0.08, 0.6 + bob, 0, 0.055, 0.085, 0.055, { ...core, turn: time });
      }
    }

    // Units that are really there: they drop in, and swing round when turned.
    drawUnits({ units, time, calm }, dt) {
      const seen = new Set();
      for (const { tile, dir, colour } of units) {
        seen.add(tile);
        const aim = Math.atan2(-TD.DIRS[dir][1], TD.DIRS[dir][0]);
        let v = this.unitViews.get(tile);
        if (!v) { v = { angle: aim, start: time }; this.unitViews.set(tile, v); }
        const off = Math.atan2(Math.sin(aim - v.angle), Math.cos(aim - v.angle));
        v.angle += off * (calm ? 1 : 1 - Math.exp(-dt * 14));
        const age = time - v.start, t = calm ? 1 : Math.min(1, age / 0.24);
        const x = tile.c + 0.5, z = tile.r + 0.5;
        this.addUnit(tile, x, tile.height + (1 - t * t) * 0.9, z, v.angle, colour, calm ? 0 : time);
        if (age > 0.22 && age < 0.9) this.glow(x, tile.height + 0.04, z, 1, 0.9, 0.9, (age - 0.22) / 0.68, ...colour, 0.9);
      }
      for (const tile of [...this.unitViews.keys()]) if (!seen.has(tile)) this.unitViews.delete(tile);
    }

    drawGhost(tile, dir, colour, strength, age, calm, time) {
      const angle = Math.atan2(-TD.DIRS[dir][1], TD.DIRS[dir][0]);
      const beam = calm ? tile.height + 9 : tile.height + 0.02 + age * 2.4;
      this.addUnit(tile, tile.c + 0.5, tile.height + 0.015, tile.r + 0.5, angle, colour.map((v) => v * strength), calm ? 0 : time, beam);
    }

    // The tiles a unit covers, each lit at its own height, with the cone it faces along.
    drawRange(tile, dir, colour, strength) {
      const tiles = this.board.reach(tile, dir), inside = new Set(tiles);
      const x = tile.c + 0.5, z = tile.r + 0.5, [dx, dz] = TD.DIRS[dir], reach = TD.unitFor(tile).reach;
      for (const t of tiles) {
        let outer = 0;
        for (const [dc, dr, bit] of [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]) {
          if (!inside.has(this.board.at(t.c + dc, t.r + dr))) outer |= bit;
        }
        this.glow(t.c + 0.5, t.height + 0.016, t.r + 0.5, 5, 0.485, 0.485, outer, ...colour,
          strength * (t.kind === 'lane' ? 1.2 : 0.8), [x, z, dx, dz], reach);
      }
      this.glow(x + dx * 0.39, tile.height + 0.03, z + dz * 0.39, 6, 0.1, 0.13, 0, ...colour, strength, [0, 0, dx, dz]);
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

    // The doors breathe in before they open: rings close on each gate and it swells. t runs 0 to 1.
    drawBreath(t) {
      for (const gate of this.board.ofKind('gate')) {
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
        this.glow(x, y, z, 0, 0.38, 0.38, 0, ...PAPER, 0.42 * size);
        if (gone) this.glow(x, tile.height + 0.05, z, 1, 1.3, 1.3, gone, ...PAPER, 1.1);
      }
    }

    // Where a player's marker floats right now (used for name tags).
    markerSpot(id) { const m = this.markers.get(id); return m ? m.spot : null; }

    animate(scene) {
      const { time, calm, hover, plan } = scene;
      const dt = Math.max(0, Math.min(0.1, time - this.lastTime));
      this.lastTime = time;
      const gems = this.moving.gem;
      for (const batch of this.batches) if (!batch.still) batch.list.count = 0;
      this.glowCount = 0;

      // Real bloom does part of the work of the painted-on halos.
      for (const g of this.airGlows) {
        this.glow(...g);
        if (this.post && (g[3] === 0 || g[3] === 4)) this.glows[(this.glowCount - 1) * GLOW_SIZE + 11] *= 0.65;
      }
      const sim = scene.sim, wave = sim.phase === 'wave';
      this.busy += ((wave ? 1 : 0) - this.busy) * (1 - Math.exp(-dt * 3));
      if (!wave) this.drawFlow(time, calm);
      else if (sim.time < TD.Sim.BREATH) this.drawBreath(sim.time / TD.Sim.BREATH);
      this.drawUnits(scene, dt);
      this.swarm.update(scene, dt);

      // The chosen tile: a unit's cone, or a hologram of the unit that could stand there.
      if (plan) {
        this.drawRange(plan.tile, plan.dir, plan.colour, 0.8);
        if (!plan.placed) this.drawGhost(plan.tile, plan.dir, plan.colour, 1, this.ageOf('plan', plan.tile, time), calm, time);
      }
      if (!plan || plan.placed) this.since.plan = null;

      // The star at the goal. It dims as it is hurt, and loses the three shards circling it.
      if (this.goalSpot) {
        const [x, z] = this.goalSpot, bob = Math.sin(time * 1.5) * 0.035, health = sim.lives / TD.Sim.LIVES;
        gems.add(x, 0.66 + bob, z, 0.17, 0.3, 0.17, { glow: BLUE, power: 0.5 + 1.9 * health, turn: time * 0.6 });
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
        if (!TD.unitFor(tile)) this.frame(tile, [0.34, 0.5, 0.62], 0.8);
        else {
          this.glow(tile.c + 0.5, tile.height + 0.02, tile.r + 0.5, 7, 0.62, 0.62, calm ? 9 : age, ...hover.colour, 1);
          if (hover.placed) this.drawRange(tile, hover.dir, hover.colour, 0.4);
          else this.drawGhost(tile, hover.dir, hover.colour, 0.75, age, calm, time);
        }
      } else this.since.hover = null;
      this.drawMarkers(scene);

      for (const ping of scene.pings) {
        const age = time - ping.at, t = age / 1.5;
        if (t < 0 || t >= 1) continue;
        const x = ping.tile.c + 0.5, z = ping.tile.r + 0.5, y = ping.tile.height + 0.05, k = ping.colour;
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

    drawMarkers({ time, players, calm, plan }) {
      const seen = new Set(), sharing = new Map();
      for (const player of players) {
        if (!player.tile) continue;
        seen.add(player.id);
        const tile = player.tile;
        let m = this.markers.get(player.id);
        // Float clear of a unit, or of the hologram of one.
        const lift = this.unitViews.has(tile) || (plan && plan.tile === tile) ? 1.02 : clearOf(tile);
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

    // mute: only when drawing the board itself, [uniform, how far the town is drained of colour].
    drawBatches(shadows, ghosts, mute) {
      const gl = this.gl;
      for (const batch of this.batches) {
        if (batch.ghost !== !!ghosts) continue;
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
      const look = scene.look, w = this.canvas.width, h = this.canvas.height;
      if (this.post) {
        try { this.post.fit(w, h); } catch (error) { this.post = null; console.warn('Glow is off on this device.', error); }
      }
      this.aimSun(look.sun, look.height);
      this.animate(scene);

      for (const batch of this.batches) {
        if (batch.still || !batch.list.count) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.list.data, 0, batch.list.count * 16);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.glows, 0, this.glowCount * GLOW_SIZE);

      // 1. Shadow map from the key light.
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowTarget);
      gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      gl.useProgram(this.prog.shadow.program);
      gl.uniformMatrix4fv(this.prog.shadow.at.uLight, false, this.lightMatrix);
      this.drawBatches(true);
      gl.disable(gl.POLYGON_OFFSET_FILL);

      // 2. Backdrop.
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.post ? this.post.canvas : null);
      gl.viewport(0, 0, w, h);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(this.prog.back.program);
      gl.uniform2f(this.prog.back.at.uRes, w, h);
      gl.uniform1f(this.prog.back.at.uExposure, look.exposure);
      gl.bindVertexArray(this.emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);

      // 3. The board.
      const { program, at } = this.prog.scene;
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.colourMap);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.detailMap);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.heightMap);
      gl.uniform1i(at.uColour, 0); gl.uniform1i(at.uDetail, 1);
      gl.uniform1i(at.uShadow, 2); gl.uniform1i(at.uHeights, 3);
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
      gl.uniform3fv(at.uLampPos, this.lamps.flatMap((lamp) => lamp.at));
      gl.uniform3fv(at.uLampCol, this.lamps.flatMap((lamp) => lamp.colour));
      gl.uniform1f(at.uBusy, this.busy);
      this.drawBatches(false, false, [at.uMute, 1 - look.colour * (1 - 0.6 * this.busy)]);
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
      this.drawBatches(false, true);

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
      gl.uniform4fv(speck.at.uSpots, this.sparkSpots.flatMap((spot) => spot.at));
      gl.uniform3fv(speck.at.uTints, this.sparkSpots.flatMap((spot) => spot.colour));
      [DUST, scene.rain > 0.01 ? RAIN : 0, SPARKS * this.sparkSpots.length].forEach((count, mode) => {
        if (!count) return;
        gl.uniform1i(speck.at.uMode, mode);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      });
      this.swarm.drawLight(rig);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);

      // 5. Contact shading, glow and vignette, onto the screen.
      if (this.post) this.post.finish(rig, look, this.frugal);
    }
  }

  TD.SceneRenderer = SceneRenderer;
})(window);
