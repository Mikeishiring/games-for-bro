// Every surface is painted here, pixel by pixel, when the game opens.
// Each layer has two maps: colour + metalness, and slope across + slope down + roughness + cavity.
// The slopes come from the bumps, worked out once here (see slopes()), so the shader reads them
// in one go. The bumps themselves are kept too, as a third map (relief), for the parallax.
// Three layers are never both metal and special, and keep something else where the
// others keep their metalness: ash and star glass how strongly a spot shines by itself, and the
// lane plate where the district has crept over the steel. The scene shader knows which.
(function (root) {
  const TD = root.TD = root.TD || {};
  // From brick on: two per district, high ground then low ground. The scene shader counts on it.
  const LAYER = {
    concrete: 0, slate: 1, plate: 2, hazard: 3, metal: 4,
    brick: 5, ash: 6, glaze: 7, moss: 8, mosaic: 9, salt: 10, chart: 11, starglass: 12,
  };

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

  const blend = (a, b, t) => a + (b - a) * t;

  // Irregular cells that repeat without a seam: n by n of them, their edges bent by `warp`.
  // For every pixel: near (distance to its cell's middle), edge (0 on a border), tone (one
  // random number per cell).
  function cells(size, n, seed, warp, bend) {
    const next = random(seed), px = new Float32Array(n * n), py = new Float32Array(n * n), lot = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) { px[i] = 0.1 + next() * 0.8; py[i] = 0.1 + next() * 0.8; lot[i] = next(); }
    const near = new Float32Array(size * size), edge = new Float32Array(size * size), tone = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x, push = (warp[i] - 0.5) * bend;
        const fx = x * n / size + push, fy = y * n / size - push, cx = Math.floor(fx), cy = Math.floor(fy);
        let d1 = 99, d2 = 99, who = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const k = ((cy + oy + n) % n) * n + ((cx + ox + n) % n);
            const dx = cx + ox + px[k] - fx, dy = cy + oy + py[k] - fy, d = dx * dx + dy * dy;
            if (d < d1) { d2 = d1; d1 = d; who = k; } else if (d < d2) d2 = d;
          }
        }
        near[i] = Math.sqrt(d1);
        edge[i] = Math.sqrt(d2) - near[i];
        tone[i] = lot[who];
      }
    }
    return { near, edge, tone };
  }

  // Constellations and orbits, as a mask of where the brass goes.
  function starChart(size) {
    const ink = new Float32Array(size * size), next = random(149), unit = size / 512;
    // away(x, y): distance outside the shape, in pixels.
    const draw = (x0, y0, x1, y1, away) => {
      for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) {
        const k = ((y % size + size) % size) * size + ((x % size + size) % size);
        ink[k] = Math.max(ink[k], step(1.3, 0, away(x, y)));
      }
    };
    const disc = (cx, cy, r) => draw(cx - r - 2, cy - r - 2, cx + r + 2, cy + r + 2, (x, y) => Math.hypot(x - cx, y - cy) - r);
    const ring = (cx, cy, r, w) => draw(cx - r - 4, cy - r - 4, cx + r + 4, cy + r + 4, (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) - w);
    const line = (ax, ay, bx, by, w) => {
      const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1;
      draw(Math.min(ax, bx) - 4, Math.min(ay, by) - 4, Math.max(ax, bx) + 4, Math.max(ay, by) + 4, (x, y) => {
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l));
        return Math.hypot(x - ax - dx * t, y - ay - dy * t) - w;
      });
    };
    for (let k = 0; k < 3; k++) ring(next() * size, next() * size, (80 + next() * 80) * unit, 0.9 * unit);
    for (let k = 0; k < 7; k++) {
      let x = next() * size, y = next() * size, way = next() * 6.28;
      for (let s = 0; s < 5; s++) {
        const r = (4 + next() * 4.5) * unit;
        disc(x, y, r);
        if (r > 7 * unit) ring(x, y, r + 5 * unit, 1.1 * unit);
        if (s === 4) break;
        way += (next() - 0.5) * 2.2;
        const l = (42 + next() * 46) * unit, nx = x + Math.cos(way) * l, ny = y + Math.sin(way) * l;
        line(x, y, nx, ny, 1.5 * unit);
        x = nx; y = ny;
      }
    }
    return ink;
  }

  // Star glass: the mortar, then the chips.
  const CHIPS = [[94, 62, 138], [58, 74, 142], [62, 118, 138], [164, 88, 128], [140, 118, 164], [170, 158, 166]];

  // Turns one layer's bumps into slopes: a 3 by 3 Sobel, wrapping round at the edges. Level is 128.
  const STEEP = 59.5; // the shader takes 128 off and reads 255 as a slope of a half
  function slopes(bump, layer, size, detail) {
    const last = size - 1, from = layer * size * size;
    for (let y = 0; y < size; y++) {
      const up = from + ((y + last) % size) * size, row = from + y * size, down = from + ((y + 1) % size) * size;
      for (let x = 0; x < size; x++) {
        const l = (x + last) % size, r = (x + 1) % size, k = (row + x) * 4;
        const a = bump[up + l], b = bump[up + r], c = bump[down + l], d = bump[down + r];
        detail[k] = 128 + (b - a + 2 * (bump[row + r] - bump[row + l]) + d - c) * STEEP;
        detail[k + 1] = 128 + (c - a + 2 * (bump[down + x] - bump[up + x]) + d - b) * STEEP;
      }
    }
  }

  // One layer's bumps as heights for the parallax: 255 is its highest stone, 0 the bottom of its deepest
  // joint. The odd speck beyond either end is cut off, so that every layer uses the whole range.
  function heights(bump, layer, size, relief) {
    const from = layer * size * size, to = from + size * size, many = new Uint32Array(256), few = size * size * 0.02;
    for (let i = from; i < to; i++) many[Math.round(bump[i] * 255)]++;
    let low = 0, high = 255;
    for (let sum = many[0]; sum < few && low < 255; sum += many[low]) low++;
    for (let sum = many[255]; sum < few && high > 0; sum += many[high]) high--;
    const span = Math.max(1, high - low);
    for (let i = from; i < to; i++) relief[i] = Math.max(0, Math.min(255, (bump[i] * 255 - low) / span * 255));
  }

  function paint(size) {
    const count = 13, plane = size * size * 4;
    const bumps = new Float32Array(size * size * count);
    const colour = new Uint8ClampedArray(plane * count);
    const detail = new Uint8ClampedArray(plane * count);
    const big = noise(size, 4, 4, 6, 11);
    const mid = noise(size, 9, 9, 5, 29);
    const brush = noise(size, 4, 128, 3, 47);
    const grain = random(83);
    const crust = cells(size, 9, 101, mid, 0.9);
    const clumps = cells(size, 20, 113, mid, 0.8);
    const pans = cells(size, 7, 127, mid, 0.7);
    const chips = cells(size, 18, 139, mid, 0.2);
    const ink = starChart(size);
    const lots = new Float32Array(256), pick = random(151);
    for (let i = 0; i < 256; i++) lots[i] = pick();

    // r, g, b 0..255; metal, rough, bump, cavity, spare 0..1
    const put = (layer, i, r, g, b, metal, rough, bump, cavity, spare) => {
      const k = layer * plane + i * 4;
      colour[k] = r; colour[k + 1] = g; colour[k + 2] = b; colour[k + 3] = (spare === undefined ? metal : spare) * 255;
      detail[k + 2] = rough * 255; detail[k + 3] = cavity * 255;
      bumps[k >> 2] = Math.max(0, Math.min(1, bump));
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
          0.86 + stud * 0.14,
          step(0.53, 0.6, a2 + (m - 0.5) * 0.3 - stud * 0.03));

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

        // ---- The Kilns, high: herringbone brick, plum to orange, the odd one glazed teal.
        {
          const bi = Math.floor(u * 16), bj = Math.floor(v * 16), fi = u * 16 - bi, fj = v * 16 - bj;
          const turn = (bi + bj) & 3, lying = turn < 2, second = turn & 1;
          const along = (lying ? fi : fj) + second, across = lying ? fj : fi;
          const lot = lots[(((lying ? bj : bj - second) & 15) << 4) + ((lying ? bi - second : bi) & 15)];
          const e = Math.min(along, 2 - along, across, 1 - across) + (m - 0.5) * 0.08;
          const face = step(0.03, 0.11, e), glazed = lot > 0.93 ? 1 : 0;
          const lit = 0.96 + (a - 0.5) * 0.7 + (m2 - 0.5) * 0.35 + g * 0.1;
          put(LAYER.brick, i,
            blend(60, blend(102 + lot * 88, 44, glazed) * lit, face),
            blend(48, blend(46 + lot * 36, 116, glazed) * lit, face),
            blend(48, blend(50 - lot * 4, 112, glazed) * lit, face), 0,
            blend(0.92, blend(0.7 + (m - 0.5) * 0.3, 0.2, glazed), face),
            0.25 + step(0.03, 0.2, e) * 0.42 + lot * 0.08 + (m2 - 0.5) * 0.12, 0.45 + face * 0.55);
        }

        // Low: a crust of cinders, split, with coals showing in some of the cracks.
        {
          const crack = step(0.13, 0.04, crust.edge[i]), hot = crack * step(0.47, 0.58, a2);
          c = 56 + crust.tone[i] * 26 + (a - 0.5) * 36 + (m2 - 0.5) * 26 + g * 14;
          const rust = step(0.56, 0.68, m) * 0.5;
          put(LAYER.ash, i,
            blend(blend(c * 1.08, c * 1.7, rust) * (1 - crack * 0.75), 255, hot),
            blend(blend(c * 0.94, c * 0.88, rust) * (1 - crack * 0.75), 116, hot),
            blend(blend(c * 1.02, c * 0.66, rust) * (1 - crack * 0.75), 44, hot), 0,
            0.88 - crust.tone[i] * 0.2, 0.62 - crack * 0.4 + (m - 0.5) * 0.35 + g * 0.05, 1 - crack * 0.5, hot);
        }

        // ---- The Glass Orchard, high: overlapping glazed scales with a coral one here and there.
        {
          const sx = u * 8, sy = v * 8;
          let row = Math.floor(sy * 2) + 1, d = 9, col = 0;
          for (let tries = 0; tries < 4; tries++, row--) {
            const off = (row & 1) * 0.5;
            col = Math.round(sx - off);
            d = Math.hypot(sx - off - col, sy - row * 0.5);
            if (d < 0.52) break;
          }
          const lot = lots[((row & 15) << 3) + (col & 7) + 64], rim = step(0.45, 0.51, d), coral = lot > 0.92 ? 1 : 0;
          const pale = step(0.45, 0.92, lot) * (1 - coral), pool = 1.1 - d * 0.75 + (a - 0.5) * 0.5;
          const craze = step(0.008, 0.002, Math.abs(m2 - 0.5)) * 0.35;
          const tone = (deep, light, warm) => (blend(blend(deep, light, pale), warm, coral) * pool * (1 - craze)) * (1 - rim * 0.55);
          put(LAYER.glaze, i, tone(34, 102, 214), tone(116, 152, 98), tone(112, 122, 86), 0,
            0.2 + craze * 0.8 + rim * 0.4, 0.34 + step(0.52, 0.3, d) * 0.3 - rim * 0.14 + d * 0.24, 1 - rim * 0.5);
        }

        // Low: moss in clumps, wet earth between, tiny blossoms.
        {
          const near = clumps.near[i], lot = clumps.tone[i], earth = step(0.45, 0.38, a);
          const petal = lot > 0.84 ? step(0.34, 0.27, near) : 0, eye = lot > 0.84 ? step(0.13, 0.08, near) : 0;
          const leaf = 0.72 + lot * 0.35 + (0.5 - near) * 0.6 + (m2 - 0.5) * 0.7 + g * 0.22;
          const r = blend(blend(48 + lot * 46, 44, earth) * leaf, 224, petal), gg = blend(blend(92 + lot * 26, 38, earth) * leaf, 122, petal);
          put(LAYER.moss, i, blend(r, 232, eye), blend(gg, 184, eye), blend(blend(blend(44, 42, earth) * leaf, 158, petal), 74, eye), 0,
            blend(0.86, 0.22, earth * (1 - petal)), 0.3 + (0.62 - near) * 0.6 * (1 - earth * 0.8) + (m2 - 0.5) * 0.2,
            blend(0.6 + step(0, 0.25, clumps.edge[i]) * 0.4, 1, earth));
        }

        // ---- The Salt Market, high: hand-painted floor tiles, two patterns taking turns.
        {
          const ti = Math.floor(u * 8), tj = Math.floor(v * 8), lot = lots[tj * 8 + ti + 128];
          const px = Math.abs((u * 8 - ti) * 2 - 1), py = Math.abs((v * 8 - tj) * 2 - 1);
          const wide = Math.max(px, py), slant = px + py, corner = Math.hypot(1 - px, 1 - py), r0 = Math.hypot(px, py);
          let k; // rose, cream, indigo, mustard
          if (corner < 0.42) k = 2;
          else if (corner < 0.58) k = 1;
          else if ((ti + tj) & 1) k = slant < 0.3 ? 2 : slant < 0.46 ? 3 : 0;
          else k = r0 < 0.2 ? 3 : Math.min(wide, slant * 0.7071) < 0.5 ? (Math.min(wide, slant * 0.7071) < 0.4 ? 0 : 2) : 1;
          const grout = step(0.93, 0.97, wide), chip = step(0.62, 0.68, m) * (1 - grout);
          const shade = 0.88 + lot * 0.24 + (a - 0.5) * 0.4 + g * 0.05;
          const mixed = (paint, body, joint) => blend(blend(paint * shade, body, chip), joint, grout);
          put(LAYER.mosaic, i, mixed([176, 172, 50, 188][k], 132, 58), mixed([74, 146, 56, 128][k], 82, 46), mixed([88, 122, 112, 50][k], 66, 54), 0,
            0.34 + chip * 0.45 + grout * 0.5 + (m2 - 0.5) * 0.2, 0.6 - grout * 0.35 - chip * 0.16 + (m2 - 0.5) * 0.08, 1 - grout * 0.45);
        }

        // Low: a dried sea bed. Pink salt pans with raised rims, brine left in a few of them.
        {
          const rim = step(0.13, 0.02, pans.edge[i] + (m2 - 0.5) * 0.08), brine = step(0.54, 0.6, a) * (1 - rim);
          c = 0.86 + pans.tone[i] * 0.22 + (m - 0.5) * 0.5 + (b - 0.5) * 0.12 + g * 0.1;
          put(LAYER.salt, i,
            blend(blend(146 * c, 178, rim), 44, brine), blend(blend(104 * c, 152, rim), 106, brine), blend(blend(116 * c, 152, rim), 116, brine), 0,
            blend(0.72 - rim * 0.15, 0.1, brine), blend(0.4 + rim * 0.38 + (m - 0.5) * 0.3, 0.34, brine), 1 - step(0.3, 0.14, pans.edge[i]) * (1 - rim) * 0.25);
        }

        // ---- Stargazers' Row, high: lapis with the night sky let into it in brass.
        {
          const vein = step(0.02, 0.004, Math.abs(m2 - 0.5)) * step(0.45, 0.6, a), fleck = step(0.7, 0.76, m);
          const brass = Math.max(ink[i], fleck * 0.8);
          c = 0.92 + (a2 - 0.5) * 1.1 + (m - 0.5) * 0.4 + g * 0.08;
          put(LAYER.chart, i,
            blend(blend(34 * c, 104, vein * 0.6), 216, brass), blend(blend(50 * c, 118, vein * 0.6), 164, brass), blend(blend(112 * c, 152, vein * 0.6), 82, brass),
            brass * 0.9, 0.38 + (m2 - 0.5) * 0.3 - ink[i] * 0.08, 0.45 + ink[i] * 0.16 + (m2 - 0.5) * 0.1, 1);
        }

        // Low: polished paving of star glass. A few chips are still faintly alight.
        {
          const lot = chips.tone[i], chip = step(0.05, 0.1, chips.edge[i] - lot * 0.12) * step(0.62, 0.56, chips.near[i]);
          const [r, gg, bb] = CHIPS[Math.floor(lot * 5.999)], lit = 0.85 + (m - 0.5) * 0.7 + (0.4 - chips.near[i]) * 0.5;
          put(LAYER.starglass, i,
            blend(34 + (a - 0.5) * 22, r * lit, chip), blend(30 + (a - 0.5) * 18, gg * lit, chip), blend(62 + (a - 0.5) * 30, bb * lit, chip), 0,
            blend(0.4, 0.12, chip), 0.45 + chip * 0.08 + (m2 - 0.5) * 0.08, 1 - (1 - chip) * 0.15,
            lot > 0.945 ? chip : 0);
        }
      }
    }
    const relief = new Uint8Array(size * size * count);
    for (let layer = 0; layer < count; layer++) { slopes(bumps, layer, size, detail); heights(bumps, layer, size, relief); }
    return { size, count, colour: new Uint8Array(colour.buffer), detail: new Uint8Array(detail.buffer), relief };
  }

  TD.LAYER = LAYER;
  TD.paintTextures = paint;
})(window);
