// WebGL renderer + post-processing: bloom, speed FX (radial motion blur, speed lines,
// chromatic aberration, boost grade, vignette, impact flash), tone mapping, FXAA.
//
// Per view the frame goes: scene -> HDR target (MSAA on ULTRA) -> bloom (half res and down)
// -> one "final" pass (speed FX + bloom + sun shafts + tone mapping + sRGB + dither) -> FXAA,
// rescale and a light sharpen on the way to the screen. The scene renders at `scale` x the
// canvas resolution: the dynamic resolution below lowers it a little when the GPU can't hold
// 60 fps (rather than the frame rate dropping), and ULTRA raises it above 1 (supersampling)
// when the GPU has room.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

const VERT = /* glsl */ `
  precision highp float;
  in vec3 position;
  in vec2 uv;
  uniform mat4 modelViewMatrix, projectionMatrix;
  out vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

// x if it's a sane number, else 0 for NaN / clamped for infinity. Plain comparisons (false for
// NaN) rather than isnan(), which some mobile shader compilers optimise away.
const FINITE = /* glsl */ `
  float finite1(float x, float hi) { return x >= 0.0 ? min(x, hi) : 0.0; }
  vec3 finite3(vec3 v, float hi) { return vec3(finite1(v.r, hi), finite1(v.g, hi), finite1(v.b, hi)); }
