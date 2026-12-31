// What happens to the picture after the board is drawn: contact shading in the creases,
// glow around things that shine by their own light, a light film vignette, and a last sharpening.
// The board is drawn into `canvas` here; finish() puts the result on the screen.
(function (root) {
  const TD = root.TD = root.TD || {};
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nout vec4 outColour;\n';
  const LEVELS = 5;       // glow sizes, each half the one before
  const SPREAD = 0.7;     // how much each wider level adds
  const AO_REACH = 0.4;   // in tiles

  // Darkness where surfaces meet, worked out from depth at half size.
  // Writes: brightness, then distance packed into two channels for the blur.
  const AO = HEAD + `
uniform sampler2D uDepth;
uniform vec4 uLens;
uniform vec2 uPlane;
uniform vec2 uRange;
uniform vec2 uFull;
uniform float uScale;
const float REACH = ${AO_REACH.toFixed(2)};
float distAt(ivec2 p) {
  return uPlane.y / (texelFetch(uDepth, clamp(p, ivec2(0), ivec2(uFull) - 1), 0).r * 2.0 - 1.0 + uPlane.x);
}
vec3 spotAt(ivec2 p) {
  float d = distAt(p);
  vec2 n = (vec2(p) + 0.5) / uFull * 2.0 - 1.0;
  return vec3((n + uLens.zw) / uLens.xy * d, -d);
}
void main() {
  ivec2 at = min(ivec2(gl_FragCoord.xy) * 2, ivec2(uFull) - 1);
  if (texelFetch(uDepth, at, 0).r > 0.99999) { outColour = vec4(1.0); return; }
  vec3 P = spotAt(at);
  vec3 l = P - spotAt(at - ivec2(1, 0)), r = spotAt(at + ivec2(1, 0)) - P;
  vec3 d = P - spotAt(at - ivec2(0, 1)), u = spotAt(at + ivec2(0, 1)) - P;
  vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u) + vec3(0.0, 0.0, 1e-7));
  ivec2 cell = ivec2(gl_FragCoord.xy) & 3;
  float spin = float(((cell.x * 4 + cell.y) * 7) & 15) / 16.0 * 6.2832;
  float wide = clamp(uScale / -P.z, 3.0, 90.0), sum = 0.0;
  for (int i = 0; i < 9; i++) {
    float t = (float(i) + 0.5) / 9.0, a = t * 25.13 + spin;
    vec3 v = spotAt(at + ivec2(vec2(cos(a), sin(a)) * t * wide)) - P;
    float vv = dot(v, v), f = max(REACH * REACH - vv, 0.0);
    sum += f * f * f * max((dot(v, N) - 0.02) / (0.004 + vv), 0.0);
  }
  float ao = max(1.0 - sum * 5.0 * 0.13 / (pow(REACH, 6.0) * 9.0), 0.4);
  float z = clamp((-P.z - uRange.x) / (uRange.y - uRange.x), 0.0, 1.0) * 255.0;
  outColour = vec4(ao, floor(z) / 255.0, fract(z), 1.0);
}`;

  const AO_BLUR = HEAD + `
uniform sampler2D uImage;
uniform vec2 uRange;
float distOf(vec4 c) { return (c.g + c.b / 255.0) * (uRange.y - uRange.x); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), top = textureSize(uImage, 0) - 1;
  float here = distOf(texelFetch(uImage, at, 0)), sum = 0.0, total = 0.0;
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
    vec4 c = texelFetch(uImage, clamp(at + ivec2(x, y), ivec2(0), top), 0);
    float w = max(1.0 - abs(distOf(c) - here) * 4.0, 0.001);
    sum += c.r * w;
    total += w;
  }
  outColour = vec4(vec3(sum / total), 1.0);
}`;

  // Keeps only light sources above the threshold. Alpha holds their strength / 4.
  const PICK = HEAD + `
uniform sampler2D uImage;
uniform vec2 uSize;
uniform vec2 uStep;
uniform float uThreshold;
vec3 pick(vec2 uv) {
  vec4 c = texture(uImage, uv);
  float power = c.a * 4.0;
  return c.rgb * c.rgb * power * smoothstep(uThreshold, uThreshold + 0.25, power);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  outColour = vec4((pick(uv + uStep) + pick(uv - uStep) + pick(uv + vec2(uStep.x, -uStep.y)) + pick(uv + vec2(-uStep.x, uStep.y))) * 0.25, 1.0);
}`;

  const SHRINK = HEAD + `
uniform sampler2D uImage;
uniform vec2 uSize;
uniform vec2 uStep;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = texture(uImage, uv).rgb * 4.0;
  c += texture(uImage, uv + uStep).rgb + texture(uImage, uv - uStep).rgb;
  c += texture(uImage, uv + vec2(uStep.x, -uStep.y)).rgb + texture(uImage, uv + vec2(-uStep.x, uStep.y)).rgb;
  outColour = vec4(c / 8.0, 1.0);
}`;

  const GROW = HEAD + `
uniform sampler2D uImage;
uniform vec2 uSize;
uniform vec2 uStep;
uniform float uGain;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    c += texture(uImage, uv + vec2(float(x), float(y)) * uStep).rgb * float((2 - abs(x)) * (2 - abs(y)));
  }
  outColour = vec4(c / 16.0 * uGain, 1.0);
}`;

  const MIX = HEAD + `
uniform sampler2D uImage;
uniform sampler2D uBloom;
uniform sampler2D uShade;
uniform vec2 uSize;
uniform float uStrength;
uniform float uShading;
uniform float uSlow; // 1 while a unit is being carried and the battle holds its breath
void main() {
  vec2 uv = gl_FragCoord.xy / uSize, c = uv - 0.5;
  vec4 seen = texture(uImage, uv);
  vec3 colour = seen.rgb * mix(1.0, texture(uShade, uv).r, uShading * (1.0 - min(seen.a * 4.0, 1.0)));
  vec3 bloom = 1.0 - exp(-texture(uBloom, uv).rgb * uStrength);
  // The glow belongs round a light, not on it: piled onto the core it would bleach the colour.
  colour += bloom * (1.0 - 0.6 * clamp(colour, 0.0, 1.0)) * (1.0 - 0.65 * min(seen.a * 4.0, 1.0));
  colour = mix(colour, dot(colour, vec3(0.30, 0.59, 0.11)) * vec3(0.92, 0.97, 1.10), 0.45 * uSlow);
  colour *= 1.0 - (0.24 + 0.36 * uSlow) * smoothstep(0.30 - 0.10 * uSlow, 0.78, length(c));
  outColour = vec4(colour, 1.0);
}`;

  // Sharpens last of all, and adapts: strong where the picture is soft, gentle where neighbours
  // already differ a lot, so edges get crisp without a bright line along them.
  const SHARP = HEAD + `
uniform sampler2D uImage;
uniform float uSharp;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), top = textureSize(uImage, 0) - 1;
  vec3 e = texelFetch(uImage, at, 0).rgb;
  vec3 n = texelFetch(uImage, min(at + ivec2(0, 1), top), 0).rgb, s = texelFetch(uImage, max(at - ivec2(0, 1), ivec2(0)), 0).rgb;
  vec3 r = texelFetch(uImage, min(at + ivec2(1, 0), top), 0).rgb, l = texelFetch(uImage, max(at - ivec2(1, 0), ivec2(0)), 0).rgb;
  vec3 low = min(e, min(min(n, s), min(r, l))), high = max(e, max(max(n, s), max(r, l)));
  vec3 room = sqrt(clamp(min(low, 1.0 - high) / max(high, vec3(0.004)), 0.0, 1.0));
  vec3 w = -room / mix(8.0, 5.0, uSharp);
  outColour = vec4(clamp(((n + s + r + l) * w + e) / (1.0 + 4.0 * w), 0.0, 1.0), 1.0);
}`;

  class Post {
    // Throws when this device cannot do it; the board is then drawn straight to the screen.
    constructor(gl, build, emptyVao) {
      this.gl = gl; this.vao = emptyVao;
      this.smooth = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      const vertex = TD.SHADERS.back[0];
      this.prog = {};
      for (const [name, source] of Object.entries({ ao: AO, blur: AO_BLUR, pick: PICK, shrink: SHRINK, grow: GROW, mix: MIX, sharp: SHARP })) {
        this.prog[name] = build(gl, vertex, source);
      }
      this.samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
      this.junk = [];
      this.w = 0; this.h = 0;
    }

    texture(w, h, internal, format, type, filter) {
      const gl = this.gl, texture = gl.createTexture();
      this.junk.push(() => gl.deleteTexture(texture));
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return texture;
    }

    // attach: [[attachment, texture]]
    frame(attach) {
      const gl = this.gl, frame = gl.createFramebuffer();
      this.junk.push(() => gl.deleteFramebuffer(frame));
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      for (const [slot, texture] of attach) gl.framebufferTexture2D(gl.FRAMEBUFFER, slot, gl.TEXTURE_2D, texture, 0);
      return frame;
    }

    check() {
      const gl = this.gl;
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) {
        throw new Error('This device cannot draw off screen');
      }
    }

    sheet(w, h, soft) {
      const gl = this.gl;
      const texture = soft ? this.texture(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR)
        : this.texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      const frame = this.frame([[gl.COLOR_ATTACHMENT0, texture]]);
      this.check();
      return { w, h, texture, frame };
    }

    fit(w, h) {
      if (w === this.w && h === this.h) return;
      const gl = this.gl;
      for (const drop of this.junk) drop();
      this.junk = [];
      this.w = w; this.h = h;
      gl.activeTexture(gl.TEXTURE0);

      this.canvas = this.frame([]);
      for (const [slot, format] of [[gl.COLOR_ATTACHMENT0, gl.RGBA8], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) {
        const buffer = gl.createRenderbuffer();
        this.junk.push(() => gl.deleteRenderbuffer(buffer));
        gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, format, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, buffer);
      }
      this.check();

      this.image = this.texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      this.depth = this.texture(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
      this.flat = this.frame([[gl.COLOR_ATTACHMENT0, this.image], [gl.DEPTH_ATTACHMENT, this.depth]]);
      this.check();

      this.mixed = this.sheet(w, h, false);
      const half = [Math.max(1, w >> 1), Math.max(1, h >> 1)];
      this.shade = [this.sheet(...half, false), this.sheet(...half, false)];
      this.glow = Array.from({ length: LEVELS }, (_, i) =>
        this.sheet(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)), this.smooth));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // One full-screen pass. textures: uniform name -> texture; sizes default to the target's.
    pass(name, target, textures, values) {
      const gl = this.gl, { program, at } = this.prog[name];
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.frame : null);
      const w = target ? target.w : this.w, h = target ? target.h : this.h;
      gl.viewport(0, 0, w, h);
      gl.useProgram(program);
      Object.entries(textures).forEach(([uniform, texture], unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform1i(at[uniform], unit);
      });
      if (at.uSize) gl.uniform2f(at.uSize, w, h);
      for (const [uniform, value] of Object.entries(values || {})) {
        if (!Array.isArray(value)) gl.uniform1f(at[uniform], value);
        else if (value.length === 2) gl.uniform2fv(at[uniform], value);
        else gl.uniform4fv(at[uniform], value);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // plain: skip the contact shading, for slow devices. slow: how far into slow motion, 0 to 1.
    finish(rig, look, plain, slow) {
      const gl = this.gl, w = this.w, h = this.h, p = rig.proj;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.canvas);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flat);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);

      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
      gl.bindVertexArray(this.vao);

      const range = [rig.near, rig.far];
      if (!plain) {
        this.pass('ao', this.shade[0], { uDepth: this.depth }, {
          uLens: [p[0], p[5], p[8], p[9]], uPlane: [p[10], p[14]], uRange: range, uFull: [w, h], uScale: 0.5 * h * p[5] * AO_REACH,
        });
        this.pass('blur', this.shade[1], { uImage: this.shade[0].texture }, { uRange: range });
      }

      const glow = this.glow, stepOf = (sheet) => [1 / sheet.w, 1 / sheet.h];
      this.pass('pick', glow[0], { uImage: this.image }, { uStep: [1 / w, 1 / h], uThreshold: look.threshold });
      for (let i = 1; i < LEVELS; i++) this.pass('shrink', glow[i], { uImage: glow[i - 1].texture }, { uStep: stepOf(glow[i - 1]) });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = LEVELS - 1; i > 0; i--) this.pass('grow', glow[i - 1], { uImage: glow[i].texture }, { uStep: stepOf(glow[i]), uGain: SPREAD });
      gl.disable(gl.BLEND);

      this.pass('mix', this.mixed, { uImage: this.image, uBloom: glow[0].texture, uShade: this.shade[1].texture },
        { uStrength: look.strength, uShading: plain ? 0 : 1, uSlow: slow });
      this.pass('sharp', null, { uImage: this.mixed.texture }, { uSharp: 0.55 });
      gl.bindVertexArray(null);
    }
  }

  TD.Post = Post;
})(window);
