// What units and props look like, kept apart from what they do. Everything that can be swapped has
// a name here and one or more looks:
//   built   made of blocks by a recipe in renderer.js: { kind: 'built', make }
//   cutout  a flat painted figure that always turns to you, with its own cut-out shadow:
//           { kind: 'sheet', image, columns, rows, from, sides, wide, tall }
//   file    a player's own file, either { kind: 'mesh', image, vertices } out of a .glb, or a picture
//           as a sheet. Never leaves their device and is forgotten when the page closes.
// The renderer asks get(name) and draws whatever comes back. Looks never touch the rules.
(function (root) {
  const TD = root.TD = root.TD || {};
  const KEY = 'tower-defence.models';
  const MOST_CORNERS = 180000, PICTURE = 1024;

  // A problem worth telling the player about, in words they can use.
  const refuse = (text) => { const error = new Error(text); error.plain = true; throw error; };
  const newCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // ---- reading a .glb --------------------------------------------------------
  const PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const NUMBERS = { 5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255], 5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535], 5125: ['getUint32', 4, 1], 5126: ['getFloat32', 4, 1] };

  // Turns the whole file into one list of corners (place 3, normal 3, picture spot 2, colour 3) and
  // one picture, so a model is a single draw call. Standing pose only: no bones, no animation.
  async function readGlb(buffer) {
    const view = new DataView(buffer);
    let json = null, bin = null;
    for (let at = 12; at + 8 <= buffer.byteLength;) {
      const size = view.getUint32(at, true), type = view.getUint32(at + 4, true), from = at + 8;
      if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, from, size)));
      else if (type === 0x004e4942 && !bin) bin = { from, size };
      at = from + size + (4 - size % 4) % 4;
    }
    if (!json || !bin) refuse("That .glb has no model packed inside it.");
    const needs = json.extensionsRequired || [];
    if (needs.includes('KHR_draco_mesh_compression')) refuse('That model is squashed with Draco, which this game cannot unpack. Save it again with compression off.');
    if (needs.includes('EXT_meshopt_compression')) refuse('That model is compressed. Save it again with compression off.');

    const read = (index) => {
      const a = json.accessors[index], n = PARTS[a.type], out = new Float32Array(a.count * n);
      if (a.bufferView === undefined) return { out, n };
      const b = json.bufferViews[a.bufferView], [get, bytes, top] = NUMBERS[a.componentType], stride = b.byteStride || bytes * n;
      const start = bin.from + (b.byteOffset || 0) + (a.byteOffset || 0);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) {
        const v = view[get](start + i * stride + k * bytes, true);
        out[i * n + k] = a.normalized ? Math.max(v / top, -1) : v;
      }
      return { out, n };
    };

    // Every picture the model uses goes in one square sheet. Square 0 is plain white.
    const pictures = [];
    const squareOf = (material) => {
      const info = material && material.pbrMetallicRoughness && material.pbrMetallicRoughness.baseColorTexture;
      const texture = info && json.textures && json.textures[info.index];
      const image = texture && texture.source !== undefined && json.images[texture.source];
      if (!image || image.bufferView === undefined) return 0;
      let i = pictures.findIndex((p) => p.image === image);
      if (i < 0) i = pictures.push({ image, solid: !material.alphaMode || material.alphaMode === 'OPAQUE' }) - 1;
      return i + 1;
    };

    const corners = []; // { p, n, uv, c, square }
    const M = TD.M;
    const localOf = (node) => {
      if (node.matrix) return node.matrix;
      const [x, y, z, w] = node.rotation || [0, 0, 0, 1], s = node.scale || [1, 1, 1], t = node.translation || [0, 0, 0];
      return [
        (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
        2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
        2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
        t[0], t[1], t[2], 1];
    };
    const push = (m, v, w) => [0, 1, 2].map((i) => m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + (w ? m[12 + i] : 0));
    const addMesh = (mesh, m) => {
      for (const part of mesh.primitives) {
        if (part.mode !== undefined && part.mode !== 4) continue;
        if (part.attributes.POSITION === undefined) continue;
        if (part.extensions && part.extensions.KHR_draco_mesh_compression && json.accessors[part.attributes.POSITION].bufferView === undefined) {
          refuse('That model is squashed with Draco, which this game cannot unpack. Save it again with compression off.');
        }
        const get = (name) => (part.attributes[name] === undefined ? null : read(part.attributes[name]));
        const place = get('POSITION'), normal = get('NORMAL'), uv = get('TEXCOORD_0'), tone = get('COLOR_0');
        const order = part.indices === undefined ? null : read(part.indices).out;
        const material = part.material === undefined ? null : json.materials[part.material];
        const paint = (material && material.pbrMetallicRoughness && material.pbrMetallicRoughness.baseColorFactor) || [1, 1, 1, 1];
        const square = uv ? squareOf(material) : 0, total = order ? order.length : place.out.length / 3;
        if (corners.length + total > MOST_CORNERS) refuse('That model has too many triangles for a battle. Under 60,000 works.');
        for (let i = 0; i + 2 < total; i += 3) {
          const tri = [0, 1, 2].map((k) => {
            const at = order ? order[i + k] : i + k, take = (list, d) => Array.from(list.out.subarray(at * list.n, at * list.n + d));
            return {
              p: push(m, take(place, 3), true), n: normal ? push(m, take(normal, 3), false) : null, uv: uv ? take(uv, 2) : [0.5, 0.5],
              c: (tone ? take(tone, 3) : [1, 1, 1]).map((v, j) => v * paint[j]), square,
            };
          });
          const [a, b, c] = tri.map((v) => v.p);
          const flat = M.cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
          // A picture that repeats is brought back to its first copy, one triangle at a time.
          const off = [0, 1].map((j) => Math.floor(Math.min(...tri.map((v) => v.uv[j])) + 0.0001));
          for (const v of tri) {
            v.n = M.norm(v.n || flat);
            v.uv = v.uv.map((value, j) => Math.max(0, Math.min(1, value - off[j])));
            corners.push(v);
          }
        }
      }
    };
    const walk = (index, above, depth) => {
      const node = json.nodes[index], m = M.mul(above, localOf(node));
      if (node.mesh !== undefined) addMesh(json.meshes[node.mesh], m);
      if (depth < 40) for (const child of node.children || []) walk(child, m, depth + 1);
    };
    const scene = json.scenes && json.scenes[json.scene || 0];
    const start = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    for (const index of scene ? scene.nodes || [] : (json.nodes || []).map((_, i) => i)) walk(index, start, 0);
    if (!corners.length) refuse('That .glb has no solid shapes in it.');

    const across = Math.ceil(Math.sqrt(pictures.length + 1)), cell = PICTURE / across;
    const image = newCanvas(PICTURE, PICTURE), g = image.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cell, cell);
    for (let i = 0; i < pictures.length; i++) {
      const { image: source, solid } = pictures[i], b = json.bufferViews[source.bufferView];
      const x = (i + 1) % across * cell, y = Math.floor((i + 1) / across) * cell;
      if (solid) g.fillRect(x, y, cell, cell);
      const bytes = new Uint8Array(buffer, bin.from + (b.byteOffset || 0), b.byteLength);
      try { g.drawImage(await createImageBitmap(new Blob([bytes], { type: source.mimeType })), x, y, cell, cell); }
      catch (e) { g.fillRect(x, y, cell, cell); } // a picture this browser cannot read stays white
    }

    // Stand it in the middle of a tile, big enough to see. A .glb faces +z; everything here faces +x.
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const { p } of corners) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    const size = Math.min(0.85 / Math.max(hi[0] - lo[0], hi[2] - lo[2], 1e-6), 1.05 / Math.max(hi[1] - lo[1], 1e-6));
    const vertices = new Float32Array(corners.length * 11), mid = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
    corners.forEach(({ p, n, uv, c, square }, i) => {
      const u = (square % across + 0.004 + uv[0] * 0.992) / across, v = (Math.floor(square / across) + 0.004 + uv[1] * 0.992) / across;
      vertices.set([(p[2] - mid[2]) * size, (p[1] - mid[1]) * size, -(p[0] - mid[0]) * size, n[2], n[1], -n[0], u, v, c[0], c[1], c[2]], i * 11);
    });
    return { kind: 'mesh', image, vertices };
  }

  // A picture. "3x2" in its name makes it a sheet: 3 poses across (resting, drawing back, firing),
  // 2 sides down (front, back). Otherwise the one picture is used for everything.
  async function readPicture(file) {
    let picture;
    try { picture = await createImageBitmap(file); } catch (e) { refuse('That picture could not be opened. A .png works best.'); }
    const grid = /(\d)x(\d)/i.exec(file.name) || [0, 1, 1], columns = Math.max(1, +grid[1]), rows = Math.max(1, +grid[2]);
    const shrink = Math.min(1, PICTURE / Math.max(picture.width, picture.height));
    const image = newCanvas(Math.max(1, Math.round(picture.width * shrink)), Math.max(1, Math.round(picture.height * shrink)));
    image.getContext('2d').drawImage(picture, 0, 0, image.width, image.height);
    const shape = (image.width / columns) / (image.height / rows), tall = Math.min(1.2, 1.3 / shape);
    return { kind: 'sheet', image, columns, rows, from: 0, sides: Math.min(2, rows), wide: tall * shape, tall };
  }

  // ---- the painted cut-outs ----------------------------------------------------
  // One sheet for both units: three poses across, and front and back of each unit down. They are
  // painted facing right and mirrored to face left.
  const FRAME = [192, 224], INK = '#1b1526';
  let painted = null;

  function brush(g) {
    const shape = (fill, path) => {
      g.beginPath(); path();
      g.fillStyle = fill; g.fill();
      g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = INK; g.stroke();
    };
    return {
      poly: (fill, ...points) => shape(fill, () => { points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }),
      oval: (fill, x, y, rx, ry, turn) => shape(fill, () => g.ellipse(x, y, rx, ry, turn || 0, 0, Math.PI * 2)),
      dot: (fill, x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry || rx, 0, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); },
      flash(x, y, r) {
        shape('#fff3b8', () => {
          for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, far = i % 2 ? r * 0.45 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * far, y + Math.sin(a) * far); }
          g.closePath();
        });
      },
    };
  }

  // A rooftop lookout in a rose coat, with a very large bow and an even larger spyglass gun.
  function paintLookout(g, pose, back) {
    const { poly, oval, dot, flash } = brush(g), lean = [0, -5, -10][pose], gun = [0, -11, -20][pose];
    const spyglass = () => {
      poly('#c98a2b', [44 + gun, 124], [124 + gun, 116], [124 + gun, 134], [44 + gun, 138]);
      poly('#e9b650', [120 + gun, 113], [160 + gun, 109], [160 + gun, 137], [120 + gun, 136]);
      poly('#3f9f95', [157 + gun, 105], [168 + gun, 104], [168 + gun, 141], [157 + gun, 140]);
      poly('#3f9f95', [84 + gun, 104], [112 + gun, 101], [112 + gun, 113], [84 + gun, 116]);
      dot('#a8f0ff', 110 + gun, 107, 4, 5);
      if (pose === 2) flash(168, 122, 21);
    };
    if (back) spyglass();
    oval('#3a2d49', 78, 209, 15, 9); oval('#3a2d49', 112, 209, 15, 9);
    poly('#e65c86', [72 + lean, 118], [118 + lean, 118], [134, 200], [56, 200]);
    poly('#f6c453', [66 + lean * 0.5, 152], [124 + lean * 0.5, 152], [127 + lean * 0.4, 164], [63 + lean * 0.4, 164]);
    const x = 95 + lean;
    oval('#4a3266', x - 2, 82, 39, 38);
    if (!back) {
      oval('#f5cfa8', x + 6, 88, 30, 28);
      poly('#4a3266', [x - 26, 84], [x - 18, 56], [x + 16, 52], [x + 37, 78], [x + 18, 70], [x + 4, 78], [x - 8, 71]);
      for (const eye of [0, 20]) {
        if (pose === 1 && !eye) dot(INK, x + 4, 94, 6, 2); // one eye shut to aim
        else dot(INK, x + 4 + eye, 93, 4, 6);
      }
      dot('#f0919b', x - 5, 104, 6, 4); dot('#f0919b', x + 30, 104, 5, 4);
    } else poly('#4a3266', [x - 34, 92], [x + 32, 92], [x + 22, 132], [x - 26, 132]);
    poly('#ffc4d9', [x - 22, 46], [x - 52, 28], [x - 50, 62]);
    poly('#ffc4d9', [x - 20, 46], [x + 10, 24], [x + 12, 58]);
    oval('#ff8fb6', x - 20, 46, 8, 8);
    if (!back) {
      spyglass();
      oval('#f5cfa8', 78 + gun * 0.8, 136, 10, 9); oval('#f5cfa8', 126 + gun * 0.8, 136, 10, 9);
    }
  }

  // A potter off the kilns: a pot for a helmet, and the oven door for a shield.
  function paintBulwark(g, pose, back) {
    const { poly, oval, dot } = brush(g), shove = [0, -14, 16][pose], lean = shove * 0.5, x = 80 + lean;
    const door = () => {
      const l = 118 + shove;
      poly('#e2a63a', [l, 92], [l + 12, 80], [l + 36, 80], [l + 46, 92], [l + 46, 198], [l, 198]);
      poly('#2a2233', [l + 9, 104], [l + 37, 104], [l + 37, 122], [l + 9, 122]);
      dot('#ff8a3c', l + 17, 113, 4, 5); dot('#ffb45c', l + 28, 113, 4, 5);
      poly('#2a2233', [l + 3, 150], [l + 43, 134], [l + 43, 146], [l + 3, 162]);
      poly('#2a2233', [l + 3, 178], [l + 43, 162], [l + 43, 174], [l + 3, 190]);
    };
    if (back) door();
    oval('#3a2d49', 60, 209, 18, 9); oval('#3a2d49', 100, 209, 18, 9);
    poly('#3c6ea6', [x - 34, 116], [x + 32, 116], [122, 200], [40, 200]);
    if (!back) poly('#efe3ca', [x - 14, 130], [x + 26, 130], [112, 194], [64, 194]);
    else poly('#efe3ca', [x - 30, 146], [x + 28, 146], [x + 30, 156], [x - 32, 156]);
    oval('#f0c096', x + 2, 88, 31, 28);
    if (!back) {
      dot(INK, x + 8, 90, 4, 6); dot(INK, x + 24, 90, 4, 6);
      poly('#7a4a30', [x + 2, 104], [x + 16, 98], [x + 31, 104], [x + 22, 111], [x + 8, 111]);
    }
    poly('#cf6a41', [x - 34, 80], [x - 28, 48], [x + 30, 48], [x + 38, 80]);
    poly('#e88a5c', [x - 32, 40], [x + 34, 40], [x + 34, 52], [x - 32, 52]);
    if (!back) { door(); oval('#f0c096', 116 + shove, 146, 11, 10); }
    if (pose === 2) for (const y of [96, 134, 172]) poly('#fff3b8', [172, y], [188, y - 6], [188, y + 6]);
  }

  function cutouts() {
    if (painted) return painted;
    const [w, h] = FRAME;
    painted = newCanvas(w * 3, h * 4);
    const out = painted.getContext('2d');
    [[paintLookout, false], [paintLookout, true], [paintBulwark, false], [paintBulwark, true]].forEach(([paint, back], row) => {
      for (let pose = 0; pose < 3; pose++) {
        const figure = newCanvas(w, h), pale = newCanvas(w, h), g = figure.getContext('2d'), p = pale.getContext('2d');
        g.translate(w * 0.03, h * 0.03); g.scale(0.94, 0.94);
        paint(g, pose, back);
        // A cream border all round, as if cut out of card.
        p.drawImage(figure, 0, 0);
        p.globalCompositeOperation = 'source-in';
        p.fillStyle = '#fff4df'; p.fillRect(0, 0, w, h);
        for (let i = 0; i < 16; i++) out.drawImage(pale, pose * w + Math.cos(i * Math.PI / 8) * 4, row * h + Math.sin(i * Math.PI / 8) * 4);
        out.drawImage(figure, pose * w, row * h);
      }
    });
    return painted;
  }
  const cutout = (from) => ({ kind: 'sheet', get image() { return cutouts(); }, columns: 3, rows: 4, from, sides: 2, wide: 1.07, tall: 1.25 });
  const CUTOUTS = { lookout: cutout(0), bulwark: cutout(2) };

  // ---- the registry --------------------------------------------------------------
  class AssetRegistry {
    constructor() {
      this.items = new Map();
      this.version = 0; // goes up when a look changes, so the renderer knows to look again
      this.kept = {};
      try { this.kept = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* private browsing, or nothing kept */ }
    }

    define(name, label, make) {
      const item = { label, looks: { built: { kind: 'built', make } }, now: 'built' };
      if (CUTOUTS[name]) item.looks.cutout = CUTOUTS[name];
      if (this.kept[name] === 'cutout' && item.looks.cutout) item.now = 'cutout';
      this.items.set(name, item);
    }

    get(name) { const item = this.items.get(name); return item.looks[item.now]; }
    built(name) { return this.items.get(name).looks.built.make; } // holograms always use this one
    offer(name, look, asset) { this.items.get(name).looks[look] = asset; }

    use(name, look) {
      const item = this.items.get(name);
      if (!item || !item.looks[look]) return;
      item.now = look;
      this.version++;
      this.kept[name] = look;
      try { localStorage.setItem(KEY, JSON.stringify(this.kept)); } catch (e) { /* private browsing */ }
    }
  }
  TD.assets = new AssetRegistry();

  // The two menus and the file button in the Look panel.
  TD.swapPanel = (say) => {
    const $ = (id) => document.getElementById(id), what = $('swapWhat'), look = $('swapLook'), file = $('swapFile');
    const WORDS = { built: 'Built from blocks', cutout: 'Painted cut-out', file: 'My own file' };
    for (const [name, { label }] of TD.assets.items) what.append(new Option(label, name));
    const draw = () => {
      const item = TD.assets.items.get(what.value);
      look.replaceChildren(...Object.keys(item.looks).map((key) => new Option(WORDS[key], key)));
      look.value = item.now;
    };
    what.addEventListener('change', draw);
    look.addEventListener('change', () => TD.assets.use(what.value, look.value));
    $('swapPick').addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const picked = file.files[0], name = what.value;
      file.value = '';
      if (!picked) return;
      try {
        const start = new DataView(await picked.slice(0, 4).arrayBuffer());
        const model = start.byteLength === 4 && start.getUint32(0, true) === 0x46546c67;
        if (!model && /\.glb$/i.test(picked.name)) refuse('That is not a working .glb file.');
        TD.assets.offer(name, 'file', model ? await readGlb(await picked.arrayBuffer()) : await readPicture(picked));
        TD.assets.use(name, 'file');
        draw();
        say(TD.assets.items.get(name).label + ' swapped. Only you can see it, until you close the page.');
      } catch (error) { say(error.plain ? error.message : 'That file could not be read. Try a plain .glb or a .png.'); }
    });
    draw();
  };
})(window);
