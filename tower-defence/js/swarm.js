// Draws the battle: enemies, shots, beams, blasts and bits. Reads the simulation (sim.js) and
// what it says happened, never changes it. Every enemy and bolt, of every model, goes in one draw
// call: the models lie in one texture, cut into chunks of CHUNK corners, and each enemy asks for
// the chunks of its model. Shots, beams, rings, shards and numbers come from fixed pools, so
// nothing is made mid-fight. Everything here runs on the battle's own clock (scene.beat), which
// slows down and stops with it.
(function (root) {
  const TD = root.TD = root.TD || {};
  const { HEAD, FINISH } = TD.GLSL;
  const BOLTS = 200, BEAMS = 64, RINGS = 300, SHARDS = 3200, TRAIL = 7;
  const SHELLS = 64, POOLS = 32, CHILLED = 200; // shells in the air, burning coals, cold rings under enemies
  const TRAIL_GAP = 0.02, BEAM_LIFE = 0.24, SHARD_LIFE = 0.85;
  const FLASH = 0.06; // seconds a popped enemy is white
  const CHUNK = 96, SHEET = 1024, CROWD = 6400; // corners in a chunk, texture width, most chunks at once
  const NUMBERS = 90, NUMBER_LIFE = 0.8;
  const SIGNS = 1700;                          // letters kept free for gold bolts, health bars, pips, crests, crowns and pings
  const LINES = 24, LINE_LIFE = 0.55;          // harpoons out at once, and seconds until one is back
  const DIZZY = 40, TILT = 1.45;               // most enemies with stars round their heads, and how far over they lie
  const ARCS = 24, HOP = 0.12;                 // Ember Slingers' red arcs at once; seconds the small ones take to hop out of a broken shell
  const MARKS = 260;                           // most signs over enemies in one picture: leaves, hoods, shields and elements
  const BEAM_HALF = 1;                         // no beam is drawn wider than this, from its middle
  // Light may cover the screen this many times over in all, on a fast and on a slow device. Past that
  // the oldest rings, which have nearly faded anyway, are left out.
  const MOST_LIGHT = 1.2, LESS_LIGHT = 0.7, GRAND = 3; // GRAND: rings this big are rare and always drawn
  const MUZZLE = 0.68, MUZZLE_UP = 0.63;        // the end of a Lookout's barrel, from its middle

  // By kind: Scamp, Doorman, Kite, Bailiff, the Landlord's airship, Ember Slinger.
  const SIZE = [1.3, 1.05, 1.25, 1.05, 1.5, 1.2];
  const MIDDLE = [0.24, 0.38, 0, 0.55, 0.2, 0.3]; // where shots hit, above its feet
  const SOFT = [1, 0.5, 1, 0.28, 0.12, 0.8];      // how much a hit squashes it
  const LEAN = [0.17, 0.05, 0.24, 0.03, 0.08, 0.1]; // how far it banks into a corner
  const STRIDE = [13, 9, 0, 6.5, 0, 11];
  const SHADE = [0.25, 0.4, 0.3, 0.56, 0.85, 0.28]; // blob shadow size
  const BITS = [8, 14, 9, 26, 34, 12];           // shards per layer
  const isHuge = TD.Sim.isHuge;

  const KITE = 2, KITE_HEIGHT = 1.12, SHIP = 4, SHIP_HEIGHT = 1.15; // a ship clears the heads of units on the lane
  const T = TD.TYPE;
  const BLUE = [0.12, 0.5, 1], RED = [1, 0.10, 0.06], EMBER = [1, 0.36, 0.06], FROST = [0.35, 0.75, 1], WARM = [1, 0.8, 0.5], GOLD = [1, 0.62, 0.12];
  const LEAF = [0.25, 1, 0.45], SEA = [0.14, 0.55, 1], NIGHT = [0.5, 0.3, 1], STEAM = [0.8, 0.86, 0.95], YELLOW = [1, 0.78, 0.06], BONE = [0.95, 0.86, 0.66], ROSE = [1, 0.3, 0.7];
  const { FAST, COLD, ICE, HELD, CAMO, IRON, REGROW, SEEN, CROWN, PRIME } = TD.Sim.FLAGS;
  // What a ping says, by its number (see PING in session.js). Emotes are signs of their own.
  const PINGS = ['BUILD HERE!', 'HEAL!', 'FOCUS!', 'SOS', 'FIRE', 'CLAP', 'SKULL', 'LOOK!', 'HOLD HERE!', 'CAMO!', 'COMBO!', 'NEED DP!'];
  const WORDS = ['BREAK!', 'CLINK', 'SLIPPED!', 'OVERDRIVE', 'SURGE!', 'DOWN!', 'DP', 'STEAM!', 'SHATTER!', 'FREEZE!', 'FLARE!', 'ASSIST', 'SAVED!',
    'STAR FLARE!', 'LINKED!', 'SPLASH!', 'BUILD HERE!', 'HEAL!', 'FOCUS!', 'LOOK!', 'HOLD HERE!', 'CAMO!', 'COMBO!', 'NEED DP!', 'WHOOPS!', 'WRONG WAY!', 'EARLY!'];

  // ---- programs ------------------------------------------------------------
  // iChunk: which chunk of the models to draw, and 1 if its limbs are wings, plus 2 for Camo, 4 for iron
  // and 8 for a Camo enemy that has been shown up.
  const CREATURE_VS = HEAD + `
precision highp sampler2D;
layout(location = 0) in vec4 iPos;
layout(location = 1) in vec4 iForm;
layout(location = 2) in vec4 iTint;
layout(location = 3) in vec2 iChunk;
uniform sampler2D uModels;
uniform mat4 uViewProj;
uniform mat4 uLight;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vShadow;
flat out vec4 vTint;
flat out float vRole;
flat out float vTrait;
// iForm: size, stretch, bank, flash. iTint: layer colour, then where it is in its step.
vec3 pose(vec3 v) {
  float c = cos(iForm.z), s = sin(iForm.z);
  v = vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
  c = cos(iPos.w); s = sin(iPos.w);
  return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}
void main() {
  int at = (int(iChunk.x + 0.5) * ${CHUNK} + gl_VertexID) * 2;
  vec4 one = texelFetch(uModels, ivec2(at % ${SHEET}, at / ${SHEET}), 0);
  vec4 two = texelFetch(uModels, ivec2(at % ${SHEET} + 1, at / ${SHEET}), 0);
  vec3 p = one.xyz, aNormal = vec3(one.w, two.xy);
  vec2 aPart = two.zw;
  // A chunk that is not full ends in empty corners. They all sit in one spot and draw nothing.
  if (dot(aNormal, aNormal) < 0.01) aNormal = vec3(0.0, 1.0, 0.0);
  vTrait = floor(iChunk.y * 0.5 + 0.1);
  if (iChunk.y - vTrait * 2.0 > 0.5) p.y += abs(p.z) * aPart.y * sin(iTint.w) * 0.6;
  else {
    p.x += aPart.y * sin(iTint.w) * 0.05;
    p.y += max(aPart.y * cos(iTint.w), 0.0) * 0.045;
  }
  float wide = 1.0 / sqrt(iForm.y);
  vec3 form = vec3(wide, iForm.y, wide);
  vWorld = pose(p * form * iForm.x) + iPos.xyz;
  vNormal = pose(normalize(aNormal / form));
  vShadow = (uLight * vec4(vWorld + vNormal * 0.03, 1.0)).xyz * 0.5 + 0.5;
  vTint = vec4(iTint.rgb, iForm.w);
  vRole = aPart.x;
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;
  const CREATURE_FS = HEAD + `
precision highp sampler2DShadow;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vShadow;
flat in vec4 vTint;
flat in float vRole;
flat in float vTrait;
uniform sampler2DShadow uShadow;
uniform vec3 uEye;
uniform vec3 uKey;
out vec4 outColour;
` + FINISH + `
void main() {
  // Camo: only every other dot is there, until something shows it up. Iron: steel, with its layer colour on the trim.
  bool camo = mod(vTrait, 2.0) > 0.5, iron = mod(floor(vTrait * 0.5), 2.0) > 0.5, seen = vTrait > 3.5;
  if (camo && !seen && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5) discard;
  vec3 N = normalize(vNormal), V = normalize(uEye - vWorld);
  vec3 tint = vTint.rgb, base = tint, emit = vec3(0.0);
  if (iron && vRole < 0.5) base = mix(vec3(0.33, 0.37, 0.43), tint, 0.16);
  else if (iron && vRole > 2.5 && vRole < 3.5) base = tint;
  else if (vRole > 3.5) { base = vec3(0.0); emit = tint * 3.2 + 0.4; }
  else if (vRole > 2.5) base = mix(tint, vec3(1.0, 0.92, 0.80), 0.68) * 0.75;
  else if (vRole > 1.5) { base = vec3(0.0); emit = vec3(1.9, 1.6, 0.9); }
  else if (vRole > 0.5) base = vec3(0.022, 0.018, 0.034);
  float sun = max(dot(N, uKey), 0.0) * textureLod(uShadow, vec3(vShadow.xy, vShadow.z - 0.001), 0.0);
  float rim = 1.0 - max(dot(N, V), 0.0);
  vec3 light = base * (vec3(1.0, 0.92, 0.84) * 2.2 * sun + mix(vec3(0.30, 0.22, 0.34), vec3(0.62, 0.66, 0.84), N.y * 0.5 + 0.5));
  light += (tint * 0.8 + 0.12) * rim * rim * rim * 0.8;
  light += vec3(iron ? 1.8 : 0.5) * pow(max(dot(N, normalize(uKey + V)), 0.0), iron ? 18.0 : 36.0) * sun;
  if (camo) light = mix(light, vec3(0.30, 0.62, 0.72), seen ? 0.12 : 0.3) + vec3(0.2, 0.75, 0.85) * rim * rim * (seen ? 0.9 : 0.35);
  light = mix(light + glowing(emit, 1.2), vec3(3.2), vTint.a);
  float shine = max(max(emit.r, max(emit.g, emit.b)), vTint.a * 3.2) * uExposure / 1.12;
  outColour = vec4(finish(light), clamp(shine * 0.25, 0.0, 1.0));
}`;

  // Darkens the ground under each enemy.
  const BLOB_VS = HEAD + `
layout(location = 0) in vec4 iSpot;
layout(location = 1) in float iDark;
uniform mat4 uViewProj;
out vec2 vQ;
flat out float vDark;
void main() {
  vQ = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vDark = iDark;
  gl_Position = uViewProj * vec4(iSpot.xyz + vec3(vQ.x, 0.0, vQ.y) * iSpot.w, 1.0);
}`;
  const BLOB_FS = HEAD + `
in vec2 vQ;
flat in float vDark;
out vec4 outColour;
void main() { outColour = vec4(vec3(1.0 - vDark * (1.0 - smoothstep(0.25, 1.0, length(vQ)))), 1.0); }`;

  // A strip between two points that always shows its flat side. iMore: far strength, 1 for a beam.
  const STRIP_VS = HEAD + `
layout(location = 0) in vec4 iFrom;
layout(location = 1) in vec4 iTo;
layout(location = 2) in vec4 iCol;
layout(location = 3) in vec2 iMore;
uniform mat4 uViewProj;
uniform vec3 uEye;
out float vAcross;
out float vPower;
flat out vec4 vCol;
void main() {
  float t = float(gl_VertexID & 1);
  vAcross = float(gl_VertexID >> 1) * 2.0 - 1.0;
  vec3 at = mix(iFrom.xyz, iTo.xyz, t);
  vec3 side = cross(iTo.xyz - iFrom.xyz, uEye - at);
  side /= max(length(side), 0.00001);
  vPower = mix(iCol.a, iMore.x, t);
  vCol = vec4(iCol.rgb, iMore.y);
  gl_Position = uViewProj * vec4(at + side * vAcross * mix(iFrom.w, iTo.w, t), 1.0);
}`;
  const STRIP_FS = HEAD + `
in float vAcross;
in float vPower;
flat in vec4 vCol;
out vec4 outColour;
void main() {
  float a = abs(vAcross), e = 1.0 - a, light = e * e, core = 0.0;
  if (vCol.a > 0.5) {
    // A beam: its white core, the colour round that and the wide haze, all in one strip.
    float c = max(1.0 - a / 0.3, 0.0);
    core = smoothstep(0.55, 0.8, c);
    light = c * c + 0.35 * light;
  }
  outColour = vec4((vCol.rgb * light * 1.3 + vec3(core)) * vPower, (light * 0.3 + core * 0.4) * vPower);
}`;

  // Blast waves. iMore: 0 a wave rolling over the ground, 1 a ring facing you, 2 a flash.
  const RING_VS = HEAD + `
layout(location = 0) in vec4 iSpot;
layout(location = 1) in vec4 iCol;
layout(location = 2) in vec2 iMore;
uniform mat4 uViewProj;
uniform vec3 uRight;
uniform vec3 uUp;
out vec2 vQ;
flat out vec4 vCol;
flat out float vStyle;
void main() {
  // Only as big as the wave has got by now, so no empty space is painted. Matches spreadOf() below.
  float left = 1.0 - iCol.a, front = mix(0.12, 0.93, 1.0 - left * left * left);
  float edge = iMore.x < 0.5 ? front + 0.16 : iMore.x < 1.5 ? front + 0.3 : 1.0;
  vQ = (vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0) * min(edge, 1.0);
  vCol = vec4(iCol.rgb * iMore.y, iCol.a);
  vStyle = iMore.x;
  vec3 o = iMore.x < 0.5 ? vec3(vQ.x, 0.0, vQ.y) : uRight * vQ.x + uUp * vQ.y;
  gl_Position = uViewProj * vec4(iSpot.xyz + o * iSpot.w, 1.0);
}`;
  const RING_FS = HEAD + `
in vec2 vQ;
flat in vec4 vCol;
flat in float vStyle;
out vec4 outColour;
void main() {
  float r = length(vQ), t = vCol.a, left = 1.0 - t;
  if (r >= 1.0) discard;
  float front = mix(0.12, 0.93, 1.0 - left * left * left), d = r - front, a;
  if (vStyle < 0.5) {
    a = exp(-abs(d) * 30.0) * 1.3;
    a += step(d, 0.0) * (0.22 + 0.18 * sin(d * 48.0)) * smoothstep(front - 0.5, front, r);
    a *= left;
  } else if (vStyle < 1.5) a = exp(-abs(d) * 15.0) * left * left;
  else { float soft = max(1.0 - r, 0.0); a = soft * soft * left; }
  a *= 1.0 - smoothstep(0.94, 1.0, r);
  outColour = vec4(vCol.rgb * a, a * 0.3 * min(max(vCol.r, max(vCol.g, vCol.b)), 1.0));
}`;

  // Shards. Each works out its own fall from where, when and how fast it was thrown.
  const SHARD_VS = HEAD + `
layout(location = 0) in vec4 iFrom;
layout(location = 1) in vec4 iPush;
layout(location = 2) in vec4 iCol;
uniform mat4 uViewProj;
uniform vec3 uKey;
uniform float uNow;
flat out vec3 vCol;
const vec3 BIT[6] = vec3[6](vec3(-0.9, 0.0, -0.5), vec3(0.8, 0.0, -0.7), vec3(0.2, 0.35, 0.3),
  vec3(-0.9, 0.0, -0.5), vec3(0.2, 0.35, 0.3), vec3(-0.3, 0.0, 1.0));
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  float id = float(gl_InstanceID) + 1.0, h1 = hash(id * 1.31), h2 = hash(id * 1.77 + 2.0), h3 = hash(id * 2.13 + 5.0);
  float age = uNow - iFrom.w, k = age / (0.5 + 0.3 * h1);
  vCol = vec3(0.0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (k < 0.0 || k > 1.0) return;
  vec3 at = iFrom.xyz + iPush.xyz * age * (1.0 - 0.35 * k);
  at.y = max(at.y - 4.6 * age * age, iCol.a + 0.02);
  vec3 axis = normalize(vec3(h1, h2, h3) - 0.5 + 0.001);
  float turn = h2 * 6.283 + age * (8.0 + 16.0 * h3), c = cos(turn), s = sin(turn);
  vec3 v = BIT[gl_VertexID] * iPush.w * (1.0 - k * k);
  v = v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
  vec3 n = vec3(0.0, 1.0, 0.0);
  n = n * c + cross(axis, n) * s + axis * dot(axis, n) * (1.0 - c);
  vCol = iCol.rgb * (0.7 + 1.6 * abs(dot(n, uKey)));
  gl_Position = uViewProj * vec4(at + v, 1.0);
}`;
  const SHARD_FS = HEAD + `
flat in vec3 vCol;
out vec4 outColour;
` + FINISH + 'void main() { outColour = vec4(finish(vCol), 0.0); }';

  // Numbers that float up. One instance is one letter, cut out of a sheet drawn once.
  // iBox: sideways from the middle, half as wide as it is (both in letter heights), strength, and 1 to be
  // drawn at exactly its size, however small.
  const NUMBER_VS = HEAD + `
layout(location = 0) in vec4 iSpot;
layout(location = 1) in vec4 iBox;
layout(location = 2) in vec4 iCell;
layout(location = 3) in vec3 iCol;
uniform mat4 uViewProj;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uPixel;
out vec2 vUv;
flat out vec4 vCol;
void main() {
  vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vUv = mix(iCell.xy, iCell.zw, vec2(q.x, 1.0 - q.y));
  vCol = vec4(iCol, iBox.z);
  float tall = iBox.w > 0.5 ? iSpot.w : max(iSpot.w, uPixel * 19.0); // still readable with the whole board in view
  vec3 o = uRight * (iBox.x + (q.x * 2.0 - 1.0) * iBox.y) + uUp * (q.y - 0.5);
  gl_Position = uViewProj * vec4(iSpot.xyz + o * tall, 1.0);
}`;
  const NUMBER_FS = HEAD + `
in vec2 vUv;
flat in vec4 vCol;
uniform sampler2D uAtlas;
out vec4 outColour;
void main() {
  vec4 c = texture(uAtlas, vUv);
  outColour = vec4(c.rgb * vCol.rgb, c.a) * vCol.a;
}`;

  // How far out a ring has light in it, as a share of its full size.
  function spreadOf(t, style) {
    const left = 1 - t;
    return style === 2 ? 1 : Math.min(1, 0.12 + 0.81 * (1 - left * left * left) + (style ? 0.3 : 0.16));
  }

  // Signs on the sheet that keep their own colours, each drawn round 0, 0 and 128 across.
  const SIGN_ART = {
    // The gold bolt over a unit whose Overdrive is ready.
    READY(g) {
      const haze = g.createRadialGradient(0, 0, 40, 0, 0, 61);
      haze.addColorStop(0, 'rgba(255, 190, 50, 0.75)'); haze.addColorStop(1, 'rgba(255, 170, 30, 0)');
      g.fillStyle = haze;
      g.beginPath(); g.arc(0, 0, 61, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#241703'; g.strokeStyle = '#ffbe33'; g.lineWidth = 9;
      g.beginPath(); g.arc(0, 0, 43, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#ffe08a';
      g.beginPath();
      for (const [x, y] of [[9, -33], [-19, 6], [-3, 6], [-9, 33], [20, -8], [4, -8]]) g.lineTo(x, y);
      g.closePath(); g.fill();
    },
    // The ring that spreads out from it.
    HALO(g) {
      g.strokeStyle = 'rgba(255, 180, 40, 0.4)'; g.lineWidth = 16;
      g.beginPath(); g.arc(0, 0, 49, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#ffce5c'; g.lineWidth = 7;
      g.beginPath(); g.arc(0, 0, 49, 0, Math.PI * 2); g.stroke();
    },
    // Two leaves over an enemy that grows its layers back.
    LEAF(g) {
      g.fillStyle = '#7dff9a'; g.strokeStyle = '#0d2415'; g.lineWidth = 9; g.lineJoin = 'round';
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(0, 38);
        g.bezierCurveTo(s * 8, 2, s * 20, -30, s * 48, -34); g.bezierCurveTo(s * 50, 4, s * 32, 32, 0, 38);
        g.closePath(); g.stroke(); g.fill();
      }
    },
    // A plain white strip, stretched and coloured into health and charge bars.
    BAR(g) { g.fillStyle = '#fff'; g.fillRect(-64, -14, 128, 28); },
    // One place on a unit that holds enemies: taken, and free.
    PIP(g) {
      g.fillStyle = '#0b0814'; g.fillRect(-58, -58, 116, 116);
      g.fillStyle = '#fff'; g.fillRect(-42, -42, 84, 84);
    },
    FREE(g) {
      g.fillStyle = 'rgba(11, 8, 20, 0.85)'; g.fillRect(-58, -58, 116, 116);
      g.strokeStyle = '#c3d0dc'; g.lineWidth = 15; g.strokeRect(-36, -36, 72, 72);
    },
    // The ring round a unit that is nearly down.
    ALARM(g) {
      g.strokeStyle = 'rgba(255, 50, 40, 0.35)'; g.lineWidth = 15;
      g.beginPath(); g.arc(0, 0, 50, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#ff5a4a'; g.lineWidth = 6;
      g.beginPath(); g.arc(0, 0, 50, 0, Math.PI * 2); g.stroke();
    },
    // Over a landmark while a unit is carried: nothing can stand here.
    CROSS(g) {
      g.lineCap = 'round';
      for (const [colour, wide] of [['#1a0d12', 36], ['#ff9b90', 19]]) {
        g.strokeStyle = colour; g.lineWidth = wide;
        g.beginPath(); g.moveTo(-34, -34); g.lineTo(34, 34); g.moveTo(34, -34); g.lineTo(-34, 34); g.stroke();
      }
    },
    // Over a Crowned Elite.
    CROWN(g) {
      const haze = g.createRadialGradient(0, 0, 10, 0, 0, 62);
      haze.addColorStop(0, 'rgba(255, 200, 60, 0.7)'); haze.addColorStop(1, 'rgba(255, 180, 30, 0)');
      g.fillStyle = haze; g.fillRect(-62, -62, 124, 124);
      outlined(g, 'M-38 28L-44 -20L-20 2L0 -36L20 2L44 -20L38 28Z', '#ffd24a', '#3a2204');
      g.fillStyle = '#ff5a7c'; for (const x of [-18, 0, 18]) { g.beginPath(); g.arc(x, 16, 5, 0, 7); g.fill(); }
    },
    // Over a sluice that can be thrown: a wheel with two arrows through it.
    VALVE(g) {
      g.fillStyle = '#06222e'; g.strokeStyle = '#5fdcff'; g.lineWidth = 9;
      g.beginPath(); g.arc(0, 0, 47, 0, 7); g.fill(); g.stroke();
      outlined(g, 'M-34 -4L-34 -20L10 -20L10 -32L34 -12L10 8L10 -4Z', '#d8f6ff', '#06222e');
      outlined(g, 'M34 20L34 36L-10 36L-10 46L-32 26L-10 8L-10 20Z', '#5fdcff', '#06222e');
    },
    // A coin over a landmark that still wants paying for.
    COIN(g) {
      g.fillStyle = '#ffc23a'; g.strokeStyle = '#3a2204'; g.lineWidth = 8;
      g.beginPath(); g.arc(0, 0, 42, 0, 7); g.fill(); g.stroke();
      outlined(g, 'M-7 -24L7 -24L7 -7L24 -7L24 7L7 7L7 24L-7 24L-7 7L-24 7L-24 -7L-7 -7Z', '#7a4a06', '#ffe08a');
    },
    // Closes in on whom an Ember Slinger is about to shoot: a broken ring with four teeth pointing inwards.
    AIM(g) {
      for (const [colour, wide] of [['rgba(30, 4, 8, 0.8)', 17], ['#ff3b46', 9]]) {
        g.strokeStyle = colour; g.lineWidth = wide; g.lineCap = 'butt';
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2;
          g.beginPath(); g.arc(0, 0, 45, a + 0.28, a + Math.PI / 2 - 0.28); g.stroke();
          g.beginPath(); g.moveTo(Math.cos(a) * 56, Math.sin(a) * 56); g.lineTo(Math.cos(a) * 30, Math.sin(a) * 30); g.stroke();
        }
      }
    },
    // ---- the signs that say what is what, all on the same round badge: red is trouble, blue is yours to
    // use, gold is the town's.
    // Over a door that opens next: somebody comes running out of it.
    ATTACK(g) {
      badge(g, '#c42233', '#ffd9d2');
      outlined(g, 'M-26 -32L-4 -32L-4 32L-26 32Z', '#4a0a12', '#ffd9d2', 5);
      outlined(g, 'M0 -9L14 -9L14 -24L38 0L14 24L14 9L0 9Z', '#fff', '#4a0a12', 6);
    },
    // And when Kites are among them.
    WING(g) {
      badge(g, '#1b6fc0', '#dff2ff');
      outlined(g, 'M0 -34L30 -2L0 20L-30 -2Z', '#fff', '#082743', 6);
      g.strokeStyle = '#082743'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -30); g.lineTo(0, 16); g.moveTo(-26, -2); g.lineTo(26, -2); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 20); g.quadraticCurveTo(14, 27, 2, 37); g.stroke();
    },
    // Over the star: keep this safe.
    KEEP(g) {
      badge(g, '#1b57b8', '#dff2ff');
      outlined(g, 'M0 -36L30 -25L28 6C25 22 12 31 0 38C-12 31 -25 22 -28 6L-30 -25Z', '#8fd0ff', '#082743', 5);
      outlined(g, 'M0 -22L5 -7L20 -2L5 3L0 20L-5 3L-20 -2L-5 -7Z', '#fff', '#082743', 4);
    },
    // Over a pit: shove them in here.
    PIT(g) {
      badge(g, '#0d6f86', '#bdf6ff');
      outlined(g, 'M-9 -36L9 -36L9 -8L24 -8L0 15L-24 -8L-9 -8Z', '#fff', '#04303b', 6);
      g.strokeStyle = '#bdf6ff'; g.lineWidth = 7; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-28, 26); g.quadraticCurveTo(-14, 16, 0, 26); g.quadraticCurveTo(14, 36, 28, 26); g.stroke();
    },
    // The two landmarks.
    LAMP(g) {
      badge(g, '#8a5a0c', '#ffe9b0');
      outlined(g, 'M-15 36L-9 -10L9 -10L15 36Z', '#fff', '#3a2204', 5);
      outlined(g, 'M-12 -10L-12 -26L0 -36L12 -26L12 -10Z', '#ffd24a', '#3a2204', 5);
      g.strokeStyle = '#ffe9b0'; g.lineWidth = 6; g.lineCap = 'round';
      for (const s of [-1, 1]) for (const y of [-28, -17, -6]) { g.beginPath(); g.moveTo(s * 20, y * 0.6 - 8); g.lineTo(s * 36, y - 4); g.stroke(); }
    },
    BELL(g) {
      badge(g, '#8a5a0c', '#ffe9b0');
      outlined(g, 'M0 -34C6 -34 8 -30 8 -27C22 -22 24 -8 24 4C24 14 28 18 32 23L-32 23C-28 18 -24 14 -24 4C-24 -8 -22 -22 -8 -27C-8 -30 -6 -34 0 -34Z', '#ffd24a', '#3a2204', 5);
      outlined(g, 'M-9 28L9 28C8 36 -8 36 -9 28Z', '#fff', '#3a2204', 4);
    },
    // Over an enemy that hides: most units cannot see it.
    HIDE(g) {
      badge(g, '#5b36a8', '#eadcff');
      outlined(g, 'M-36 0C-20 -24 20 -24 36 0C20 24 -20 24 -36 0Z', '#fff', '#1d0f3d', 5);
      g.fillStyle = '#1d0f3d'; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill();
      g.lineCap = 'round';
      for (const [colour, wide] of [['#1d0f3d', 18], ['#ff6d8c', 9]]) { g.strokeStyle = colour; g.lineWidth = wide; g.beginPath(); g.moveTo(-30, 30); g.lineTo(30, -30); g.stroke(); }
    },
    // Over one in iron: sharp things bounce off.
    ARMOR(g) {
      badge(g, '#56616e', '#f2f7ff');
      outlined(g, 'M0 -36L30 -26L28 6C25 22 12 31 0 38C-12 31 -25 22 -28 6L-30 -26Z', '#dfe8f2', '#1a2028', 6);
      g.strokeStyle = '#7d8a99'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, -28); g.lineTo(0, 29); g.moveTo(-26, -6); g.lineTo(26, -6); g.stroke();
      g.fillStyle = '#1a2028'; for (const [x, y] of [[-15, -18], [15, -18], [-13, 9], [13, 9]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
    },
    // A star that goes round the head of whoever slipped.
    DIZZY(g) { outlined(g, 'M0 -46L13 -16L46 -13L21 9L29 42L0 24L-29 42L-21 9L-46 -13L-13 -16Z', '#ffe25a', '#3a2204', 9); },
    // Over whoever got up confused and no longer knows the way.
    LOST(g) {
      badge(g, '#c77d0a', '#fff0b8');
      g.font = '900 84px Bahnschrift, "DIN Alternate", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#3a2204'; g.strokeText('?', 0, 6);
      g.fillStyle = '#fff'; g.fillText('?', 0, 6);
    },
    // Over a fork, where the enemies pick their own way: one road in, two out.
    FORK(g) {
      badge(g, '#c42233', '#ffd9d2');
      for (const [colour, wide] of [['#4a0a12', 21], ['#fff', 12]]) {
        g.strokeStyle = colour; g.lineWidth = wide; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(0, 36); g.lineTo(0, 8); g.lineTo(-22, -18); g.moveTo(0, 8); g.lineTo(22, -18); g.stroke();
      }
      for (const s of [-1, 1]) outlined(g, 'M' + s * 33 + ' -34L' + s * 32 + ' -8L' + s * 10 + ' -26Z', '#fff', '#4a0a12', 5);
    },
    // On the long roads: wind that hurries them along, and mist that hides them.
    WIND(g) {
      badge(g, '#147a86', '#d2fbff');
      g.lineCap = 'round';
      for (const [colour, wide] of [['#04303b', 16], ['#fff', 8]]) {
        g.strokeStyle = colour; g.lineWidth = wide;
        g.beginPath(); g.moveTo(-34, -10); g.lineTo(12, -10); g.arc(12, -21, 11, Math.PI / 2, -Math.PI * 0.8, true);
        g.moveTo(-34, 6); g.lineTo(28, 6); g.moveTo(-26, 21); g.lineTo(8, 21); g.stroke();
      }
    },
    MIST(g) {
      badge(g, '#5d6a86', '#eef3ff');
      g.lineCap = 'round';
      for (const [colour, wide] of [['#1d2436', 16], ['#fff', 8]]) {
        g.strokeStyle = colour; g.lineWidth = wide;
        for (const [y, half, shift] of [[-20, 20, -6], [-2, 30, 2], [17, 23, -3]]) {
          g.beginPath(); g.moveTo(shift - half, y); g.quadraticCurveTo(shift - half / 2, y - 9, shift, y); g.quadraticCurveTo(shift + half / 2, y + 9, shift + half, y); g.stroke();
        }
      }
    },
    // Over a unit a Surge would fill right now: two blue arrows going up.
    SURGE(g) {
      const haze = g.createRadialGradient(0, 0, 38, 0, 0, 62);
      haze.addColorStop(0, 'rgba(60, 170, 255, 0.8)'); haze.addColorStop(1, 'rgba(40, 140, 255, 0)');
      g.fillStyle = haze; g.fillRect(-62, -62, 124, 124);
      g.fillStyle = '#062c52'; g.strokeStyle = '#5cc4ff'; g.lineWidth = 9;
      g.beginPath(); g.arc(0, 0, 43, 0, 7); g.fill(); g.stroke();
      for (const y of [-27, 0]) outlined(g, 'M0 ' + y + 'L25 ' + (y + 23) + 'L10 ' + (y + 23) + 'L0 ' + (y + 14) + 'L-10 ' + (y + 23) + 'L-25 ' + (y + 23) + 'Z', '#dff4ff', '#5cc4ff', 3);
    },
    // Out of a Glass Harmonica.
    NOTE(g) { outlined(g, 'M-14 24L-14 -36L30 -46L30 12A13 10 0 1 1 20 3L20 -24L-4 -18L-4 24A13 10 0 1 1 -14 15Z', '#ffc2e6', '#4a1034', 8); },
    SOS(g) {
      g.fillStyle = '#e8374a'; g.strokeStyle = '#fff'; g.lineWidth = 8;
      g.beginPath(); g.rect(-54, -34, 108, 68); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.font = '800 52px Bahnschrift, "DIN Alternate", system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('SOS', 0, 4);
    },
    FIRE(g) {
      outlined(g, 'M0 -54C6 -28 40 -12 40 18C40 42 22 54 0 54C-22 54 -40 42 -40 18C-40 2 -30 -10 -20 -18C-20 -6 -16 0 -10 2C-14 -18 -8 -38 0 -54Z', '#ff7a2a', '#3a1204');
      outlined(g, 'M2 -6C6 10 20 16 20 30C20 42 12 48 0 48C-12 48 -20 42 -20 30C-20 20 -6 12 2 -6Z', '#ffe07a', '#ff7a2a');
    },
    CLAP(g) {
      for (const s of [-1, 1]) {
        g.save(); g.scale(s, 1); g.rotate(0.35);
        outlined(g, 'M6 44L4 -10L10 -44L19 -42L19 -14L25 -46L34 -43L31 -12L38 -34L46 -30L40 8L40 30L28 48Z', '#ffd29a', '#3a2010');
        g.restore();
      }
      g.strokeStyle = '#ffe08a'; g.lineWidth = 7; g.lineCap = 'round';
      for (const x of [-20, 0, 20]) { g.beginPath(); g.moveTo(x, -46); g.lineTo(x * 1.35, -58); g.stroke(); }
    },
    SKULL(g) {
      outlined(g, 'M0 -50C32 -50 46 -28 46 -6C46 10 38 20 28 26L28 46L-28 46L-28 26C-38 20 -46 10 -46 -6C-46 -28 -32 -50 0 -50Z', '#f2ecdf', '#1b1524');
      g.fillStyle = '#1b1524';
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 19, -4, 12, 14, 0, 0, 7); g.fill(); }
      g.beginPath(); g.moveTo(0, 10); g.lineTo(7, 23); g.lineTo(-7, 23); g.fill();
      for (const x of [-12, 0, 12]) g.fillRect(x - 2, 32, 4, 14);
    },
  };
  function outlined(g, path, fill, rim, wide = 9) {
    const shape = new Path2D(path);
    g.lineJoin = 'round'; g.lineWidth = wide; g.strokeStyle = rim; g.stroke(shape);
    g.fillStyle = fill; g.fill(shape);
  }
  // The round plate under a sign: a dark edge so it shows on pale roofs, then a light one, then its colour.
  function badge(g, fill, rim) {
    for (const [colour, r] of [['#0b0814', 61], [rim, 56], [fill, 49]]) { g.fillStyle = colour; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
  }
  // An element that waits on an enemy for another one to react with: its sign, cut out of a disc in its colour.
  TD.ELEMENTS.forEach(({ css }, k) => {
    SIGN_ART['PRIME' + k] = (g) => {
      g.fillStyle = css; g.strokeStyle = '#0b0814'; g.lineWidth = 12;
      g.beginPath(); g.arc(0, 0, 54, 0, 7); g.fill(); g.stroke();
      g.scale(3.3, 3.3); g.translate(-12, -12);
      g.fillStyle = '#0b0814'; g.fill(new Path2D(TD.SORTS[k].icon));
    };
  });
  // The crests are white, so that they can take their owner's colour.
  TD.CRESTS.forEach(({ path }, i) => {
    SIGN_ART['CREST' + i] = (g) => {
      g.scale(4.4, 4.4); g.translate(-12, -12);
      const shape = new Path2D(path);
      g.lineJoin = 'round'; g.lineWidth = 3.600; g.strokeStyle = '#0b0814'; g.stroke(shape);
      g.fillStyle = '#fff'; g.fill(shape, 'evenodd');
    };
  });

  // The sheet of letters: white with a dark rim. where: letter -> its cut-out, its half width
  // and how far to step on to the next one, in letter heights.
  function letterSheet() {
    const canvas = document.createElement('canvas'), wide = 2048, tall = 2048, line = 128;
    canvas.width = wide; canvas.height = tall;
    const g = canvas.getContext('2d'), where = {};
    g.font = '800 92px Bahnschrift, "DIN Alternate", "Avenir Next", "Roboto Condensed", system-ui, sans-serif';
    g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 18; g.strokeStyle = '#0b0814'; g.fillStyle = '#fff';
    let x = 0, y = 0;
    for (const text of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '-', '+', ...WORDS]) {
      const run = g.measureText(text).width, box = Math.ceil(run) + 24;
      if (x + box > wide) { x = 0; y += line; }
      g.strokeText(text, x + 12, y + line / 2 + 4);
      g.fillText(text, x + 12, y + line / 2 + 4);
      where[text] = { cell: [x / wide, y / tall, (x + box) / wide, (y + line) / tall], half: box / line / 2, step: (run + 2) / line };
      x += box;
    }
    x = Math.ceil(x / line) * line; // in step with the smaller copies of the sheet, so small signs stay crisp
    for (const [name, paint] of Object.entries(SIGN_ART)) {
      if (x + line > wide) { x = 0; y += line; }
      g.save();
      g.translate(x + line / 2, y + line / 2);
      paint(g);
      g.restore();
      where[name] = { cell: [x / wide, y / tall, (x + line) / wide, (y + line) / tall], half: 0.5, step: 1 };
      x += line;
    }
    // Only the middle of the strip, so a stretched bar has no soft ends.
    where.BAR.cell[0] += 24 / wide; where.BAR.cell[2] -= 24 / wide;
    return { canvas, where };
  }
  // The layer colours as they look on the letters: already screen colours, and a little paler.
  const onLetters = (light) => light.map((v) => 0.22 + 0.78 * Math.pow(v, 1 / 2.2));
  const CHIP = [1, 0.96, 0.88], LOSS = [1, 0.36, 0.30], GAIN = [0.55, 0.85, 1], SHOUT = [1, 0.86, 0.4];
  const HEAL = [0.55, 1, 0.62], DEW = [1, 0.93, 0.66], WHITE = [1, 1, 1];
  // What two elements say when they meet, each in a colour of its own.
  const REACTS = { steam: ['STEAM!', [0.93, 0.96, 1]], shatter: ['SHATTER!', [0.5, 1, 0.8]], freeze: ['FREEZE!', [0.45, 0.8, 1]], solar: ['FLARE!', [1, 0.66, 0.24]] };
  const SPARK = [1, 0.86, 0.5];
  // The bars under a unit: health, charge, and what lies behind them.
  const BAR_HP = [0.36, 0.95, 0.42], BAR_LOW = [1, 0.4, 0.3], BAR_SP = [1, 0.76, 0.2], BAR_WEAK = [0.62, 0.55, 0.42], BAR_BACK = [0.03, 0.035, 0.055];
  const PIP_HELD = [0.82, 0.93, 1], PIP_FULL = [1, 0.66, 0.22]; // places taken, and all of them taken

  class Swarm {
    constructor(gl, build, board) {
      this.gl = gl; this.board = board;
      this.prog = {
        creature: build(gl, CREATURE_VS, CREATURE_FS), blob: build(gl, BLOB_VS, BLOB_FS),
        strip: build(gl, STRIP_VS, STRIP_FS), ring: build(gl, RING_VS, RING_FS), shard: build(gl, SHARD_VS, SHARD_FS),
        number: build(gl, NUMBER_VS, NUMBER_FS),
      };
      const most = TD.Sim.MAX + 40; // a few more than can be alive, for those fading out
      this.packModels();
      this.crowd = this.list([4, 4, 4, 2], CROWD);
      this.letters = this.list([4, 4, 4, 3], NUMBERS * 6 + SIGNS);
      this.drawLetters();
      this.tints = TD.CREATURES.tiers.map(onLetters);
      this.heads = new Map(); // tile -> how its unit is shown; the renderer hands this over
      this.blobs = this.list([4, 1], most + 40); // and one under every unit
      this.strips = this.list([4, 4, 4, 2], BOLTS * TRAIL + BEAMS + SHELLS * TRAIL + LINES + ARCS * 12);
      this.ringList = this.list([4, 4, 2], RINGS + CHILLED + POOLS * 2);
      this.shards = this.list([4, 4, 4], SHARDS);
      for (let i = 0; i < SHARDS; i++) this.shards.data[i * 12 + 3] = -100;
      this.send(this.shards, 0, SHARDS);

      const pool = (size, blank) => Object.assign(Array.from({ length: size }, blank), { cursor: 0 });
      this.bolts = pool(BOLTS, () => ({ at: -100, life: 1, id: 0, a: [0, 0, 0], b: [0, 0, 0], colour: BLUE, hit: true }));
      this.beams = pool(BEAMS, () => ({ at: -100, life: BEAM_LIFE, wide: 1, a: [0, 0, 0], b: [0, 0, 0], colour: BLUE }));
      this.shells = pool(SHELLS, () => ({ at: -100, a: [0, 0, 0], b: [0, 0, 0], fruit: false }));
      this.lines = pool(LINES, () => ({ at: -100, id: 0, a: [0, 0, 0], b: [0, 0, 0], colour: BONE, size: 1 })); // harpoons on their ropes
      this.lastLine = null;
      this.pools = pool(POOLS, () => ({ at: -100, x: 0, z: 0, size: 1, life: 1 }));
      this.rings = pool(RINGS, () => ({ at: -100, life: 0.1, x: 0, y: 0, z: 0, size: 1, colour: BLUE, style: 0, power: 1 }));
      this.arcs = pool(ARCS, () => ({ at: -100, id: 0, tile: null }));
      this.numbers = pool(NUMBERS, () => ({ at: -100, x: 0, y: 0, z: 0, value: 0, sign: '', word: '', size: 1, colour: CHIP }));
      this.shardAt = 0; this.shardTop = 0; // top: how many have been used since the last quiet moment; only those are drawn
      this.shardLo = SHARDS; this.shardHi = 0; this.lastShard = -100;

      this.views = new Map(); // enemy id -> how it is shown right now
      this.units = [];
      this.origin = null;     // times are kept small so the graphics chip stays exact
      this.turn = 0;
      this.pixel = 0.02;      // how big one pixel is on the board, in tiles
      this.badge = 0.6;       // how big the gold bolts are, in tiles
      this.over = 1.4;        // where a unit ends, in tiles above its own
      this.spot = {}; this.p = [0, 0, 0]; this.q = [0, 0, 0];
      this.setBoard(board);
    }

    // Another map: whoever was walking about on the last one is gone.
    setBoard(board) {
      const goal = board.ofKind('goal')[0];
      this.board = board;
      this.goal = [goal.c + 0.5, goal.r + 0.5];
      this.landmarks = board.ofKind('blocked');
      this.pits = board.ofKind('pit');
      this.views.clear();
      for (const pool of [this.bolts, this.beams, this.shells, this.pools, this.rings, this.arcs, this.lines, this.numbers]) for (const one of pool) one.at = -100;
    }

    // Lays every model in one texture, two texels to a corner. A model becomes { from, count, wings }:
    // its chunks.
    packModels() {
      const gl = this.gl, parts = [];
      let from = 0;
      const pack = (data, wings) => {
        const model = { from, count: Math.ceil(data.length / 8 / CHUNK), wings };
        parts.push([from, data]);
        from += model.count;
        return model;
      };
      this.models = TD.CREATURES.models.map((layers, kind) => layers.map((data) => pack(data, kind === KITE ? 1 : 0)));
      this.boltModel = pack(TD.CREATURES.bolt, 0);
      this.shellModel = pack(TD.CREATURES.shell, 0);
      this.fruitModel = pack(TD.CREATURES.banana, 0);
      this.harpoonModel = pack(TD.CREATURES.harpoon, 0);
      const rows = Math.ceil(from * CHUNK * 2 / SHEET), all = new Float32Array(SHEET * rows * 4);
      for (const [first, data] of parts) all.set(data, first * CHUNK * 8);
      this.modelSheet = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.modelSheet);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SHEET, rows, 0, gl.RGBA, gl.FLOAT, all);
      for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    }

    drawLetters() {
      const gl = this.gl, { canvas, where } = letterSheet();
      this.where = where;
      this.letterMap = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.letterMap);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    }

    // A growing list of instances in one buffer.
    list(sizes, capacity) {
      const gl = this.gl, floats = sizes.reduce((a, b) => a + b, 0), data = new Float32Array(capacity * floats);
      const vao = gl.createVertexArray();
      let slot = 0;
      gl.bindVertexArray(vao);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      let offset = 0;
      for (const size of sizes) {
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot, size, gl.FLOAT, false, floats * 4, offset);
        gl.vertexAttribDivisor(slot++, 1);
        offset += size * 4;
      }
      gl.bindVertexArray(null);
      return { vao, buffer, data, floats, capacity, count: 0 };
    }

    // Copies instances from..to of a list to the graphics chip.
    send(list, from, to) {
      const gl = this.gl;
      if (to <= from) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, list.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, from * list.floats * 4, list.data, from * list.floats, (to - from) * list.floats);
    }

    // traits: 1 Camo, 2 iron, 4 shown up.
    creature(model, x, y, z, yaw, size, stretch, bank, flash, tint, step, traits) {
      const list = this.crowd, d = list.data;
      if (list.count + model.count > list.capacity) return;
      for (let c = 0; c < model.count; c++) {
        const i = list.count++ * 14;
        d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = yaw;
        d[i + 4] = size; d[i + 5] = stretch; d[i + 6] = bank; d[i + 7] = flash;
        d[i + 8] = tint[0]; d[i + 9] = tint[1]; d[i + 10] = tint[2]; d[i + 11] = step;
        d[i + 12] = model.from + c; d[i + 13] = model.wings + (traits || 0) * 2;
      }
    }

    // A number floats up. Several at once in one spot add up to a single bigger one.
    number(x, y, z, value, colour, size, sign, word) {
      if (!this.wantNumbers || !(value > 0 || word)) return;
      if (!word) {
        for (const n of this.numbers) {
          if (n.word || n.colour !== colour || this.now - n.at > 0.16 || Math.hypot(n.x - x, n.z - z) > 0.5) continue;
          n.value += value;
          n.size = Math.min(n.size + size * 0.06, size * 1.6);
          return;
        }
      }
      Object.assign(this.take(this.numbers), { at: this.now, x, y, z, value, colour, size, sign: sign || '', word: word || '' });
    }

    say(x, y, z, reaction) { this.number(x, y, z, 0, REACTS[reaction][1], 0.38, '', REACTS[reaction][0]); }

    strip(a, b, wa, wb, colour, pa, pb, beam) {
      const s = this.strips;
      if (s.count >= s.capacity) return;
      const d = s.data, i = s.count++ * 14;
      d[i] = a[0]; d[i + 1] = a[1]; d[i + 2] = a[2]; d[i + 3] = wa;
      d[i + 4] = b[0]; d[i + 5] = b[1]; d[i + 6] = b[2]; d[i + 7] = wb;
      d[i + 8] = colour[0]; d[i + 9] = colour[1]; d[i + 10] = colour[2]; d[i + 11] = pa;
      d[i + 12] = pb; d[i + 13] = beam;
    }

    // ---- things that start something ---------------------------------------
    take(pool) { const one = pool[pool.cursor]; pool.cursor = (pool.cursor + 1) % pool.length; return one; }

    ring(x, y, z, size, life, colour, style, power, delay) {
      Object.assign(this.take(this.rings), { at: this.now + (delay || 0), life, x, y, z, size, colour, style, power });
    }

    shatter(x, y, z, ground, count, spread, colour) {
      const d = this.shards.data;
      if (this.now - this.lastShard >= SHARD_LIFE) this.shardAt = this.shardTop = 0; // all have landed: start over
      for (let n = 0; n < count; n++) {
        const i = this.shardAt * 12, a = Math.random() * Math.PI * 2, out = (0.5 + Math.random()) * spread;
        d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = this.now;
        d[i + 4] = Math.cos(a) * out; d[i + 5] = 1 + Math.random() * 1.7; d[i + 6] = Math.sin(a) * out;
        d[i + 7] = 0.035 + Math.random() * 0.04;
        const pale = Math.random() < 0.25 ? 0.6 : 0; // some shards catch the light
        for (let k = 0; k < 3; k++) d[i + 8 + k] = colour[k] + (1 - colour[k]) * pale;
        d[i + 11] = ground;
        this.shardLo = Math.min(this.shardLo, this.shardAt);
        this.shardHi = Math.max(this.shardHi, this.shardAt + 1);
        this.shardTop = Math.max(this.shardTop, this.shardAt + 1);
        this.shardAt = (this.shardAt + 1) % SHARDS;
      }
      this.lastShard = this.now;
    }

    // Where a unit's shot leaves it: the end of its barrel, wherever that points right now.
    muzzle(tile, dir, out) {
      const view = this.heads.get(tile), [dx, dz] = TD.DIRS[dir], turn = view ? view.head : Math.atan2(-dz, dx);
      out[0] = tile.c + 0.5 + Math.cos(turn) * MUZZLE;
      out[1] = tile.height + MUZZLE_UP;
      out[2] = tile.r + 0.5 - Math.sin(turn) * MUZZLE;
      return out;
    }

    // How high the floor is at a spot.
    floorAt(x, z) { const tile = this.board.at(Math.floor(x), Math.floor(z)); return tile ? tile.height : 0; }

    // A unit lets its charge go: each kind in its own way, all of them loudly.
    burstOut(unit) {
      const { tile, type, colour } = unit, [dx, dz] = TD.DIRS[unit.dir], x = tile.c + 0.5, z = tile.r + 0.5, y = tile.height;
      this.number(x, y + 1.45, z, 0, SHOUT, 0.42, '', 'OVERDRIVE');
      this.ring(x, y + 0.05, z, 1.5, 0.5, GOLD, 0, 1.6);
      this.ring(x, y + 0.8, z, 0.9, 0.22, colour, 2, 1.8);
      this.shatter(x, y + 0.6, z, y, 16, 1.3, GOLD);
      if (type === T.lamplighter) {
        // A flare goes up, and its light rolls over the whole town.
        this.ring(x, y + 1.3, z, 1.1, 0.5, WARM, 2, 2.2);
        for (let i = 0; i < 3; i++) this.ring(x, y + 0.08, z, 2.4 + i * 2.4, 0.8, i % 2 ? GOLD : WARM, 0, 1.4, i * 0.1);
        this.shatter(x, y + 1.2, z, 0, 20, 2, WARM);
      } else if (type === T.lookout) {
        const b = this.take(this.beams);
        this.muzzle(tile, unit.dir, b.a);
        b.b[0] = x + dx * TD.Sim.DRIVE_REACH; b.b[1] = 0.45; b.b[2] = z + dz * TD.Sim.DRIVE_REACH;
        b.at = this.now; b.colour = colour; b.wide = 4.2; b.life = 0.6;
        for (let i = 1; i < 7; i++) this.ring(x + dx * i, 0.3, z + dz * i, 0.8, 0.35, i % 2 ? colour : GOLD, 1, 1.2, i * 0.025);
      } else if (type === T.bulwark) {
        for (let i = 1; i < 4; i++) {
          this.ring(x + dx * i, 0.22, z + dz * i, 1.5 + i * 0.25, 0.5, i % 2 ? colour : WARM, 0, 1.9, (i - 1) * 0.09);
          this.shatter(x + dx * i, 0.15, z + dz * i, 0, 14, 1.4, i % 2 ? colour : WARM);
        }
      } else if (type === T.mortar) this.ring(x, y + 0.9, z, 0.7, 0.4, EMBER, 2, 2);
      else if (type === T.banana) {
        // A fountain of yellow, and a ring for every row it is about to cover.
        this.ring(x, y + 1, z, 1, 0.4, YELLOW, 2, 2.2);
        for (let i = 1; i <= unit.stats.deep + 1; i++) this.ring(x + dx * i, 0.24, z + dz * i, 1.5, 0.5, i % 2 ? YELLOW : GOLD, 0, 1.5, i * 0.08);
        this.shatter(x, y + 1, z, 0, 30, 2, YELLOW);
      } else if (type === T.harpooner) {
        this.ring(x + dx * 0.5, y + 0.8, z + dz * 0.5, 1.1, 0.35, BONE, 2, 2.2);
        for (let i = 0; i < 3; i++) this.ring(x, y + 0.06, z, 1.4 + i * 0.9, 0.6, i % 2 ? BONE : SEA, 0, 1.6, i * 0.09);
        this.shatter(x, y + 0.7, z, y, 20, 1.7, [0.6, 0.9, 1]);
      } else if (type === T.harmonica) {
        // Sound made visible: wide rosy rings, and a note over everybody it cheers on.
        for (let i = 0; i < 4; i++) this.ring(x, y + 0.08 + i * 0.12, z, 2 + i * 1.1, 0.8, i % 2 ? GOLD : ROSE, 0, 1.6, i * 0.1);
        for (const { tile: other } of this.units) {
          if (other === tile || Math.max(Math.abs(other.c - tile.c), Math.abs(other.r - tile.r)) > unit.stats.deep) continue;
          this.number(other.c + 0.5, other.height + 1.3, other.r + 0.5, 0, WHITE, 0.42, '', 'NOTE');
          this.ring(other.c + 0.5, other.height + 0.06, other.r + 0.5, 1, 0.5, ROSE, 0, 1.4, 0.15);
        }
      }
      else if (type === T.tide) {
        // A wall of water, three tiles wide, rolling down the lane.
        for (let i = 0; i <= unit.stats.deep + 2; i++) {
          for (const side of [-0.8, 0, 0.8]) this.ring(x + dx * i - dz * side, 0.24, z + dz * i + dx * side, 1.1, 0.55, i % 2 ? SEA : FROST, 0, 1.5, i * 0.07);
          this.shatter(x + dx * i, 0.3, z + dz * i, 0, 10, 1.6, i % 2 ? SEA : [0.7, 0.92, 1]);
        }
      } else {
        for (let i = 1; i <= unit.stats.deep + 1; i++) this.ring(x + dx * i, 0.24, z + dz * i, 1.7, 0.7, FROST, 0, 1.7, i * 0.06);
        this.shatter(x + dx * 1.5, 0.6, z + dz * 1.5, 0, 26, 1.8, [0.6, 0.9, 1]);
      }
    }

    // An Overdrive let go before its ring was full: a puff next to the real thing. share: how strong it is.
    puffOut(unit, share) {
      const { tile, type, colour } = unit, [dx, dz] = TD.DIRS[unit.dir], x = tile.c + 0.5, z = tile.r + 0.5, y = tile.height;
      this.number(x, y + 1.3, z, 0, CHIP, 0.3, '', 'EARLY!');
      this.ring(x, y + 0.06, z, 0.8 + share, 0.35, colour, 0, 1.1);
      this.ring(x, y + 0.8, z, 0.5, 0.18, colour, 2, 1.2);
      this.shatter(x, y + 0.6, z, y, 5, 0.9, GOLD);
      if (type === T.lookout) {
        const b = this.take(this.beams);
        this.muzzle(tile, unit.dir, b.a);
        b.b[0] = x + dx * TD.Sim.DRIVE_REACH; b.b[1] = 0.45; b.b[2] = z + dz * TD.Sim.DRIVE_REACH;
        b.at = this.now; b.colour = colour; b.wide = 1.3; b.life = 0.35;
      } else if (type !== T.mortar && type !== T.banana && type !== T.harpooner) {
        for (let i = 1; i < 4; i++) this.ring(x + dx * i, 0.22, z + dz * i, 1, 0.35, colour, 0, 1, (i - 1) * 0.07);
      }
    }

    happen(event) {
      const v = this.views.get(event.id), now = this.now;
      if (event.type === 'blast') {
        // The little ones out of a Cluster Pot come by the dozen, on top of each other: a small flash will do.
        const { x, z, size } = event, y = this.floorAt(x, z), big = size > 0.65;
        this.ring(x, y + 0.06, z, size * 1.15, 0.4, EMBER, 0, 1.7);
        this.ring(x, y + 0.25, z, size * (big ? 0.9 : 0.55), 0.18, WARM, 2, 1.5);
        this.shatter(x, y + 0.12, z, y, big ? 14 : 6, 1.5, EMBER);
      } else if (event.type === 'ember') {
        Object.assign(this.take(this.pools), { at: now, x: event.x, z: event.z, size: event.size, life: event.life || 1 });
      } else if (event.type === 'steam') {
        const { x, z, size } = event, y = this.floorAt(x, z);
        this.say(x, y + 1, z, 'steam');
        this.ring(x, y + 0.06, z, size * 1.2, 0.5, STEAM, 0, 1.5);
        for (let i = 0; i < 3; i++) this.ring(x + (i - 1) * 0.25, y + 0.35 + i * 0.2, z + (1 - i) * 0.2, size * 0.7, 0.4, STEAM, 2, 1, i * 0.06);
        this.shatter(x, y + 0.2, z, y, 10, 1.2, EMBER);
      } else if (event.type === 'solar') {
        // A small sun: a flash, rays of light over the ground, and sparks that fall for a while.
        const { x, z, size } = event, y = this.floorAt(x, z);
        this.say(x, y + 1, z, 'solar');
        this.ring(x, y + 0.5, z, size * 1.1, 0.3, GOLD, 2, 2);
        this.ring(x, y + 0.06, z, size * 1.2, 0.5, EMBER, 0, 1.7);
        this.ring(x, y + 0.07, z, size * 1.7, 0.6, GOLD, 0, 1, 0.07);
        this.shatter(x, y + 0.4, z, y, 12, 1.5, SPARK);
      } else if (event.type === 'surge') {
        const { tile } = event, x = tile.c + 0.5, z = tile.r + 0.5, y = tile.height;
        this.number(x, y + 0.75, z, 0, GAIN, 0.34, '', 'SURGE!'); // under the gold bolt of a full ring
        for (let i = 0; i < 3; i++) this.ring(x, y + 0.06 + i * 0.3, z, 0.9 - i * 0.16, 0.34, i % 2 ? WARM : BLUE, 0, 1.6, i * 0.07);
        this.shatter(x, y + 0.5, z, y, 8, 0.9, [0.5, 0.85, 1]);
      } else if (event.type === 'thud') {
        const { x, z, size } = event, y = this.floorAt(x, z);
        this.ring(x, y + 0.06, z, size * 1.2, 0.45, GOLD, 0, 1.6);
        this.ring(x, y + 0.07, z, size * 0.8, 0.3, WARM, 0, 1.2, 0.04);
        this.shatter(x, y + 0.1, z, y, 10, 1.3, WARM);
      } else if (event.type === 'splash') {
        const { x, z } = event;
        this.number(x, 0.7, z, 0, GAIN, 0.42, '', 'SPLASH!');
        for (let i = 0; i < 3; i++) this.ring(x, -0.5, z, 0.9 + i * 0.3, 0.5, SEA, 0, 1.6, i * 0.1);
        this.shatter(x, -0.2, z, -0.6, 22, 0.9, [0.5, 0.85, 1]);
      } else if (event.type === 'shatter' || event.type === 'freeze') {
        if (!v) return;
        const ice = event.type === 'freeze';
        this.say(v.x, v.mid + 0.7, v.z, event.type);
        this.ring(v.x, v.mid, v.z, ice ? 0.9 : 0.75, 0.35, ice ? FROST : NIGHT, 1, 1.5);
        this.shatter(v.x, v.mid, v.z, v.ground, 14, ice ? 0.8 : 1.6, ice ? [0.65, 0.92, 1] : [0.55, 1, 0.85]);
      } else if (event.type === 'spring') {
        // A trap goes off under somebody: sparks off the coals, a splash, chips of glass. The last of it
        // leaves with a ring.
        const { tile } = event, x = tile.c + 0.5, z = tile.r + 0.5, y = tile.height, kind = event.id >> 6;
        const colour = kind === 0 ? EMBER : kind === 1 ? [0.5, 0.85, 1] : [0.55, 1, 0.85];
        this.shatter(x, y + 0.08, z, y, kind === 1 ? 5 : 4, kind === 1 ? 0.7 : 1, colour);
        if (kind === 1) this.ring(x, y + 0.04, z, 0.7, 0.35, SEA, 0, 1.1);
        if (!(event.id & 63)) this.ring(x, y + 0.05, z, 1.1, 0.45, colour, 0, 1.3);
      } else if (event.type === 'slipup') {
        // Somebody steps on a peel: up go the feet.
        if (!v) return;
        v.slipAt = now;
        if (now - (this.whoops || -9) > 0.35) { this.whoops = now; this.number(v.x, v.mid + 0.75, v.z, 0, SHOUT, 0.3, '', 'WHOOPS!'); }
        this.ring(v.x, v.ground + 0.06, v.z, 0.75, 0.4, YELLOW, 0, 1.3);
        this.shatter(v.x, v.ground + 0.1, v.z, v.ground, 4, 0.9, YELLOW);
      } else if (event.type === 'astray') {
        if (!v) return;
        v.lostAt = now;
        if (now - (this.strayed || -9) > 0.6) { this.strayed = now; this.number(v.x, v.mid + 1, v.z, 0, [1, 0.8, 0.35], 0.26, '', 'WRONG WAY!'); }
      } else if (event.type === 'aim') {
        Object.assign(this.take(this.arcs), { at: now, id: event.id, tile: event.tile });
      } else if (event.type === 'crown') {
        if (v) this.ring(v.x, v.mid, v.z, 1.4, 0.7, GOLD, 1, 1.6);
      } else if (event.type === 'assist' || event.type === 'save' || event.type === 'link') {
        const { tile } = event, x = tile.c + 0.5, z = tile.r + 0.5, y = tile.height;
        this.number(x, y + (event.type === 'link' ? 1.85 : 1.35), z, 0, event.type === 'save' ? HEAL : SHOUT, event.type === 'assist' ? 0.26 : 0.4, '',
          event.type === 'assist' ? 'ASSIST' : event.type === 'save' ? 'SAVED!' : 'LINKED!');
        this.ring(x, y + 0.06, z, event.type === 'assist' ? 0.8 : 1.6, 0.5, event.type === 'save' ? LEAF : GOLD, 0, 1.4);
        if (event.type === 'link') for (const { tile: other, colour } of this.units) { // a ring runs to everyone who is part of it
          if (other !== tile) this.ring(other.c + 0.5, other.height + 0.06, other.r + 0.5, 1, 0.5, colour, 0, 1.2, 0.08);
        }
      } else if (event.type === 'starflare') {
        const [x, z] = this.goal;
        this.number(x, 1.7, z, 0, GAIN, 0.7, '', 'STAR FLARE!');
        for (let i = 0; i < 4; i++) this.ring(x, 0.3, z, 2 + i * 1.4, 0.8, i % 2 ? BLUE : WARM, 0, 2, i * 0.09);
        this.ring(x, 0.7, z, 2.2, 0.4, BLUE, 2, 2.4);
        this.shatter(x, 0.7, z, 0, 50, 2.6, [0.4, 0.8, 1]);
      } else if (event.type === 'bell') {
        const { tile } = event;
        for (let i = 0; i < 5; i++) this.ring(tile.c + 0.5, 0.5, tile.r + 0.5, 3 + i * 2.4, 1.2, i % 2 ? SEA : FROST, 0, 1.4, i * 0.12);
      } else if (event.type === 'sluice' || event.type === 'built') {
        const { tile } = event, x = tile.c + 0.5, z = tile.r + 0.5, y = tile.height, done = event.type === 'built' && event.id % 2;
        this.ring(x, y + 0.08, z, done ? 3.4 : 1.2, done ? 0.9 : 0.45, event.type === 'sluice' ? SEA : GOLD, 0, 1.7);
        this.shatter(x, y + 0.5, z, y, done ? 40 : 10, 1.4, event.type === 'sluice' ? [0.6, 0.9, 1] : GOLD);
      } else if (event.type === 'clock') {
        for (let i = 0; i < 4; i++) this.ring(this.board.cols / 2, 0.5, this.board.rows / 2, 5 + i * 1.6, 1.3, i % 2 ? GOLD : FROST, 0, 1.3, i * 0.12);
      } else if (event.type === 'wound' || event.type === 'heal' || event.type === 'dew' || event.type === 'coin' || event.type === 'fall') {
        // Things that happen to a unit itself.
        const { tile } = event, x = tile.c + 0.5, z = tile.r + 0.5, y = tile.height;
        if (event.type === 'wound') {
          this.number(x, y + 0.95, z, event.id, LOSS, 0.32, '-');
          this.ring(x, y + 0.4, z, 0.36, 0.14, RED, 2, 1);
        } else if (event.type === 'heal') {
          this.number(x, y + 1.05, z, event.id, HEAL, 0.32, '+');
          this.ring(x, y + 0.06, z, 0.75, 0.5, LEAF, 0, 1);
        } else if (event.type === 'coin') {
          this.number(x + 0.35, y + 1.05, z, event.id, GOLD, 0.34, '+');
        } else if (event.type === 'dew') {
          this.number(x, y + 1.35, z, event.id, DEW, 0.38, '+');
          this.ring(x, y + 1, z, 0.5, 0.25, WARM, 2, 1.4);
        } else {
          this.number(x, y + 1.1, z, 0, LOSS, 0.42, '', 'DOWN!');
          this.shatter(x, y + 0.4, z, y, 24, 1.5, WARM);
          this.ring(x, y + 0.06, z, 1.5, 0.5, RED, 0, 1.6);
          this.ring(x, y + 0.5, z, 0.8, 0.2, WARM, 2, 1.4);
        }
      } else if (event.type === 'clink' || event.type === 'slip') {
        if (!v) return;
        const slip = event.type === 'slip';
        if (now - (v.saidAt || -9) > 0.7) {
          v.saidAt = now;
          this.number(v.x, v.mid + 0.55, v.z, 0, slip ? LOSS : CHIP, slip ? 0.3 : 0.24, '', slip ? 'SLIPPED!' : 'CLINK');
        }
        this.ring(v.x, v.mid + 0.1, v.z, 0.26, 0.14, slip ? RED : WARM, slip ? 1 : 2, 1.2);
        // Sparks off metal, in white gold.
        if (!slip && now - (v.sparkAt || -9) > 0.09) { v.sparkAt = now; this.shatter(v.x, v.mid + 0.12, v.z, v.ground, 5, 1.15, SPARK); }
      } else if (event.type === 'pop') {
        if (!v) return;
        const colour = TD.CREATURES.tiers[event.tier], kind = event.kind, big = isHuge(kind);
        this.shatter(v.x, v.mid, v.z, v.ground, BITS[kind], big ? 1.7 : 1, colour);
        this.ring(v.x, v.mid, v.z, big ? 1.3 : 0.34 + 0.07 * event.tier, big ? 0.45 : 0.26, colour, 1, 1.1);
        if (kind === 1 && event.tier === 3) {
          // The shield goes with a bang that others feel.
          this.ring(v.x, 0.06, v.z, TD.Sim.BURST_REACH * 1.15, 0.42, colour, 0, 1.6, 0.05);
          this.ring(v.x, v.mid, v.z, 0.7, 0.16, [1, 0.8, 0.5], 2, 1.4);
          this.shatter(v.x, v.mid, v.z, 0, 10, 1.9, colour);
        }
        if (big) {
          this.ring(v.x, 0.06, v.z, event.dead ? 2.6 : 1.7, 0.6, colour, 0, 1.4);
          if (kind === SHIP) { // it comes apart in the air
            for (let i = 0; i < 3; i++) this.ring(v.x + (i - 1) * 0.45, v.mid + (i % 2) * 0.2, v.z + (1 - i) * 0.35, 0.9, 0.3, i % 2 ? WARM : EMBER, 2, 1.6, i * 0.07);
            this.shatter(v.x, v.mid, v.z, 0, event.dead ? 60 : 20, 2.4, WARM);
          }
          this.number(v.x, v.mid + 0.95, v.z, 0, this.tints[event.tier], 0.62, '', 'BREAK!');
        }
        this.number(v.x, v.mid + 0.3, v.z, event.n, this.tints[event.tier], kind === 1 ? 0.36 : big ? 0.44 : 0.3);
        v.hitAt = v.flashAt = now; v.flash = 1;
        if (event.dead) this.views.delete(event.id);
      } else if (event.type === 'hurt') {
        // Tough layers blink when hit, but never stay white.
        if (v) this.number(v.x, v.mid + 0.3, v.z, event.n, CHIP, 0.26);
        if (!v || now - v.flashAt < 0.14) return;
        v.flashAt = now; v.flash = 0.55;
        if (now - v.hitAt > 0.2) v.hitAt = now - 0.08;
      } else if (['bolt', 'rail', 'slam', 'jab', 'pulse', 'lob', 'drive', 'gust', 'toss', 'harpoon', 'chime'].includes(event.type)) {
        const unit = this.units.find((u) => u.tile === event.tile);
        if (!unit) return;
        const [dx, dz] = TD.DIRS[unit.dir], tile = event.tile;
        if (event.type === 'drive') { if (event.id < 100) this.puffOut(unit, event.id / 100); else this.burstOut(unit); return; }
        if (event.type === 'gust') {
          for (let i = 1; i <= unit.stats.deep; i++) this.ring(tile.c + 0.5 + dx * i, 0.22, tile.r + 0.5 + dz * i, 0.85, 0.3, SEA, 0, 1.2, (i - 1) * 0.06);
          this.ring(tile.c + 0.5 + dx * 0.45, tile.height + 0.5, tile.r + 0.5 + dz * 0.45, 0.45, 0.16, FROST, 2, 1.2);
          return;
        }
        if (event.type === 'chime') {
          // The glass sings: two thin rings as far as it is heard, and now and then a note.
          const x = tile.c + 0.5, z = tile.r + 0.5, far = unit.stats.deep + 0.5;
          for (let i = 0; i < 2; i++) this.ring(x, tile.height + 0.1, z, far * 1.1, 0.9, i ? GOLD : ROSE, 1, 0.75, i * 0.16);
          this.ring(x, tile.height + 0.9, z, 0.5, 0.25, ROSE, 2, 1.4);
          if (event.id) this.number(x, tile.height + 1.25, z, 0, WHITE, 0.3, '', 'NOTE');
          return;
        }
        if (event.type === 'toss') {
          const s = this.take(this.shells);
          s.at = now; s.fruit = true;
          s.a[0] = tile.c + 0.5 + dx * 0.2; s.a[1] = tile.height + 0.95; s.a[2] = tile.r + 0.5 + dz * 0.2;
          s.b[0] = event.x; s.b[1] = this.floorAt(event.x, event.z) + 0.06; s.b[2] = event.z;
          this.ring(s.a[0], s.a[1], s.a[2], 0.34, 0.14, YELLOW, 2, 1.4);
          this.ring(event.x, s.b[1], event.z, 0.5, TD.Sim.FLIGHT, YELLOW, 1, 0.14);
          return;
        }
        if (event.type === 'lob') {
          const s = this.take(this.shells);
          s.at = now; s.fruit = false;
          s.a[0] = tile.c + 0.5 + dx * 0.15; s.a[1] = tile.height + 0.85; s.a[2] = tile.r + 0.5 + dz * 0.15;
          s.b[0] = event.x; s.b[1] = this.floorAt(event.x, event.z) + 0.08; s.b[2] = event.z;
          this.ring(s.a[0], s.a[1], s.a[2], 0.4, 0.16, EMBER, 2, 1.6);
          this.ring(event.x, s.b[1], event.z, unit.stats.blast || 0.7, TD.Sim.FLIGHT, EMBER, 1, 0.12); // where it will land
          return;
        }
        if (event.type === 'pulse') {
          for (let i = 1; i <= unit.stats.deep; i++) this.ring(tile.c + 0.5 + dx * i, 0.24, tile.r + 0.5 + dz * i, 1.15, 0.6, FROST, 0, 0.55, (i - 1) * 0.1);
          this.ring(tile.c + 0.5 + dx * 0.35, tile.height + 0.68, tile.r + 0.5 + dz * 0.35, 0.4, 0.2, FROST, 2, 1.3);
          return;
        }
        if (event.type === 'jab') {
          const x = tile.c + 0.5 + dx * 0.5, z = tile.r + 0.5 + dz * 0.5, burning = !unit.stats.sharp;
          this.ring(x, tile.height + 0.35, z, 0.34, 0.14, burning ? EMBER : WARM, 2, 1.3);
          if (burning) for (let i = 1; i <= unit.stats.deep; i++) this.ring(tile.c + 0.5 + dx * i, 0.2, tile.r + 0.5 + dz * i, 0.9, 0.35, EMBER, 0, 1, i * 0.06);
          return;
        }
        if (event.type === 'slam') {
          // It stands on the lane itself now, so the wave starts at its shield.
          const x = tile.c + 0.5 + dx * 0.5, z = tile.r + 0.5 + dz * 0.5;
          this.ring(x, 0.235, z, 1.6, 0.42, unit.colour, 0, 1.5);
          if (unit.stats.deep > 1) this.ring(x + dx * 1.2, 0.235, z + dz * 1.2, 1.6, 0.42, unit.colour, 0, 1.3, 0.08);
          this.ring(x, 0.24, z, 1.25, 0.4, [1, 0.95, 0.85], 0, 0.5, 0.07);
          this.ring(tile.c + 0.5 + dx * 0.35, tile.height + 0.3, tile.r + 0.5 + dz * 0.35, 0.45, 0.14, unit.colour, 2, 1.2);
          return;
        }
        if (!v) return;
        if (event.type === 'harpoon') {
          // Out it goes on its rope. The ones behind the first are reached from there, not from the unit.
          const one = this.take(this.lines), last = this.lastLine, on = last && last.tile === tile && last.at === now && last.id !== event.id;
          if (on) for (let k = 0; k < 3; k++) one.a[k] = last.b[k]; else this.muzzle(tile, unit.dir, one.a);
          one.b[0] = v.x; one.b[1] = v.mid; one.b[2] = v.z;
          one.at = now; one.id = event.id; one.tile = tile; one.colour = unit.colour; one.size = [1, 1.2, 1.4, 1.9, 2.5][TD.pathsOf(unit.level)[0]];
          this.lastLine = one;
          if (!on) this.ring(one.a[0], one.a[1], one.a[2], 0.45, 0.16, BONE, 2, 1.6);
          this.ring(v.x, v.mid, v.z, 0.5 + 0.2 * one.size, 0.28, SEA, 1, 1.5);
          this.ring(v.x, v.mid, v.z, 0.5 * one.size, 0.14, BONE, 2, 1.8);
          this.shatter(v.x, v.mid, v.z, v.ground, Math.round(7 * one.size), 1.4, [0.6, 0.9, 1]);
          return;
        }
        if (event.type === 'bolt') {
          const b = this.take(this.bolts);
          this.muzzle(tile, unit.dir, b.a);
          b.b[0] = v.x; b.b[1] = v.mid; b.b[2] = v.z;
          b.at = now; b.id = event.id; b.colour = unit.colour; b.hit = false;
          b.life = Math.max(0.08, Math.hypot(v.x - tile.c - 0.5, v.z - tile.r - 0.5) / TD.Sim.BOLT_SPEED);
          this.ring(b.a[0], b.a[1], b.a[2], 0.2, 0.09, unit.colour, 2, 1);
        } else {
          const b = this.take(this.beams), x = v.x - tile.c - 0.5, z = v.z - tile.r - 0.5, l = Math.hypot(x, z) || 1;
          const far = unit.stats.beamReach || 3.6;
          this.muzzle(tile, unit.dir, b.a);
          b.b[0] = tile.c + 0.5 + x / l * far; b.b[1] = v.mid; b.b[2] = tile.r + 0.5 + z / l * far;
          b.at = now; b.colour = unit.colour; b.life = BEAM_LIFE; b.wide = [1, 1.2, 1.6, 2.2, 3.1][TD.pathsOf(unit.level)[1]];
          this.ring(b.a[0], b.a[1], b.a[2], 0.42, 0.16, unit.colour, 2, 1.6);
          this.ring(v.x, v.mid, v.z, 0.5, 0.24, unit.colour, 1, 1.2);
        }
      } else if (event.type === 'leak') {
        this.ring(this.goal[0], 0.16, this.goal[1], 1.3, 0.5, RED, 0, 1.6);
        this.ring(this.goal[0], 0.66, this.goal[1], 0.9, 0.3, RED, 1, 1.2);
        if (!this.show) this.number(this.goal[0], 1.25, this.goal[1], TD.Sim.COSTS[event.kind], LOSS, 0.5, '-');
      } else if (event.type === 'clear' || event.type === 'lost') {
        for (let i = 0; i < 3; i++) this.ring(this.goal[0], 0.5, this.goal[1], 3.5 + i, 1.1, event.type === 'lost' ? RED : BLUE, 0, 1.2, i * 0.16);
        if (event.type === 'clear' && this.healed) this.number(this.goal[0], 1.25, this.goal[1], 1, GAIN, 0.5, '+');
      }
    }

    // ---- once a frame ------------------------------------------------------
    // thrifty: a slow device, so less light.
    update(scene, dt, rig, thrifty) {
      const sim = scene.sim;
      this.rig = rig;
      this.pixel = 2 * rig.dist * rig.lens / rig.h;
      this.badge = Math.max(0.6, this.pixel * 38); // easy to hit with a thumb, however far away
      this.screen = rig.w * rig.h * this.pixel * this.pixel; // in square tiles
      this.mostLight = this.screen * (thrifty ? LESS_LIGHT : MOST_LIGHT);
      this.lit = 0; // laid down so far in this picture
      if (this.origin === null) this.origin = scene.beat;
      const now = this.now = scene.beat - this.origin;
      this.calm = scene.calm;
      this.units = scene.units;
      this.wantNumbers = scene.look.numbers;
      this.show = sim.show;
      this.healed = !sim.show && this.lives !== undefined && sim.lives > this.lives; // the wave just held gave some back
      this.lives = sim.lives;
      this.crowd.count = this.letters.count = 0;
      this.blobs.count = this.strips.count = this.ringList.count = 0;
      for (const event of scene.events) this.happen(event);

      this.turn++;
      const chase = 1 - Math.exp(-dt * 14);
      for (const e of sim.enemies.values()) {
        const goal = e.d + sim.speedOf(e) * sim.debt; // between two steps of the simulation
        let v = this.views.get(e.id);
        if (!v || v.kind !== e.kind) {
          v = { id: e.id, kind: e.kind, route: sim.routeOf(e), off: sim.offsetOf(e), d: goal, bank: 0, hitAt: -100, flashAt: -100, flash: 0, gone: -1, x: 0, z: 0, mid: 0, ground: 0, hopAt: e.flags & FAST && goal > 0.3 ? now : -100 }; // out of a broken shell, not out of a door
          this.views.set(e.id, v);
        }
        v.route = sim.routeOf(e); // a sluice may have sent it another way
        if (e.tier > v.tier) this.ring(v.x, v.mid, v.z, 0.6, 0.35, LEAF, 1, 1.3); // a layer grew back
        v.tier = e.tier; v.flags = e.flags; v.turn = this.turn; v.gone = -1;
        if (v.slipAt && now - v.slipAt > 0.25 && (e.v > 0.05 || now - v.slipAt > 3)) v.slipAt = 0; // on its feet again
        v.d += Math.abs(goal - v.d) > 1.2 ? goal - v.d : (goal - v.d) * chase;
        this.pose(v, dt, 1);
      }
      // Anything that reached the star, or gave up, shrinks away.
      for (const v of this.views.values()) {
        if (v.turn === this.turn) continue;
        if (v.gone < 0) v.gone = now;
        const left = 1 - (now - v.gone) / 0.25;
        if (left > 0) this.pose(v, dt, left); else this.views.delete(v.id);
      }
      for (const { tile } of scene.units) this.blob(tile.c + 0.5, tile.height + 0.02, tile.r + 0.5, 0.6, 0.6);
      if (scene.carry) for (const tile of this.landmarks) this.blob(tile.c + 0.5, tile.height + 0.02, tile.r + 0.5, 0.64, 0.7);
      this.shoot();

      // Coals, for as long as whoever left them makes them burn.
      for (const p of this.pools) {
        const t = (now - p.at) / p.life;
        if (t < 0 || t >= 1) continue;
        const y = this.floorAt(p.x, p.z) + 0.05, beat = this.calm ? 0.2 : 0.2 + 0.05 * Math.sin(now * 9 + p.x * 7), power = Math.min(1, (1 - t) * 4);
        this.lay(p.x, y, p.z, p.size * 1.15, EMBER, beat, 0, 1.2 * power);
        this.lay(p.x, y + 0.1, p.z, p.size * 0.8, EMBER, 0.3, 2, 0.6 * power);
      }
      // Newest first, so when there is too much light it is the old and faded that go.
      for (let n = 1; n <= RINGS; n++) {
        const r = this.rings[(this.rings.cursor - n + RINGS) % RINGS], t = (now - r.at) / r.life;
        if (t >= 0 && t < 1) this.lay(r.x, r.y, r.z, r.size, r.colour, t, r.style, r.power);
      }
      // The long roads, last, so that they are the first to go without: mist that lies there, wind that blows along.
      for (const fork of this.board.forks) {
        fork.tiles.forEach((tile, i) => {
          const x = tile.c + 0.5, z = tile.r + 0.5, [dx, dz] = [tile.dirX, tile.dirZ];
          if (fork.road === 'mist') {
            const drift = this.calm ? 0 : Math.sin(now * 0.5 + i * 1.7) * 0.22;
            this.lay(x + dz * drift + dx * drift * 0.5, 0.3, z + dx * drift + dz * drift * 0.5, 0.95, STEAM, 0.3, 2, 0.3);
          } else if (i % 2 === 0) {
            const run = this.calm ? 0.5 : (now * 1.3 + i * 0.37) % 1, side = ((i * 7) % 5 - 2) * 0.14, at = run * 1.6 - 0.8, fade = Math.sin(run * Math.PI) * 0.5;
            const from = [x + dx * (at - 0.35) - dz * side, 0.26, z + dz * (at - 0.35) + dx * side], to = [x + dx * (at + 0.35) - dz * side, 0.26, z + dz * (at + 0.35) + dx * side];
            this.strip(from, to, 0.008, 0.022, FROST, 0, fade, 0);
          }
        });
      }

      this.spell();
      if (!scene.home) this.signs(scene);
      for (const list of [this.crowd, this.blobs, this.strips, this.ringList, this.letters]) this.send(list, 0, list.count);
      this.send(this.shards, this.shardLo, this.shardHi);
      this.shardLo = SHARDS; this.shardHi = 0;
    }

    // One ring in this picture. t: how far it has spread, 0 to 1.
    lay(x, y, z, size, colour, t, style, power) {
      const list = this.ringList, left = 1 - t;
      if (list.count >= list.capacity || (style === 1 ? left * left : left) * power < 0.008) return;
      const half = size * spreadOf(t, style);
      if (!this.inView(x, y, z, half)) return;
      if (size < GRAND) {
        // Seen from the side, a wave on the ground is flatter than it is wide.
        const area = Math.min(this.screen, half * half * (style ? 4 : 2.4));
        if (this.lit + area > this.mostLight) return;
        this.lit += area;
      }
      const d = list.data, i = list.count++ * 10;
      d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = size;
      d[i + 4] = colour[0]; d[i + 5] = colour[1]; d[i + 6] = colour[2]; d[i + 7] = t;
      d[i + 8] = style; d[i + 9] = power;
    }

    // Whether any of something this big can be on the screen.
    inView(x, y, z, half) {
      const { w, h } = this.rig, at = this.rig.project([x, y, z]), edge = half / this.pixel * 1.3;
      return !!at && at[0] > -edge && at[0] < w + edge && at[1] > -edge && at[1] < h + edge;
    }

    // Where the gold bolt hangs over a charged unit.
    badgeSpot(tile) { return [tile.c + 0.5, tile.height + this.over + this.badge / 2, tile.r + 0.5]; }

    // One sign from the sheet, in its own colours, or tinted. shift and half: how far sideways and how
    // wide, in its own heights, for bars and pips. exact: may be smaller than a letter.
    sign(name, [x, y, z], size, strength, colour, shift, half, exact) {
      const list = this.letters, d = list.data;
      if (list.count >= list.capacity) return;
      const { cell, half: own } = this.where[name], tint = colour || WHITE, i = list.count++ * 15;
      d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = size;
      d[i + 4] = shift || 0; d[i + 5] = half === undefined ? own : half; d[i + 6] = strength; d[i + 7] = exact ? 1 : 0;
      for (let k = 0; k < 4; k++) d[i + 8 + k] = cell[k];
      for (let k = 0; k < 3; k++) d[i + 12 + k] = tint[k];
    }

    // One bar under a unit, a bit less than a tile wide. row: 0 for the upper one, 1 for the lower.
    bar(tile, row, share, colour) {
      const size = Math.max(0.42, this.pixel * 19), half = 0.38 / size, down = 0.36 + row * size * 0.27, up = this.rig.up;
      const spot = [tile.c + 0.5 - up[0] * down, tile.height - up[1] * down, tile.r + 0.5 - up[2] * down];
      this.sign('BAR', spot, size * 1.35, 0.85, BAR_BACK, 0, (half + 0.06) / 1.35);
      if (share > 0) this.sign('BAR', spot, size, 1, colour, half * (share - 1), half * share);
    }

    // Block pips beside the bars: one square for every place, filled when it is taken, amber when they all
    // are and the next one will slip past. More than 3 go in two rows.
    pips(tile, most, taken) {
      const size = Math.max(0.42, this.pixel * 19), one = Math.max(0.15, this.pixel * 8), rows = most > 3 ? 2 : 1, cols = Math.ceil(most / rows);
      const colour = taken >= most ? PIP_FULL : PIP_HELD, from = (0.4 + 0.06 * size) / one + 0.5, up = this.rig.up;
      for (let i = 0; i < most; i++) {
        const down = 0.36 + size * 0.135 + (Math.floor(i / cols) - (rows - 1) / 2) * one;
        const spot = [tile.c + 0.5 - up[0] * down, tile.height - up[1] * down, tile.r + 0.5 - up[2] * down];
        this.sign(i < taken ? 'PIP' : 'FREE', spot, one, 1, i < taken ? colour : WHITE, from + i % cols, undefined, true);
      }
    }

    // Crosses on the landmarks while a unit is carried, leaves over Regrow enemies, bars and pips under
    // units, a red ring round whoever is nearly down, and a gold bolt over every unit with a full ring,
    // beating, with a halo spreading out of it. Quieter between waves, when it cannot be used yet.
    signs({ units, time, sim, plan, carry, pings, together, bolt, doors, kites, surges }) {
      const fight = sim.phase === 'wave', held = sim.holding(), plate = Math.max(0.58, this.pixel * 30);
      // Between waves: where they will come from, what has to be kept safe, and where they can be drowned.
      if (!fight && sim.phase !== 'lost') {
        const hop = this.calm ? 0 : Math.abs(Math.sin(time * 2.6)) * 0.1;
        for (const gate of doors) {
          const spot = [gate.c + 0.5, 1.62 + hop, gate.r + 0.5];
          this.sign('ATTACK', spot, plate, 1, WHITE, kites ? -0.53 : 0, undefined, true);
          if (kites) this.sign('WING', spot, plate, 1, WHITE, 0.53, undefined, true);
        }
        this.sign('KEEP', [this.goal[0], 1.5, this.goal[1]], plate, 1, WHITE, 0, undefined, true);
      }
      const shover = carry && carry.type === T.tide;
      for (const tile of this.pits) this.sign('PIT', [tile.c + 0.5, 0.32, tile.r + 0.5], shover ? plate * 1.15 : plate * 0.8, shover ? 1 : fight ? 0.5 : 0.8, WHITE, 0, undefined, true);
      for (const s of this.board.sluices) {
        const bob = this.calm ? 0 : Math.sin(time * 2 + s.k) * 0.04;
        this.sign('VALVE', [s.tile.c + 0.5, 1.05 + bob, s.tile.r + 0.5], Math.max(0.5, this.pixel * 30), sim.sluiceWait > 0 ? 0.35 : 1);
      }
      for (const f of this.board.forks) {
        const on = f.tiles[Math.floor(f.tiles.length / 2)], strength = fight ? 0.55 : 1;
        this.sign('FORK', [f.tile.c + 0.5, 0.95, f.tile.r + 0.5], plate * 0.85, strength, WHITE, 0, undefined, true);
        if (on) this.sign(f.road === 'mist' ? 'MIST' : 'WIND', [on.c + 0.5, 0.95, on.r + 0.5], plate * 0.8, strength, WHITE, 0, undefined, true);
      }
      for (const w of this.board.works) {
        // What it is, with a coin on it while it still wants paying for. Done, the bell shows when it can ring.
        const paid = sim.works[w.k] >= w.cost, light = w.what === 'lighthouse';
        if (paid && (light || !sim.bellReady)) continue;
        const spot = [w.tile.c + 0.5, w.tile.height + TD.clearOf(w.tile) + 0.3, w.tile.r + 0.5];
        this.sign(light ? 'LAMP' : 'BELL', spot, plate * 0.9, 1, WHITE, 0, undefined, true);
        if (!paid) this.sign('COIN', spot, plate * 0.5, 1, WHITE, 0.95, undefined, true);
      }
      for (const v of this.views.values()) {
        if (!(v.flags & CROWN) || v.gone >= 0) continue;
        this.sign('CROWN', [v.x, v.mid + (isHuge(v.kind) ? 1.05 : 0.68) + (this.calm ? 0 : Math.sin(time * 3) * 0.03), v.z], Math.max(0.5, this.pixel * 30), 1);
      }
      if (carry) for (const tile of this.landmarks) this.sign('CROSS', [tile.c + 0.5, tile.height + 0.35, tile.r + 0.5], 0.5, carry.pinned ? 0.35 : 0.8);
      // What is special about an enemy, side by side over its head: it hides, it is in iron, it grows back,
      // and the element that waits on it. All the same size, so they read as one row.
      let marks = 0, dizzy = 0;
      const pip = Math.max(0.23, this.pixel * 18), row = [];
      for (const v of this.views.values()) {
        if (v.gone >= 0) continue;
        const flags = v.flags || 0, k = Math.floor(flags / PRIME) - 1;
        row.length = 0;
        if (flags & CAMO && !(flags & SEEN)) row.push('HIDE');
        if (flags & IRON) row.push('ARMOR');
        if (flags & REGROW) row.push('LEAF');
        if (k >= 0) row.push('PRIME' + k);
        if (v.lostAt && this.now - v.lostAt < 1.8) row.unshift('LOST');
        for (let i = 0; i < row.length && marks < MARKS; i++, marks++) this.sign(row[i], [v.x, v.mid + 0.42, v.z], pip, 1, WHITE, (i - (row.length - 1) / 2) * 1.04, undefined, true);
        if (!v.slipAt || dizzy++ >= DIZZY) continue;
        for (let i = 0; i < 3; i++) {
          const a = (this.calm ? 0 : time * 6) + i * Math.PI * 2 / 3;
          this.sign('DIZZY', [v.x + Math.cos(a) * 0.24, v.mid + 0.3, v.z + Math.sin(a) * 0.24], pip * 0.62, 1, WHITE, 0, undefined, true);
        }
      }
      // Whom an Ember Slinger means: a reticle that closes in until it shoots.
      for (const one of this.arcs) {
        const t = (this.now - one.at) / TD.Sim.FUSE;
        if (t < 0 || t >= 1 || !one.tile || !this.views.has(one.id)) continue;
        const beat = this.calm ? 1 : 0.72 + 0.28 * Math.sin(t * 26);
        this.sign('AIM', [one.tile.c + 0.5, one.tile.height + 0.45, one.tile.r + 0.5], this.calm ? 1 : 1.75 - 0.8 * Math.min(1, t * 1.5), beat * Math.min(1, t * 8));
      }
      // Health and charge, for whoever stands on a lane, whoever is hurt, and the chosen one.
      for (const { tile, hp, charge, stats, crest, colour } of units) {
        // Whose it is, at the left end of where its bars are.
        if (together || (plan && plan.tile === tile)) {
          const size = Math.max(0.42, this.pixel * 19), one = Math.max(0.24, this.pixel * 13), down = 0.36 + size * 0.135, up = this.rig.up;
          this.sign('CREST' + crest, [tile.c + 0.5 - up[0] * down, tile.height - up[1] * down, tile.r + 0.5 - up[2] * down], one, 1, onLetters(colour), -(0.4 + 0.06 * size) / one - 0.5, undefined, true);
        }
        const share = Math.max(0, Math.min(1, hp / stats.hp)), low = share < TD.LOW_HP;
        if (fight && low) {
          const beat = this.calm ? 0.6 : 0.5 + 0.5 * Math.sin(time * 7);
          this.sign('ALARM', [tile.c + 0.5, tile.height + 0.48, tile.r + 0.5], 1.15 + 0.2 * beat, 0.45 + 0.55 * beat);
        }
        if (!stats.block && share >= 1 && !(plan && plan.tile === tile)) continue;
        this.bar(tile, 0, share, low ? BAR_LOW : BAR_HP);
        this.bar(tile, 1, charge, charge >= TD.Sim.EARLY ? BAR_SP : BAR_WEAK); // gold as soon as it may be let go
        if (stats.block) this.pips(tile, stats.block, held.get(tile) || 0);
      }
      for (const { tile, charge } of units) {
        if (charge < 1) continue;
        const spot = this.badgeSpot(tile), t = (time * (fight ? 1.1 : 0.6) + tile.seed) % 1;
        if (!this.calm) this.sign('HALO', spot, this.badge * (0.9 + 0.9 * t), (1 - t) * (fight ? 1 : 0.6));
        const beat = this.calm ? 0 : 0.5 + 0.5 * Math.sin((time * 1.1 + tile.seed) * Math.PI * 2);
        // Pointed at, it jumps up and a ring closes round it.
        if (tile === bolt) {
          if (this.boltTile !== tile) { this.boltTile = tile; this.boltAt = time; }
          const grow = this.calm ? 1 : Math.min(1, (time - this.boltAt) / 0.13), up = grow * (1 + 0.5 * Math.sin(grow * Math.PI));
          this.sign('HALO', spot, this.badge * (2.5 - 0.7 * grow), grow);
          this.sign('READY', spot, this.badge * (1 + 0.32 * up), 1);
        } else this.sign('READY', spot, this.badge * (1 + (fight ? 0.16 : 0.06) * beat), fight ? 1 : 0.8);
      }
      // Blue arrows over your own units that a Surge would fill up now.
      for (const tile of surges) this.sign('SURGE', this.badgeSpot(tile), this.badge * (this.calm ? 0.85 : 0.82 + 0.08 * Math.sin(time * 5)), 1);
      if (!bolt) this.boltTile = null;
      // What pings say, and emotes, which jump up, wag about and fade.
      for (const { tile, at, kind, colour, crest } of pings) {
        const emote = kind >= 3 && kind < 7, life = TD.Session.lifeOf(kind), age = time - at, t = age / life;
        if (t < 0 || t >= 1) continue;
        const jump = this.calm ? 1 : Math.min(1, age / 0.16), pop = jump * (1 + 0.5 * Math.sin(Math.min(1, age / 0.34) * Math.PI)), fade = Math.min(1, (1 - t) * 4);
        const up = tile.height + TD.clearOf(tile) + 0.75 + (emote && !this.calm ? Math.abs(Math.sin(age * 7)) * 0.16 * (1 - t) : 0);
        const spot = [tile.c + 0.5, up, tile.r + 0.5], size = Math.max(emote ? 0.85 : 0.42, this.pixel * (emote ? 52 : 24)) * pop;
        this.sign(PINGS[kind], spot, size, fade, emote ? WHITE : onLetters(colour));
        if (emote) this.sign('CREST' + crest, spot, size * 0.45, fade, onLetters(colour), 1.6, undefined, true); // whose it is
        else if (kind >= TD.Session.PING.call) this.sign('CREST' + crest, [spot[0], up + size * 1.1, spot[2]], size, fade, onLetters(colour), 0, undefined, true);
      }
    }

    // Puts the floating numbers into letters: they jump up, hang, and fade.
    spell() {
      const list = this.letters, d = list.data;
      for (const n of this.numbers) {
        const age = this.now - n.at, t = age / (n.word ? NUMBER_LIFE * 1.3 : NUMBER_LIFE);
        if (t < 0 || t >= 1) continue;
        const up = this.calm ? 0.2 : 0.5 * (1 - (1 - t) * (1 - t)), fade = Math.min(1, (1 - t) * 3);
        const size = n.size * (this.calm ? 1 : 1 + 0.55 * Math.exp(-age * 16));
        const text = n.word ? [n.word] : [...(n.sign + Math.min(9999, n.value))].map(String);
        let x = -text.reduce((sum, letter) => sum + this.where[letter].step, 0) / 2;
        for (const letter of text) {
          if (list.count >= list.capacity - SIGNS) return;
          const { cell, half, step } = this.where[letter], i = list.count++ * 15;
          d[i] = n.x; d[i + 1] = n.y + up; d[i + 2] = n.z; d[i + 3] = size;
          d[i + 4] = x + step / 2; d[i + 5] = half; d[i + 6] = fade; d[i + 7] = 0;
          for (let k = 0; k < 4; k++) d[i + 8 + k] = cell[k];
          for (let k = 0; k < 3; k++) d[i + 12 + k] = n.colour[k];
          x += step;
        }
      }
    }

    pose(v, dt, left) {
      const { kind, route } = v, s = this.spot, now = this.now, age = now - v.hitAt;
      const jelly = this.calm ? 0 : Math.exp(-age * 9) * SOFT[kind];
      route.at(v.d - 0.2 * jelly, s); // knocked back a little
      // Whatever falls out of a broken shell hops outwards from its middle.
      const hop = this.calm ? 1 : Math.max(0, Math.min(1, (now - v.hopAt) / HOP)), off = v.off * hop * (1 + 1.2 * (1 - hop));
      v.x = s.x - s.dz * off; v.z = s.z + s.dx * off;
      const flags = v.flags || 0, held = flags & HELD, ice = flags & ICE;
      const size = SIZE[kind] * Math.min(1, 0.2 + v.d * 1.8) * left * (flags & FAST ? 0.88 : 1);
      const stretch = 1 - 0.45 * jelly * Math.cos(age * 30);
      v.bank += (Math.max(-0.7, Math.min(0.7, s.bend * LEAN[kind])) - v.bank) * (1 - Math.exp(-dt * 9));
      let y = 0, step = v.d * STRIDE[kind] + v.id, bank = v.bank;
      v.ground = 0;
      if (kind === KITE) {
        const up = Math.min(1, v.d / 1.5, 0.35 + (route.length - v.d) / 1.5), beat = this.calm ? 0 : now;
        y = 0.5 + (KITE_HEIGHT - 0.5) * Math.max(0, up) + Math.sin(beat * 2.2 + v.id) * 0.05;
        step = beat * 13 + v.id;
        const tile = this.board.at(Math.floor(v.x), Math.floor(v.z));
        v.ground = tile ? tile.height : 0;
      } else if (kind === SHIP) {
        // It comes out of the door low, climbs over everyone's heads, and settles on the star.
        const up = Math.max(0, Math.min(1, v.d / 1.4, 0.3 + (route.length - v.d) / 1.8));
        y = 0.45 + (SHIP_HEIGHT - 0.45) * up + (this.calm ? 0 : Math.sin(now * 1.3 + v.id) * 0.05);
      } else if (!this.calm) {
        if (kind === 0) y = Math.abs(Math.sin(step * 0.5)) * 0.07;
        else bank += Math.sin(step) * (kind === 1 ? 0.07 : 0.045); // the big ones waddle
      }
      if (hop < 1) y += Math.sin(hop * Math.PI) * 0.3;
      const traits = (flags & CAMO ? 1 : 0) + (flags & IRON ? 2 : 0) + (flags & CAMO && flags & SEEN ? 4 : 0);
      // Held by a unit: it runs on the spot and shoves. Frozen: pale, with a cold ring underneath.
      if (held && !ice && !this.calm) { step += now * 14; bank += Math.sin(now * 22 + v.id) * 0.06; }
      // Slipped: flat on its side, feet still going.
      v.tilt = (v.tilt || 0) + ((v.slipAt ? 1 : 0) - (v.tilt || 0)) * (1 - Math.exp(-dt * (v.slipAt ? 16 : 9)));
      if (v.tilt > 0.01) {
        bank += (v.id % 2 ? 1 : -1) * TILT * v.tilt;
        y += SHADE[kind] * 0.55 * v.tilt + (v.slipAt && !this.calm ? 0.35 * Math.max(0, Math.sin(Math.min(1, (now - v.slipAt) / 0.3) * Math.PI)) : 0);
        if (v.slipAt && !this.calm) step += now * 18;
      }
      v.mid = y + MIDDLE[kind];
      if ((flags & COLD || ice) && this.ringList.count < CHILLED) this.lay(v.x, v.ground + 0.04, v.z, SHADE[kind] * (ice ? 1.7 : 1.35), FROST, ice ? 0.1 : 0.22, 0, ice ? 1 : 0.5);
      const flash = Math.max(now - v.flashAt < FLASH ? v.flash * (this.calm ? 0.5 : 1) : 0, ice ? 0.3 : 0);
      this.creature(this.models[kind][v.tier - 1], v.x, y, v.z, Math.atan2(-s.dz, s.dx), size, stretch, bank, flash, TD.CREATURES.tiers[v.tier], step % 6283.18, traits);

      this.blob(v.x, v.ground + 0.02, v.z, SHADE[kind] * (size / SIZE[kind]) * (1 - y * 0.9 * (kind ? 0 : 1)),
        kind === KITE || kind === SHIP ? 0.45 : flags & CAMO ? 0.4 : 0.68);
    }

    // A soft round shadow on the ground, right under something. size: how far it reaches. dark: 0 to 1.
    blob(x, y, z, size, dark) {
      const b = this.blobs, d = b.data;
      if (b.count >= b.capacity) return;
      const i = b.count++ * 5;
      d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = size; d[i + 4] = dark;
    }

    // Shots chase what they were aimed at, each trailing a ribbon. Beams thin out and die.
    shoot() {
      const now = this.now, p = this.p, q = this.q;
      const along = (b, t, out) => {
        for (let k = 0; k < 3; k++) out[k] = b.a[k] + (b.b[k] - b.a[k]) * t;
        out[1] += Math.sin(t * Math.PI) * 0.12;
        return out;
      };
      for (const b of this.bolts) {
        const age = now - b.at;
        if (age < 0 || age > b.life + TRAIL * TRAIL_GAP) continue;
        const v = b.hit ? null : this.views.get(b.id);
        if (v) { b.b[0] = v.x; b.b[1] = v.mid; b.b[2] = v.z; }
        const spot = (n) => Math.max(0, Math.min(1, (age - n * TRAIL_GAP) / b.life));
        along(b, spot(0), p);
        if (age < b.life) {
          this.creature(this.boltModel, p[0], p[1], p[2], Math.atan2(b.a[2] - b.b[2], b.b[0] - b.a[0]), 1, 1, 0, 0, b.colour, 0);
        } else if (!b.hit) {
          b.hit = true;
          this.ring(p[0], p[1], p[2], 0.24, 0.12, b.colour, 2, 1.2);
        }
        for (let n = 0; n < TRAIL; n++) {
          const from = spot(n), to = spot(n + 1);
          if (from <= to) continue;
          along(b, from, p); along(b, to, q);
          const a = 1 - n / TRAIL, z = 1 - (n + 1) / TRAIL;
          this.strip(p, q, 0.055 * a, 0.055 * z, b.colour, a, z, 0);
        }
      }
      // One strip each, newest first, inside the same limit on light as the rings. A beam is never left
      // out: when there is too much light already it gets thinner instead.
      for (let n = 1; n <= BEAMS; n++) {
        const b = this.beams[(this.beams.cursor - n + BEAMS) % BEAMS], t = (now - b.at) / b.life;
        if (t < 0 || t >= 1) continue;
        const long = Math.hypot(b.b[0] - b.a[0], b.b[2] - b.a[2]) * 2 || 1;
        const half = Math.min(BEAM_HALF, 0.3 * (1 - t) * (1 - t) * b.wide, Math.max(0.12, (this.mostLight - this.lit) / long));
        if (half < 0.003) continue;
        this.lit += long * half;
        this.strip(b.a, b.b, half, half * 0.8, b.colour, 1.6, 1.2, 1);
      }
      // Shells go up and over, trailing sparks.
      const arc = (s, t, out) => {
        for (let k = 0; k < 3; k++) out[k] = s.a[k] + (s.b[k] - s.a[k]) * t;
        out[1] += 4 * t * (1 - t) * 1.5;
        return out;
      };
      for (const s of this.shells) {
        const age = now - s.at, life = TD.Sim.FLIGHT;
        if (age < 0 || age >= life) continue;
        arc(s, age / life, p);
        const hue = s.fruit ? YELLOW : EMBER;
        if (s.fruit) this.creature(this.fruitModel, p[0], p[1], p[2], age * 6, 1.5, 1, age * 13, 0, YELLOW, 0);
        else this.creature(this.shellModel, p[0], p[1], p[2], age * 9, 1, 1, age * 7, 0, EMBER, 0);
        for (let n = 0; n < TRAIL; n++) {
          const from = Math.max(0, age - n * 0.03) / life, to = Math.max(0, age - (n + 1) * 0.03) / life, a = 1 - n / TRAIL;
          if (from <= to) break;
          this.strip(arc(s, from, p), arc(s, to, q), 0.07 * a, 0.06 * a, hue, a * 0.9, a * 0.7, 0);
        }
      }
      // Harpoons: out in a blink, a moment in whoever they hit, and back in along the rope.
      for (const one of this.lines) {
        const age = now - one.at;
        if (age < 0 || age >= LINE_LIFE) continue;
        const v = this.views.get(one.id);
        if (v && age < 0.28) { one.b[0] = v.x; one.b[1] = v.mid; one.b[2] = v.z; }
        const out = age < 0.07 ? age / 0.07 : age < 0.28 ? 1 : Math.max(0, 1 - (age - 0.28) / (LINE_LIFE - 0.28));
        for (let k = 0; k < 3; k++) p[k] = one.a[k] + (one.b[k] - one.a[k]) * out;
        this.strip(one.a, p, 0.03, 0.03, BONE, 0.9, 1.3, 0);
        if (age < 0.28) this.creature(this.harpoonModel, p[0], p[1], p[2], Math.atan2(one.a[2] - one.b[2], one.b[0] - one.a[0]), one.size, 1, 0, 0, SEA, 0);
      }
      // An Ember Slinger's crisp red arc, from it to whom it means, and the ember that runs along it at the end.
      const shot = { a: [0, 0, 0], b: [0, 0, 0] }, FUSE = TD.Sim.FUSE, PARTS = 12;
      for (const one of this.arcs) {
        const age = now - one.at, v = this.views.get(one.id);
        if (age < 0 || age >= FUSE || !v || !one.tile) continue;
        shot.a[0] = v.x; shot.a[1] = v.mid + 0.25; shot.a[2] = v.z;
        shot.b[0] = one.tile.c + 0.5; shot.b[1] = one.tile.height + 0.35; shot.b[2] = one.tile.r + 0.5;
        const bend = (t, out) => { for (let k = 0; k < 3; k++) out[k] = shot.a[k] + (shot.b[k] - shot.a[k]) * t; out[1] += 4 * t * (1 - t) * 0.75; return out; };
        const drawn = Math.min(1, age / 0.18), power = this.calm ? 1.1 : 1.1 + 0.5 * Math.sin(age * 40);
        for (let n = 0; n < PARTS; n++) {
          if ((n + 1) / PARTS > drawn) break;
          this.strip(bend(n / PARTS, p), bend((n + 1) / PARTS, q), 0.035, 0.035, RED, power, power, 0);
        }
        this.lay(shot.b[0], one.tile.height + 0.05, shot.b[2], 0.62, RED, 0.35, 0, 1.3);
        const run = (age - FUSE + 0.2) / 0.2;
        if (run > 0) { bend(run, p); this.creature(this.shellModel, p[0], p[1], p[2], age * 9, 0.8, 1, age * 7, 0, EMBER, 0); }
      }
    }

    // ---- drawing -----------------------------------------------------------
    quads(list) {
      this.gl.bindVertexArray(list.vao);
      this.gl.drawArraysInstanced(this.gl.TRIANGLE_STRIP, 0, 4, list.count);
    }

    // Right after the board. The shadow map must be on texture unit 2.
    drawSolid(rig, env) {
      const gl = this.gl;
      if (this.blobs.count) {
        const { program, at } = this.prog.blob;
        gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
        gl.depthMask(false); gl.disable(gl.CULL_FACE);
        gl.useProgram(program);
        gl.uniformMatrix4fv(at.uViewProj, false, rig.viewProj);
        this.quads(this.blobs);
        gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.disable(gl.BLEND);
      }
      if (this.crowd.count) {
        const { program, at } = this.prog.creature;
        gl.useProgram(program);
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.modelSheet);
        gl.uniform1i(at.uModels, 4);
        gl.uniformMatrix4fv(at.uViewProj, false, rig.viewProj);
        gl.uniformMatrix4fv(at.uLight, false, env.light);
        gl.uniform1i(at.uShadow, 2);
        gl.uniform3fv(at.uEye, rig.eye);
        gl.uniform3fv(at.uKey, env.key);
        gl.uniform2f(at.uRes, env.w, env.h);
        gl.uniform1f(at.uExposure, env.exposure);
        gl.bindVertexArray(this.crowd.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, CHUNK, this.crowd.count);
      }
      if (this.shardTop && this.now - this.lastShard < SHARD_LIFE) {
        const { program, at } = this.prog.shard;
        gl.disable(gl.CULL_FACE);
        gl.useProgram(program);
        gl.uniformMatrix4fv(at.uViewProj, false, rig.viewProj);
        gl.uniform3fv(at.uKey, env.key);
        gl.uniform1f(at.uNow, this.now);
        gl.uniform2f(at.uRes, env.w, env.h);
        gl.uniform1f(at.uExposure, env.exposure);
        gl.bindVertexArray(this.shards.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.shardTop);
        gl.enable(gl.CULL_FACE);
      }
      gl.bindVertexArray(null);
    }

    // With the other lights in the air: adding up, not covering.
    drawLight(rig) {
      const gl = this.gl;
      for (const [name, list] of [['strip', this.strips], ['ring', this.ringList]]) {
        if (!list.count) continue;
        const { program, at } = this.prog[name];
        gl.useProgram(program);
        gl.uniformMatrix4fv(at.uViewProj, false, rig.viewProj);
        if (name === 'strip') gl.uniform3fv(at.uEye, rig.eye);
        else { gl.uniform3fv(at.uRight, rig.right); gl.uniform3fv(at.uUp, rig.up); }
        this.quads(list);
      }
      if (this.letters.count) {
        // Numbers cover what is behind them, and take its glow away too, so they stay crisp.
        const { program, at } = this.prog.number;
        gl.disable(gl.DEPTH_TEST);
        gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(program);
        gl.uniformMatrix4fv(at.uViewProj, false, rig.viewProj);
        gl.uniform3fv(at.uRight, rig.right);
        gl.uniform3fv(at.uUp, rig.up);
        gl.uniform1f(at.uPixel, 2 * rig.dist * rig.lens / rig.h);
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.letterMap);
        gl.uniform1i(at.uAtlas, 4);
        this.quads(this.letters);
        gl.enable(gl.DEPTH_TEST);
      }
      gl.bindVertexArray(null);
    }
  }

  TD.Swarm = Swarm;
})(window);