`;

// speed FX + bloom + shafts + ACES + sRGB in one pass. The blur's taps are spaced ~1.5 px apart,
// so the screen centre - where the blur is short - costs a couple of taps instead of all of
// them; textureLod keeps the branches real branches (D3D flattens ones that need derivatives).
function finalShader(samples) {
  return {
    uniforms: {
      tDiffuse: { value: null },
      tBloom: { value: null },
      tShafts: { value: null },
      uBloomOn: { value: 0 },
      uShaftColor: { value: new THREE.Color(0, 0, 0) },
      uTexel: { value: new THREE.Vector2(1 / 1024, 1 / 1024) },
      uBlur: { value: 0 },
      uCA: { value: 0 },
      uLines: { value: 0 },
      uBoost: { value: 0 },
      uFlash: { value: 0 },
      uVignette: { value: 0.35 },
      uTime: { value: 0 },
      uAspect: { value: 1 },
      uCenter: { value: new THREE.Vector2(0.5, 0.52) },
      uSlowmo: { value: 0 },
      toneMappingExposure: { value: 1 },
    },
    defines: { SAMPLES: samples },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D tDiffuse, tBloom, tShafts;
      uniform float uBloomOn;
      uniform vec3 uShaftColor;
      uniform vec2 uTexel;
      uniform float uBlur, uCA, uLines, uBoost, uFlash, uVignette, uTime, uAspect, uSlowmo;
      uniform vec2 uCenter;
      in vec2 vUv;
      out vec4 fragColor;
      #include <tonemapping_pars_fragment>
      #include <colorspace_pars_fragment>
      float hash(float n) { return fract(sin(n) * 43758.5453123); }
      ${FINITE}
      void main() {
        vec2 d = vUv - uCenter;
        float r = length(d * vec2(uAspect, 1.0));
        float amt = uBlur * smoothstep(0.1, 0.75, r);
        float ca = uCA * r * 0.012;
        vec2 streak = d * amt * 0.14; // the whole blur, in uv
        float lenPx = length(streak / uTexel);
        vec3 col = vec3(0.0);
        if (lenPx > 0.75 || ca > 0.0002) {
          int n = int(clamp(ceil(lenPx / 1.5) + 1.0, 2.0, float(SAMPLES)));
          float inv = 1.0 / float(n - 1);
          float wsum = 0.0;
          if (ca > 0.0002) {
            for (int i = 0; i < n; i++) {
              float t = float(i) * inv;
              float w = 1.0 - t * 0.65;
              vec2 uv = vUv - streak * t;
              col.r += textureLod(tDiffuse, uv + d * ca, 0.0).r * w;
              col.g += textureLod(tDiffuse, uv, 0.0).g * w;
              col.b += textureLod(tDiffuse, uv - d * ca, 0.0).b * w;
              wsum += w;
            }
          } else {
            for (int i = 0; i < n; i++) {
              float t = float(i) * inv;
              float w = 1.0 - t * 0.65;
              col += textureLod(tDiffuse, vUv - streak * t, 0.0).rgb * w;
              wsum += w;
            }
          }
          col /= wsum;
        } else {
          col = textureLod(tDiffuse, vUv, 0.0).rgb;
        }
        // bloom and shafts spread each pixel over many others: one NaN or infinity in the HDR frame
        // (a phone GPU's half floats overflow sooner) would turn a blob, or with the shafts (smeared
        // towards the sun from everywhere) the whole picture, black. Bad values are dropped here.
        if (uBloomOn > 0.5) col += finite3(textureLod(tBloom, vUv - streak * 0.3, 0.0).rgb, 64.0);
        #ifdef SHAFTS
          col += finite1(textureLod(tShafts, vUv, 0.0).r, 8.0) * uShaftColor;
        #endif

        // speed lines streaming out from the vanishing point
        if (uLines > 0.001) {
          float ang = atan(d.y, d.x * uAspect) / 6.2831853 + 0.5;
          float cells = 110.0;
          float id = floor(ang * cells);
          float rnd = hash(id * 1.37);
          float fr = fract(ang * cells);
          float thin = 1.0 - smoothstep(0.0, 0.12, abs(fr - 0.5));
          float along = fract(r * (1.2 + rnd) - uTime * (1.8 + rnd * 2.2) + rnd * 7.0);
          float seg = smoothstep(0.0, 0.08, along) * (1.0 - smoothstep(0.1, 0.45, along));
          float mask = step(0.62, rnd) * seg * thin * smoothstep(0.28, 0.8, r);
          col += vec3(1.0, 0.96, 0.9) * mask * uLines * 0.4;
        }

        // boost grade: warmer highlights, cooler shadows, a touch more contrast
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 graded = mix(col * vec3(0.92, 0.98, 1.12), col * vec3(1.18, 1.0, 0.86), smoothstep(0.1, 1.2, lum));
        col = mix(col, graded * 1.06, uBoost);

        // slow motion: desaturate slightly and add cool tint
        col = mix(col, vec3(lum) * vec3(0.85, 0.95, 1.15), uSlowmo * 0.45);

        col += vec3(1.0, 0.9, 0.8) * uFlash;
        col *= 1.0 - uVignette * smoothstep(0.35, 1.05, r);

        vec4 o = sRGBTransferOETF(vec4(ACESFilmicToneMapping(col), 1.0));
        // dither the 8-bit result so sky gradients and fog don't band
        vec2 p = gl_FragCoord.xy + fract(uTime * 7.31) * 37.0;
        float dn = fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) + fract(52.9829189 * fract(dot(p + 17.0, vec2(0.00583715, 0.06711056)))) - 1.0;
        o.rgb += dn / 255.0;
        fragColor = o;
      }
    `,
  };
}

