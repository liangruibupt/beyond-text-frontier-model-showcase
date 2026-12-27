const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

// Materials are built with the Three.js in the local bundle, which needs no WebGL until it draws.
require('../01-qianli-jiangshan-threejs/vendor/three-bundle.js');
const { THREE, ShaderPass } = globalThis.THREE_BUNDLE;
const { QUALITY } = require('../01-qianli-jiangshan-threejs/timeline.js');
const shaders = require('../01-qianli-jiangshan-threejs/shaders.js');

const { FEATURES, APPROXIMATIONS, SOURCES } = shaders;
const caseDir = path.join(__dirname, '../01-qianli-jiangshan-threejs');
const factories = {
  pigment: shaders.createPigmentMaterial,
  water: shaders.createWaterMaterial,
  cloudSea: shaders.createCloudSeaMaterial,
  sunbeam: shaders.createSunbeamMaterial,
  vignette: shaders.createVignetteShaderPass
};
const stages = Object.entries(SOURCES).flatMap(([name, source]) =>
  Object.entries(source).map(([stage, glsl]) => [`${name} ${stage}`, stage, glsl]));

const strip = glsl => glsl.replace(/\/\/.*$/gm, '');
// Names declared at global scope as `<kind> <type> a, b;`, mapped to their types.
function declared(glsl, kind) {
  const found = {};
  for (const [, type, names] of strip(glsl).matchAll(new RegExp(`^\\s*${kind} (\\w+) ([^;()]+);`, 'gm'))) {
    for (const name of names.split(',')) found[name.trim()] = type;
  }
  return found;
}

