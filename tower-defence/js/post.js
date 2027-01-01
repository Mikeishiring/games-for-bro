// What happens to the picture after the board is drawn: glow around things that shine by their own
// light, then sharpening, glow and a light film vignette in one single pass onto the screen.
// (Darkness in the creases is worked out while the board is drawn: contact() in shaders.js.)
// The board is drawn into `canvas` here; finish() puts the result on the screen.
(function (root) {
  const TD = root.TD = root.TD || {};
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nout vec4 outColour;\n';
  const LEVELS = 3;       // glow sizes: a quarter of the picture, an eighth, a sixteenth
  const WIDE = 1;         // how much the widest glow adds to the one before it
  const GAIN = 1.25;      // how strong the two come out together

  // Keeps only light sources above the threshold. Alpha holds their strength / 4. The four looks
  // each blend four dots, so together they see every dot of the picture once.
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

  // Dual Kawase: five looks on the way down, eight on the way up. uStep is one dot of the picture read.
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
  vec2 uv = gl_FragCoord.xy / uSize, h = uStep * 0.7;
  vec3 c = texture(uImage, uv + vec2(h.x * 2.0, 0.0)).rgb + texture(uImage, uv - vec2(h.x * 2.0, 0.0)).rgb
    + texture(uImage, uv + vec2(0.0, h.y * 2.0)).rgb + texture(uImage, uv - vec2(0.0, h.y * 2.0)).rgb;
  c += 2.0 * (texture(uImage, uv + h).rgb + texture(uImage, uv - h).rgb
    + texture(uImage, uv + vec2(h.x, -h.y)).rgb + texture(uImage, uv + vec2(-h.x, h.y)).rgb);
  outColour = vec4(c / 12.0 * uGain, 1.0);
}`;

  // The last pass. The sharpening adapts: strong where the picture is soft, gentle where neighbours
  // already differ a lot, so edges get crisp without a bright line along them.
  const LAST = HEAD + `
uniform sampler2D uImage;
uniform sampler2D uBloom;
uniform vec2 uSize;
uniform float uStrength;
uniform float uSharp;
uniform float uSlow; // 1 while a unit is being carried and the battle holds its breath
uniform float uTilt; // how soft the very top and bottom get, like a photo of a model town
const vec2 ROUND[8] = vec2[8](vec2(1.0, 0.0), vec2(0.707, 0.707), vec2(0.0, 1.0), vec2(-0.707, 0.707), vec2(-1.0, 0.0), vec2(-0.707, -0.707), vec2(0.0, -1.0), vec2(0.707, -0.707));
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), top = textureSize(uImage, 0) - 1;
  vec4 seen = texelFetch(uImage, min(at, top), 0);
  vec3 e = seen.rgb;
  vec3 n = texelFetch(uImage, min(at + ivec2(0, 1), top), 0).rgb, s = texelFetch(uImage, max(at - ivec2(0, 1), ivec2(0)), 0).rgb;
  vec3 r = texelFetch(uImage, min(at + ivec2(1, 0), top), 0).rgb, l = texelFetch(uImage, max(at - ivec2(1, 0), ivec2(0)), 0).rgb;
  vec3 low = min(e, min(min(n, s), min(r, l))), high = max(e, max(max(n, s), max(r, l)));
  vec3 room = sqrt(clamp(min(low, 1.0 - high) / max(high, vec3(0.004)), 0.0, 1.0));
  vec3 w = -room / mix(8.0, 5.0, uSharp);
  vec3 colour = clamp(((n + s + r + l) * w + e) / (1.0 + 4.0 * w), 0.0, 1.0);

  vec2 uv = gl_FragCoord.xy / uSize;
  // Only in the outer 15% at either end. The 70% between, where the fighting is, stays as sharp as it was.
  float rim = max(smoothstep(0.85, 1.0, uv.y), 1.0 - smoothstep(0.0, 0.15, uv.y)) * uTilt;
  if (rim > 0.001) {
    vec2 reach = rim * uSize.y * 0.0075 / uSize;
    vec3 soft = e * 2.0;
    for (int i = 0; i < 8; i++) soft += textureLod(uImage, uv + ROUND[i] * reach * (i % 2 == 0 ? 1.0 : 0.55), 0.0).rgb;
    colour = mix(colour, soft * 0.1, min(rim * 4.0, 1.0));
  }
  vec3 bloom = 1.0 - exp(-texture(uBloom, uv).rgb * uStrength);
  // The glow belongs round a light, not on it: piled onto the core it would bleach the colour.
  colour += bloom * (1.0 - 0.6 * colour) * (1.0 - 0.65 * min(seen.a * 4.0, 1.0));
  colour = mix(colour, dot(colour, vec3(0.30, 0.59, 0.11)) * vec3(0.92, 0.97, 1.10), 0.45 * uSlow);
  colour *= 1.0 - (0.24 + 0.36 * uSlow) * smoothstep(0.30 - 0.10 * uSlow, 0.78, length(uv - 0.5));
  outColour = vec4(colour, 1.0);
}`;

  class Post {
    // Throws when this device cannot do it; the board is then drawn straight to the screen.
    constructor(gl, build, emptyVao) {
      this.gl = gl; this.vao = emptyVao;
      this.smooth = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      const vertex = TD.SHADERS.back[0];
      this.prog = {};
      for (const [name, source] of Object.entries({ pick: PICK, shrink: SHRINK, grow: GROW, last: LAST })) {
        this.prog[name] = build(gl, vertex, source);
      }
      this.most = gl.getParameter(gl.MAX_SAMPLES);
      this.junk = [];
      this.w = 0; this.h = 0; this.samples = -1;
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

    // samples: how many times each dot is looked at along the edges of things; 0 for no smoothing.
    fit(w, h, samples) {
      const many = Math.min(samples, this.most);
      if (w === this.w && h === this.h && many === this.samples) return;
      const gl = this.gl;
      for (const drop of this.junk) drop();
      this.junk = [];
      this.w = w; this.h = h; this.samples = many;
      gl.activeTexture(gl.TEXTURE0);

      this.canvas = this.frame([]);
      for (const [slot, format] of [[gl.COLOR_ATTACHMENT0, gl.RGBA8], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) {
        const buffer = gl.createRenderbuffer();
        this.junk.push(() => gl.deleteRenderbuffer(buffer));
        gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, many, format, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, buffer);
      }
      this.check();

      this.image = this.texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      this.flat = this.frame([[gl.COLOR_ATTACHMENT0, this.image]]);
      this.check();
      this.glow = Array.from({ length: LEVELS }, (_, i) =>
        this.sheet(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2)), this.smooth));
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
        if (Array.isArray(value)) gl.uniform2fv(at[uniform], value);
        else gl.uniform1f(at[uniform], value);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // slow: how far into slow motion, 0 to 1.
    finish(look, slow) {
      const gl = this.gl, w = this.w, h = this.h;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.canvas);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flat);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);

      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
      gl.bindVertexArray(this.vao);

      const [near, mid, far] = this.glow, stepOf = (sheet) => [1 / sheet.w, 1 / sheet.h];
      this.pass('pick', near, { uImage: this.image }, { uStep: [1 / w, 1 / h], uThreshold: look.threshold });
      this.pass('shrink', mid, { uImage: near.texture }, { uStep: stepOf(near) });
      this.pass('shrink', far, { uImage: mid.texture }, { uStep: stepOf(mid) });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      this.pass('grow', mid, { uImage: far.texture }, { uStep: stepOf(far), uGain: WIDE });
      gl.disable(gl.BLEND);
      this.pass('grow', near, { uImage: mid.texture }, { uStep: stepOf(mid), uGain: GAIN });

      this.pass('last', null, { uImage: this.image, uBloom: near.texture }, { uStrength: look.strength, uSharp: this.samples ? 0.65 : 0.3, uSlow: slow, uTilt: look.tilt }); // gentler on unsmoothed edges, or they turn to stairs
      gl.bindVertexArray(null);
    }
  }

  TD.Post = Post;
})(window);
