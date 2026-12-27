'use strict';
// One WebGL context for the entire editor. Alternate textures between passes
// and draw the last pass directly to the canvas consumed by the mapping renderer.
LumaForge.effectShaders = {
  vertex: `#version 300 es
    out vec2 uv;
    void main() {
      vec2 p = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
      uv = vec2(p.x, 1. - p.y);
      gl_Position = vec4(p * 2. - 1., 0., 1.);
    }`,
  fragment: `#version 300 es
    precision highp float;
    in vec2 uv;
    out vec4 color;
    uniform sampler2D image, history;
    uniform int mode;
    uniform vec3 args;
    const float tau = 6.28318530718;

    vec4 sampleAt(vec2 p) {
      return texture(image, vec2(p.x, 1. - p.y));
    }
    float fold(float x) { return 1. - abs(mod(x, 2.) - 1.); }
    vec4 glow(vec2 p) {
      vec4 c = sampleAt(p);
      vec3 rgb = max(c.rgb - .32 * c.a, vec3(0.));
      return vec4(rgb, max(max(rgb.r, rgb.g), rgb.b));
    }
    void main() {
      vec2 p = uv - .5;
      if (mode == 0) {
        float slice = tau / args.x;
        float theta = p.x == 0. && p.y == 0. ? 0. : atan(p.y, p.x);
        float angle = abs(mod(theta + slice * .5, slice) - slice * .5) + args.y;
        vec2 q = .5 + length(p) * vec2(cos(angle), sin(angle));
        color = sampleAt(vec2(fold(q.x), fold(q.y)));
      } else if (mode == 1) {
        vec2 q = uv;
        if (args.x != 1.) q.x = abs(args.y - abs(uv.x - args.y));
        if (args.x != 0.) q.y = abs(args.y - abs(uv.y - args.y));
        color = sampleAt(q);
      } else if (mode == 2) {
        float row = floor(uv.y * 44.);
        float noise = fract(sin(row * 38.1 + args.y * 5.7) * 4375.65);
        float x = uv.x + (noise > .72 ? (noise - .86) * args.x : 0.);
        float split = args.x * .028;
        vec4 red = sampleAt(vec2(x + split, uv.y));
        vec4 mid = sampleAt(vec2(x, uv.y));
        vec4 blue = sampleAt(vec2(x - split, uv.y));
        color = vec4(red.r, mid.g, blue.b, max(mid.a, max(red.a, blue.a)));
      } else if (mode == 3) {
        float x = uv.x + sin(uv.y * tau * args.y + args.z) * args.x;
        color = sampleAt(vec2(fold(x), uv.y));
      } else if (mode == 4) {
        vec2 stepUV = args.y * vec2(args.z, 1.);
        vec4 light = vec4(0.);
        for (int i = 0; i < 8; ++i) {
          float theta = float(i) * tau / 8.;
          vec2 delta = stepUV * vec2(cos(theta), sin(theta));
          light += glow(uv + delta) + 2. * glow(uv + delta * .4);
        }
        color = min(vec4(1.), sampleAt(uv) + light * (args.x / 24.));
      } else {
        vec2 q = .5 + p * args.y;
        vec4 old = texture(history, vec2(q.x, 1. - q.y));
        color = max(sampleAt(uv), old * args.x);
      }
    }`,
};

LumaForge.createGLEffects = function createGLEffects(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: true, depth: false, stencil: false, antialias: false, premultipliedAlpha: true,
  });
  if (!gl) return null;
  function build(fragment) {
    const program = gl.createProgram();
    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    compile(gl.VERTEX_SHADER, LumaForge.effectShaders.vertex);
    compile(gl.FRAGMENT_SHADER, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw Error(error);
    }
    gl.useProgram(program);
    const location = (name) => gl.getUniformLocation(program, name);
    gl.uniform1i(location('image'), 0);
    gl.uniform1i(location('history'), 1);
    return { program, mode: location('mode'), args: location('args') };
  }
  const standard = build(LumaForge.effectShaders.fragment), custom = new Map();
  function select(shader) {
    if (!shader) return standard;
    if (!custom.has(shader.gl)) {
      const fragment = `#version 300 es
        precision highp float;
        in vec2 uv;
        out vec4 color;
        uniform sampler2D image;
        uniform vec3 args;
        float divide(float a, float b) { return abs(b) < 0.00001 ? 0.0 : a/b; }
        void main() {
          vec4 src = texture(image, vec2(uv.x, 1.0 - uv.y));
          vec3 pixel = src.rgb / max(src.a, 0.00001);
          vec3 rgb = clamp(vec3(${shader.gl}), 0.0, 1.0);
          color = vec4(mix(pixel, rgb, args.x) * src.a, src.a);
        }`;
      if (custom.size >= 32) {
        const first = custom.keys().next().value;
        gl.deleteProgram(custom.get(first).program);
        custom.delete(first);
      }
      custom.set(shader.gl, build(fragment));
    }
    return custom.get(shader.gl);
  }
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  function texture() {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const direction of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, direction, gl.CLAMP_TO_EDGE);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
    return tex;
  }
  function allocate(tex, w, h) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }
  const input = texture(), targets = [texture(), texture()];
  const frame = gl.createFramebuffer();
  let width, height;
  function render(source, passes) {
    if (gl.isContextLost()) throw Error('Lost effects context');
    if (width !== source.width || height !== source.height) {
      canvas.width = width = source.width;
      canvas.height = height = source.height;
      gl.viewport(0, 0, width, height);
      for (const tex of targets) allocate(tex, width, height);
    }
    gl.bindTexture(gl.TEXTURE_2D, input);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    let read = input;
    for (const [i, pass] of passes.entries()) {
      const last = i === passes.length - 1;
      const target = targets[i % 2];
      gl.bindFramebuffer(gl.FRAMEBUFFER, last ? null : frame);
      if (!last) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
          throw Error('Effects framebuffer unavailable');
      }
      gl.activeTexture(gl.TEXTURE1);
      const trail = pass.trail;
      if (trail && !trail.buffer) {
        trail.buffer = texture();
        allocate(trail.buffer, width, height);
      }
      gl.bindTexture(gl.TEXTURE_2D, trail?.buffer || input);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, read);
      const { program, mode, args } = select(pass.shader);
      gl.useProgram(program);
      gl.uniform1i(mode, pass.mode);
      gl.uniform3fv(args, pass.args);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (trail && pass.advance) {
        gl.bindTexture(gl.TEXTURE_2D, trail.buffer);
        gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
      }
      read = target;
    }
    if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error('Effects unavailable');
    return canvas;
  }
  return { render, release: (buffer) => gl.deleteTexture(buffer) };
};