// FXAA (three's) + rescale to the canvas + a contrast-limited sharpen. Runs on the tone-mapped
// 8-bit image. Upscaled frames get more sharpening; supersampled ones are box-filtered down.
function aaShader() {
  const src = FXAAShader.fragmentShader;
  const body = src.slice(0, src.lastIndexOf('void main()'));
  return {
    uniforms: { tDiffuse: { value: null }, resolution: { value: new THREE.Vector2(1 / 1024, 1 / 512) }, uSharp: { value: 0 }, uScale: { value: 1 } },
    vertexShader: FXAAShader.vertexShader,
    fragmentShader: body + /* glsl */ `
      uniform float uSharp, uScale;
      void main() {
        vec3 c;
        #if defined(DOWNSAMPLE)
          vec2 o = resolution.xy * uScale * 0.25;
          c = 0.25 * (texture(tDiffuse, vUv + vec2(-o.x, -o.y)).rgb + texture(tDiffuse, vUv + vec2(o.x, -o.y)).rgb
            + texture(tDiffuse, vUv + vec2(-o.x, o.y)).rgb + texture(tDiffuse, vUv + vec2(o.x, o.y)).rgb);
        #elif defined(USE_FXAA)
          c = ApplyFXAA(tDiffuse, resolution.xy, vUv).rgb;
        #else
          c = texture(tDiffuse, vUv).rgb;
        #endif
        #ifndef DOWNSAMPLE
        if (uSharp > 0.001) {
          vec3 n = texture(tDiffuse, vUv + vec2(0.0, resolution.y)).rgb;
          vec3 s = texture(tDiffuse, vUv - vec2(0.0, resolution.y)).rgb;
          vec3 e = texture(tDiffuse, vUv + vec2(resolution.x, 0.0)).rgb;
          vec3 w = texture(tDiffuse, vUv - vec2(resolution.x, 0.0)).rgb;
          vec3 mn = min(c, min(min(n, s), min(e, w))), mx = max(c, max(max(n, s), max(e, w)));
          c = clamp(c + (c - (n + s + e + w) * 0.25) * uSharp, mn, mx);
        }
        #endif
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  };
}

// ULTRA: light shafts. The bright sky round the sun (the sky dome draws an HDR sun disc and
// marks its pixels with alpha 0) is smeared away from the sun in two quarter-resolution passes,
// so hills, trees, buildings and cars in front of it cut dark streaks through the light.
function shaftShader(first) {
  return {
    uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 }, uLen: { value: 1 }, uThresh: { value: 1.2 } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D tDiffuse;
      uniform vec2 uSun;
      uniform float uAspect, uLen, uThresh;
      in vec2 vUv;
      out vec4 fragColor;
      ${FINITE}
      float tap(vec2 uv) {
        ${first ? `
        vec4 c = textureLod(tDiffuse, uv, 0.0);
        // NaN or infinity here would be smeared over the whole screen (see the final pass)
        float l = finite1(dot(finite3(c.rgb, 1024.0), vec3(0.2126, 0.7152, 0.0722)), 1024.0);
        c.a = c.a >= 0.0 ? min(c.a, 1.0) : 1.0;
        vec2 dd = (uv - uSun) * vec2(uAspect, 1.0);
        // only the sky gives off shafts (the sky writes alpha 0, everything solid 1): glare on
        // water or paint near the sun mustn't smear streaks down the road
        return (1.0 - clamp(c.a, 0.0, 1.0)) * max(0.0, l - uThresh) * exp(-dot(dd, dd) * 9.0) * step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);` : `
        return finite1(textureLod(tDiffuse, uv, 0.0).r, 8.0);`}
      }
      void main() {
        vec2 dir = (uSun - vUv) * uLen / 16.0;
        vec2 uv = vUv + dir * 0.5; // the second pass fills in between the first one's taps
        float acc = 0.0, w = 1.0, wsum = 0.0;
        for (int i = 0; i < 16; i++) { acc += tap(uv) * w; wsum += w; w *= 0.93; uv += dir; }
        fragColor = vec4(min(acc / wsum * ${first ? '1.0' : '1.6'}, 4.0), 0.0, 0.0, 1.0);
      }
    `,
  };
}

