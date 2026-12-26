(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    require('./vendor/three-bundle.js');
    module.exports = factory(root.THREE, require('./contracts/rng.js'), require('./contracts/timeline.js'));
  } else {
    root.Qianli.epilogue = factory(root.THREE, root.Qianli.rng, root.Qianli.timeline);
  }
})(globalThis, function (THREE, { createRng }, { REVEALS, clampTime }) {
  // The characters are drawn from strokes authored here, so the ending needs no font and looks the
  // same on every machine. Each stroke is a list of [x, y, brush radius] in a 100-unit square.
  const TITLE = Object.freeze({
    千: [[[68, 9, 5], [52, 20, 4], [28, 28, 1]], [[8, 49, 4], [48, 46, 3], [93, 47, 4.5]], [[51, 23, 4], [51, 60, 4], [50, 97, 1]]],
    里: [
      [[25, 12, 3.5], [27, 52, 3.5]], [[25, 13, 3], [60, 11, 3], [75, 12, 4]], [[75, 12, 4], [72, 52, 3]],
      [[28, 31, 2.5], [71, 30, 2.5]], [[28, 50, 2.5], [71, 49, 2.5]], [[50, 13, 3.5], [50, 89, 3.5]],
      [[24, 70, 3], [77, 68, 3.5]], [[7, 91, 4], [50, 88, 3.5], [94, 90, 4.5]]
    ],
    江: [
      [[14, 13, 2], [25, 22, 4.5]], [[7, 38, 2], [18, 46, 4.5]], [[9, 88, 4.5], [18, 77, 3.5], [31, 57, 1]],
      [[41, 23, 3.5], [87, 21, 4]], [[64, 23, 4], [63, 84, 3.5]], [[33, 86, 4], [64, 83, 3.5], [96, 85, 4.5]]
    ],
    山: [[[50, 8, 4.5], [50, 80, 3.5]], [[17, 42, 4], [19, 83, 3.5]], [[19, 83, 3.5], [82, 81, 3.5]], [[82, 36, 4.5], [81, 90, 3.5]]]
  });
  // 山水 in an even, carved line.
  const SEAL = Object.freeze([
    [[50, 9], [50, 42]], [[22, 20], [22, 42], [78, 42], [78, 20]],
    [[50, 53], [47, 64], [53, 78], [50, 92]],
    [[34, 55], [36, 65], [24, 71]], [[24, 78], [36, 82], [33, 92]], [[66, 55], [64, 65], [76, 71]], [[76, 78], [64, 82], [67, 92]]
  ]);

  const FRAME = [1920, 1080];
  const SLIP = { x: 1780, y: 436, width: 176, height: 740 };
  const GLYPH = { size: 124, y: 142, pitch: 142 };
  const SEAL_MARK = { size: 84, y: 730 };

  // The picture comes to rest at `stillness`; then a paper slip appears, the title is written on it
  // and the seal is pressed last.
  function opacityAt(t) {
    const time = clampTime(t) - REVEALS.stillness;
    return {
      slip: THREE.MathUtils.smoothstep(time, 0.2, 1.6),
      glyphs: Object.keys(TITLE).map((_, i) => THREE.MathUtils.smoothstep(time, 0.6 + i * 0.9, 2.2 + i * 0.9)),
      seal: THREE.MathUtils.smoothstep(time, 5.4, 6)
    };
  }

  function drawSlip(context, random) {
    context.fillStyle = '#ecdcb6';
    context.fillRect(0, 0, SLIP.width, SLIP.height);
    for (let i = 0; i < 900; i++) {
      context.fillStyle = random() < 0.5 ? '#c9ae7a30' : '#fff6dc40';
      context.fillRect(random() * SLIP.width, random() * SLIP.height, 4 + random() * 22, 1);
    }
    context.strokeStyle = '#7d5a35';
    context.lineWidth = 2;
    context.strokeRect(9, 9, SLIP.width - 18, SLIP.height - 18);
  }

  function drawGlyph(context, strokes, random) {
    context.fillStyle = '#17191c';
    for (const stroke of strokes) {
      const curve = new THREE.CatmullRomCurve3(stroke.map(point => new THREE.Vector3(...point)));
      const steps = Math.ceil(curve.getLength() * 3);
      for (let i = 0; i <= steps; i++) {
        const { x, y, z: radius } = curve.getPoint(i / steps);
        context.beginPath();
        // A slanted oval nib, slightly unsteady at the edges.
        context.ellipse(x, y, radius * (1 + 0.12 * random()), radius * (0.74 + 0.12 * random()), -0.7, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawSeal(context, random) {
    context.fillStyle = '#a82c1f';
    context.beginPath();
    context.roundRect(1, 1, 98, 98, 7);
    context.fill();
    context.strokeStyle = '#f4e4c4';
    context.lineWidth = 6;
    context.lineJoin = context.lineCap = 'round';
    for (const [first, ...rest] of SEAL) {
      context.beginPath();
      context.moveTo(...first);
      for (const point of rest) context.lineTo(...point);
      context.stroke();
    }
    // Specks and worn edges where the paste did not take.
    context.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 150; i++) {
      const edge = random() < 0.5;
      const along = random() * 100;
      const across = edge ? (random() < 0.5 ? 0 : 100) : random() * 100;
      context.beginPath();
      context.arc(...(random() < 0.5 ? [along, across] : [across, along]), 0.3 + random() * (edge ? 1.6 : 0.6), 0, Math.PI * 2);
      context.fill();
    }
  }

  // An overlay in the film's own frame, so that captured frames include it.
  function createEpilogue() {
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(0, FRAME[0], 0, -FRAME[1], -1, 1);
    const random = createRng('epilogue');

    // `units` is the width of the drawing's own coordinates.
    function addSprite({ y, width, height }, units, draw) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      context.scale(width / units, width / units);
      draw(context, random);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
      mesh.position.set(SLIP.x, -y, 0);
      mesh.renderOrder = scene.children.length;
      scene.add(mesh);
      return material;
    }

    const square = (size, y) => ({ y, width: size, height: size });
    const slip = addSprite(SLIP, SLIP.width, drawSlip);
    const glyphs = Object.values(TITLE).map((strokes, i) =>
      addSprite(square(GLYPH.size, GLYPH.y + i * GLYPH.pitch), 100, context => drawGlyph(context, strokes, random)));
    const seal = addSprite(square(SEAL_MARK.size, SEAL_MARK.y), 100, drawSeal);

    function update(t) {
      const opacity = opacityAt(t);
      slip.opacity = opacity.slip;
      glyphs.forEach((material, i) => { material.opacity = opacity.glyphs[i]; });
      seal.opacity = opacity.seal;
      scene.visible = opacity.slip > 0;
    }

    return Object.freeze({ scene, camera, update });
  }

  return Object.freeze({ createEpilogue, opacityAt });
});
