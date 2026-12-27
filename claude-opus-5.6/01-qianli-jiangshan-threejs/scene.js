// The whole picture as a function of absolute time: renderAt(t) keeps nothing from earlier frames.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    require('./vendor/three-bundle.js');
    module.exports = factory(root.THREE_BUNDLE, require('./timeline.js'), require('./camera.js'),
      require('./terrain.js'), require('./shaders.js'), require('./props.js'));
  } else {
    const { timeline, camera, terrain, shaders, props } = root.QJ;
    root.QJ.scene = factory(root.THREE_BUNDLE, timeline, camera, terrain, shaders, props);
  }
})(globalThis, function (BUNDLE, { QUALITY, clampTime }, { cameraAt }, terrain, shaders, props) {
  const { THREE, EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, OutputPass } = BUNDLE;
  const { lerp, smoothstep } = THREE.MathUtils;

  // The light of each moment, blended between keys: the direction of the sun, its colour and strength, the
  // colours of sky, mist and shade, then the opacities of the cloud sea and of the sunbeams.
  const LOOKS = [
    [0, [0.75, 0.34, 0.4], 0xffdcae, 1.9, 0xb4bfae, 0xefd9ac, 0x74838a, 0, 0.12],
    [42, [0.6, 0.55, 0.5], 0xfff0d0, 1.9, 0xaec0b8, 0xe9dcb9, 0x6d8494, 0, 0.05],
    [62, [0.55, 0.7, 0.4], 0xfff3dc, 2, 0x86acbc, 0xe2e0cd, 0x5f7f99, 0.8, 0.2],
    [124, [0.3, 0.6, 0.1], 0xffeccb, 2, 0x8fabb6, 0xe7dcc0, 0x63799a, 0.8, 0.2],
    [148, [0, 0.3, -0.95], 0xffc48a, 1.7, 0x9f98a0, 0xe6bd8e, 0x6a6a86, 0, 0.08],
    [172, [-0.05, 0.16, -0.98], 0xffb070, 1.7, 0x9c8794, 0xe3ab7c, 0x655f80, 0, 0]
  ].map(([t, sun, glow, power, sky, mist, shade, cloud, beam]) => ({
    t, cloud, beam,
    air: {
      uSunDir: new THREE.Vector3(...sun), uSunColor: new THREE.Color(glow).multiplyScalar(power),
      uSkyColor: new THREE.Color(sky), uMistColor: new THREE.Color(mist), uShadeColor: new THREE.Color(shade)
    }
  }));

  // air holds the values of the shared uniforms.
  function lookAt(t) {
    const time = clampTime(t);
    const to = LOOKS.find(look => look.t > time) ?? LOOKS.at(-1);
    const from = LOOKS.findLast(look => look.t <= time);
    const blend = to === from ? 0 : smoothstep(time, from.t, to.t);
    const air = {};
    for (const key in from.air) air[key] = from.air[key].clone().lerp(to.air[key], blend);
    air.uSunDir.normalize();
    return { air, cloud: lerp(from.cloud, to.cloud, blend), beam: lerp(from.beam, to.beam, blend) };
  }

  // Height of the mesh as drawn, which at low quality differs from terrain.heightAt.
  function surfaceOf(geometry, { x: columns, z: rows }) {
    const { minX, maxX, minZ, maxZ } = terrain.bounds;
    const y = (column, row) => geometry.attributes.position.getY(row * (columns + 1) + column);
    return (x, z) => {
      const [u, v] = [(x - minX) / (maxX - minX) * columns, (z - minZ) / (maxZ - minZ) * rows];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      return lerp(lerp(y(i, j), y(i + 1, j), u - i), lerp(y(i, j + 1), y(i + 1, j + 1), u - i), v - j);
    };
  }

  // Props use Three.js's own lit material; this puts them in the same air as the terrain.
  function addAtmosphere(material, uniforms) {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'varying vec3 vAir;\nvoid main() {')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vAir = (inverse(viewMatrix) * mvPosition).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `varying vec3 vAir;\n${shaders.LIGHT}\nvoid main() {`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
          gl_FragColor.rgb = aerialPerspective(gl_FragColor.rgb, vAir);`);
    };
  }

  // The same airlight that the haze fades to, so the horizon has no seam, and the sun's disc.
  const createSky = uniforms => new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
    name: 'qj-sky', glslVersion: THREE.GLSL3, uniforms, side: THREE.BackSide, depthTest: false, depthWrite: false,
    vertexShader: `
      out vec3 vRay;
      void main() {
        vRay = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 100., 1.);
      }`,
    fragmentShader: `
      in vec3 vRay;
      out vec4 fragColor;
      ${shaders.LIGHT}
      void main() {
        vec3 ray = normalize(vRay);
        float disc = smoothstep(.99955, .9998, dot(ray, uSunDir));
        fragColor = present(airlight(ray) + uSunColor * disc * 1.5, 1.);
      }`
  }));

  // [x, y, z, width, length] of each sunbeam's middle
  const BEAMS = [
    [-70, 70, 420, 34, 260], [30, 90, 330, 26, 280], [-20, 190, -60, 30, 260], [30, 200, -170, 24, 300],
    [-90, 210, -260, 44, 320], [20, 220, -330, 30, 320], [170, 220, -430, 46, 340], [-30, 130, -760, 50, 300]
  ];

  // Everything whose detail depends on quality. update(t, eye) poses it for a camera at eye.
  function createWorld(quality) {
    const uniforms = shaders.createSharedUniforms(THREE);
    const options = { quality, uniforms };
    const scene = new THREE.Scene();
    const add = (object, renderOrder = 0) => {
      scene.add(object);
      return Object.assign(object, { renderOrder });
    };
    const flat = (width, depth) => new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2);
    add(createSky(uniforms), -1).frustumCulled = false;
    const surfaceMaterial = shaders.createPigmentMaterial(THREE, options);
    const land = add(new THREE.Mesh(terrain.buildTerrainGeometry(THREE, quality), surfaceMaterial));
    // So wide that its edge is lost in the haze, even from above.
    add(new THREE.Mesh(flat(16000, 16000), shaders.createWaterMaterial(THREE, options))).position.y = terrain.waterLevel;

    const cloudMaterial = shaders.createCloudSeaMaterial(THREE, options);
    const clouds = add(new THREE.InstancedMesh(flat(2600, 1900), cloudMaterial, cloudMaterial.defines.CLOUD_LAYERS), 1);
    clouds.position.set(0, 84, -420);
    clouds.frustumCulled = false; // the shader raises the layers

    const beamMaterial = shaders.createSunbeamMaterial(THREE, options);
    const beams = BEAMS.map(([x, y, z, width, length]) => {
      const beam = add(new THREE.Mesh(new THREE.PlaneGeometry(width, length), beamMaterial), 2);
      beam.position.set(x, y, z);
      return beam;
    });

    const sunlight = new THREE.DirectionalLight();
    const skylight = new THREE.HemisphereLight();
    // Three.js divides reflected light by pi; the pigment shader does not.
    sunlight.intensity = skylight.intensity = Math.PI;
    scene.add(sunlight, skylight);

    const standing = new THREE.Group();
    const put = (object, { x, y, z, rotation, scale }) => {
      object.position.set(x, y, z);
      object.rotation.y = rotation;
      object.scale.setScalar(scale);
      standing.add(object);
    };
    // Sites are chosen on the full terrain, so they are the same at both qualities.
    const sites = props.placements(terrain.heightAt, terrain.riverCenterAt);
    const surface = surfaceOf(land.geometry, terrain.describe(quality).resolution);
    const grounded = site => ({ ...site, y: surface(site.x, site.z) });
    for (const site of sites.pavilions) put(props.createPavilion(THREE), grounded(site));
    if (sites.bridge) put(props.createArchBridge(THREE), sites.bridge);
    standing.add(props.createPineForest(THREE, props.placePines(terrain.heightAt, sites.pineClusters).map(grounded)));
    const boats = sites.boats.map(site => props.createFishingBoat(THREE, site.phase));
    boats.forEach((boat, i) => put(boat.object, sites.boats[i]));
    const cranes = props.createCranes(THREE, quality, terrain.heightAt);
    standing.add(cranes.object);
    standing.traverse(({ material }) => { if (material) addAtmosphere(material, uniforms); });
    scene.add(standing);

    function update(t, eye) {
      const { air, cloud, beam: beamOpacity } = lookAt(t);
      uniforms.uTime.value = t;
      for (const key in air) uniforms[key].value = air[key];
      sunlight.position.copy(air.uSunDir);
      sunlight.color.copy(air.uSunColor);
      skylight.color.copy(air.uSkyColor);
      skylight.groundColor.copy(air.uShadeColor);
      cloudMaterial.uniforms.uOpacity.value = cloud;
      clouds.visible = cloud > 0;
      beamMaterial.uniforms.uIntensity.value = beamOpacity;
      for (const beam of beams) {
        // Along the light, and turned about it to face the camera
        const across = air.uSunDir.clone().cross(eye.clone().sub(beam.position)).normalize();
        const facing = across.clone().cross(air.uSunDir);
        beam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, air.uSunDir, facing));
        beam.visible = beamOpacity > 0;
      }
      for (const mover of [cranes, ...boats]) mover.update(t);
    }

    const dispose = () => scene.traverse(object => {
      for (const resource of [object.geometry, object.material, object.isInstancedMesh && object]) resource?.dispose?.();
    });
    const ground = { ...terrain.describe(quality), vertices: land.geometry.attributes.position.count };
    const detail = { terrain: ground, cloudLayers: clouds.count, craneCount: cranes.count };
    return { scene, uniforms, detail, update, dispose };
  }

  // The error message is shown on the page.
  function createView(canvas, initialQuality = 'high') {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('此浏览器或显卡不支持 WebGL 2。请换用新版浏览器，或开启硬件加速后重试。');
    const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
    Object.assign(renderer, shaders.createToneMapping(THREE));
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 12000);
    let quality, world, composer, lastFrameMs;
    let fitted; // the canvas size and pixel ratio the buffers were made for

    function setQuality(name) {
      if (!Object.hasOwn(QUALITY, name)) throw new RangeError(`quality must be one of ${Object.keys(QUALITY).join(', ')}`);
      if (name === quality) return;
      for (const old of [world, ...composer?.passes ?? [], composer]) old?.dispose();
      quality = name;
      world = createWorld(name);
      const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }); // antialiasing: MSAA 4x
      composer = new EffectComposer(renderer, target);
      composer.addPass(new RenderPass(world.scene, camera));
      if (QUALITY[name].bloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.5, 1));
      const vignette = shaders.createVignetteShaderPass(THREE, { uniforms: { uTime: world.uniforms.uTime } });
      for (const pass of [new ShaderPass(vignette), new OutputPass()]) composer.addPass(pass);
      fitted = null;
    }

    // Follows the size of the canvas on the page.
    function fit() {
      const ratio = Math.min(globalThis.devicePixelRatio || 1, QUALITY[quality].pixelRatioCap);
      const [width, height] = [canvas.clientWidth || 1280, canvas.clientHeight || 720];
      const size = `${width} ${height} ${ratio}`;
      if (size === fitted) return;
      fitted = size;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      composer.setPixelRatio(ratio);
      composer.setSize(width, height);
      camera.aspect = width / height;
    }

    // Returns once the GPU has finished, so the frame can be captured, lastFrameMs is exact and live
    // playback never queues frames that would fall behind the score.
    function renderAt(t) {
      const startedAt = performance.now();
      const time = clampTime(t);
      const { position, target, fov } = cameraAt(time, terrain.heightAt);
      fit();
      camera.position.copy(position);
      camera.lookAt(target);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      world.update(time, position);
      composer.render(0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      lastFrameMs = performance.now() - startedAt;
    }

    // What is really drawn, read back from the live objects.
    function describe() {
      return {
        ...world.detail,
        quality,
        bloom: composer.passes.some(pass => pass instanceof UnrealBloomPass),
        pixelRatio: renderer.getPixelRatio(),
        width: canvas.width, height: canvas.height,
        antialiasing: `MSAA ${composer.renderTarget1.samples}x render target`,
        lastFrameMs
      };
    }

    setQuality(initialQuality);
    return Object.freeze({ renderAt, setQuality, describe });
  }

  return Object.freeze({ lookAt, createView });
});