// bloom split from its blend: the final pass reads the bloom texture itself, which saves a
// full-resolution read + write of the HDR frame
class Bloom extends UnrealBloomPass {
  renderBloom(renderer, input) {
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.getClearColor(this._oldClearColor);
    this._oldClearAlpha = renderer.getClearAlpha();
    renderer.setClearColor(this.clearColor, 0);
    this.highPassUniforms.tDiffuse.value = input.texture;
    this.highPassUniforms.luminosityThreshold.value = this.threshold;
    this._fsQuad.material = this.materialHighPassFilter;
    renderer.setRenderTarget(this.renderTargetBright);
    renderer.clear();
    this._fsQuad.render(renderer);
    let rt = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i];
      this._fsQuad.material = m;
      m.uniforms.colorTexture.value = rt.texture;
      m.uniforms.direction.value = UnrealBloomPass.BlurDirectionX;
      renderer.setRenderTarget(this.renderTargetsHorizontal[i]);
      renderer.clear();
      this._fsQuad.render(renderer);
      m.uniforms.colorTexture.value = this.renderTargetsHorizontal[i].texture;
      m.uniforms.direction.value = UnrealBloomPass.BlurDirectionY;
      renderer.setRenderTarget(this.renderTargetsVertical[i]);
      renderer.clear();
      this._fsQuad.render(renderer);
      rt = this.renderTargetsVertical[i];
    }
    this._fsQuad.material = this.compositeMaterial;
    this.compositeMaterial.uniforms.bloomStrength.value = this.strength;
    this.compositeMaterial.uniforms.bloomRadius.value = this.radius;
    this.compositeMaterial.uniforms.bloomTintColors.value = this.bloomTintColors;
    renderer.setRenderTarget(this.renderTargetsHorizontal[0]);
    renderer.clear();
    this._fsQuad.render(renderer);
    renderer.setClearColor(this._oldClearColor, this._oldClearAlpha);
    renderer.autoClear = oldAutoClear;
    return this.renderTargetsHorizontal[0].texture;
  }
}

const _v = new THREE.Vector3(), _f = new THREE.Vector3();

