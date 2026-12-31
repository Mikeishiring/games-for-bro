// The programs that run on the graphics chip.
(function (root) {
  const TD = root.TD = root.TD || {};
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

  // Shared by everything drawn to the screen: the slate backdrop the fog blends into,
  // and the film-style tone curve (ACES) with vignette and sRGB output.
  const FINISH = `
uniform vec2 uRes;
float backRadius() {
  vec2 c = gl_FragCoord.xy / uRes - vec2(0.5, 0.54);
  c.x *= clamp(uRes.x / uRes.y, 0.7, 1.6);
  return length(c);
}
vec3 backdrop() {
  return mix(vec3(0.030, 0.044, 0.064), vec3(0.004, 0.006, 0.011), smoothstep(0.05, 0.9, backRadius()));
}
vec3 finish(vec3 c) {
  c *= mix(1.0, 0.6, smoothstep(0.45, 1.05, backRadius()));
  c *= 1.12 / 0.6;
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  c = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c;
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  float grit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  return c + grit / 255.0;
}
`;

  // One instance = one shape: centre + turn, half size + bevel, material, glow.
  // Bevel width is added after sizing, so a long beam and a tile get the same crisp edge.
  const INSTANCE = `
layout(location = 0) in vec3 aCorner;
layout(location = 1) in vec3 aInset;
layout(location = 2) in vec4 aNormal;
layout(location = 3) in vec4 iPos;
layout(location = 4) in vec4 iSize;
layout(location = 5) in vec4 iMat;
layout(location = 6) in vec4 iGlow;
vec3 turn(vec3 v, vec2 r) { return vec3(r.x * v.x + r.y * v.z, v.y, -r.y * v.x + r.x * v.z); }
`;

  const SHADOW_VS = HEAD + INSTANCE + `
uniform mat4 uLight;
void main() {
  vec3 p = aCorner * iSize.xyz - aInset * iSize.w;
  gl_Position = uLight * vec4(turn(p, vec2(cos(iPos.w), sin(iPos.w))) + iPos.xyz, 1.0);
}`;
  const SHADOW_FS = HEAD + 'void main() {}';

  const SCENE_VS = HEAD + INSTANCE + `
uniform mat4 uViewProj;
uniform mat4 uLight;
out vec3 vWorld;
out vec3 vLocal;
out vec3 vNormal;
out vec3 vShadow;
flat out vec3 vFace;
flat out vec4 vMat;
flat out vec4 vGlow;
flat out vec3 vSize;
flat out vec2 vTurn;
void main() {
  vec3 p = aCorner * iSize.xyz - aInset * iSize.w;
  vec3 n = aNormal.w > 0.5 ? normalize(aNormal.xyz / max(iSize.xyz, vec3(0.001))) : aNormal.xyz;
  vTurn = vec2(cos(iPos.w), sin(iPos.w));
  vLocal = p;
  vFace = n;
  vNormal = turn(n, vTurn);
  vWorld = turn(p, vTurn) + iPos.xyz;
  vShadow = (uLight * vec4(vWorld + vNormal * 0.018, 1.0)).xyz * 0.5 + 0.5;
  vMat = iMat;
  vGlow = iGlow;
  vSize = iSize.xyz;
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;

  const SCENE_FS = HEAD + `
precision highp sampler2D;
precision highp sampler2DArray;
precision highp sampler2DShadow;
in vec3 vWorld;
in vec3 vLocal;
in vec3 vNormal;
in vec3 vShadow;
flat in vec3 vFace;
flat in vec4 vMat;
flat in vec4 vGlow;
flat in vec3 vSize;
flat in vec2 vTurn;
uniform sampler2DArray uColour;
uniform sampler2DArray uDetail;
uniform sampler2DShadow uShadow;
uniform sampler2D uHeights;
uniform vec3 uEye;
uniform vec3 uForward;
uniform float uFocus;
uniform float uTime;
uniform vec3 uKey;
uniform vec3 uLampPos[LAMPS];
uniform vec3 uLampCol[LAMPS];
uniform float uTexel;
out vec4 outColour;
` + FINISH + `
vec3 turn(vec3 v) { return vec3(vTurn.x * v.x + vTurn.y * v.z, v.y, -vTurn.y * v.x + vTurn.x * v.z); }
float stroke(float x, float c, float w, float aa) { return 1.0 - smoothstep(w, w + aa, abs(x - c)); }
float hasBit(float m, float b) { return step(0.5, fract(floor(m / b) * 0.5)); }

float tileTop(ivec2 cell) {
  return texelFetch(uHeights, clamp(cell + 1, ivec2(0), ivec2(13, 9)), 0).r;
}

// Soft darkness where a tile meets a taller neighbour, and down in the gaps.
float contact(vec3 p, vec3 n) {
  ivec2 cell = ivec2(floor(p.xz + n.xz * 0.06));
  vec2 f = clamp(p.xz - vec2(cell), 0.0, 1.0);
  vec4 side = vec4(tileTop(cell + ivec2(-1, 0)), tileTop(cell + ivec2(1, 0)), tileTop(cell + ivec2(0, -1)), tileTop(cell + ivec2(0, 1)));
  vec4 diag = vec4(tileTop(cell + ivec2(-1, -1)), tileTop(cell + ivec2(1, -1)), tileTop(cell + ivec2(-1, 1)), tileTop(cell + ivec2(1, 1)));
  vec4 sideRise = clamp((side - p.y) / 0.42, 0.0, 1.0);
  vec4 diagRise = clamp((diag - p.y) / 0.42, 0.0, 1.0);
  vec4 sideDist = vec4(f.x, 1.0 - f.x, f.y, 1.0 - f.y);
  vec4 diagDist = vec4(length(f), length(f - vec2(1.0, 0.0)), length(f - vec2(0.0, 1.0)), length(f - vec2(1.0)));
  vec4 a = 1.0 - sideRise * exp(-sideDist * 5.0) * 0.58;
  vec4 b = 1.0 - diagRise * exp(-diagDist * 5.5) * 0.35;
  float flatTop = a.x * a.y * a.z * a.w * b.x * b.y * b.z * b.w;
  float gap = p.y - tileTop(cell);
  float wall = gap < -0.03 ? 0.2 : 1.0 - 0.6 * exp(-max(gap, 0.0) * 6.5);
  return mix(wall, flatTop, smoothstep(0.2, 0.7, n.y));
}

float keyShadow() {
  if (any(lessThan(vShadow.xy, vec2(0.0))) || any(greaterThan(vShadow.xy, vec2(1.0))) || vShadow.z > 1.0) return 1.0;
  float sum = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      sum += textureLod(uShadow, vec3(vShadow.xy + vec2(float(x), float(y)) * uTexel * 1.35, vShadow.z - 0.0007), 0.0);
    }
  }
  return sum / 9.0;
}