test('every program has two GLSL ES 3.00 stages with balanced brackets', () => {
  assert.deepEqual(Object.keys(SOURCES), Object.keys(factories));
  assert.equal(stages.length, 10);
  for (const [label, stage, glsl] of stages) {
    const code = strip(glsl);
    assert.match(code, /void main\(\) \{/, label);
    assert.doesNotMatch(code, /undefined|NaN|\[object/, label);
    const open = [];
    for (const char of code) {
      if ('({['.includes(char)) open.push(char);
      else if (')}]'.includes(char)) assert.equal(open.pop(), { ')': '(', '}': '{', ']': '[' }[char], label);
    }
    assert.deepEqual(open, [], label);
    assert.equal((code.match(/#if/g) ?? []).length, (code.match(/#endif/g) ?? []).length, label);
    // Three.js writes the version line, so the sources must not, and must not use GLSL ES 1.00 names.
    assert.doesNotMatch(code, /#version|\battribute\b|\bvarying\b|gl_FragColor|texture2D/, label);
    assert.match(code, stage === 'vertexShader' ? /gl_Position =/ : /out vec4 fragColor;/, label);
  }
});

test('uniforms given to each material are the ones its GLSL declares', () => {
  for (const [name, create] of Object.entries(factories)) {
    const { uniforms } = create(THREE);
    const { vertexShader, fragmentShader } = SOURCES[name];
    const types = { ...declared(vertexShader, 'uniform'), ...declared(fragmentShader, 'uniform') };
    assert.deepEqual(Object.keys(uniforms).sort(), Object.keys(types).sort(), name);
    for (const [key, type] of Object.entries(types)) {
      const { value } = uniforms[key];
      if (type === 'float') assert.ok(Number.isFinite(value), `${name} ${key}`);
      else if (type === 'vec3') assert.ok(value.isColor || value.isVector3, `${name} ${key}`);
      else assert.deepEqual([type, key, value], ['sampler2D', 'tDiffuse', null], name);
    }
  }
});

test('what a vertex shader writes is what its fragment shader reads', () => {
  for (const [name, { vertexShader, fragmentShader }] of Object.entries(SOURCES)) {
    const varyings = declared(vertexShader, 'out');
    assert.ok(Object.keys(varyings).length > 0, name);
    assert.deepEqual(varyings, declared(fragmentShader, 'in'), name);
  }
  assert.deepEqual(declared(SOURCES.pigment.vertexShader, 'in'),
    { aSlope: 'float', aHeight: 'float', aStrata: 'float', aMask: 'vec3' });
});

test('factories return GLSL3 materials with uTime starting at 0', () => {
  for (const [name, create] of Object.entries(factories)) {
    const material = create(THREE);
    assert.ok(material.isShaderMaterial && !material.isRawShaderMaterial, name);
    assert.equal(material.glslVersion, THREE.GLSL3, name);
    assert.equal(material.vertexShader, SOURCES[name].vertexShader, name);
    assert.equal(material.fragmentShader, SOURCES[name].fragmentShader, name);
    assert.deepEqual(material.uniforms.uTime, { value: 0 }, name);
    assert.match(strip(material.fragmentShader).split('void main()')[1], /uTime/, `${name} is animated`);
    assert.notEqual(create(THREE).uniforms.uTime, material.uniforms.uTime, `${name} has its own uniforms by default`);
  }
  for (const name of ['cloudSea', 'sunbeam']) {
    const { transparent, depthWrite } = factories[name](THREE);
    assert.deepEqual([transparent, depthWrite], [true, false], name);
  }
  assert.equal(shaders.createSunbeamMaterial(THREE).blending, THREE.AdditiveBlending);
});

test('time comes only from outside', () => {
  const source = fs.readFileSync(path.join(caseDir, 'shaders.js'), 'utf8');
  assert.doesNotMatch(source, /\bDate\b|performance|requestAnimationFrame|Math\.random|\bClock\b|setInterval|setTimeout/);
});

test('one shared set of uniforms drives every scene material', () => {
  const uniforms = shaders.createSharedUniforms(THREE);
  const { vignette, ...scene } = factories;
  for (const [name, create] of Object.entries(scene)) {
    const material = create(THREE, { uniforms });
    for (const key of Object.keys(uniforms)) assert.equal(material.uniforms[key], uniforms[key], `${name} ${key}`);
  }
  assert.equal(vignette(THREE, { uniforms: { uTime: uniforms.uTime } }).uniforms.uTime, uniforms.uTime);
  assert.ok(Math.abs(uniforms.uSunDir.value.length() - 1) < 1e-9);
});

test('quality sets the octaves, ripples and cloud layers', () => {
  for (const [quality, profile] of Object.entries(QUALITY)) {
    for (const opts of [{ quality }, { quality: profile }]) {
      assert.equal(shaders.createPigmentMaterial(THREE, opts).defines.OCTAVES, profile.octaves);
      assert.equal(shaders.createWaterMaterial(THREE, opts).defines.WATER_LAYERS, profile.waterDetail);
      assert.equal(shaders.createCloudSeaMaterial(THREE, opts).defines.CLOUD_LAYERS, profile.cloudLayers);
    }
  }
  assert.equal(shaders.createPigmentMaterial(THREE).defines.OCTAVES, QUALITY.high.octaves);
  for (const name of ['pigment', 'water', 'cloudSea']) {
    for (const define of Object.keys(factories[name](THREE).defines)) {
      assert.match(SOURCES[name].vertexShader + SOURCES[name].fragmentShader, new RegExp(`\\b${define}\\b`));
    }
    assert.throws(() => factories[name](THREE, { quality: 'ultra' }), RangeError);
  }
});

test('detail is filtered by its size on screen', () => {
  const { fragmentShader } = SOURCES.pigment;
  assert.match(fragmentShader, /footprint = length\(fwidth\(vWorld\)\)/);
  assert.match(fragmentShader, /dFdx\(n\)/);
  for (const name of ['pigment', 'water', 'cloudSea']) assert.match(SOURCES[name].fragmentShader, /visible\(footprint, frequency\)/);
});

test('the vignette works in a ShaderPass and leaves tone mapping to OutputPass', () => {
  const material = shaders.createVignetteShaderPass(THREE);
  const pass = new ShaderPass(material);
  assert.equal(pass.material, material);
  assert.ok('tDiffuse' in pass.uniforms);
  assert.equal(material.toneMapped, false);
  assert.deepEqual(shaders.createToneMapping(THREE),
    { toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1, outputColorSpace: THREE.SRGBColorSpace });
});

test('features and approximations are listed for the report', () => {
  for (const list of [FEATURES, APPROXIMATIONS]) {
    assert.ok(Object.isFrozen(list));
    assert.equal(new Set(list).size, list.length);
    assert.ok(list.every(item => typeof item === 'string' && item.length > 5));
  }
  for (const wanted of [/azurite, malachite, ochre/, /gold-leaf/, /micro-normals/, /strata/, /aerial perspective/, /octave fade/,
    /normal-variance/, /ripples/, /Fresnel/, /shimmer/, /cloud sea/, /sunbeams/, /vignette/, /ACES/]) {
    assert.ok(FEATURES.some(item => wanted.test(item)), String(wanted));
  }
  for (const wanted of [/reflection.*not ray-traced/, /Cloud sea.*not a true volume/]) {
    assert.ok(APPROXIMATIONS.some(item => wanted.test(item)), String(wanted));
  }
  assert.match(SOURCES.water.fragmentShader, /APPROXIMATE REFLECTION, NOT RAY-TRACED/);
});

test('loads as classic scripts on the QJ global', () => {
  const context = vm.createContext({});
  for (const file of ['timeline.js', 'shaders.js']) {
    vm.runInContext(fs.readFileSync(path.join(caseDir, file), 'utf8'), context);
  }
  assert.deepEqual(Object.keys(context.QJ.shaders), Object.keys(shaders));
  assert.equal(context.QJ.shaders.SOURCES.water.fragmentShader, SOURCES.water.fragmentShader);
});