// One "view" = a camera + its own post chain. Single player uses one full-screen view; split
// screen uses two stacked views.
class View {
  constructor(renderer, camera, quality) {
    this.renderer = renderer;
    this.camera = camera;
    this.scene = null;
    this.fx = { blur: 0, ca: 0, lines: 0, boost: 0, flash: 0, slowmo: 0, weather: 0 };
    const q = quality;
    this.msaa = q.msaa || 0;
    this.fxaa = !this.msaa;
    this.sceneRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.msaa });
    this.ldrRT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.bloom = new Bloom(new THREE.Vector2(256, 256), 0.6, 0.55, 0.9);
    this.bloom.enabled = q.bloom;
    const fs = finalShader(q.blurSamples);
    this.shafts = !!q.shafts;
    if (this.shafts) {
      fs.defines.SHAFTS = 1;
      this.shaftRT = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
      this.shaftMat = [true, false].map((first) => new THREE.RawShaderMaterial({ ...shaftShader(first), glslVersion: THREE.GLSL3 }));
    }
    this.finalMat = new THREE.RawShaderMaterial({ ...fs, glslVersion: THREE.GLSL3 });
    this.aaMats = {}; // by mode: fxaa / plain / down
    this.quad = new FullScreenQuad(this.finalMat);
    this.scale = 1;
    this.sharp = q.sharpen ?? 0.15;
  }

  aaMaterial(mode) {
    if (!this.aaMats[mode]) {
      const s = aaShader();
      const m = new THREE.ShaderMaterial({ ...s, uniforms: THREE.UniformsUtils.clone(s.uniforms), depthTest: false, depthWrite: false });
      if (mode === 'fxaa') m.defines.USE_FXAA = 1;
      if (mode === 'down') m.defines.DOWNSAMPLE = 1;
      this.aaMats[mode] = m;
    }
    return this.aaMats[mode];
  }

  setBloom(b) {
    this.bloom.strength = b.strength;
    this.bloom.radius = b.radius;
    this.bloom.threshold = b.threshold;
  }

  // w x h: the view on the canvas (CSS px); pr: canvas pixel ratio; scale: scene resolution / canvas
  resize(w, h, pr, scale) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.outW = Math.max(1, Math.round(w * pr)); this.outH = Math.max(1, Math.round(h * pr));
    const sw = Math.max(1, Math.round(this.outW * scale)), sh = Math.max(1, Math.round(this.outH * scale));
    this.scale = scale;
    this.sceneRT.setSize(sw, sh);
    this.ldrRT.setSize(sw, sh);
    // bloom works at (up to) the canvas resolution, so supersampling doesn't make it narrower
    this.bloom.setSize(Math.min(sw, this.outW), Math.min(sh, this.outH));
    if (this.shafts) for (const rt of this.shaftRT) rt.setSize(Math.max(1, Math.round(this.outW / 4)), Math.max(1, Math.round(this.outH / 4)));
    const u = this.finalMat.uniforms;
    u.uAspect.value = w / h;
    u.uTexel.value.set(1 / sw, 1 / sh);
    this.sceneW = sw; this.sceneH = sh;
  }

  // ULTRA sun shafts: where the sun is on screen and how strongly it shows
  updateShafts(sun, mirror) {
    const u = this.finalMat.uniforms.uShaftColor.value;
    if (!sun) { u.setRGB(0, 0, 0); return false; }
    const cam = this.camera;
    _v.copy(sun.dir); if (mirror) _v.x = -_v.x;
    cam.getWorldDirection(_f);
    const facing = _f.dot(_v);
    _v.multiplyScalar(1000).add(cam.position).project(cam);
    const x = _v.x * 0.5 + 0.5, y = _v.y * 0.5 + 0.5;
    const off = Math.max(0, Math.max(Math.abs(_v.x), Math.abs(_v.y)) - 1);
    const k = sun.strength * THREE.MathUtils.smoothstep(facing, 0.15, 0.6) * Math.max(0, 1 - off * 1.5);
    u.copy(sun.color).multiplyScalar(k);
    if (k <= 0.001) return false;
    for (const m of this.shaftMat) { m.uniforms.uSun.value.set(x, y); m.uniforms.uAspect.value = this.camera.aspect; }
    this.shaftMat[0].uniforms.uLen.value = 0.9;
    this.shaftMat[1].uniforms.uLen.value = 0.9 / 16;
    this.shaftMat[0].uniforms.uThresh.value = sun.thresh;
    return true;
  }

  render(time, motionBlur, exposure, sun, mirror, toScreen) {
    const r = this.renderer, fx = this.fx, u = this.finalMat.uniforms;
    if (!this.scene) return;
    r.setRenderTarget(this.sceneRT);
    r.render(this.scene, this.camera);
    if (this.bloom.enabled) u.tBloom.value = this.bloom.renderBloom(r, this.sceneRT);
    u.uBloomOn.value = this.bloom.enabled ? 1 : 0;
    if (this.shafts) {
      if (this.updateShafts(sun, mirror)) {
        this.shaftMat[0].uniforms.tDiffuse.value = this.sceneRT.texture;
        this.quad.material = this.shaftMat[0];
        r.setRenderTarget(this.shaftRT[0]);
        this.quad.render(r);
        this.shaftMat[1].uniforms.tDiffuse.value = this.shaftRT[0].texture;
        this.quad.material = this.shaftMat[1];
        r.setRenderTarget(this.shaftRT[1]);
        this.quad.render(r);
      }
      u.tShafts.value = this.shaftRT[1].texture;
    }
    u.tDiffuse.value = this.sceneRT.texture;
    u.uBlur.value = motionBlur ? fx.blur : 0;
    u.uCA.value = fx.ca;
    u.uLines.value = fx.lines;
    u.uBoost.value = fx.boost;
    u.uFlash.value = fx.flash + (fx.weather || 0) * 0.12;
    u.uSlowmo.value = fx.slowmo;
    u.uTime.value = time;
    u.toneMappingExposure.value = exposure;
    this.quad.material = this.finalMat;
    const down = this.scale > 1.01, up = this.scale < 0.99;
    const sharp = down ? 0 : this.sharp + (up ? (1 - this.scale) * 0.9 : 0);
    if (!this.fxaa && !down && !up && sharp <= 0.001) {
      r.setRenderTarget(toScreen);
      this.quad.render(r);
      return;
    }
    r.setRenderTarget(this.ldrRT);
    this.quad.render(r);
    const aa = this.aaMaterial(down ? 'down' : this.fxaa ? 'fxaa' : 'plain');
    aa.uniforms.tDiffuse.value = this.ldrRT.texture;
    aa.uniforms.resolution.value.set(1 / this.sceneW, 1 / this.sceneH);
    aa.uniforms.uSharp.value = Math.min(0.6, sharp);
    aa.uniforms.uScale.value = this.scale;
    this.quad.material = aa;
    r.setRenderTarget(toScreen);
    this.quad.render(r);
  }

  dispose() {
    this.sceneRT.dispose(); this.ldrRT.dispose(); this.bloom.dispose();
    this.finalMat.dispose();
    for (const m of Object.values(this.aaMats)) m.dispose();
    if (this.shafts) { for (const rt of this.shaftRT) rt.dispose(); for (const m of this.shaftMat) m.dispose(); }
    this.quad.dispose();
  }
}

