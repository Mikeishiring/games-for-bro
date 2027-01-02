// What the things from behind the doors look like: one low-poly model per kind and layer.
// Local x is forwards, y is up, feet stand at y 0 (a Kite hangs around y 0). Sizes are in tiles.
// The colour tells how many layers are left, for every kind: 1 pink, 2 lime, 3 orange, 4 violet.
(function (root) {
  const TD = root.TD = root.TD || {};
  const M = TD.M;
  // What a surface is made of, as numbered in swarm.js.
  const BODY = 0, INK = 1, LIGHT = 2, PALE = 3, BOLT = 4;

  // A vertex is: place, normal, surface, limb. 8 numbers. Limb makes feet step and wings beat.
  class Model {
    constructor() { this.data = []; }

    tri(a, b, c, mid, role, limb) {
      const n = M.cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
      const size = Math.hypot(n[0], n[1], n[2]);
      if (size < 1e-8) return;
      // Every part is convex, so faces point away from its middle.
      const out = [0, 1, 2].reduce((sum, i) => sum + (a[i] + b[i] + c[i] - 3 * mid[i]) * n[i], 0);
      const s = (out < 0 ? -1 : 1) / size;
      for (const p of out < 0 ? [a, c, b] : [a, b, c]) this.data.push(p[0], p[1], p[2], n[0] * s, n[1] * s, n[2] * s, role, limb || 0);
    }

    // A round bar from a to b; a radius of 0 makes a spike.
    tube(a, ra, b, rb, sides, role, limb) {
      const axis = M.norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const u = M.norm(M.cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = M.cross(u, axis);
      const mid = [0, 1, 2].map((i) => (a[i] + b[i]) / 2);
      const rim = (at, r, k) => {
        const t = (k + 0.5) / sides * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r;
        return [0, 1, 2].map((i) => at[i] + u[i] * c + v[i] * s);
      };
      for (let k = 0; k < sides; k++) {
        const a0 = rim(a, ra, k), a1 = rim(a, ra, k + 1), b0 = rim(b, rb, k), b1 = rim(b, rb, k + 1);
        this.tri(a0, a1, b1, mid, role, limb); this.tri(a0, b1, b0, mid, role, limb);
        this.tri(a, a0, a1, mid, role, limb); this.tri(b, b0, b1, mid, role, limb);
      }
      return this;
    }

    ball(c, r, role, limb) {
      const rings = 5, sides = 8;
      const point = (i, k) => {
        const up = (i / rings - 0.5) * Math.PI, round = (k + 0.5) / sides * Math.PI * 2;
        return [c[0] + Math.cos(up) * Math.cos(round) * r[0], c[1] + Math.sin(up) * r[1], c[2] + Math.cos(up) * Math.sin(round) * r[2]];
      };
      for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) {
        const a = point(i, k), b = point(i, k + 1), d = point(i + 1, k), e = point(i + 1, k + 1);
        this.tri(a, b, e, c, role, limb); this.tri(a, e, d, c, role, limb);
      }
      return this;
    }

    box(c, h, role, limb) {
      for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
        const corner = (p, q) => {
          const out = c.slice(), a = (axis + 1) % 3, b = (axis + 2) % 3;
          out[axis] += side * h[axis]; out[a] += p * h[a]; out[b] += q * h[b];
          return out;
        };
        const p = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
        this.tri(p[0], p[1], p[2], c, role, limb); this.tri(p[0], p[2], p[3], c, role, limb);
      }
      return this;
    }

    gem(c, r, role, limb) {
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
        this.tri([c[0] + x * r[0], c[1], c[2]], [c[0], c[1] + y * r[1], c[2]], [c[0], c[1], c[2] + z * r[2]], c, role, limb);
      }
      return this;
    }

    // ---- parts they share --------------------------------------------------
    eyes(x, y, apart, size) {
      for (const s of [-1, 1]) this.gem([x, y, s * apart], [size * 0.7, size * 1.3, size], LIGHT);
      return this;
    }
    feet(x, apart, size) {
      for (const s of [-1, 1]) this.box([x, size * 0.5, s * apart], [size * 1.1, size * 0.5, size * 0.75], INK, s);
      return this;
    }
    hat(x, y, r, tall) {
      return this.tube([x, y, 0], r * 1.6, [x, y + 0.025, 0], r * 1.6, 10, INK)
        .tube([x, y + 0.025, 0], r, [x, y + tall, 0], r * 1.08, 8, INK)
        .tube([x, y + 0.025, 0], r * 1.12, [x, y + 0.025 + tall * 0.22, 0], r * 1.12, 8, BODY);
    }
    briefcase(x, y, z, size) {
      return this.box([x, y, z], [size, size * 0.68, size * 0.26], INK)
        .box([x, y + size * 0.78, z], [size * 0.32, size * 0.1, size * 0.1], PALE)
        .box([x, y + size * 0.3, z + size * 0.27], [size * 0.2, size * 0.12, size * 0.05], LIGHT);
    }
  }

  const make = (fill) => { const m = new Model(); fill(m); return new Float32Array(m.data); };

  // The Landlord's airship, hanging round y 0.16: a fat hull in a top hat, with a cabin underneath. Every
  // layer it loses takes something off it: the armour bands, the propellers, then most of its air.
  const airship = (layers) => make((m) => {
    const r = 0.2 + layers * 0.035, long = 0.4 + layers * 0.065, y = 0.16;
    m.ball([0, y, 0], [long, r, r], BODY).eyes(long * Math.sqrt(1 - 0.0136 / (r * r)) * 0.98, y + 0.06, 0.1, 0.05).hat(0.04, y + r * 0.93, 0.11, 0.24)
      .box([0.02, y - r - 0.06, 0], [0.2, 0.075, 0.1], INK).box([0.02, y - r - 0.05, 0], [0.16, 0.025, 0.108], LIGHT)
      .gem([-long * 0.92, y + 0.17, 0], [0.16, 0.19, 0.02], PALE);
    for (const s of [-1, 1]) {
      m.gem([-long * 0.92, y, s * 0.17], [0.16, 0.02, 0.19], PALE).tube([0.12, y - r - 0.02, s * 0.09], 0.012, [0.14, y - r * 0.6, s * r * 0.7], 0.012, 4, INK);
      if (layers > 1) m.box([-0.12, y - r * 0.75, s * (r + 0.05)], [0.08, 0.035, 0.035], INK).gem([-0.22, y - r * 0.75, s * (r + 0.05)], [0.02, 0.13, 0.03], PALE);
    }
    if (layers > 2) m.tube([0.17, y, 0], r * 1.01, [0.25, y, 0], r * 0.98, 12, PALE).tube([-0.25, y, 0], r * 0.98, [-0.17, y, 0], r * 1.01, 12, PALE);
    if (layers > 3) m.tube([-0.045, y, 0], r * 1.06, [0.045, y, 0], r * 1.06, 12, INK).briefcase(0.02, y - r - 0.26, 0, 0.12);
  });

  // [kind][layers left - 1]
  const MODELS = [
    // Scamps: small, quick, and there are always more of them.
    [
      make((m) => m.ball([0, 0.16, 0], [0.13, 0.13, 0.13], BODY).feet(0.02, 0.06, 0.05).eyes(0.12, 0.19, 0.05, 0.024)),
      make((m) => m.ball([0, 0.17, 0], [0.14, 0.13, 0.14], PALE).feet(0.02, 0.065, 0.05).eyes(0.135, 0.18, 0.05, 0.024)
        .tube([-0.01, 0.2, 0], 0.17, [-0.13, 0.5, 0], 0, 7, BODY)),
      make((m) => m.box([0, 0.2, 0], [0.145, 0.14, 0.145], BODY).box([0, 0.35, 0], [0.165, 0.022, 0.165], PALE)
        .feet(0.02, 0.08, 0.055).eyes(0.15, 0.22, 0.06, 0.028)
        .tube([0, 0.36, 0.1], 0.04, [0.05, 0.53, 0.19], 0, 5, PALE).tube([0, 0.36, -0.1], 0.04, [0.05, 0.53, -0.19], 0, 5, PALE)),
      make((m) => {
        m.ball([0, 0.22, 0], [0.17, 0.16, 0.17], BODY).feet(0.02, 0.08, 0.055).eyes(0.165, 0.24, 0.06, 0.03);
        for (const [x, y, z] of [[0, 1, 0], [-0.9, 0.45, 0], [-0.1, 0.35, 0.94], [-0.1, 0.35, -0.94], [-0.62, 0.7, 0.62], [-0.62, 0.7, -0.62], [0.5, 0.86, 0]]) {
          m.tube([x * 0.11, 0.22 + y * 0.11, z * 0.11], 0.055, [x * 0.33, 0.22 + y * 0.33, z * 0.33], 0, 5, PALE);
        }
      }),
    ],
    // Doormen: they brought their own door.
    [
      make((m) => m.tube([0, 0.07, 0], 0.11, [0, 0.36, 0], 0.16, 8, BODY).ball([0.01, 0.46, 0], [0.11, 0.11, 0.11], PALE)
        .hat(0, 0.54, 0.09, 0.12).feet(0.02, 0.07, 0.07).eyes(0.115, 0.47, 0.045, 0.024)
        .gem([0.16, 0.33, 0.035], [0.02, 0.03, 0.04], INK).gem([0.16, 0.33, -0.035], [0.02, 0.03, 0.04], INK)),
      make((m) => m.box([0, 0.27, 0], [0.16, 0.18, 0.2], BODY).box([0, 0.2, 0], [0.17, 0.028, 0.21], INK)
        .ball([0, 0.43, 0.22], [0.12, 0.1, 0.1], BODY).ball([0, 0.43, -0.22], [0.12, 0.1, 0.1], BODY)
        .ball([0.02, 0.53, 0], [0.11, 0.11, 0.11], PALE).hat(0.01, 0.61, 0.09, 0.12).feet(0.02, 0.1, 0.09).eyes(0.125, 0.54, 0.045, 0.025)),
      make((m) => m.box([-0.04, 0.27, 0], [0.15, 0.18, 0.19], INK).ball([0, 0.55, 0], [0.11, 0.11, 0.11], PALE).hat(-0.02, 0.64, 0.09, 0.14)
        .feet(-0.02, 0.1, 0.09)
        .box([0.24, 0.34, 0], [0.036, 0.31, 0.27], BODY).tube([0.204, 0.65, 0], 0.27, [0.276, 0.65, 0], 0.27, 14, BODY)
        .box([0.282, 0.5, 0], [0.01, 0.1, 0.18], PALE).box([0.282, 0.2, 0], [0.01, 0.1, 0.18], PALE)
        .eyes(0.285, 0.74, 0.08, 0.036).gem([0.3, 0.35, 0.19], [0.03, 0.035, 0.035], LIGHT)),
    ],
    // Kites: straight over the roofs.
    [
      make((m) => m.tube([-0.16, 0, 0], 0.05, [0.22, 0, 0], 0, 4, PALE)
        .gem([-0.05, 0.01, 0.11], [0.17, 0.014, 0.12], BODY, 1).gem([-0.05, 0.01, -0.11], [0.17, 0.014, 0.12], BODY, 1)
        .gem([0.1, 0.035, 0], [0.035, 0.03, 0.025], LIGHT)),
      make((m) => {
        m.gem([0, 0, 0], [0.27, 0.045, 0.32], BODY, 1).box([0, 0.03, 0], [0.24, 0.02, 0.014], PALE).box([0.02, 0.03, 0], [0.014, 0.02, 0.26], PALE, 1)
          .gem([0.04, -0.1, 0], [0.05, 0.075, 0.05], LIGHT);
        for (let i = 0; i < 3; i++) m.gem([-0.34 - i * 0.1, 0, 0], [0.035, 0.012, 0.06], i % 2 ? BODY : PALE, 1);
      }),
    ],
    // The Bailiff: here about the star. Takes his coat off, then his jacket, then his temper.
    [
      make((m) => m.ball([0, 0.3, 0], [0.21, 0.22, 0.21], BODY).hat(0, 0.5, 0.12, 0.2).feet(0.03, 0.1, 0.1).eyes(0.205, 0.34, 0.075, 0.036)
        .briefcase(0.05, 0.22, 0.3, 0.14)),
      make((m) => m.tube([0, 0.1, 0], 0.2, [0, 0.52, 0], 0.17, 8, BODY).ball([0.01, 0.64, 0], [0.16, 0.16, 0.16], PALE).hat(0, 0.76, 0.12, 0.24)
        .feet(0.03, 0.11, 0.11).eyes(0.165, 0.66, 0.06, 0.034).briefcase(0.05, 0.27, 0.32, 0.15)
        .box([0.19, 0.42, 0], [0.012, 0.1, 0.03], INK)),
      make((m) => m.box([0, 0.38, 0], [0.22, 0.27, 0.27], BODY).box([0.225, 0.36, 0], [0.012, 0.24, 0.05], PALE)
        .ball([0, 0.63, 0.3], [0.17, 0.13, 0.13], BODY).ball([0, 0.63, -0.3], [0.17, 0.13, 0.13], BODY)
        .ball([0.03, 0.76, 0], [0.16, 0.16, 0.16], PALE).hat(0.01, 0.88, 0.12, 0.27).feet(0.03, 0.14, 0.13).eyes(0.185, 0.78, 0.06, 0.036)
        .briefcase(0.06, 0.3, 0.4, 0.17)),
      make((m) => {
        m.tube([0, 0.05, 0], 0.4, [0, 0.7, 0], 0.27, 8, BODY).box([0.33, 0.36, 0], [0.03, 0.27, 0.03], PALE)
          .tube([0, 0.68, 0], 0.3, [0, 0.76, 0], 0.36, 8, PALE).ball([0.05, 0.86, 0], [0.17, 0.17, 0.17], PALE)
          .hat(0.03, 0.99, 0.14, 0.34).feet(0.1, 0.16, 0.14).eyes(0.215, 0.88, 0.065, 0.042).briefcase(0.08, 0.32, 0.46, 0.19);
        for (const s of [-1, 1]) {
          m.tube([0, 0.7, s * 0.27], 0.09, [-0.06, 0.98, s * 0.47], 0, 6, BODY).tube([-0.12, 0.66, s * 0.2], 0.08, [-0.42, 0.88, s * 0.3], 0, 6, BODY);
        }
      }),
    ],
    [1, 2, 3, 4].map(airship),
    // Ember Slingers: a hood, a sling, and a pot of somebody else's fire. Then a coat, then a brazier on the back.
    [1, 2, 3].map((layers) => make((m) => {
      const r = 0.1 + layers * 0.018, top = 0.24 + layers * 0.035;
      m.tube([0, 0.06, 0], r * 1.25, [0, top, 0], r * 0.8, 8, layers > 1 ? BODY : PALE).feet(0.02, 0.06, 0.06)
        .ball([0.01, top + 0.06, 0], [0.095, 0.095, 0.095], INK).tube([-0.02, top + 0.06, 0], 0.115, [-0.11, top + 0.24, 0], 0, 7, BODY)
        .eyes(0.095, top + 0.06, 0.04, 0.022)
        // the forked sling in its right hand, and the ember in it
        .tube([0.06, 0.18, 0.14], 0.016, [0.1, 0.38, 0.17], 0.016, 5, INK, 1).tube([0.1, 0.38, 0.17], 0.014, [0.1, 0.5, 0.11], 0.01, 4, INK)
        .tube([0.1, 0.38, 0.17], 0.014, [0.1, 0.5, 0.23], 0.01, 4, INK).gem([0.1, 0.49, 0.17], [0.045, 0.055, 0.045], BOLT);
      if (layers > 1) m.box([0, 0.2, 0], [r * 1.2, 0.022, r * 1.2], PALE);
      if (layers > 2) {
        m.tube([-0.17, 0.14, 0], 0.085, [-0.19, 0.36, 0], 0.11, 8, INK).tube([-0.19, 0.36, 0], 0.09, [-0.19, 0.385, 0], 0.09, 8, BOLT)
          .gem([-0.19, 0.45, 0], [0.04, 0.08, 0.04], BOLT);
      }
    })),
  ];

  TD.CREATURES = {
    models: MODELS,
    bolt: make((m) => m.gem([0, 0, 0], [0.14, 0.036, 0.036], BOLT)),
    // A Kiln Mortar's shell: a sealed clay pot with the fire showing round its middle.
    shell: make((m) => m.gem([0, 0, 0], [0.13, 0.13, 0.13], INK).tube([0, -0.025, 0], 0.1, [0, 0.025, 0], 0.1, 8, BOLT)),
    // A Banana Thrower's banana: bent like a smile, dark at both ends. And a harpoon, its point forwards.
    banana: make((m) => {
      const at = (i) => [i * 0.062, i * i * 0.021 - 0.03, 0];
      for (let i = -2; i < 2; i++) m.tube(at(i), i === -2 ? 0.034 : 0.056, at(i + 1), i === 1 ? 0.034 : 0.056, 7, BOLT);
      m.tube(at(-2), 0.03, [-0.155, 0.1, 0], 0.014, 5, INK).tube(at(2), 0.03, [0.15, 0.09, 0], 0.016, 5, INK);
    }),
    harpoon: make((m) => {
      m.tube([-0.42, 0, 0], 0.018, [0.06, 0, 0], 0.018, 6, PALE).gem([0.14, 0, 0], [0.16, 0.035, 0.06], BOLT);
      for (const s of [-1, 1]) m.gem([0.03, 0, s * 0.06], [0.07, 0.014, 0.03], BOLT).gem([-0.38, s * 0.03, 0], [0.06, 0.04, 0.012], PALE);
    }),
    // Linear light, by layers left.
    tiers: [[1, 1, 1], [1, 0.035, 0.27], [0.27, 1, 0.03], [1, 0.31, 0.008], [0.32, 0.06, 1]],
  };
})(window);
