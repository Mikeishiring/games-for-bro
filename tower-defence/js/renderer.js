// Draws a board. Reads board state, never changes it.
// Every solid thing is an instance of one of three shapes (block, drum, gem), so the whole
// board is one draw call per shape, twice: once for the shadow map, once for the picture.
(function (root) {
  const TD = root.TD = root.TD || {};
  const M = TD.M, LAYER = TD.LAYER;
  const SHADOW_SIZE = 2048;
  const KIND = { prop: 0, ground: 1, high: 2, lane: 3, gate: 4, goal: 5, table: 7 };
  const TILE_LAYER = { ground: LAYER.slate, high: LAYER.concrete, blocked: LAYER.concrete, lane: LAYER.plate, gate: LAYER.plate, goal: LAYER.metal };
  const LIFT = { goal: 1.2, gate: 1.45, blocked: 1.0 };
  const KEY = M.norm([-0.5, 0.78, 0.62]);
  const RED = [1, 0.10, 0.06], BLUE = [0.12, 0.5, 1], AMBER = [1, 0.55, 0.2], CYAN = [0.2, 0.75, 0.9];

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
        glow[0] * power, glow[1] * power, glow[2] * power, 0,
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
      const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL 2 is not available');
      this.canvas = canvas; this.gl = gl; this.board = board;
      this.lamps = [];
      this.markers = new Map();
      this.solid = { block: new Instances(720), drum: new Instances(96), gem: new Instances(8) };
      this.moving = { block: new Instances(220), drum: new Instances(8), gem: new Instances(40) };
      this.glows = new Float32Array(180 * 12); this.glowCount = 0;
      this.airGlows = [];
      this.motes = Array.from({ length: 44 }, (_, i) => ({
        x: (i * 0.618034 % 1) * 13 - 0.5, z: (i * 0.754878 % 1) * 9 - 0.5, y: (i * 0.569840 % 1), s: 0.5 + (i * 0.38 % 1),
      }));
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
          layer: TILE_LAYER[tile.kind],
          kind: KIND[tile.kind === 'blocked' ? 'high' : tile.kind],
          seed: tile.seed, edges: tile.edges,
          glow: [tile.dirX, tile.dirZ, tile.toGoal],
        });
        if (tile.kind === 'gate') this.addGate(tile, x, z);
        if (tile.kind === 'goal') this.addGoal(x, z);
        if (tile.kind === 'blocked') this.addMachinery(tile, x, z);
        if (tile.kind === 'high') this.addSlits(tile, x, z);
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
    }

    addMachinery(tile, x, z) {
      const block = this.solid.block, drum = this.solid.drum, y = tile.height;
      const mast = (tile.c === 0 && tile.r > 0) || (tile.c === this.board.cols - 1 && tile.r === 0);
      if (mast) {
        block.add(x + 0.1, y + 0.1, z + 0.08, 0.24, 0.11, 0.2, { bevel: 0.03, layer: LAYER.plate, seed: tile.seed });
        block.add(x - 0.27, y + 0.5, z - 0.24, 0.028, 0.51, 0.028, { bevel: 0.008 });
        block.add(x - 0.16, y + 0.98, z - 0.24, 0.13, 0.025, 0.04, { bevel: 0.01 });
        block.add(x - 0.11, y + 0.945, z - 0.24, 0.07, 0.014, 0.028, { glow: AMBER, power: 5 });
        this.lamps.push({ at: [x - 0.1, y + 0.75, z - 0.2], colour: [1.15, 0.6, 0.2] });
        this.airGlows.push([x - 0.11, y + 0.92, z - 0.24, 0, 0.5, 0.5, 0, ...AMBER, 0.6]);
        return;
      }
      block.add(x - 0.12, y + 0.17, z - 0.12, 0.2, 0.18, 0.2, { bevel: 0.028, layer: LAYER.plate, seed: tile.seed, turn: 0.12 });
      block.add(x - 0.12, y + 0.36, z - 0.12, 0.13, 0.02, 0.13, { bevel: 0.008, layer: LAYER.metal, seed: 0.8, turn: 0.12 });
      block.add(x + 0.24, y + 0.085, z - 0.2, 0.1, 0.095, 0.1, { bevel: 0.02, layer: LAYER.hazard, seed: 0.33, turn: -0.3 });
      drum.add(x + 0.2, y + 0.13, z + 0.19, 0.1, 0.14, 0.1, { bevel: 0.018, layer: LAYER.metal, seed: tile.seed });
      drum.add(x + 0.2, y + 0.2, z + 0.19, 0.104, 0.014, 0.104, { glow: AMBER, power: 0.8 });
    }

    // Small lights set into walls that face the viewer over lower tiles.
    addSlits(tile, x, z) {
      const lower = (c, r) => { const t = this.board.at(c, r); return !t || t.height < tile.height - 0.1; };
      const y = tile.height - 0.2;
      if (tile.seed > 0.5 && lower(tile.c, tile.r + 1)) {
        this.solid.block.add(x, y, z + 0.486, 0.11, 0.013, 0.008, { glow: AMBER, power: 1.7 });
      }
      if (tile.seed < 0.55 && lower(tile.c + 1, tile.r)) {
        this.solid.block.add(x + 0.486, y, z, 0.008, 0.013, 0.11, { glow: CYAN, power: 1.5 });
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
      };

      const shapes = { block: blockShape(), drum: drumShape(24), gem: gemShape() };
      this.batches = [];
      for (const [name, s] of Object.entries(shapes)) {
        const vertices = gl.createBuffer(), indices = gl.createBuffer();
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(s.data), gl.STATIC_DRAW);
        for (const list of [this.solid[name], this.moving[name]]) {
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
          this.batches.push({ vao, buffer, list, still, indexCount: s.index.length, desk: still && name === 'block' });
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
      for (let k = 0; k < 3; k++) {
        gl.enableVertexAttribArray(1 + k);
        gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, 48, k * 16);
        gl.vertexAttribDivisor(1 + k, 1);
      }
      gl.bindVertexArray(null);

      this.setUpTextures();
      this.setUpShadow();
    }

    setUpTextures() {
      const gl = this.gl;
      const art = this.art || (this.art = TD.paintTextures(512));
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

      // Fit the light's view tightly round the board.
      const b = M.basis([-KEY[0], -KEY[1], -KEY[2]]);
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
    glow(x, y, z, type, w, h, phase, r, g, b, strength) {
      if (this.glowCount >= 180) return;
      this.glows.set([x, y, z, type, w, h, phase, 0, r, g, b, strength], this.glowCount * 12);
      this.glowCount++;
    }

    // Where a player's marker floats right now (used for name tags).
    markerSpot(id) { const m = this.markers.get(id); return m ? m.spot : null; }

    animate(scene) {
      const { time, calm } = scene;
      const blocks = this.moving.block, gems = this.moving.gem;
      blocks.count = 0; gems.count = 0; this.moving.drum.count = 0; this.glowCount = 0;

      for (const g of this.airGlows) this.glow(...g);

      // The core at the goal, with three shards circling it.
      if (this.goalSpot) {
        const [x, z] = this.goalSpot, bob = Math.sin(time * 1.5) * 0.035;
        gems.add(x, 0.66 + bob, z, 0.17, 0.3, 0.17, { glow: BLUE, power: 2.4, turn: time * 0.6 });
        for (let i = 0; i < 3; i++) {
          const a = -time * 0.9 + i * Math.PI * 2 / 3;
          gems.add(x + Math.cos(a) * 0.32, 0.6 + Math.sin(time * 1.3 + i * 2) * 0.09, z + Math.sin(a) * 0.32,
            0.04, 0.075, 0.04, { glow: BLUE, power: 3, turn: a });
        }
      }

      for (const m of this.motes) {
        const t = calm ? 0 : time;
        const y = (m.y + t * 0.014 * m.s) % 1;
        this.glow(m.x + Math.sin(t * 0.21 * m.s + m.y * 40) * 0.4, y * 2.6, m.z + Math.cos(t * 0.17 * m.s + m.y * 31) * 0.4,
          0, 0.03 + m.s * 0.018, 0.03 + m.s * 0.018, 0, 1, 0.76, 0.48, 0.5 * Math.sin(y * Math.PI));
      }

      if (scene.hover) this.frame(scene.hover, [0.34, 0.5, 0.62], 0.9);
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

    drawMarkers({ time, players, calm }) {
      const seen = new Set(), sharing = new Map();
      for (const player of players) {
        if (!player.tile) continue;
        seen.add(player.id);
        const tile = player.tile;
        let m = this.markers.get(player.id);
        if (!m) { m = { tile: null, from: null, start: time, spot: null }; this.markers.set(player.id, m); }
        if (m.tile !== tile) { m.from = m.spot; m.tile = tile; m.start = time; }

        // Several people on one tile spread out in a small ring.
        const place = sharing.get(tile) || 0;
        sharing.set(tile, place + 1);
        const spread = place ? 0.3 : 0, angle = place * 2.4;
        const end = [tile.c + 0.5 + Math.cos(angle) * spread, tile.height + (LIFT[tile.kind] || 0.55), tile.r + 0.5 + Math.sin(angle) * spread];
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

    drawBatches(shadows) {
      const gl = this.gl;
      for (const batch of this.batches) {
        const count = batch.list.count - (shadows && batch.desk ? 1 : 0);
        if (count <= 0) continue;
        gl.bindVertexArray(batch.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, batch.indexCount, gl.UNSIGNED_SHORT, 0, count);
      }
    }

    render(rig, scene) {
      const gl = this.gl;
      if (gl.isContextLost()) return;
      this.animate(scene);

      for (const batch of this.batches) {
        if (batch.still || !batch.list.count) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.list.data, 0, batch.list.count * 16);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.glows, 0, this.glowCount * 12);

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
      const w = this.canvas.width, h = this.canvas.height;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(this.prog.back.program);
      gl.uniform2f(this.prog.back.at.uRes, w, h);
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
      gl.uniform3fv(at.uKey, KEY);
      gl.uniform1f(at.uTexel, 1 / SHADOW_SIZE);
      gl.uniform3fv(at.uLampPos, this.lamps.flatMap((lamp) => lamp.at));
      gl.uniform3fv(at.uLampCol, this.lamps.flatMap((lamp) => lamp.colour));
      this.drawBatches(false);

      // 4. Light in the air.
      const air = this.prog.glow;
      gl.useProgram(air.program);
      gl.uniformMatrix4fv(air.at.uViewProj, false, rig.viewProj);
      gl.uniform3fv(air.at.uRight, rig.right);
      gl.uniform3fv(air.at.uUp, rig.up);
      gl.uniform1f(air.at.uTime, scene.calm ? 0 : scene.time);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.bindVertexArray(this.glowVao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.glowCount);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    }
  }

  TD.SceneRenderer = SceneRenderer;
})(window);
