// Small matrix helpers, and the camera: a long 24 degree lens from a 45 degree corner,
// 35 degrees up, with damped movement.
(function (root) {
  const TD = root.TD = root.TD || {};
  const RAD = Math.PI / 180;

  const M = {
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    // Column-major 4x4 product a * b.
    mul(a, b) {
      const out = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
        out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
      return out;
    },
    perspective(fov, aspect, near, far) {
      const f = 1 / Math.tan(fov / 2), out = new Float32Array(16);
      out[0] = f / aspect; out[5] = f;
      out[10] = (far + near) / (near - far); out[11] = -1;
      out[14] = 2 * far * near / (near - far);
      return out;
    },
    ortho(l, r, b, t, n, f) {
      const out = new Float32Array(16);
      out[0] = 2 / (r - l); out[5] = 2 / (t - b); out[10] = -2 / (f - n);
      out[12] = -(r + l) / (r - l); out[13] = -(t + b) / (t - b); out[14] = -(f + n) / (f - n); out[15] = 1;
      return out;
    },
    view(eye, right, up, fwd) {
      return new Float32Array([
        right[0], up[0], -fwd[0], 0,
        right[1], up[1], -fwd[1], 0,
        right[2], up[2], -fwd[2], 0,
        -M.dot(right, eye), -M.dot(up, eye), M.dot(fwd, eye), 1,
      ]);
    },
    // Right, up and forward for something looking along fwd.
    basis(fwd) {
      const right = M.norm(M.cross(fwd, [0, 1, 0]));
      return { right, up: M.cross(right, fwd), fwd };
    },
  };
  TD.M = M;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const MOST_YAW = 20; // degrees either way from the 45 degree corner

  class CameraRig {
    constructor(board) {
      this.board = board;
      this.fov = 24 * RAD;
      this.lens = Math.tan(this.fov / 2);
      this.home = [board.cols / 2, board.rows / 2];
      this.goal = { x: this.home[0], z: this.home[1], zoom: 1, inspect: 0, fx: this.home[0], fz: this.home[1], sx: 0, sy: 0, sway: 0, yaw: 0 };
      this.azimuth = 45 * RAD;
      this.now = Object.assign({}, this.goal);
      this.w = 1; this.h = 1; this.aspect = 1; this.fit = 25; this.middle = 0;
      this.pad = { top: 0, bottom: 0 };
      this.jolt = 0;
      this.update(0, 0);
    }

    // Another map: the whole of it in view, at once.
    setBoard(board) {
      this.board = board;
      this.home = [board.cols / 2, board.rows / 2];
      this.recenter();
      this.inspect(null);
      this.resize(this.w, this.h);
      Object.assign(this.now, this.goal, { fx: this.home[0], fz: this.home[1], inspect: 0 });
    }

    // A short shake. amount is in half screens: 0.01 is a good thump.
    bump(amount) { this.jolt = Math.max(this.jolt, amount); }

    // fit is the distance at which the whole board just fills the screen.
    resize(w, h) {
      this.w = Math.max(1, w); this.h = Math.max(1, h);
      this.aspect = this.w / this.h;
      // pad: pixels along the top and bottom that the bars take up. The board goes in between.
      const clear = Math.max(0.4, 1 - (this.pad.top + this.pad.bottom) / this.h);
      // The outline is that of the quay round the houses, and at the back of what stands on the roofs. What is
      // nearer looks bigger, so there is no neat formula: step back until all of it is in the clear part.
      const { cols, rows } = this.board, { wide, foot } = TD.QUAY;
      const edge = [[-wide, foot, rows + wide], [cols + wide, foot, -wide], [cols + wide, foot, rows + wide], [0, 1.5, 0]].map(([x, y, z]) => {
        const a = (x - cols / 2) * Math.SQRT1_2, b = (z - rows / 2) * Math.SQRT1_2, sin = Math.sin(35 * RAD), cos = Math.cos(35 * RAD);
        return { x: a - b, y: y * cos - (a + b) * sin, near: y * sin + (a + b) * cos };
      });
      const seen = (dist) => {
        const ups = edge.map((p) => p.y / (dist - p.near) / this.lens), low = Math.min(...ups), high = Math.max(...ups);
        return { low, high, side: Math.max(...edge.map((p) => Math.abs(p.x) / (dist - p.near) / this.lens / this.aspect)) };
      };
      let near = 5, far = 200;
      for (let i = 0; i < 30; i++) {
        const dist = (near + far) / 2, { low, high, side } = seen(dist);
        if (side > 0.985 || (high - low) / 2 > clear * 0.985) near = dist; else far = dist;
      }
      const { low, high } = seen(far);
      this.fit = far;
      this.middle = -(low + high) / 2; // how far up the picture moves, in half screens, to have the same room above and below
      this.minZoom = Math.min(0.9, 6.5 / this.fit); // close enough to look in at the windows
      this.goal.zoom = clamp(this.goal.zoom, this.minZoom, 1.2);
    }

    clampGoal() {
      this.goal.x = clamp(this.goal.x, 0, this.board.cols);
      this.goal.z = clamp(this.goal.z, 0, this.board.rows);
    }

    // Move by an amount on screen, in world units: right and away from the viewer.
    slide(right, away) {
      const c = Math.cos(this.azimuth), s = Math.sin(this.azimuth);
      this.goal.x += right * s - away * c;
      this.goal.z += -right * c - away * s;
      this.clampGoal();
    }

    // Walks round the board a little, in degrees.
    orbit(by) { this.goal.yaw = clamp(this.goal.yaw + by, -MOST_YAW, MOST_YAW); }

    dragBy(dx, dy) {
      const unit = 2 * this.dist * this.lens / this.h;
      this.slide(-dx * unit, dy * unit / Math.sin(this.elevation));
    }

    zoomBy(factor, px, py) {
      const old = this.goal.zoom;
      this.goal.zoom = clamp(old * factor, this.minZoom, 1.2);
      if (px === undefined) return;
      const { origin, dir } = this.ray(px, py);
      if (dir[1] > -0.05) return;
      const t = -origin[1] / dir[1];
      const pull = 1 - this.goal.zoom / old;
      this.goal.x += (origin[0] + dir[0] * t - this.goal.x) * pull;
      this.goal.z += (origin[2] + dir[2] * t - this.goal.z) * pull;
      this.clampGoal();
    }

    inspect(tile) {
      this.goal.inspect = tile ? 1 : 0;
      if (!tile) return;
      this.goal.fx = tile.c + 0.5;
      this.goal.fz = tile.r + 0.5;
      if (this.now.inspect < 0.02) { this.now.fx = this.goal.fx; this.now.fz = this.goal.fz; }
    }

    recenter() { this.goal.x = this.home[0]; this.goal.z = this.home[1]; this.goal.zoom = 1; this.goal.yaw = 0; }

    update(dt, time) {
      const now = this.now, goal = this.goal;
      const quick = 1 - Math.exp(-dt * 10), slow = 1 - Math.exp(-dt * 5);
      for (const key of ['x', 'z', 'zoom']) now[key] += (goal[key] - now[key]) * quick;
      for (const key of ['fx', 'fz', 'inspect', 'sx', 'sy', 'sway', 'yaw']) now[key] += (goal[key] - now[key]) * slow;

      const azimuth = this.azimuth = (45 + now.yaw + Math.sin(time * 0.17) * 5 * now.sway) * RAD;
      this.elevation = (35 + 6 * now.inspect) * RAD;
      this.dist = this.fit * now.zoom * (1 - 0.1 * now.inspect);
      const lean = 0.3 * now.inspect;
      const target = [now.x + (now.fx - now.x) * lean, 0, now.z + (now.fz - now.z) * lean];
      const flat = Math.cos(this.elevation);
      const back = [flat * Math.cos(azimuth), Math.sin(this.elevation), flat * Math.sin(azimuth)];
      this.eye = [target[0] + back[0] * this.dist, target[1] + back[1] * this.dist, target[2] + back[2] * this.dist];
      const b = M.basis([-back[0], -back[1], -back[2]]);
      this.right = b.right; this.up = b.up; this.fwd = b.fwd;

      const proj = M.perspective(this.fov, this.aspect, Math.max(0.5, this.dist - 20), this.dist + 50);
      this.lift = now.sy + this.middle * Math.min(1, now.zoom);
      proj[8] = -now.sx; proj[9] = -this.lift; // lens shift: slides the picture without turning the camera
      this.jolt *= Math.exp(-dt * 8);
      proj[8] += Math.sin(time * 71) * this.jolt; proj[9] += Math.cos(time * 83) * this.jolt;
      this.proj = proj;
      this.near = Math.max(0.5, this.dist - 20); this.far = this.dist + 50;
      this.viewProj = M.mul(proj, M.view(this.eye, this.right, this.up, this.fwd));
    }

    ray(px, py) {
      const nx = (px / this.w * 2 - 1 - this.now.sx) * this.lens * this.aspect;
      const ny = (1 - py / this.h * 2 - this.lift) * this.lens;
      const dir = M.norm([0, 1, 2].map((i) => this.fwd[i] + this.right[i] * nx + this.up[i] * ny));
      return { origin: this.eye, dir };
    }

    project(p) {
      const v = this.viewProj;
      const w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15];
      if (w <= 0) return null;
      const x = (v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w;
      const y = (v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w;
      return [(x * 0.5 + 0.5) * this.w, (0.5 - y * 0.5) * this.h];
    }
  }

  TD.CameraRig = CameraRig;
})(window);
