// Every surface is painted here, pixel by pixel, when the game opens.
// Each layer has two maps: colour + metalness, and roughness + bump + cavity.
(function (root) {
  const TD = root.TD = root.TD || {};
  const LAYER = { concrete: 0, slate: 1, plate: 2, hazard: 3, metal: 4 };

  function random(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const step = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  // Layered noise that repeats without a seam. cx and cy set how stretched it is.
  function noise(size, cx, cy, octaves, seed) {
    const out = new Float32Array(size * size);
    const next = random(seed);
    let amp = 1, total = 0;
    for (let o = 0; o < octaves; o++) {
      const gx = cx << o, gy = cy << o;
      if (gx > size || gy > size) break;
      const grid = new Float32Array(gx * gy);
      for (let i = 0; i < grid.length; i++) grid[i] = next();
      const x0 = new Int32Array(size), x1 = new Int32Array(size), xt = new Float32Array(size);
      for (let x = 0; x < size; x++) {
        const f = x * gx / size, i = Math.floor(f), t = f - i;
        x0[x] = i; x1[x] = (i + 1) % gx; xt[x] = t * t * (3 - 2 * t);
      }
      for (let y = 0; y < size; y++) {
        const f = y * gy / size, i = Math.floor(f), t = f - i, s = t * t * (3 - 2 * t);
        const rowA = i * gx, rowB = ((i + 1) % gy) * gx;
        for (let x = 0; x < size; x++) {
          const a = grid[rowA + x0[x]], b = grid[rowA + x1[x]];
          const c = grid[rowB + x0[x]], d = grid[rowB + x1[x]];
          const p = a + (b - a) * xt[x], q = c + (d - c) * xt[x];
          out[y * size + x] += amp * (p + (q - p) * s);
        }
      }
      total += amp;
      amp *= 0.5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
  }

  function paint(size) {
    const count = 5, plane = size * size * 4;
    const colour = new Uint8ClampedArray(plane * count);
    const detail = new Uint8ClampedArray(plane * count);
    const big = noise(size, 4, 4, 6, 11);
    const mid = noise(size, 9, 9, 5, 29);
    const brush = noise(size, 4, 128, 3, 47);
    const grain = random(83);

    // r, g, b 0..255; metal, rough, bump, cavity 0..1
    const put = (layer, i, r, g, b, metal, rough, bump, cavity) => {
      const k = layer * plane + i * 4;
      colour[k] = r; colour[k + 1] = g; colour[k + 2] = b; colour[k + 3] = metal * 255;
      detail[k] = rough * 255; detail[k + 1] = bump * 255; detail[k + 2] = cavity * 255; detail[k + 3] = 255;
    };

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const u = x / size, v = y / size;
        const a = big[i], m = mid[i], b = brush[i], g = grain() - 0.5;
        // The same noise read from elsewhere, so layers do not line up.
        const a2 = big[((y + (size >> 1)) % size) * size + ((x + (size >> 2)) % size)];
        const m2 = mid[((y + (size >> 2)) % size) * size + ((x + (size >> 1)) % size)];

        // Brushed concrete: long strokes, pits, hairline cracks, water stains.
        const pit = step(0.66, 0.74, m);
        const crack = step(0.007, 0.002, Math.abs(m2 - 0.5)) * step(0.48, 0.6, a2);
        const stain = step(0.52, 0.7, a2);
        let c = 128 + (a - 0.5) * 60 + (b - 0.5) * 58 + g * 12;
        c *= (1 - pit * 0.32) * (1 - crack * 0.5) * (1 - stain * 0.2);
        put(LAYER.concrete, i, c * 0.97, c, c * 1.05, 0,
          0.74 - stain * 0.22 + (b - 0.5) * 0.25,
          0.55 + (b - 0.5) * 0.4 - pit * 0.3 - crack * 0.35 + g * 0.05,
          1 - pit * 0.4 - crack * 0.6);

        // Wet dark slate: split layers with still water lying in the low spots.
        const wet = step(0.5, 0.585, a);
        const terrace = m * 8, shelf = Math.floor(terrace), lip = step(0.72, 1, terrace - shelf);
        c = (62 + (m - 0.5) * 48 + (b - 0.5) * 12 + g * 9) * (1 - wet * 0.36);
        put(LAYER.slate, i, c * 0.84, c * 0.97, c * 1.14, 0,
          0.5 - wet * 0.38 + (m2 - 0.5) * 0.14,
          0.35 + ((shelf + lip) / 8 - 0.5) * 0.85 * (1 - wet * 0.88) + g * 0.03 * (1 - wet),
          1 - lip * (1 - lip) * 1.6 * (1 - wet));

        // Lane plate: worn anti-slip steel, seams every half panel.
        const du = Math.abs(((u * 16 + v * 16) % 1) - 0.5), dv = Math.abs(((u * 16 - v * 16 + 16) % 1) - 0.5);
        const stud = step(0.2, 0.1, Math.max(du, dv));
        const wear = step(0.5, 0.66, m);
        c = 82 + (a - 0.5) * 46 + (b - 0.5) * 22 + g * 9 + stud * wear * 34;
        put(LAYER.plate, i, c * 1.03, c, c * 0.95, 0.3 + wear * 0.3,
          0.58 - wear * 0.2 + (a2 - 0.5) * 0.3,
          0.42 + stud * 0.22 + (m2 - 0.5) * 0.18,
          0.86 + stud * 0.14);

        // Hazard paint: amber and black, chipped back to the steel.
        const s = ((u + v) * 4) % 1;
        const amber = step(0, 0.03, s) * (1 - step(0.5, 0.53, s));
        const chip = step(0.56, 0.62, m + (b - 0.5) * 0.25);
        const shade = 1 + (a - 0.5) * 0.5 + g * 0.08;
        const mix = (paintTone, steel) => paintTone * shade * (1 - chip) + steel * chip;
        put(LAYER.hazard, i,
          mix(30 + amber * 196, 86), mix(30 + amber * 116, 88), mix(32 - amber * 4, 92),
          chip * 0.75, 0.46 + (m2 - 0.5) * 0.25, 0.62 - chip * 0.25, 1 - chip * 0.12);

        // Metal trim: brushed along one way, a few bright scratches.
        const scratch = step(0.7, 0.8, b);
        c = 142 + (b - 0.5) * 74 + (a - 0.5) * 34 + scratch * 26 + g * 6;
        put(LAYER.metal, i, c * 0.94, c * 0.98, c * 1.04, 0.95,
          0.36 + (a2 - 0.5) * 0.34 - scratch * 0.08,
          0.5 + (b - 0.5) * 0.3, 1);
      }
    }
    return { size, count, colour: new Uint8Array(colour.buffer), detail: new Uint8Array(detail.buffer) };
  }

  TD.LAYER = LAYER;
  TD.paintTextures = paint;
})(window);
