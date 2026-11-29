// Cheaper image-based lighting. Every lit surface used to read the environment map twice per
// pixel (once for its diffuse light, once for its reflection), and those reads were about a
// third of the cost of drawing the world. The diffuse part of an environment is very smooth, so
// a 9-coefficient spherical-harmonic probe of the same sky gives the same light without touching
// a texture; very rough surfaces (rock, earth, matte paint: roughness > 0.9) reflect almost
// exactly that light too, so they use it for their reflection as well. Shinier surfaces (cars,
// glass, wet roads) still read the real environment map.
//
// The probe is a THREE.LightProbe added to the scene; the patched shader chunks below use it in
// place of the environment's diffuse read (scaled by envMapIntensity, so tunnels still dim it)
// instead of adding it on top. Without a probe in the scene (the readback failed) the shaders
// are three.js's own.
import * as THREE from 'three';

const C = THREE.ShaderChunk;
const swap = (name, from, to) => {
  if (!C[name].includes(from)) { console.warn('envlight: three.js chunk changed:', name); return; }
  C[name] = C[name].replace(from, to);
};
swap('lights_fragment_begin', `#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif`, '');
swap('lights_fragment_maps', `iblIrradiance += getIBLIrradiance( geometryNormal );`, `#ifdef USE_LIGHT_PROBES
				iblIrradiance += getLightProbeIrradiance( lightProbe, geometryNormal ) * envMapIntensity;
			#else
				iblIrradiance += getIBLIrradiance( geometryNormal );
			#endif`);
swap('lights_fragment_maps', `#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif`, `#elif defined( USE_LIGHT_PROBES )
		vec3 iblRadiance;
		if ( material.roughness > 0.9 ) {
			vec3 roughDir = normalize( mix( reflect( - geometryViewDir, geometryNormal ), geometryNormal, pow4( material.roughness ) ) );
			iblRadiance = getLightProbeIrradiance( lightProbe, roughDir ) * ( RECIPROCAL_PI * envMapIntensity );
		} else {
			iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
		}
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif`);

// Project an environment scene (the same one the PMREM is made from) onto L2 spherical harmonics.
// Returns a LightProbe, or null if this GPU can't read the HDR capture back.
export function environmentProbe(glRenderer, envScene, size = 32) {
  if (!glRenderer.capabilities.textureTypeReadable(THREE.HalfFloatType)) return null;
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
  try {
    const cam = new THREE.CubeCamera(0.1, 1000, rt);
    cam.update(glRenderer, envScene);
    const data = new Uint16Array(size * size * 4);
    const sh = new THREE.SphericalHarmonics3();
    const co = sh.coefficients, basis = new Array(9).fill(0);
    const coord = new THREE.Vector3();
    const px = 2 / size;
    let total = 0;
    for (let face = 0; face < 6; face++) {
      glRenderer.readRenderTargetPixels(rt, 0, 0, size, size, data, face);
      for (let i = 0; i < data.length; i += 4) {
        const r = THREE.DataUtils.fromHalfFloat(data[i]), g = THREE.DataUtils.fromHalfFloat(data[i + 1]), b = THREE.DataUtils.fromHalfFloat(data[i + 2]);
        if (!(r >= 0 && g >= 0 && b >= 0) || r + g + b > 6e4) continue; // NaN / overflow
        const p = i / 4;
        const col = -1 + ((p % size) + 0.5) * px;
        const row = 1 - (Math.floor(p / size) + 0.5) * px;
        switch (face) {
          case 0: coord.set(1, row, -col); break;
          case 1: coord.set(-1, row, col); break;
          case 2: coord.set(col, 1, -row); break;
          case 3: coord.set(col, -1, row); break;
          case 4: coord.set(col, row, 1); break;
          default: coord.set(-col, row, -1);
        }
        const l2 = coord.lengthSq();
        const w = 4 / (Math.sqrt(l2) * l2); // solid angle of the texel
        total += w;
        THREE.SphericalHarmonics3.getBasisAt(coord.normalize(), basis);
        for (let j = 0; j < 9; j++) { co[j].x += basis[j] * r * w; co[j].y += basis[j] * g * w; co[j].z += basis[j] * b * w; }
      }
    }
    if (!total || co[0].x + co[0].y + co[0].z <= 0) return null;
    sh.scale((4 * Math.PI) / total);
    const probe = new THREE.LightProbe(sh, 1);
    probe.name = 'environment probe';
    return probe;
  } catch (e) {
    console.warn('envlight: no probe', e);
    return null;
  } finally {
    rt.dispose();
  }
}