// Dynamic resolution: holds the frame rate by nudging the scene resolution (in 5% steps,
// between the level's floor and ceiling) instead of letting frames drop. It reads the GPU's
// own frame time where the browser offers a timer, otherwise the frame rate.
class DynamicResolution {
  constructor(gl) {
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.queries = [];
    this.active = null;
    this.reset();
  }

  reset() {
    this.gpuSum = 0; this.gpuN = 0; this.time = 0; this.frames = 0;
    this.cool = 1; this.calm = 0; this.upBlockedUntil = 0; this.lastUp = -1;
    this.clock = 0;
  }

  begin() {
    if (!this.ext || this.active || this.queries.length > 4) return;
    const q = this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.active = q;
  }

  end() {
    if (!this.active) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.queries.push(this.active);
    this.active = null;
  }

  poll() {
    const gl = this.gl;
    while (this.queries.length) {
      const q = this.queries[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      const disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
      gl.deleteQuery(q);
      this.queries.shift();
      if (!disjoint && ns > 0) { this.gpuSum += ns / 1e6; this.gpuN++; }
    }
  }

  // returns the new scale, or null to keep it
  update(dt, scale, min, max) {
    if (this.ext) this.poll();
    this.clock += dt; this.time += dt; this.frames++;
    this.cool -= dt;
    if (this.time < 0.5) return null;
    const fps = this.frames / this.time;
    const gpu = this.gpuN >= 8 ? this.gpuSum / this.gpuN : null;
    this.lastFps = fps; this.lastGpu = gpu;
    this.time = 0; this.frames = 0; this.gpuSum = 0; this.gpuN = 0;
    if (this.cool > 0) return null;
    const q = (s) => Math.max(min, Math.min(max, Math.round(s * 20) / 20));
    let next = scale;
    if (gpu !== null) {
      // aim the GPU at ~13.5 ms (60 fps with room for the compositor). A frame held up by the CPU
      // instead gains nothing from fewer pixels, so this goes by the GPU's time alone.
      const budget = 13.5;
      if (gpu > budget * 1.08) next = q(Math.min(scale - 0.05, scale * Math.sqrt(budget / gpu)));
      else if (gpu < budget * 0.72 && scale < max) {
        this.calm += 0.5;
        if (this.calm >= 1.5) next = q(Math.min(scale + 0.1, scale * Math.sqrt((budget * 0.85) / gpu)));
      } else this.calm = 0;
    } else {
      // no GPU timer: go by the frame rate, and back off from a step up that made it drop
      if (fps < 54) {
        next = q(scale - 0.1);
        if (this.clock - this.lastUp < 2.5) this.upBlockedUntil = this.clock + 20;
      } else if (fps > 58.5 && scale < max && this.clock > this.upBlockedUntil) {
        this.calm += 0.5;
        if (this.calm >= 3) { next = q(scale + 0.05); this.lastUp = this.clock; }
      } else this.calm = 0;
    }
    if (Math.abs(next - scale) < 0.01) return null;
    this.calm = 0;
    this.cool = next < scale ? 0.5 : 1.0;
    return next;
  }

  dispose() {
    for (const q of this.queries) this.gl.deleteQuery(q);
    this.queries = [];
    if (this.active) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.gl.deleteQuery(this.active); this.active = null; }
  }
}