// What a shiny surface sees: twilight sky, a low sunset behind the board, a broad cool light.
vec3 surroundings(vec3 d, float rough) {
  vec3 c = mix(vec3(0.085, 0.13, 0.19), vec3(0.025, 0.042, 0.085), smoothstep(0.0, 0.9, d.y));
  c += vec3(0.62, 0.32, 0.12) * pow(max(dot(d, vec3(-0.80, 0.26, -0.54)), 0.0), mix(22.0, 3.0, rough)) * mix(1.0, 0.3, rough);
  c += vec3(0.22, 0.46, 0.62) * pow(max(dot(d, vec3(-0.47, 0.67, -0.575)), 0.0), mix(34.0, 3.0, rough)) * mix(1.3, 0.3, rough);
  return mix(vec3(0.016, 0.018, 0.026), c, smoothstep(-0.25, 0.1, d.y));
}

// One light on one rough or shiny surface (GGX).
vec3 lit(vec3 L, vec3 N, vec3 V, vec3 diffuse, vec3 f0, float rough) {
  float nl = max(dot(N, L), 0.0);
  float nv = max(dot(N, V), 0.02);
  vec3 h = normalize(L + V);
  float nh = max(dot(N, h), 0.0);
  float a = rough * rough;
  float a2 = a * a;
  float d = nh * nh * (a2 - 1.0) + 1.0;
  float gloss = min(a2 / (d * d) * 0.5 / max(mix(2.0 * nl * nv, nl + nv, a), 0.001), 40.0);
  vec3 fres = f0 + (1.0 - f0) * pow(1.0 - max(dot(V, h), 0.0), 5.0);
  return nl * (diffuse * (1.0 - fres) + gloss * fres);
}

