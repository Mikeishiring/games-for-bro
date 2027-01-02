// The programs that run on the graphics chip.
(function (root) {
  const TD = root.TD = root.TD || {};
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
  // Paint for props, as numbered in PAINT below.
  TD.TINT = { brass: 1, verdigris: 2, rose: 3, cream: 4, teal: 5, violet: 6, copper: 7, ink: 8, ivory: 9,
    brick: 10, oxblood: 11, lapis: 12, stone: 13, slate: 14, leaf: 15, ochre: 16, timber: 17,
    own: 18, light: 27, // the enamel of the nine units in the order of TD.TYPE, as in art.js, and the light tone of each
    team: 36, teamLight: 52 }; // the same two in every player's colour, for a room: all of a player's units wear theirs
  // The players' colours as enamel: deeper than on the page, and the light tone paler.
  const enamel = (paint) => TD.COLOURS.map(({ light }) => 'vec3(' + paint(light).map((v) => v.toFixed(3)).join(', ') + ')').join(', ');
  const TEAM_PAINT = enamel((c) => { const most = Math.max(...c); return c.map((v) => 0.6 * most * Math.pow(v / most, 1.35)); })
    + ', ' + enamel((c) => c.map((v) => 0.62 * v + 0.15));

  // Shared by everything drawn to the screen: the slate backdrop the fog blends into,
  // and the film-style tone curve (ACES) with vignette and sRGB output.
  // Everywhere, the alpha written is not see-through-ness: it is how strongly that spot
  // shines by its own light, divided by 4. Bloom (post.js) reads it, so only lights glow.
  const FINISH = `
uniform vec2 uRes;
uniform float uExposure;
float backRadius() {
  vec2 c = gl_FragCoord.xy / uRes - vec2(0.5, 0.54);
  c.x *= clamp(uRes.x / uRes.y, 0.7, 1.6);
  return length(c);
}
vec3 backdrop() {
  // A charcoal-plum void, with the very last of the sunset along the top.
  vec3 dusk = mix(vec3(0.022, 0.017, 0.032), vec3(0.003, 0.003, 0.007), smoothstep(0.05, 0.85, backRadius()));
  float up = smoothstep(0.6, 1.05, gl_FragCoord.y / uRes.y);
  return dusk + vec3(0.060, 0.016, 0.018) * up * up;
}
// How a light source itself is painted: never so bright that its colour burns out to white.
// Its full strength goes into the alpha instead, and comes back as coloured glow round it.
vec3 glowing(vec3 e, float cap) {
  float m = max(e.r, max(e.g, e.b));
  return m < 0.0001 ? e : e * (cap * (1.0 - exp(-m / cap)) / m);
}
vec3 finish(vec3 c) {
  c *= mix(1.0, 0.6, smoothstep(0.45, 1.05, backRadius()));
  c *= uExposure / 0.6;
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

  const SCENE_FS = `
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
uniform sampler2DShadow uShadow; // the town's own shadows, drawn once and kept
uniform sampler2DShadow uCast;   // shadows of whatever moves, half as fine
uniform sampler2D uHeights;
uniform sampler2DArray uRelief;  // how high every surface stands, 1 at its top
uniform float uSteps;            // most steps a look may take down into it, 20 or fewer; 0 leaves all flat
uniform float uDepth;            // Surface depth in the Look panel
uniform float uRich;             // 0 on a device that cannot keep up: fewer looks at each texture
uniform vec3 uEye;
uniform vec3 uForward;
uniform float uFocus;
uniform float uTime;
uniform vec3 uKey;
uniform vec2 uBoard;  // columns and rows
uniform vec3 uLampPos[LAMPS];
uniform vec3 uLampCol[LAMPS];
uniform int uLampCount;
uniform float uTexel;
uniform float uFog;
uniform float uWet;
uniform float uMute; // how far the town is drained to cool slate; 0 for units and markers
uniform float uBusy; // 1 while a wave is on
uniform float uNear; // 0 with the whole board in view, 1 close up: the blocks inside keep their detail for then
out vec4 outColour;
// Colours by district: 0 none, 1 kilns, 2 orchard, 3 market, 4 stargazers.
const vec3 TRIM[5] = vec3[5](vec3(1.0), vec3(1.65, 0.78, 0.46), vec3(0.62, 1.30, 1.02), vec3(1.65, 1.18, 1.08), vec3(1.85, 1.22, 0.48));
const vec3 ROAD[5] = vec3[5](vec3(1.0), vec3(1.45, 0.95, 0.80), vec3(0.75, 1.22, 1.08), vec3(1.40, 1.05, 1.20), vec3(0.95, 0.98, 1.65));
const vec3 EARTH_A[5] = vec3[5](vec3(0.10), vec3(0.170, 0.055, 0.030), vec3(0.040, 0.105, 0.085), vec3(0.240, 0.125, 0.125), vec3(0.050, 0.055, 0.160));
const vec3 EARTH_B[5] = vec3[5](vec3(0.05), vec3(0.050, 0.028, 0.034), vec3(0.135, 0.110, 0.055), vec3(0.095, 0.058, 0.105), vec3(0.150, 0.105, 0.210));
// Paint for props, in the order of TD.TINT. From brick on, mostly for the houses round the edge.
const vec3 PAINT[68] = vec3[68](vec3(1.0), vec3(0.58, 0.35, 0.10), vec3(0.12, 0.34, 0.27), vec3(0.55, 0.14, 0.20),
  vec3(0.50, 0.40, 0.30), vec3(0.05, 0.26, 0.28), vec3(0.24, 0.13, 0.44), vec3(0.50, 0.20, 0.10),
  vec3(0.020, 0.018, 0.030), vec3(0.44, 0.41, 0.36),
  vec3(0.36, 0.105, 0.055), vec3(0.21, 0.050, 0.045), vec3(0.060, 0.095, 0.30), vec3(0.50, 0.47, 0.44),
  vec3(0.075, 0.090, 0.125), vec3(0.085, 0.19, 0.055), vec3(0.52, 0.29, 0.07), vec3(0.20, 0.095, 0.045),
  vec3(0.60, 0.215, 0.008), vec3(0.020, 0.095, 0.46), vec3(0.006, 0.30, 0.115), vec3(0.56, 0.050, 0.010), vec3(0.135, 0.045, 0.52), vec3(0.004, 0.27, 0.46),
  vec3(0.66, 0.44, 0.012), vec3(0.34, 0.31, 0.24), vec3(0.58, 0.13, 0.36),
  vec3(0.72, 0.50, 0.19), vec3(0.28, 0.42, 0.66), vec3(0.27, 0.60, 0.42), vec3(0.70, 0.36, 0.21), vec3(0.45, 0.36, 0.70), vec3(0.27, 0.58, 0.68),
  vec3(0.72, 0.66, 0.36), vec3(0.70, 0.69, 0.66), vec3(0.72, 0.46, 0.63), ` + TEAM_PAINT + `);
const vec3 PAVING = vec3(0.175, 0.105, 0.058), KERB = vec3(1.0, 0.80, 0.52); // the road and its edge
const vec3 SLAB[5] = vec3[5](vec3(0.4), vec3(1.12, 0.94, 1.02), vec3(0.72, 1.08, 1.06), vec3(0.96, 0.97, 1.16), vec3(0.70, 0.94, 1.42)); // the floors of each district: all cooler than the road
const float HIGH = 0.088, LOW = 0.036; // how light they are, by height
const float PLATE = 0.20; // how light the steel of the lanes is by itself
const vec3 WALLPAPER[4] = vec3[4](vec3(0.62, 0.34, 0.20), vec3(0.34, 0.44, 0.36), vec3(0.60, 0.47, 0.26), vec3(0.40, 0.30, 0.48));
// How far each surface goes down, as a share of a tile, in the order of TD.LAYER (textures.js).
const float DEEP[13] = float[13](0.014, 0.034, 0.022, 0.0, 0.0, 0.036, 0.055, 0.036, 0.050, 0.022, 0.045, 0.010, 0.014);
` + FINISH + `
vec3 turn(vec3 v) { return vec3(vTurn.x * v.x + vTurn.y * v.z, v.y, -vTurn.y * v.x + vTurn.x * v.z); }
float stroke(float x, float c, float w, float aa) { return 1.0 - smoothstep(w, w + aa, abs(x - c)); }
float hasBit(float m, float b) { return step(0.5, fract(floor(m / b) * 0.5)); }

float tileTop(ivec2 cell) {
  return texelFetch(uHeights, clamp(cell + 1, ivec2(0), ivec2(uBoard + 1.5)), 0).r;
}

// Darkness where a tile meets a taller neighbour, and down in the gaps: a wide soft part, and a
// thin dark line right in the crease.
float contact(vec3 p, vec3 n) {
  ivec2 cell = ivec2(floor(p.xz + n.xz * 0.06));
  vec2 f = clamp(p.xz - vec2(cell), 0.0, 1.0);
  vec4 side = vec4(tileTop(cell + ivec2(-1, 0)), tileTop(cell + ivec2(1, 0)), tileTop(cell + ivec2(0, -1)), tileTop(cell + ivec2(0, 1)));
  vec4 diag = vec4(tileTop(cell + ivec2(-1, -1)), tileTop(cell + ivec2(1, -1)), tileTop(cell + ivec2(-1, 1)), tileTop(cell + ivec2(1, 1)));
  vec4 sideRise = clamp((side - p.y) / 0.42, 0.0, 1.0);
  vec4 diagRise = clamp((diag - p.y) / 0.42, 0.0, 1.0);
  vec4 sideDist = vec4(f.x, 1.0 - f.x, f.y, 1.0 - f.y);
  vec4 diagDist = vec4(length(f), length(f - vec2(1.0, 0.0)), length(f - vec2(0.0, 1.0)), length(f - vec2(1.0)));
  vec4 a = 1.0 - sideRise * (exp(-sideDist * 4.6) * 0.52 + exp(-sideDist * 26.0) * 0.34);
  vec4 b = 1.0 - diagRise * (exp(-diagDist * 5.5) * 0.35 + exp(-diagDist * 26.0) * 0.2);
  float flatTop = a.x * a.y * a.z * a.w * b.x * b.y * b.z * b.w;
  float gap = max(p.y - tileTop(cell), 0.0);
  float wall = p.y - tileTop(cell) < -0.03 ? 0.14 : 1.0 - 0.52 * exp(-gap * 5.5) - 0.32 * exp(-gap * 28.0);
  return mix(wall, flatTop, smoothstep(0.2, 0.7, n.y));
}

// Every look at a shadow map already blends four of its dots, so four looks make a soft edge.
float keyShadow() {
  if (any(lessThan(vShadow, vec3(0.0))) || any(greaterThan(vShadow, vec3(1.0)))) return 1.0;
  vec3 still = vec3(vShadow.xy, vShadow.z - 0.0007), moving = vec3(vShadow.xy, vShadow.z - 0.0016);
  if (uRich < 0.5) return min(textureLod(uShadow, still, 0.0), textureLod(uCast, moving, 0.0));
  float s = uTexel * 0.85, m = uTexel;
  float town = textureLod(uShadow, still + vec3(s, s, 0.0), 0.0) + textureLod(uShadow, still + vec3(-s, s, 0.0), 0.0)
    + textureLod(uShadow, still + vec3(s, -s, 0.0), 0.0) + textureLod(uShadow, still + vec3(-s, -s, 0.0), 0.0);
  float units = textureLod(uCast, moving + vec3(m, m, 0.0), 0.0) + textureLod(uCast, moving - vec3(m, m, 0.0), 0.0);
  return min(town * 0.25, units * 0.5);
}

// What a shiny surface sees: twilight sky, a low sunset behind the board, a broad cool light.
vec3 surroundings(vec3 d, float rough) {
  vec3 c = mix(vec3(0.085, 0.13, 0.19), vec3(0.025, 0.042, 0.085), smoothstep(0.0, 0.9, d.y));
  c += vec3(0.68, 0.29, 0.18) * pow(max(dot(d, vec3(-0.80, 0.26, -0.54)), 0.0), mix(22.0, 3.0, rough)) * mix(1.0, 0.3, rough);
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

// The same for every light but the sun, much cheaper: a soft half and a highlight about as wide.
// tight and peak are how small and how bright that highlight is; they follow from the roughness.
vec3 quick(vec3 L, vec3 N, vec3 V, vec3 diffuse, vec3 f0, float tight, float peak) {
  float nh = max(dot(N, normalize(L + V)), 0.0);
  return max(dot(N, L), 0.0) * (diffuse + f0 * peak * exp2(tight * (nh - 1.0)));
}

// A window of a house on the edge of the town, with the room behind it. w: where on the glass, h: half its
// size, ray: the look into the room as (right, up, inwards) with 1 inwards, d: how far outside the glass.
// Returns what shines, and how much of the spot is glass.
vec4 window(vec2 w, vec2 h, float d, vec3 ray, vec3 lamp, vec2 panes, float seed, bool star, float px) {
  float open = 1.0 - smoothstep(-0.006 - px * 0.5, -0.006 + px * 0.5, d);
  // The bars between the panes. Thinner than a dot they fade into the glass.
  vec2 cell = 2.0 * h / panes, in_ = (fract((w + h) / cell) - 0.5) * cell, off = cell * 0.5 - abs(in_);
  off += vec2(step(panes.x, 1.5), step(panes.y, 1.5)) * 9.0;
  float bar = 1.0 - smoothstep(0.0026, 0.0026 + px, min(off.x, off.y));
  open *= 1.0 - bar * clamp(0.011 / px, 0.25, 1.0);
  float on = max(lamp.r, max(lamp.g, lamp.b));
  if (star) {
    // The gate under the star: a tunnel of light with steps going up to it.
    float t = min(0.9, min((h.x - w.x * sign(ray.x)) / max(abs(ray.x), 0.001), (w.y + h.y) / max(-ray.y, 0.001)));
    vec3 at = vec3(w, 0.0) + ray * t;
    float rib = 0.6 + 0.4 * step(0.18, fract(at.z * 9.0)), beat = 0.85 + 0.15 * sin(at.z * 9.0 - uTime * 1.6);
    return vec4((lamp * (0.10 + 0.85 * at.z) + vec3(0.10, 0.16, 0.20) * at.z * at.z) * rib * beat, open);
  }
  if (uRich < 0.5) { // no room to look into: a lamp behind the glass, and curtains
    vec2 to = vec2(w.x, w.y - h.y * 0.35);
    float drawn = step(h.x * (0.45 + 0.5 * fract(seed * 53.1)), abs(w.x));
    return vec4(lamp * (0.20 + 1.35 / (1.0 + 110.0 * dot(to, to))) * (1.0 - 0.45 * drawn) + vec3(0.016, 0.022, 0.036), open);
  }
  // Which wall of the room the look ends on. The room is a little wider than its window.
  float wide = h.x + 0.05, low = -h.y - 0.05, high = h.y + 0.02, deep = 0.22;
  float tx = (wide - w.x * sign(ray.x)) / max(abs(ray.x), 0.001), ty = (ray.y > 0.0 ? high - w.y : w.y - low) / max(abs(ray.y), 0.001);
  float t = min(min(tx, ty), deep);
  vec3 at = vec3(w, 0.0) + ray * t, tone = WALLPAPER[int(seed * 3.999)];
  float lot = fract(seed * 17.31), fine = 1.0 - smoothstep(0.004, 0.011, px);
  if (t == ty) { // floorboards, with a rug on them
    tone = vec3(0.36, 0.20, 0.10) * (0.8 + 0.2 * step(0.12, fract(at.x * 22.0)));
    vec2 rug = (at.xz - vec2(0.0, deep * 0.5)) / vec2(wide * 0.62, deep * 0.34);
    float r = length(rug);
    tone = mix(tone, mix(WALLPAPER[int(lot * 3.999)] * vec3(1.1, 0.5, 0.5), vec3(0.7, 0.55, 0.35), step(0.72, r) * step(r, 0.86)), 1.0 - step(1.0, r));
  } else {
    float along = t == tx ? at.z : at.x, up = (at.y - low) / (high - low);
    tone *= up < 0.34 ? 0.55 : 0.92 + 0.08 * step(0.5, fract(along * 26.0)); // panelling below, paper above
    if (lot > 0.45 && up > 0.30 && up < 0.86) { // shelves full of things
      vec2 s = vec2(along * 46.0, (up - 0.30) * 7.2);
      float book = fract(sin(floor(s.x) * 12.9898 + floor(s.y) * 78.233 + seed * 40.0) * 43758.5);
      tone = mix(tone * 0.6, 0.25 + 0.5 * vec3(book, fract(book * 7.0), fract(book * 13.0)), 0.75 * fine * step(fract(s.y), 0.45 + 0.4 * book));
      tone *= 1.0 - 0.5 * fine * step(0.88, fract(s.y));
    }
  }
  // The lamp hangs in the middle of the room.
  vec3 to = at - vec3(0.0, high - 0.05, deep * 0.5);
  vec3 c = tone * lamp * (0.30 + 2.6 / (1.0 + 60.0 * dot(to, to)));
  // Somebody at home, pacing about, in every third room with a light on.
  float stand = deep * 0.45;
  if (lot < 0.36 && t > stand) {
    vec2 man = (vec3(w, 0.0) + ray * stand).xy - vec2(sin(uTime * (0.12 + 0.2 * lot) + seed * 47.0) * wide * 0.7, low);
    float body = min(length(man - vec2(0.0, 0.168)) - 0.021, max(abs(man.x) - 0.030 + 0.07 * max(man.y - 0.10, 0.0), man.y - 0.145));
    c = mix(c, WALLPAPER[int(fract(seed * 5.3) * 3.999)] * lamp * 0.16, 1.0 - smoothstep(0.0, px, body));
  }
  // Curtains, drawn back more or less, and a blind in some.
  float pull = fract(seed * 29.7), cloth = pull > 0.35 ? smoothstep(-px, px, abs(w.x) - h.x * (0.45 + 0.5 * fract(seed * 53.1))) : pull < 0.1 ? smoothstep(-px, px, w.y - h.y * 0.1) : 0.0;
  c = mix(c, (WALLPAPER[int(fract(seed * 11.9) * 3.999)] * 0.8 + 0.1) * lamp * (0.62 + 0.18 * sin(w.x * 330.0) * fine), cloth);
  // With the light out there is only the evening in the glass.
  vec3 sky = mix(vec3(0.030, 0.042, 0.070), vec3(0.010, 0.012, 0.022), smoothstep(-h.y, h.y, w.y - w.x * 0.6));
  sky += vec3(0.05, 0.06, 0.08) * smoothstep(0.012, 0.0, abs(w.x + w.y * 0.5 - h.x * 0.3) - 0.012);
  return vec4(c * 1.25 + sky * (on > 0.02 ? 0.3 : 1.0), open);
}

// How far below its top a surface lies here: 0 on the highest stone, 1 at the bottom of a joint.
float sunk(vec2 spot, float layer, float far) { return 1.0 - textureLod(uRelief, vec3(spot, layer), far).r; }

void main() {
  // TOWN is fixed for each program, so everything that hangs on it is gone before it reaches the chip.
  bool table = TOWN && vMat.y > 6.5 && vMat.y < 7.5, masonry = TOWN && vMat.y > 7.5 && vMat.y < 8.5, pane = TOWN && vMat.y > 8.5;
  float layer = vMat.x, kind = TOWN ? 0.0 : vMat.y, seed = vMat.z, edges = vMat.w;
  // A window of a house on the edge: how far outside its glass this spot is. With paint it has a surround of
  // its own, round its arch too. The shapes end there (see paneShape): never use discard in here, it would stop
  // the chip from skipping what is hidden, on every surface.
  float ajar = 9.0, trim = vGlow.w > 0.5 ? 0.017 : 0.0;
  if (pane) {
    vec2 w = vLocal.xy, h = vSize.xy - trim;
    ajar = max(abs(w.x) - h.x, abs(w.y) - h.y);
    if (layer > 1.5 && layer < 2.5) ajar = length(w) - h.x;
    else if (layer > 0.5 && w.y > h.y - h.x) ajar = length(vec2(w.x, w.y - h.y + h.x)) - h.x;

  }
  if (table) {
    // Round the town: a pool of cool mist, wide enough to show behind the far roofs too, so the whole
    // outline stands out against it. Dark only right at the foot of the quay.
    float d = length(max(abs(vWorld.xz - uBoard * 0.5) - uBoard * 0.5 - 0.5, 0.0));
    vec3 c = backdrop() + vec3(0.026, 0.037, 0.068) * exp(-d * d * 0.055) + vec3(0.050, 0.026, 0.012) * exp(-d * 1.5);
    c *= (1.0 - 0.75 * exp(-d * 7.0)) * mix(1.0 - 0.4 * exp(-d * 1.1), 1.0, keyShadow());
    outColour = vec4(finish(c), 0.0);
    return;
  }
  bool isTile = !TOWN && kind > 0.5 && kind < 5.5;
  bool prop = !isTile; // 6 is a unit: a prop with a lit outline
  bool rim = TOWN;                      // it keeps its colours
  bool unit = !TOWN && kind > 5.5 && kind < 6.5;
  bool inside = !TOWN && prop && !unit && edges > 0.5;    // hangs on a house inside: it steps back until you come close
  bool onTop = vFace.y > 0.9;
  // The spare glow number is the district on a tile and the paint on a prop.
  int zone = isTile ? int(vGlow.w + 0.5) : 0;
  int paint = prop ? int(vGlow.w + 0.5) : 0;
  float pick = fract(seed * 7.9);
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

  // How fast this runs over the screen: worked out here, because further down not every dot gets there.
  vec2 uvX = dFdx(uv), uvY = dFdy(uv);
  vec2 q = vLocal.xz, aq = abs(q);
  float aa = max(length(fwidth(q)), 0.002), ay = max(fwidth(vWorld.y), 0.002);
  float edge = 0.485 - max(aq.x, aq.y);
  vec2 outward = aq.x > aq.y ? vec2(sign(q.x), 0.0) : vec2(0.0, sign(q.y));
  float inlay = 0.0, layerB = 4.0, groove = 0.0, mark = 0.0;
  vec2 uvB = uv * 0.5;
  vec2 tilt = vec2(0.0);
  vec3 markTone = vec3(0.0), emit = vec3(0.0);
  float kerb = 0.0;
  float glass = 0.0, bars = 0.0, clad = 0.0; // on the house fronts: panes, their frames, and what the wall is clad with
  vec3 barTone = vec3(0.022, 0.018, 0.024), cladTone = vec3(0.0);

  // Where on its painted surface this spot lies.
  bool top = isTile && onTop, lane = top && kind > 2.5 && kind < 3.5, wall = isTile && abs(vFace.y) < 0.1;
  bool swapped = top && fract(seed * 17.3) > 0.5; // turn some tiles, so no two match
  float scale = 0.5;
  vec2 uvA = uv * scale, uvAX = uvX * scale, uvAY = uvY * scale;
  if (swapped) { uvA = uvA.yx; uvAX = uvAX.yx; uvAY = uvAY.yx; }

  // Parallax occlusion: follow the look on down into the surface until it meets a stone, so near bricks
  // hide the joints behind them. Then look from there towards the sun: what stands in the way throws a
  // small shadow. The frames, belts and edges lie flush, so the relief runs out just before them.
  float proud = 0.0, carved = 1.0; // how high the spot we ended up on stands, and how much sun gets to it
  vec2 laid = q;                   // and where on the tile that is
  if (uSteps > 0.5 && kind < 3.5 && (lane || wall)) {
    float pixel = max(max(length(uvX), length(uvY)), 0.0005);
    float far = max(log2(pixel * scale * 512.0) - 0.5, 0.0), drop = vSize.y - vLocal.y;
    float room = top ? smoothstep(0.03, 0.10, edge)
      : smoothstep(0.13, 0.17, drop) * smoothstep(-0.36, -0.32, vWorld.y) * smoothstep(0.03, 0.08, 0.485 - abs(af.x > af.z ? q.y : q.x));
    float deep = DEEP[int(layer + 0.5)] * uDepth * room * (1.0 - smoothstep(3.0, 4.5, far)); // nothing to see from afar
    if (deep > 0.0005) {
      // Only as many steps as there are dots to cross: with the whole board in view that is a handful.
      vec2 lean = -vec2(dot(V, T), dot(V, B)) / max(dot(V, N0), 0.3) * deep;
      vec2 path = (swapped ? lean.yx : lean) * scale;
      float gap = 1.0 / clamp(ceil(length(lean) / pixel * 1.3), 4.0, uSteps);
      float at = 0.0, ground = sunk(uvA, layer, far), before = ground;
      for (int i = 0; i < 20; i++) {
        if (at >= ground) break;
        before = ground;
        at += gap;
        ground = sunk(uvA + path * at, layer, far);
      }
      // It went in somewhere between the last two steps.
      float over = at - ground, under = before - at + gap;
      float hit = clamp(at - gap * over / max(over + under, 0.0001), 0.0, 1.0);
      uvA += path * hit;
      if (top) laid += lean * hit;
      proud = (1.0 - hit) * room;
      float high = dot(uKey, N0);
      if (high > 0.05 && hit > 0.02) {
        vec2 up = vec2(dot(uKey, T), dot(uKey, B)) / max(high, 0.25) * deep * hit * scale;
        if (swapped) up = up.yx;
        float block = 0.0;
        for (int i = 1; i < 5; i++) {
          float k = float(i) * 0.2;
          block = max(block, hit * (1.0 - k) - sunk(uvA + up * k, layer, far));
        }
        carved = 1.0 - 0.8 * smoothstep(0.03, 0.32, block);
      }
    }
  }

  if (isTile && onTop) {
    if (kind < 2.5) {
      // Roofs and low ground are plain slabs: whatever stands on them has to be the first thing you see.
      // High ground has one thin line let into it, low ground has none and is darker.
      if (kind > 1.5) groove = 0.45 * stroke(edge, 0.07, max(0.006, aa * 0.5), aa);
    } else if (kind < 3.5) {
      // Lane: one road from the doors to the star, with a kerb along every edge the enemies cannot cross.
      // The kerb never gets thinner on the screen than a line you can follow.
      float e = 9.0, wide = max(0.05, aa * 1.5);
      e = min(e, mix(9.0, q.y + 0.5, hasBit(edges, 1.0)));
      e = min(e, mix(9.0, 0.5 - q.x, hasBit(edges, 2.0)));
      e = min(e, mix(9.0, 0.5 - q.y, hasBit(edges, 4.0)));
      e = min(e, mix(9.0, q.x + 0.5, hasBit(edges, 8.0)));
      kerb = 1.0 - smoothstep(wide, wide + aa, e);
      groove = stroke(e, wide + 0.012, 0.008, aa);
      // Chevrons, lit by a pulse that runs from the gates to the goal.
      // They are painted on the plate, so they go up and down over its studs.
      float along = dot(laid, vGlow.xy);
      float across = abs(dot(laid, vec2(-vGlow.y, vGlow.x)));
      float v = along + across * 0.85;
      mark = max(stroke(v, 0.17, 0.034, aa), stroke(v, 0.0, 0.034, aa)) * (1.0 - smoothstep(0.18, 0.18 + aa, across));
      markTone = vec3(0.62, 0.30, 0.07);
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
    // Under the belt it is the front of a house, from the street up. The roofs stay calm: units stand there.
    float street = max(tileTop(ivec2(floor(vWorld.xz + vFace.xz * 0.3))), -0.34);
    float u = af.x > af.z ? q.y : q.x, y = vWorld.y - street, tall = vWorld.y + drop - 0.135 - street;
    if (tall > 0.14 && y > 0.0 && y < tall && zone > 0) {
      float floors = tall > 0.5 ? 2.0 : 1.0, storey = tall / floors, level = min(floor(y / storey), floors - 1.0);
      float many = zone == 3 ? 1.0 : zone == 4 ? 4.0 : 2.0, place = (u + 0.485) / 0.97 * many, slot = clamp(floor(place), 0.0, many - 1.0);
      float lot = fract(sin(slot * 12.9898 + level * 78.233 + seed * 437.1 + af.x * 5.7) * 4375.5453);
      // Half as wide as the window, how high it starts, and how tall it is.
      float wide = zone == 1 ? 0.085 : zone == 2 ? 0.175 : zone == 3 ? 0.35 : 0.055;
      float sill = storey * (zone == 1 ? 0.2 : zone == 2 ? 0.1 : zone == 3 ? 0.34 : 0.12);
      float high = storey * (zone == 1 ? 0.62 : zone == 2 ? 0.78 : zone == 3 ? 0.48 : 0.76), px = max(aa, ay);
      vec2 w = vec2((place - slot - 0.5) * 0.97 / many, y - level * storey - sill);
      float d = zone == 3 || w.y < high - wide ? max(abs(w.x) - wide, abs(w.y - high * 0.5) - high * 0.5) : length(vec2(w.x, w.y - high + wide)) - wide;
      glass = 1.0 - smoothstep(0.0, px, d);
      bars = stroke(d, 0.012, 0.009, px);
      vec3 tint = vec3(1.0, 0.46, 0.15);
      if (zone == 1) {
        // The Kilns: small arched windows under an iron lintel.
        bars = max(bars, glass * max(stroke(w.x, 0.0, 0.004, px), stroke(w.y, high * 0.5, 0.004, px)));
        bars = max(bars, stroke(w.y, high + 0.026, 0.012, px) * (1.0 - smoothstep(wide + 0.025, wide + 0.025 + px, abs(w.x))));
      } else if (zone == 2) {
        // The Orchard: glass bays between mossy terraces.
        bars = max(bars, glass * max(stroke(abs(w.x), wide * 0.36, 0.004, px), stroke(w.y, high * 0.55, 0.004, px)));
        float shelf = fract(y / 0.105);
        groove = max(groove, stroke(shelf, 0.06, 0.05, px * 9.0) * 0.8);
        clad = smoothstep(0.35, 1.0, shelf) * 0.7 * (1.0 - glass);
        cladTone = vec3(0.060, 0.115, 0.045);
        barTone = vec3(0.10, 0.17, 0.13);
        tint = vec3(0.92, 0.80, 0.34);
      } else if (zone == 3) {
        // The Market: one wide shop window over glazed tiles.
        bars = max(bars, glass * stroke(abs(w.x), wide * 0.34, 0.006, px));
        vec2 t = vec2(u / 0.0746, y / 0.05);
        if (w.y < -0.02) {
          clad = 1.0;
          cladTone = mod(floor(t.x) + floor(t.y), 2.0) > 0.5 ? vec3(0.055, 0.20, 0.22) : vec3(0.42, 0.36, 0.29);
          vec2 joint = abs(fract(t) - 0.5);
          groove = max(groove, 0.5 * smoothstep(0.42, 0.5, max(joint.x, joint.y)) * (1.0 - smoothstep(0.008, 0.03, px)));
        }
        barTone = vec3(0.30, 0.17, 0.06);
        tint = vec3(1.0, 0.68, 0.32);
      } else {
        // Stargazers' Row: tall windows, amber or indigo, with brass between them.
        bars = max(bars, glass * max(stroke(w.x, 0.0, 0.003, px), stroke(fract(w.y / 0.062) * 0.062, 0.031, 0.003, px)));
        barTone = vec3(0.36, 0.22, 0.07);
        tint = lot > 0.66 ? vec3(0.42, 0.42, 1.0) : vec3(1.0, 0.60, 0.24);
      }
      // Two in three are lit, and somebody paces about behind some of those.
      float on = lot > 0.33 ? 1.0 : 0.06;
      if (lot > 0.5) {
        vec2 man = w - vec2(sin(uTime * (0.10 + 0.16 * lot) + lot * 47.0) * (wide + 0.05), 0.0);
        float body = max(1.0 - smoothstep(0.0, px, length(man - vec2(0.0, high * 0.56)) - 0.024),
          1.0 - smoothstep(0.0, px, max(abs(man.x) - 0.033, man.y - high * 0.46)));
        on *= 1.0 - 0.82 * body;
      }
      emit = tint * glass * (1.0 - bars) * on * (0.46 - 0.16 * clamp(w.y / high, 0.0, 1.0)) * mix(0.45, 1.0, uNear); // too faint to bloom
    }
  }

  // detail is slope across, slope down (both level at 128), roughness, cavity: all in one look.
  // The parallax jumps from stone to stone, so the sharpness has to come from the flat surface.
  const float LEVEL = 128.0 / 255.0;
  vec4 colour = textureGrad(uColour, vec3(uvA, layer), uvAX, uvAY);
  vec4 detail = textureGrad(uDetail, vec3(uvA, layer), uvAX, uvAY);
  vec2 slope = detail.rg - LEVEL;
  // Plaster and dressed stone are smooth: the long strokes of the concrete would make planks of them.
  if (rim && layer < 0.5) { colour.rgb = mix(textureLod(uColour, vec3(0.5, 0.5, layer), 9.0).rgb, colour.rgb, masonry && edges > 2.5 && edges < 3.5 ? 0.9 : 0.3); slope *= 0.25; }
  if (swapped) slope = slope.yx;
  // On three layers the last colour number is not how metallic it is (see textures.js).
  float spare = 0.0;
  if ((layer > 5.5 && layer < 6.5) || layer > 11.5) { spare = colour.a; colour.a = 0.0; }
  else if (layer > 1.5 && layer < 2.5) { spare = colour.a; colour.a = clamp(0.3 + (0.58 - detail.b) * 1.5, 0.2, 0.65); } // worn smooth is bare steel
  vec3 selfLit = colour.rgb * (layer > 4.5 ? spare : 0.0);
  // Floors units stand on have one plain tone for each district, and close up a trace of what they are made of.
  bool deploy = top && kind < 2.5;
  if (deploy) {
    colour = vec4(mix(SLAB[zone] * (kind < 1.5 ? LOW : HIGH), colour.rgb * 0.6, (kind < 1.5 ? 0.07 : 0.11) * uNear), 0.0);
    detail.ba = mix(vec2(0.85, 1.0), detail.ba, 0.15 * uNear);
    slope *= 0.15 * uNear;
    selfLit = vec3(0.0);
  }
  if (lane) {
    // The same road from the gates to the core, with only a trace of the district on it. From afar it is one
    // even ribbon: studs, dirt and puddles are for when you come closer.
    float grown = smoothstep(0.35, 0.65, spare) * 0.25 * uNear;
    colour.rgb = mix(textureLod(uColour, vec3(uvA, layer), 9.0).rgb, colour.rgb, mix(0.25, 0.9, uNear));
    colour.rgb = PAVING * (0.35 + 1.6 * dot(colour.rgb, vec3(0.333)) / PLATE) * mix(vec3(1.0), ROAD[zone], 0.15);
    colour.a *= 0.3;
    slope *= mix(0.35, 0.8, uNear);
    if (grown > 0.01 && zone > 0 && uRich > 0.5) {
      // What the district has scattered over the lanes: soot, moss, salt or star glass.
      vec3 uvC = vec3(vWorld.xz * 0.5, float(4 + 2 * zone));
      float far = max(log2(aa * 256.0) - 0.7, 0.0);
      vec4 colourC = textureLod(uColour, uvC, far), detailC = textureLod(uDetail, uvC, far);
      colour = mix(colour, vec4(colourC.rgb * 0.5, 0.0), grown);
      detail = mix(detail, detailC, grown);
      slope *= 1.0 - grown * 0.7;
      selfLit = colourC.rgb * colourC.a * grown;
    }
  }
  if (inlay > 0.001) {
    // Only where there is a frame, a stripe or a stone let into the floor.
    float grow = lane ? 1.0 : 0.5;
    vec4 colourB = textureGrad(uColour, vec3(uvB, layerB), uvX * grow, uvY * grow);
    vec4 detailB = textureGrad(uDetail, vec3(uvB, layerB), uvX * grow, uvY * grow);
    if (isTile && kind < 2.5 && layerB < 4.5) colourB.rgb *= TRIM[zone];
    colour = mix(colour, colourB, inlay);
    detail = mix(detail, detailB, inlay);
    slope = mix(slope, detailB.rg - LEVEL, inlay);
    selfLit *= 1.0 - inlay;
  }

  vec3 base = colour.rgb * (deploy ? 0.97 + 0.06 * fract(seed * 5.3) : 0.86 + 0.28 * fract(seed * 5.3));
  float metal = colour.a;
  float rough = detail.b;
  float cavity = detail.a;
  float painted = mark * (lane ? 0.95 : 0.7);
  base = mix(base, markTone, painted);
  base = mix(base, KERB, kerb);
  metal *= 1.0 - max(painted, kerb);
  if (glass + bars + clad > 0.001) {
    base = mix(base, cladTone * (0.7 + 0.6 * colour.g), clad);
    base = mix(base, vec3(0.010, 0.014, 0.024), glass);
    base = mix(base, barTone, bars);
    metal *= 1.0 - max(clad, max(glass, bars));
    rough = mix(rough, 0.3, glass * (1.0 - bars));
    selfLit *= 1.0 - max(clad, max(glass, bars));
  }
  base *= 1.0 - 0.8 * groove;
  cavity *= 1.0 - 0.6 * groove;

  bool bevel = isTile && vFace.y > 0.5 && !onTop && abs(kind - 3.0) > 0.5; // the lanes have none: they are one road
  if (bevel) { base *= mix(1.0, 1.6, uNear); rough *= 0.85; } // worn, bright bevels, close up: from afar every block would be outlined, and nothing would stand out

  // Brick, cinders, concrete and packed earth are dead matt, so that what is wet stands out. Only the odd
  // glazed brick, which its own roughness gives away, keeps its shine.
  float matte = kind < 5.5 && (layer < 0.5 || (layer > 4.5 && layer < 6.5)) && paint == 0 ? 1.0 - inlay : 0.0;
  if (isTile && layer > 4.5 && layer < 5.5) matte *= smoothstep(0.25, 0.5, detail.b);
  if (isTile && vFace.y < 0.1) {
    // Cut-away slab edge: packed core showing under the finished surface.
    float core = 1.0 - smoothstep(-0.37, -0.35, vWorld.y);
    float grain = clamp(0.5 + (slope.x + slope.y) * 1.5, 0.0, 1.0);
    float strata = 0.5 + 0.5 * sin(vWorld.y * 44.0 + grain * 6.0 + seed * 9.0);
    base = mix(base, mix(EARTH_A[zone], EARTH_B[zone], strata) * (0.6 + grain), core);
    metal *= 1.0 - core;
    selfLit *= 1.0 - core;
    matte = max(matte, core);
    float seam = stroke(vWorld.y, -0.36, 0.011, aa);
    base *= 1.0 - 0.75 * seam;
  }
  float form = 1.0; // keeps the facets of a glowing thing visible
  if (prop) {
    float power = max(vGlow.r, max(vGlow.g, vGlow.b));
    form = 0.68 + 0.32 * max(dot(N0, V), 0.0);
    emit = vGlow.rgb * (0.75 + 0.35 * max(dot(N0, V), 0.0));
    if (paint > 0) base = PAINT[paint] * (0.4 + 2.1 * dot(colour.rgb, vec3(0.333)));
    if (unit && paint > 17) { base = PAINT[paint]; slope *= 0.15; metal = 0.0; rough = 0.42; cavity = 1.0; } // smooth enamel, so its colour is the one on its card
    base *= 1.0 - 0.85 * min(power, 1.0);
  }
  if (pane) {
    // A window. Its rim is part of the frame.
    slope = vec2(0.0);
    form = 1.0; metal = 0.0;
    emit = vec3(0.0);
    base = vec3(0.10, 0.085, 0.07);
    layer = vMat.x;
    if (trim > 0.0) {
      base = PAINT[paint] * 0.66 * (1.0 - 0.55 * stroke(ajar, 0.0, 0.0015, 0.004));
      if (abs(vLocal.y) < vSize.y) slope = (ajar > trim * 0.5 ? -1.0 : 0.6) * 0.3 * (vLocal.y > vSize.y - vSize.x ? normalize(vec2(vLocal.x, vLocal.y - vSize.y + vSize.x)) : vec2(sign(vLocal.x), 0.0));
    }
    if (ajar < 0.004) {
      vec3 across = turn(vec3(1.0, 0.0, 0.0)), ray = vec3(-dot(V, across), -V.y, max(dot(V, N0), 0.05));
      float down = floor(edges / 8.0), px = max(length(fwidth(vLocal.xy)), 0.0004);
      vec4 seen = window(vLocal.xy, vSize.xy - trim, ajar, ray / ray.z, vGlow.rgb, vec2(edges - down * 8.0, down), seed, layer > 2.5, px);
      emit = seen.rgb * seen.a;
      base = mix(vec3(0.10, 0.085, 0.07), vec3(0.012), seen.a);
      slope = vec2(0.0);
      rough = mix(0.7, 0.16, seen.a);
    }
  } else if (masonry) {
    // A wall: 1 brick, 2 blocks of stone, 3 planks, 4 roof slates, 5 paving, 6 chequered tiles.
    vec2 spot = edges > 4.5 && edges < 5.5 && onTop ? vWorld.xz : edges > 3.5 && edges < 4.5 ? vec2(vLocal.x, vLocal.y * 1.35)
      : vec2(af.x > af.z ? vWorld.z * vTurn.x + vWorld.x * vTurn.y : vWorld.x * vTurn.x - vWorld.z * vTurn.y, vWorld.y + 0.93);
    vec2 cell = edges < 0.5 ? vec2(9.0) : edges < 1.5 ? vec2(0.078, 0.031) : edges < 2.5 ? vec2(0.20, 0.0785) : edges < 3.5 ? vec2(0.036, 9.0)
      : edges < 4.5 ? vec2(0.066, 0.042) : edges < 5.5 ? vec2(0.25, 0.25) : vec2(0.042);
    vec2 g = spot / cell;
    float odd = mod(floor(g.y), 2.0), px = max(length(fwidth(spot)), 0.0004), seen = (1.0 - smoothstep(0.22, 0.7, px / min(cell.x, cell.y))) * step(0.5, edges);
    if (edges < 5.5) g.x += 0.5 * odd;
    vec2 id = floor(g), f = fract(g) - 0.5, gap = (0.5 - abs(f)) * cell;
    float lot = fract(sin(dot(id, vec2(12.9898, 78.233)) + seed * 91.0) * 43758.5453);
    float joint = (1.0 - smoothstep(0.0016, 0.0016 + px, min(gap.x, gap.y))) * seen;
    base *= 1.0 + (lot - 0.5) * (edges < 1.5 ? 0.85 : 0.42) * seen;
    if (edges > 5.5) base = mix(base, vec3(0.46, 0.42, 0.36), mod(id.x + id.y, 2.0) * max(seen, 0.5));
    if (edges > 3.5 && edges < 4.5) base *= mix(1.0, smoothstep(-0.5, 0.1, f.y) * 0.55 + 0.5, seen); // each slate lies under the next
    base *= 1.0 - (edges < 1.5 ? 0.45 : 0.62) * joint;
    slope -= sign(f) * smoothstep(0.34, 0.5, abs(f)) * 0.16 * seen;
    rough = max(rough, 0.72);
    // Everything out here is a shade dustier than the enemies, the shots and the ranges on the board.
    if (edges < 0.5) base = mix(vec3(dot(base, vec3(0.30, 0.50, 0.20))), base, 0.74);
    base *= edges > 3.5 && edges < 4.5 ? 0.55 : 0.84;
    // Rain has run down the wall, and the street has splashed up against it.
    if (vFace.y < 0.1) base *= 0.80 + 0.20 * smoothstep(0.0, 0.35, vWorld.y + 0.93) + 0.10 * (colour.g - 0.2);
    if (edges > 4.5 && edges < 5.5 && onTop) base *= 1.0 - 0.55 * exp(-max(max(abs(vWorld.x - uBoard.x * 0.5) - uBoard.x * 0.5, abs(vWorld.z - uBoard.y * 0.5) - uBoard.y * 0.5) - 0.02, 0.0) * 16.0);
  }
  // The town is cool slate, so that enemies, shots and ranges are the only strong colours.
  // The painted arrows dim in a wave: by then the lane belongs to whoever is walking on it.
  // The cut-away walls and bevels keep nearly all of theirs, and so does the paint on the lanes.
  if (kind > 2.5 && kind < 3.5) emit *= 1.0 - 0.8 * uBusy;
  float mute = deploy ? uMute * 0.5 : uMute;
  if (isTile && !onTop) mute *= mix(0.45, 0.12, uNear);
  if (rim) mute *= 0.12;
  if (inside) { mute = max(mute, 0.9 - 0.7 * uNear); base *= 0.75 + 0.25 * uNear; }
  if (lane) mute *= 0.25 * (1.0 - max(0.85 * mark, kerb));
  base = mix(base, dot(base, vec3(0.30, 0.50, 0.20)) * vec3(0.82, 0.97, 1.14), mute);
  selfLit *= 1.0 - 0.7 * mute;

  // Coals and star glass: lit from inside, but too faint to bloom.
  emit += selfLit * 0.55 * (0.8 + 0.2 * sin(uTime * 1.1 + vWorld.x * 3.0 + vWorld.z * 2.0));

  vec3 N = normalize(N0 - turn(T * slope.x + B * slope.y) * 1.5 + turn(vec3(tilt.x, 0.0, tilt.y)));
  rough *= 1.0 - 0.3 * uWet * smoothstep(0.5, 0.9, N0.y); // rain slicks the tops
  // The dry floor never shines.
  rough = clamp(rough, deploy ? 0.55 : lane ? 0.6 : 0.1, 1.0);
  rough = mix(rough, 1.0, matte);
  if (isTile) {
    // Bumps finer than a dot make a surface look rougher, not full of sparks.
    vec3 nx = dFdx(N), ny = dFdy(N);
    float r2 = rough * rough;
    rough = sqrt(sqrt(min(r2 * r2 + min(0.5 * (dot(nx, nx) + dot(ny, ny)), 0.18), 1.0)));
  }

  // Puddles lie on the lanes, wherever the slate's own hollows say. They are
  // the only mirrors on the board. Rain spreads them and sets them trembling.
  float puddle = 0.0;
  if (lane) {
    float hollow = textureLod(uDetail, vec3(vWorld.xz * 0.27 + 0.13, 1.0), max(log2(aa * 138.0) - 0.7, 0.0)).b;
    puddle = (1.0 - smoothstep(0.18 + 0.10 * uWet, 0.26 + 0.14 * uWet, hollow)) * (1.0 - max(mark, 0.9 * inlay)) * smoothstep(0.0, 0.04, edge);
    puddle *= (1.0 - kerb) * mix(0.2, 0.7, uNear);
    puddle *= 1.0 - 0.6 * smoothstep(0.65, 0.95, proud); // the highest stones and studs stand out of the water
    base *= 1.0 - 0.6 * puddle;
    metal *= 1.0 - puddle;
    matte *= 1.0 - puddle;
    rough = mix(rough, 0.08, puddle);
    vec3 shiver = vec3(sin(vWorld.x * 41.0 + uTime * 3.1), 0.0, sin(vWorld.z * 37.0 + uTime * 2.6)) * 0.02 * uWet;
    N = normalize(mix(N, N0 + shiver, puddle));
  }
  float ao = cavity * contact(vWorld, N0);
  // The lower half of a bevel sinks into the gap between two tiles: a dark line under a bright edge.
  if (bevel) ao *= mix(0.4, 1.0, smoothstep(0.0, 0.03, vLocal.y - vSize.y + 0.045));

  vec3 diffuse = base * (1.0 - metal);
  vec3 f0 = mix(vec3(0.04), base, metal) * (1.0 - 0.9 * matte);

  // Warm key, cool fill on the shaded side, amber glancing in from behind.
  // On drained ground both lose most of their warmth, or the slate would turn brown.
  vec3 sun = mix(vec3(1.0, 0.79, 0.58), vec3(0.78, 0.84, 0.92), mute * 0.8);
  vec3 glance = mix(vec3(1.0, 0.52, 0.22), vec3(0.50, 0.55, 0.64), mute * 0.7);
  float facing = dot(N, uKey);
  float shadow = facing > 0.0 ? keyShadow() : 0.0; // turned away from the sun: no need to look
  // The relief's own shadows, except on what lies flush over it: frames, stripes, windows and water.
  shadow *= mix(carved, 1.0, max(max(inlay, puddle), max(clad, max(glass, bars))));
  float sunlit = shadow * smoothstep(0.0, 0.3, facing);
  vec3 light = lit(uKey, N, V, diffuse, f0, rough) * sun * 3.6 * shadow;
  float open = mix(0.3, 1.0, ao);
  float a2 = max(rough * rough * rough * rough, 0.0015), tight = 2.88 * (1.0 / a2 - 1.0), peak = min(0.66 / a2, 40.0);
  light += quick(vec3(0.905, 0.302, -0.302), N, V, diffuse, f0, tight, peak) * vec3(0.16, 0.44, 0.58) * 0.8 * open;
  light += quick(vec3(-0.690, 0.483, -0.539), N, V, diffuse, f0, tight, peak) * glance * 0.45 * open;
  // What the sun misses sinks into plum and indigo, which makes the lit edges look warmer.
  light += diffuse * mix(vec3(0.030, 0.022, 0.042), vec3(0.135, 0.140, 0.250), N.y * 0.5 + 0.5)
    * mix(vec3(0.80, 0.66, 1.18), vec3(1.0), sunlit) * ao;
  if (bevel) {
    // Amber where the sun catches an edge, and a thin cold line along the edges seen from the side.
    float side = 1.0 - max(dot(N0, V), 0.0);
    side *= side;
    light += mix(vec3(1.0, 0.56, 0.22), vec3(0.72, 0.70, 0.70), uMute * 0.4) * 0.09 * sunlit;
    light += vec3(0.34, 0.40, 0.62) * side * side * 0.2 * open;
  }

  // Lanterns, fires, doors and unit cores: small warm pools with an end to them, and their
  // glints in the wet: a sharp spark inside a softer one.
  vec3 mirror = reflect(-V, N);
  for (int i = 0; i < LAMPS; i++) {
    if (i >= uLampCount) break;
    vec3 to = uLampPos[i] - vWorld;
    float d2 = dot(to, to);
    if (d2 >= 7.8) continue;
    float reach = 1.0 - d2 * d2 / 60.84, fall = reach * reach / (d2 + 0.14);
    vec3 L = to * inversesqrt(d2 + 0.0001);
    light += quick(L, N, V, diffuse, f0, tight, peak) * uLampCol[i] * 1.8 * fall * open;
    if (puddle > 0.01) {
      float off = dot(mirror, L) - 1.0;
      light += uLampCol[i] * puddle * fall * (1.4 * exp2(off * 130.0) + 4.5 * exp2(off * 1100.0));
    }
  }

  float nv = max(dot(N, V), 0.02);
  vec4 r4 = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a4 = min(r4.x * r4.x, exp2(-9.28 * nv)) * r4.x + r4.y;
  vec2 ab = vec2(-1.04, 1.04) * a4 + r4.zw;
  light += surroundings(mirror, rough) * (f0 * ab.x + ab.y) * ao * (1.0 - 0.9 * matte) * 1.4;
  // The street lamps along the quay, warm on the lower half of the houses.
  if (rim && vWorld.y < 0.2) light += diffuse * vec3(1.0, 0.56, 0.26) * 0.85 * exp(-max(vWorld.y + 0.93, 0.0) * 2.3) * (0.55 + 0.45 * abs(N.x + N.z));
  light += glowing(emit, 0.75) * form;
  // A pale edge cuts units out from whatever they stand in front of.
  if (unit) {
    float side = 1.0 - max(dot(N0, V), 0.0);
    light += vec3(0.62, 0.72, 0.90) * (side * side * side * 0.55 + smoothstep(0.55, 0.78, side) * 0.3);
    light += base * (paint > 17 ? 0.30 : 0.05); // never lost in the shadow of a roof
  }

  // Exponential fog: thickens with depth, and in the mist under the board.
  float deep = max(dot(vWorld - uEye, uForward) - (uFocus - 3.0), 0.0) * 0.042;
  float low = max(-1.0 - vWorld.y, 0.0) * 0.9;
  float fog = 1.0 - exp(-(deep * deep + low) * uFog);
  float shine = max(emit.r, max(emit.g, emit.b)) * (1.0 - fog) * uExposure / 1.12;
  outColour = vec4(finish(mix(light, backdrop(), fog)), clamp(shine * 0.25, 0.0, 1.0));
}`;

  // The line round a unit: its shapes once more, a little bigger and only their far sides, so it shows all
  // round it and never across it. Its depth is that of something just behind the unit, for the same reason.
  const RIM_VS = HEAD + INSTANCE + `
uniform mat4 uViewProj;
uniform vec3 uForward;
uniform float uThick;
void main() {
  vec3 p = turn(aCorner * (iSize.xyz + uThick) - aInset * iSize.w, vec2(cos(iPos.w), sin(iPos.w))) + iPos.xyz;
  vec4 at = uViewProj * vec4(p, 1.0), behind = uViewProj * vec4(p + uForward * 0.22, 1.0);
  bool mine = iMat.y > 5.5 && iMat.y < 6.5 && iMat.w > 0.5;
  gl_Position = mine ? vec4(at.xy, behind.z / behind.w * at.w, at.w) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
  const RIM_FS = HEAD + `
uniform vec3 uTone;
out vec4 outColour;
` + FINISH + `
void main() { outColour = vec4(finish(uTone), 0.0); }`;

  // A unit that is not there yet: see-through, lit at its edges, built from the ground up.
  // vMat.y is the height the building beam has reached.
  const HOLO_FS = HEAD + `
in vec3 vWorld;
in vec3 vNormal;
flat in vec4 vMat;
flat in vec4 vGlow;
uniform vec3 uEye;
uniform float uTime;
out vec4 outColour;
void main() {
  float left = vMat.y - vWorld.y;
  if (left < 0.0) discard;
  float facing = abs(dot(normalize(vNormal), normalize(uEye - vWorld)));
  float rim = (1.0 - facing) * (1.0 - facing);
  float scan = smoothstep(0.35, 0.65, fract(vWorld.y * 22.0 - uTime * 1.2));
  float beam = exp(-left * 22.0);
  float a = (0.10 + 0.5 * rim + 0.12 * scan + 1.1 * beam) * (0.92 + 0.08 * sin(uTime * 23.0));
  outColour = vec4(vGlow.rgb * a, 0.02 + 0.25 * beam + 0.08 * rim);
}`;

  // One triangle over the whole screen, behind everything else. post.js uses it too.
  const BACK_VS = HEAD + `
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0);
}`;
  const BACK_FS = HEAD + 'out vec4 outColour;\n' + FINISH + 'void main() { outColour = vec4(finish(backdrop()), 0.0); }';

  // Light in the air and light thrown on the ground. Shapes: 0 soft dot, 1 spreading ring,
  // 2 beam, 3 gate field, 4 pool of light, 5 one tile of a unit's range, 6 chevron,
  // 7 corner brackets, 8 a whole tile softly lit: free for the unit in hand, 9 a lighthouse beam lying flat,
  // 10 a piece of a route with a pulse running along it. For 3 gSize.z is 1 to stand across the other way.
  // For 5: gSize.z marks the outer sides (same bits as board edges), gSize.w is the reach, gMore is the
  // unit's spot and facing. For 6, 9 and 10 gMore.zw is the heading, and for 10 gSize.z is how far along it is.
  const GLOW_VS = HEAD + `
layout(location = 0) in vec2 aQuad;
layout(location = 1) in vec4 gPos;
layout(location = 2) in vec4 gSize;
layout(location = 3) in vec4 gCol;
layout(location = 4) in vec4 gMore;
uniform mat4 uViewProj;
uniform vec3 uRight;
uniform vec3 uUp;
out vec2 vQ;
out vec2 vRel;
flat out vec4 vType;
flat out vec3 vCol;
flat out vec2 vDir;
void main() {
  vec2 s = aQuad * gSize.xy;
  vec3 o;
  if (gPos.w < 0.5) o = uRight * s.x + uUp * s.y;
  else if ((gPos.w > 8.5 && gPos.w < 10.5) || (gPos.w > 5.5 && gPos.w < 6.5)) o = vec3(s.x * gMore.z - s.y * gMore.w, 0.0, s.x * gMore.w + s.y * gMore.z);
  else if (gPos.w < 1.5 || gPos.w > 3.5) o = vec3(s.x, 0.0, s.y);
  else if (gPos.w < 2.5) o = uRight * s.x + vec3(0.0, s.y + gSize.y, 0.0);
  else o = gSize.z > 0.5 ? vec3(s.x, s.y, 0.0) : vec3(0.0, s.y, s.x);
  vQ = aQuad;
  vRel = gPos.xz + o.xz - gMore.xy;
  vDir = gMore.zw;
  vType = vec4(gPos.w, gSize.z, gSize.w, gSize.x);
  vCol = gCol.rgb * gCol.a;
  gl_Position = uViewProj * vec4(gPos.xyz + o, 1.0);
}`;
  const GLOW_FS = HEAD + `
in vec2 vQ;
in vec2 vRel;
flat in vec4 vType;
flat in vec3 vCol;
flat in vec2 vDir;
uniform float uTime;
out vec4 outColour;
float line(float d, float w, float aa) { return 1.0 - smoothstep(w, w + aa, abs(d)); }
float outer(float bit, float d) { return mix(9.0, d, step(0.5, fract(floor(vType.y / bit) * 0.5))); }
void main() {
  float r = length(vQ), a, shine = 0.0;
  float soft = max(1.0 - r, 0.0);
  vec2 px = fwidth(vQ);
  float aa = max(px.x, px.y) * vType.w * 1.2 + 0.001;
  float vee = vQ.x + abs(vQ.y) * 0.8;
  float veeAa = fwidth(vee) + 0.001;
  if (vType.x < 0.5) a = soft * soft * soft;
  else if (vType.x < 1.5) {
    float t = clamp(vType.y, 0.0, 1.0);
    float at = mix(0.12, 0.9, 1.0 - (1.0 - t) * (1.0 - t));
    a = (1.0 - smoothstep(0.0, 0.10, abs(r - at))) * (1.0 - t) * step(0.0, vType.y);
    shine = a * 0.35;
  } else if (vType.x < 2.5) {
    float side = 1.0 - abs(vQ.x), rise = 0.5 - 0.5 * vQ.y;
    a = side * side * rise * rise * (0.85 + 0.15 * sin(uTime * 2.0 - vQ.y * 6.0));
  } else if (vType.x < 3.5) {
    vec2 e = 1.0 - abs(vQ);
    float rim = exp(-min(e.x, e.y) * 7.0);
    float scan = 0.5 + 0.5 * sin(vQ.y * 34.0 + uTime * 5.0);
    a = rim * 0.9 + 0.16 + 0.12 * scan;
    shine = rim * 0.3;
  } else if (vType.x < 4.5) a = soft * soft;
  else if (vType.x < 5.5) {
    // One tile of a range. Every tile draws its own slice of the cone at its own height.
    vec2 q = vQ * 0.485, aq = abs(q);
    float e = min(min(outer(1.0, q.y + 0.485), outer(2.0, 0.485 - q.x)), min(outer(4.0, 0.485 - q.y), outer(8.0, q.x + 0.485)));
    float rim = 1.0 - smoothstep(0.018, 0.018 + aa, e);
    float tick = line(0.485 - max(aq.x, aq.y) - 0.06, 0.006, aa) * step(0.3, min(aq.x, aq.y));
    float hatch = smoothstep(0.70, 0.78, fract((vRel.x + vRel.y) * 3.0));
    float ahead = dot(vRel, vDir), across = abs(dot(vRel, vec2(-vDir.y, vDir.x))), far = length(vRel);
    float slope = vType.z > 2.0 ? 0.42 : 0.9;
    float off = (across - ahead * slope) / sqrt(1.0 + slope * slope);
    float front = step(0.0, ahead);
    float inside = front * (1.0 - smoothstep(0.0, aa, off)) * (1.0 - smoothstep(0.0, aa, far - vType.z));
    float edge = front * max(line(off, 0.012, aa) * step(far, vType.z), line(far - vType.z, 0.014, aa) * step(off, 0.0));
    float wave = pow(fract(far * 0.7 - uTime * 0.55), 7.0);
    a = 0.07 + 0.05 * hatch + 0.75 * rim + 0.35 * tick + 0.8 * edge + inside * (0.10 + 0.32 * wave);
    shine = 0.22 * rim + 0.28 * edge;
  } else if (vType.x < 6.5) {
    float cut = 1.0 - smoothstep(0.76, 0.84, abs(vQ.y));
    float tail = (1.0 - smoothstep(0.05, 0.12, abs(vQ.y))) * step(vQ.x, 0.2) * (1.0 + vQ.x);
    a = cut * (line(vee - 0.45, 0.13, veeAa) + 0.45 * line(vee + 0.05, 0.07, veeAa)) + 0.5 * max(tail, 0.0);
    shine = a * 0.4;
  } else if (vType.x > 10.5) {
    // One tile of a plan: a clean pane with a fine grid in it, and a firm line where the whole of it ends.
    vec2 q = vQ * 0.485, aq = abs(q);
    float e = min(min(outer(1.0, q.y + 0.485), outer(2.0, 0.485 - q.x)), min(outer(4.0, 0.485 - q.y), outer(8.0, q.x + 0.485)));
    float rim = 1.0 - smoothstep(0.034, 0.034 + aa, e);
    float cells = max(line(aq.x - 0.16, 0.004, aa), line(aq.y - 0.16, 0.004, aa));
    a = 0.34 + 0.22 * cells + 0.9 * rim;
    shine = 0.14 * rim;
  } else if (vType.x > 9.5) {
    float side = 1.0 - abs(vQ.y), behind = fract(vType.y + vQ.x * vType.w / 7.0 - uTime * 0.34);
    a = side * (0.14 + 0.95 * pow(behind, 5.0));
    shine = a * 0.3;
  } else if (vType.x > 8.5) {
    float along = 0.5 + 0.5 * vQ.x, off = abs(vQ.y) / max(along, 0.02);
    a = (1.0 - smoothstep(0.55, 1.0, off)) * (1.0 - along * 0.75) * smoothstep(0.0, 0.03, along) * (0.8 + 0.2 * (1.0 - min(off, 1.0)));
    shine = a * 0.12;
  } else if (vType.x > 7.5) {
    // Lit from edge to edge, brighter towards the rim, so it reads at once with the whole board in view.
    float e = 0.485 * (1.0 - max(abs(vQ.x), abs(vQ.y)));
    float rim = 1.0 - smoothstep(0.022, 0.022 + aa, e);
    a = 0.24 + 0.34 * exp(-e * 15.0) + 0.7 * rim;
    shine = 0.2 * rim;
  } else {
    // Corner brackets that snap in, then breathe. vType.y is their age.
    vec2 p = abs(vQ) * vType.w;
    float k = 0.455 + 0.11 * exp(-vType.y * 9.0) + 0.012 * sin(uTime * 4.0);
    float d = max(p.x, p.y) - k, arm = smoothstep(k - 0.17 - aa, k - 0.17, min(p.x, p.y)) * step(max(p.x, p.y), k + 0.05);
    a = arm * (line(d, 0.015, aa) + 0.28 * exp(-abs(d) * 34.0)) + 0.05 * step(d, 0.0);
    shine = arm * line(d, 0.015, aa) * 0.4;
  }
  outColour = vec4(vCol * a, shine * min(max(vCol.r, max(vCol.g, vCol.b)), 1.0));
}`;

  // Dust, rain and sparks. Nothing is stored: each speck works out where it is from its
  // number and the time. uCounts: how many are dust, then how many are rain; the rest are sparks.
  const SPECK_VS = HEAD + `
precision highp sampler2D;
uniform mat4 uViewProj;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uTime;
uniform float uPixel;
uniform float uAmount;
uniform vec2 uCounts;
uniform vec2 uBoard;
uniform int uSpotCount;
uniform sampler2D uHeights;
uniform vec4 uSpots[SPOTS];
uniform vec3 uTints[SPOTS];
out vec2 vQ;
flat out vec4 vCol;
flat out float vShape;
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  int dust = int(uCounts.x + 0.5), rain = int(uCounts.y + 0.5), n = gl_InstanceID, mode = 0;
  if (n >= dust + rain) { mode = 2; n -= dust + rain; }
  else if (n >= dust) { mode = 1; n -= dust; }
  float id = float(n) + 1.0;
  float h1 = hash(id * 1.13), h2 = hash(id * 1.71 + 3.1), h3 = hash(id * 2.37 + 7.7), h4 = hash(id * 0.83 + 11.9);
  vec3 p, o;
  vQ = c;
  vShape = 0.0;
  if (mode == 0) {
    vec3 box = vec3(uBoard.x + 3.0, 3.2, uBoard.y + 3.0);
    vec3 at = mod(vec3(h1, h2, h3) * box + uTime * vec3(0.10, 0.03, 0.05) * (0.4 + h4), box);
    vec3 part = at / box;
    p = at - vec3(1.5, 0.0, 1.5) + 0.22 * vec3(sin(uTime * 0.31 + h4 * 40.0), 0.0, cos(uTime * 0.27 + h1 * 40.0));
    float fade = sin(part.x * 3.1416) * sin(part.y * 3.1416) * sin(part.z * 3.1416);
    float size = max(0.013 + 0.022 * h4, uPixel * 1.2);
    o = (uRight * c.x + uUp * c.y) * size;
    vCol = vec4(vec3(1.0, 0.78, 0.50) * 0.55 * fade * (0.6 + 0.4 * sin(uTime * 0.9 + h2 * 50.0)) * (1.0 - 0.7 * uAmount), 0.0);
  } else if (mode == 1) {
    float ph = uTime / (0.75 + 0.35 * h1) + h2, turn = mod(floor(ph), 512.0), k = fract(ph);
    vec2 xz = vec2(hash(id * 3.1 + turn * 1.7), hash(id * 1.9 + turn * 2.3 + 5.0)) * (uBoard + 3.0) - 1.5;
    ivec2 cell = clamp(ivec2(floor(xz)) + 1, ivec2(0), ivec2(uBoard + 1.5));
    float ground = max(texelFetch(uHeights, cell, 0).r, -1.28);
    if (k < 0.7) {
      float y = mix(5.2, ground, k / 0.7);
      vec3 lean = vec3(0.10, 1.0, -0.06);
      float wide = max(0.007, uPixel * 0.8);
      p = vec3(xz.x, ground, xz.y) + lean * (y - ground);
      o = uRight * c.x * wide + lean * (c.y + 1.0) * 0.17;
      vShape = 1.0;
      vCol = vec4(vec3(0.55, 0.72, 0.90) * 0.30 * uAmount * smoothstep(0.0, 0.2, k), 0.0);
    } else {
      float e = (k - 0.7) / 0.3, size = max(0.02 + 0.10 * e, uPixel * 2.0);
      p = vec3(xz.x, ground + 0.02, xz.y);
      o = vec3(c.x, 0.0, c.y) * size;
      vShape = 2.0;
      vCol = vec4(vec3(0.55, 0.72, 0.90) * 0.40 * uAmount * (1.0 - e), 0.0);
    }
  } else {
    int s = n % max(uSpotCount, 1);
    vec4 spot = uSpots[s];
    float k = fract(uTime / (1.3 + 1.5 * h1) + h2);
    vec3 off = vec3((h1 - 0.5) * 0.16, h4 * 0.6, (h3 - 0.5) * 0.7);
    // spot.w: 0 a gate, 1 the ring round the core, 2 a chimney.
    if (spot.w > 0.5) off = vec3(cos(h3 * 6.283), 0.0, sin(h3 * 6.283)) * (0.22 + 0.16 * h4) * (spot.w > 1.5 ? 0.2 : 1.0);
    p = spot.xyz + off;
    p.y += k * (0.6 + 0.9 * h2);
    p.x += sin(uTime * 2.1 + h4 * 30.0) * 0.07 * k + (spot.w > 0.5 ? 0.0 : 0.4 * h3 * k);
    p.z += cos(uTime * 1.8 + h1 * 30.0) * 0.07 * k;
    float size = max((0.014 + 0.014 * h4) * (1.0 - 0.5 * k), uPixel);
    o = uRight * c.x * size + uUp * c.y * size * 2.2;
    float life = (1.0 - k) * smoothstep(0.0, 0.1, k) * (0.8 + 0.2 * sin(uTime * 17.0 + h2 * 60.0));
    // A chimney's sparks all rise through one narrow spot, so each is fainter or they pile up white.
    life *= spot.w > 1.5 ? 0.42 : 1.0;
    vCol = vec4(uTints[s] * 1.5 * life, 0.7 * life);
  }
  gl_Position = uViewProj * vec4(p + o, 1.0);
}`;
  const SPECK_FS = HEAD + `
in vec2 vQ;
flat in vec4 vCol;
flat in float vShape;
out vec4 outColour;
void main() {
  float r = length(vQ), soft = max(1.0 - r, 0.0), a = min(soft * 1.8, 1.0);
  if (vShape > 1.5) a = max(1.0 - abs(r - 0.72) / 0.24, 0.0);
  else if (vShape > 0.5) a = (1.0 - abs(vQ.x)) * (0.5 - 0.5 * vQ.y);
  outColour = vCol * a;
}`;

  TD.GLSL = { HEAD, FINISH }; // swarm.js builds on the same start and the same tone curve
  TD.SHADERS = {
    holo: [SCENE_VS, HOLO_FS],
    rim: [RIM_VS, RIM_FS],
    speck: (spots) => [SPECK_VS.split('SPOTS').join(String(spots)), SPECK_FS],
    shadow: [SHADOW_VS, SHADOW_FS],
    // The houses round the edge have a program of their own, out of the same text: each is much quicker for not
    // having to carry what only the other needs.
    scene: (lamps, town) => [SCENE_VS, HEAD + '#define TOWN ' + (town ? 'true' : 'false') + '\n' + SCENE_FS.split('LAMPS').join(String(lamps))],
    back: [BACK_VS, BACK_FS],
    glow: [GLOW_VS, GLOW_FS],
  };
})(window);