export class Renderer {
  constructor(canvas, quality) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    const gl = r.getContext();
    // MSAA on a half-float target needs float colour buffers
    this.canMsaa = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) && gl.getParameter(gl.MAX_SAMPLES) >= 4;
    // camera i also sees layer i + 1 (per-player weather particles)
    this.cameras = [0, 1].map((i) => {
      const cam = new THREE.PerspectiveCamera(65, 16 / 9, 0.3, 6000);
      cam.layers.enable(i + 1);
      return cam;
    });
    this.camera = this.cameras[0];
    this.fxs = [];
    this.scene = null;
    this.viewCount = 1;
    this.motionBlur = true;
    this.exposure = 1;
    this.sun = null;
    this.onView = null; // (index) => void, called before each view renders
    this.dyn = new DynamicResolution(gl);
    this.dynamic = true; // dynamic resolution on (off for screenshots / tests)
    this.scale = 1;
    this.setQuality(quality);
    window.addEventListener('resize', () => this.resize());
  }

  get fx() { return this.fxs[0]; }

  setQuality(q) {
    this.quality = q.msaa && !this.canMsaa ? { ...q, msaa: 0 } : q;
    this.scale = this.maxScale();
    this.dyn.reset();
    this.buildViews();
    this.resize();
  }

  setViewCount(n) {
    if (n === this.viewCount && this.views) return;
    this.viewCount = n;
    this.buildViews();
    this.resize();
  }

  buildViews() {
    if (this.views) for (const v of this.views) v.dispose();
    this.views = [];
    for (let i = 0; i < this.viewCount; i++) {
      // split screen draws the world twice: lighter blur, no MSAA or shafts
      const q = this.viewCount > 1 ? { ...this.quality, blurSamples: Math.min(8, this.quality.blurSamples), msaa: 0, shafts: false } : this.quality;
      const v = new View(this.renderer, this.cameras[i], q);
      v.scene = this.scene;
      if (this.bloomSettings) v.setBloom(this.bloomSettings);
      this.views.push(v);
    }
    // keep fx objects stable so callers can hold on to them
    this.fxs = this.views.map((v, i) => (this.fxs[i] ? Object.assign(v.fx, this.fxs[i]) : v.fx));
    this.views.forEach((v, i) => { v.fx = this.fxs[i]; });
    // single-player code paths use these directly
    this.bloom = this.views[0].bloom;
  }

  // sun: { dir, color } for ULTRA's light shafts
  setScene(scene, { bloom, exposure, sun = null }) {
    this.scene = scene;
    for (const v of this.views) v.scene = scene;
    this.exposure = exposure;
    this.renderer.toneMappingExposure = exposure;
    this.sun = sun ? { dir: sun.dir.clone().normalize(), color: new THREE.Color(sun.color), strength: sun.strength ?? 0.24, thresh: sun.thresh ?? 1.5 } : null;
    this.setBloom(bloom);
  }

  setBloom(b) {
    this.bloomSettings = b;
    for (const v of this.views) v.setBloom(b);
  }

  // the scene resolution as a fraction of the canvas: ULTRA may go above 1 (supersampling) as
  // long as the scene stays within ~5 MP (MSAA) / 8 MP
  maxScale() {
    const q = this.quality;
    const ms = q.maxScale || 1;
    if (ms <= 1) return ms;
    const w = window.innerWidth, h = window.innerHeight;
    const pr = this.canvasRatio();
    const cap = q.msaa ? 5.2e6 : 8.3e6;
    return Math.max(1, Math.min(ms, Math.sqrt(cap / Math.max(1, w * h * pr * pr))));
  }

  minScale() { return Math.min(this.maxScale(), this.quality.minScale ?? 0.7); }

  canvasRatio() {
    return Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio, this.viewCount > 1 ? 1 : Infinity);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const pr = this.canvasRatio();
    this.scale = Math.max(this.minScale(), Math.min(this.maxScale(), this.scale));
    this.pixelRatio = pr;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    const vh = h / this.viewCount;
    for (const v of this.views) v.resize(w, vh, pr, this.scale);
    // particle sizes are in scene pixels
    this.height = this.views[0].sceneH;
  }

  setScale(s) {
    if (Math.abs(s - this.scale) < 0.001) return;
    this.scale = s;
    this.resize();
  }

  // called once a frame with the real frame time: adjusts the resolution to hold 60 fps
  updateDynamic(dt) {
    if (!this.dynamic) return;
    const next = this.dyn.update(dt, this.scale, this.minScale(), this.maxScale());
    if (next !== null) this.setScale(next);
  }

  // whether a slow frame rate can still be fixed by a lower resolution: not once it's at this
  // level's floor, nor when the GPU timer shows the GPU has time to spare (the CPU is the limit)
  canScaleDown() {
    if (!this.dynamic || this.scale <= this.minScale() + 0.001) return false;
    const gpu = this.dyn.lastGpu;
    return gpu == null || gpu > 11;
  }

  // how much of this level's full resolution the scene is getting (1 = all of it)
  resolutionShare() { return Math.min(1, this.scale / Math.min(1, this.maxScale())); }

  // a mirrored race: the world and each camera are reflected across x = 0 just for the draw,
  // so the picture comes out flipped left to right while the game itself runs as usual
  flipView(cam) {
    cam.position.x = -cam.position.x;
    cam.quaternion.set(cam.quaternion.x, -cam.quaternion.y, -cam.quaternion.z, cam.quaternion.w);
    cam.updateMatrixWorld();
  }

  render(time) {
    if (!this.scene) return;
    if (this.mirror) {
      this.scene.scale.x = -1;
      for (let i = 0; i < this.viewCount; i++) this.flipView(this.cameras[i]);
    }
    this.dyn.begin();
    try { this.drawViews(time); } finally {
      this.dyn.end();
      if (this.mirror) {
        this.scene.scale.x = 1;
        for (let i = 0; i < this.viewCount; i++) this.flipView(this.cameras[i]);
      }
    }
  }

  drawViews(time) {
    const r = this.renderer;
    const w = window.innerWidth, h = window.innerHeight;
    if (this.viewCount === 1) {
      if (this.onView) this.onView(0);
      this.views[0].render(time, this.motionBlur, this.exposure, this.sun, this.mirror, null);
      return;
    }
    // split screen: view 0 on top, view 1 below (GL viewport origin is bottom-left)
    const vh = h / this.viewCount;
    for (let i = 0; i < this.viewCount; i++) {
      const y = h - vh * (i + 1);
      if (this.onView) this.onView(i);
      // the view's post chain renders into its own targets; only the last pass goes on screen
      r.setViewport(0, y, w, vh);
      r.setScissor(0, y, w, vh);
      r.setScissorTest(true);
      this.views[i].render(time, this.motionBlur, this.exposure, this.sun, this.mirror, null);
    }
    r.setScissorTest(false);
    r.setViewport(0, 0, w, h);
  }
}