void main() {
  float layer = vMat.x, kind = vMat.y, seed = vMat.z, edges = vMat.w;
  bool isTile = kind > 0.5 && kind < 5.5;
  bool onTop = vFace.y > 0.9;
  vec3 V = normalize(uEye - vWorld);
  vec3 N0 = normalize(vNormal);
  vec3 af = abs(vFace);

  // Flat projection along whichever way this face points.
  vec3 p = vLocal + seed * vec3(7.31, 3.17, 5.71);
  vec2 uv = p.xz;
  vec3 T = vec3(1.0, 0.0, 0.0), B = vec3(0.0, 0.0, 1.0);
  if (af.y < af.x || af.y < af.z) {
    B = vec3(0.0, 1.0, 0.0);
    if (af.x > af.z) { uv = p.zy; T = vec3(0.0, 0.0, 1.0); }
    else { uv = p.xy; }
  }

  vec2 q = vLocal.xz, aq = abs(q);
  float aa = max(length(fwidth(q)), 0.002);
  float edge = 0.485 - max(aq.x, aq.y);
  vec2 outward = aq.x > aq.y ? vec2(sign(q.x), 0.0) : vec2(0.0, sign(q.y));
  float inlay = 0.0, layerB = 4.0, groove = 0.0, mark = 0.0;
  vec2 uvB = uv * 0.5;
  vec2 tilt = vec2(0.0);
  vec3 markTone = vec3(0.0), emit = vec3(0.0);

  if (isTile && onTop) {
    if (kind < 1.5) {
      // Low ground: slate slabs with a joint through them.
      float cut = (fract(seed * 13.7) - 0.5) * 0.36;
      vec2 r = seed > 0.5 ? q : q.yx;
      groove = stroke(r.x, cut, 0.006, aa);
      if (fract(seed * 7.9) > 0.45) groove = max(groove, stroke(r.y, -cut, 0.006, aa) * step(cut, r.x));
    } else if (kind < 2.5) {
      // High ground: metal frame let into the concrete, bolted at the corners.
      inlay = 1.0 - smoothstep(0.092, 0.092 + aa, edge);
      inlay = max(inlay, 1.0 - smoothstep(0.022, 0.022 + aa, length(aq - 0.325)));
      groove = max(stroke(edge, 0.1, 0.006, aa), stroke(length(aq - 0.325), 0.03, 0.004, aa) * 0.8);
      float s = (edge - 0.1) / 0.016;
      tilt = outward * s * exp(-s * s) * 0.7;
    } else if (kind < 3.5) {
      // Lane: hazard stripes along every edge the enemies cannot cross.
      float e = 9.0;
      e = min(e, mix(9.0, q.y + 0.485, hasBit(edges, 1.0)));
      e = min(e, mix(9.0, 0.485 - q.x, hasBit(edges, 2.0)));
      e = min(e, mix(9.0, 0.485 - q.y, hasBit(edges, 4.0)));
      e = min(e, mix(9.0, q.x + 0.485, hasBit(edges, 8.0)));
      inlay = 1.0 - smoothstep(0.135, 0.135 + aa, e);
      layerB = 3.0;
      uvB = vWorld.xz;
      groove = stroke(e, 0.146, 0.007, aa);
      // Chevrons, lit by a pulse that runs from the gates to the goal.
      float along = dot(q, vGlow.xy);
      float across = abs(dot(q, vec2(-vGlow.y, vGlow.x)));
      float v = along + across * 0.85;
      mark = max(stroke(v, 0.13, 0.024, aa), stroke(v, 0.01, 0.024, aa)) * (1.0 - smoothstep(0.145, 0.145 + aa, across));
      markTone = vec3(0.55, 0.27, 0.06);
      float run = 1.0 - fract((vGlow.z - along) / 7.0 + uTime * 0.36);
      emit = vec3(1.0, 0.44, 0.10) * mark * (0.10 + 1.9 * pow(run, 5.0));
    } else if (kind < 4.5) {
      // Enemy gate: nested red diamonds.
      float d = aq.x + aq.y;
      inlay = 1.0 - smoothstep(0.075, 0.075 + aa, edge);
      groove = stroke(edge, 0.083, 0.006, aa);
      mark = max(stroke(d, 0.36, 0.016, aa), max(stroke(d, 0.25, 0.012, aa), 1.0 - smoothstep(0.11, 0.11 + aa, d)));
      markTone = vec3(0.30, 0.02, 0.015);
      emit = vec3(1.0, 0.085, 0.05) * mark * (1.1 + 0.7 * sin(uTime * 2.4 + d * 14.0));
    } else {
      // Goal: blue rings.
      float d = length(q);
      inlay = 1.0 - smoothstep(0.045, 0.045 + aa, 0.485 - d);
      groove = stroke(d, 0.432, 0.006, aa);
      mark = stroke(d, 0.395, 0.013, aa);
      markTone = vec3(0.02, 0.10, 0.28);
      emit = vec3(0.10, 0.48, 1.0) * mark * (1.9 + 0.5 * sin(uTime * 1.7));
    }
  } else if (kind > 1.5 && kind < 2.5 && abs(vFace.y) < 0.1) {
    // A metal belt just under the rim of high ground.
    float drop = vSize.y - vLocal.y;
    inlay = stroke(drop, 0.098, 0.022, aa);
    groove = max(stroke(drop, 0.07, 0.004, aa), stroke(drop, 0.126, 0.004, aa));
  }

  vec2 uvA = uv * 0.5;
  const float E = 1.5 / 512.0;
  vec4 colour = texture(uColour, vec3(uvA, layer));
  vec4 detail = texture(uDetail, vec3(uvA, layer));
  vec2 slope = vec2(texture(uDetail, vec3(uvA + vec2(E, 0.0), layer)).g, texture(uDetail, vec3(uvA + vec2(0.0, E), layer)).g) - detail.g;
  vec4 colourB = texture(uColour, vec3(uvB, layerB));
  vec4 detailB = texture(uDetail, vec3(uvB, layerB));
  vec2 slopeB = vec2(texture(uDetail, vec3(uvB + vec2(E, 0.0), layerB)).g, texture(uDetail, vec3(uvB + vec2(0.0, E), layerB)).g) - detailB.g;
  colour = mix(colour, colourB, inlay);
  detail = mix(detail, detailB, inlay);
  slope = mix(slope, slopeB, inlay);

  vec3 base = colour.rgb * (0.86 + 0.28 * fract(seed * 5.3));
  float metal = colour.a;
  float rough = detail.r;
  float cavity = detail.b;
  base = mix(base, markTone, mark * 0.7);
  metal *= 1.0 - mark * 0.7;
  base *= 1.0 - 0.8 * groove;
  cavity *= 1.0 - 0.6 * groove;

  if (isTile && vFace.y > 0.5 && !onTop) { base *= 1.4; rough *= 0.85; } // worn, bright bevels

  if (isTile && vFace.y < 0.1) {
    // Cut-away slab edge: packed core showing under the finished surface.
    float core = 1.0 - smoothstep(-0.37, -0.35, vWorld.y);
    float strata = 0.5 + 0.5 * sin(vWorld.y * 44.0 + detail.g * 8.0 + seed * 9.0);
    base = mix(base, base * mix(vec3(0.62, 0.48, 0.38), vec3(1.05, 0.92, 0.80), strata), core);
    rough = mix(rough, 0.88, core);
    float seam = stroke(vWorld.y, -0.36, 0.011, aa);
    base *= 1.0 - 0.75 * seam;
  }
  if (kind < 0.5) {
    float power = max(vGlow.r, max(vGlow.g, vGlow.b));
    emit = vGlow.rgb * (0.75 + 0.35 * max(dot(N0, V), 0.0));
    base *= 1.0 - 0.85 * min(power, 1.0);
  }

  vec3 N = normalize(N0 - turn(T * slope.x + B * slope.y) * 1.5 + turn(vec3(tilt.x, 0.0, tilt.y)));
  rough = clamp(rough, 0.1, 1.0);
  float ao = cavity;
  if (kind > 6.5) {
    float d = length(max(abs(vWorld.xz - vec2(6.0, 4.0)) - vec2(6.25, 4.25), 0.0));
    ao *= 1.0 - 0.75 * exp(-d * 1.7);
    base *= 0.55;
  } else {
    ao *= contact(vWorld, N0);
  }

  vec3 diffuse = base * (1.0 - metal);
  vec3 f0 = mix(vec3(0.04), base, metal);

  // Warm key, cool fill on the shaded side, amber glancing in from behind.
  vec3 light = lit(uKey, N, V, diffuse, f0, rough) * vec3(1.0, 0.77, 0.50) * 3.5 * keyShadow();
  float open = mix(0.35, 1.0, ao);
  light += lit(vec3(0.905, 0.302, -0.302), N, V, diffuse, f0, rough) * vec3(0.16, 0.44, 0.58) * 1.05 * open;
  light += lit(vec3(-0.690, 0.483, -0.539), N, V, diffuse, f0, rough) * vec3(1.0, 0.52, 0.22) * 0.55 * open;
  light += diffuse * mix(vec3(0.050, 0.050, 0.075), vec3(0.20, 0.29, 0.46), N.y * 0.5 + 0.5) * ao;

  for (int i = 0; i < LAMPS; i++) {
    vec3 to = uLampPos[i] - vWorld;
    float d2 = dot(to, to);
    float reach = clamp(1.0 - d2 * d2 / 60.0, 0.0, 1.0);
    light += lit(to / sqrt(d2 + 0.0001), N, V, diffuse, f0, rough) * uLampCol[i] * reach * reach / (d2 + 0.16) * open;
  }

  float nv = max(dot(N, V), 0.02);
  vec4 r4 = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a4 = min(r4.x * r4.x, exp2(-9.28 * nv)) * r4.x + r4.y;
  vec2 ab = vec2(-1.04, 1.04) * a4 + r4.zw;
  light += surroundings(reflect(-V, N), rough) * (f0 * ab.x + ab.y) * ao * 1.5;
  light += emit;

  // Exponential fog: thickens with depth, and in the mist under the board.
  float deep = max(dot(vWorld - uEye, uForward) - (uFocus - 3.0), 0.0) * 0.042;
  float low = max(-0.55 - vWorld.y, 0.0) * 0.55;
  float fog = 1.0 - exp(-deep * deep - low);
  if (kind > 6.5) fog = max(fog, smoothstep(7.5, 16.0, length(vWorld.xz - vec2(6.0, 4.0))));
  outColour = vec4(finish(mix(light, backdrop(), fog)), 1.0);
}`;

  const BACK_VS = HEAD + `
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
  const BACK_FS = HEAD + 'out vec4 outColour;\n' + FINISH + 'void main() { outColour = vec4(finish(backdrop()), 1.0); }';

  // Light in the air. Shapes: 0 soft dot, 1 spreading ring on the ground, 2 beam,
  // 3 gate field, 4 pool of light on the ground.
  const GLOW_VS = HEAD + `
layout(location = 0) in vec2 aQuad;
layout(location = 1) in vec4 gPos;
layout(location = 2) in vec4 gSize;
layout(location = 3) in vec4 gCol;
uniform mat4 uViewProj;
uniform vec3 uRight;
uniform vec3 uUp;
out vec2 vQ;
flat out vec2 vType;
flat out vec3 vCol;
void main() {
  vec2 s = aQuad * gSize.xy;
  vec3 o;
  if (gPos.w < 0.5) o = uRight * s.x + uUp * s.y;
  else if (gPos.w < 1.5 || gPos.w > 3.5) o = vec3(s.x, 0.0, s.y);
  else if (gPos.w < 2.5) o = uRight * s.x + vec3(0.0, s.y + gSize.y, 0.0);
  else o = vec3(0.0, s.y, s.x);
  vQ = aQuad;
  vType = vec2(gPos.w, gSize.z);
  vCol = gCol.rgb * gCol.a;
  gl_Position = uViewProj * vec4(gPos.xyz + o, 1.0);
}`;
  const GLOW_FS = HEAD + `
in vec2 vQ;
flat in vec2 vType;
flat in vec3 vCol;
uniform float uTime;
out vec4 outColour;
void main() {
  float r = length(vQ), a;
  float soft = max(1.0 - r, 0.0);
  if (vType.x < 0.5) a = soft * soft * soft;
  else if (vType.x < 1.5) {
    float t = clamp(vType.y, 0.0, 1.0);
    float at = mix(0.12, 0.9, 1.0 - (1.0 - t) * (1.0 - t));
    a = (1.0 - smoothstep(0.0, 0.10, abs(r - at))) * (1.0 - t) * step(0.0, vType.y);
  } else if (vType.x < 2.5) {
    float side = 1.0 - abs(vQ.x), rise = 0.5 - 0.5 * vQ.y;
    a = side * side * rise * rise * (0.85 + 0.15 * sin(uTime * 2.0 - vQ.y * 6.0));
  } else if (vType.x < 3.5) {
    vec2 e = 1.0 - abs(vQ);
    float rim = exp(-min(e.x, e.y) * 7.0);
    float scan = 0.5 + 0.5 * sin(vQ.y * 34.0 + uTime * 5.0);
    a = rim * 0.9 + 0.16 + 0.12 * scan;
  } else a = soft * soft;
  outColour = vec4(vCol * a, 0.0);
}`;

  TD.SHADERS = {
    shadow: [SHADOW_VS, SHADOW_FS],
    scene: (lamps) => [SCENE_VS, SCENE_FS.split('LAMPS').join(String(lamps))],
    back: [BACK_VS, BACK_FS],
    glow: [GLOW_VS, GLOW_FS],
  };
})(window);
