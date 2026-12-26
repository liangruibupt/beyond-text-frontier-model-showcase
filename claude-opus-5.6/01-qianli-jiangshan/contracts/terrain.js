(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.Qianli ??= {}).terrainContract = factory();
})(globalThis, function () {
  // What terrain.js exports (Node) or assigns to Qianli.terrain (browser), as typeof strings.
  // World space is Three.js's: right-handed, y up, x/z horizontal.
  const TERRAIN_CONTRACT = Object.freeze({
    // sampleHeight(x, z) -> y of the highest ground or water surface there. Pure, finite for any
    // finite input, and usable without WebGL; the camera measures its clearance against it.
    sampleHeight: 'function',
    // Array of HERO_PEAK records.
    heroPeaks: 'object'
  });

  const HERO_PEAK = Object.freeze({
    id: 'string',
    x: 'number',
    z: 'number',
    height: 'number' // summit y
  });

  return Object.freeze({ TERRAIN_CONTRACT, HERO_PEAK });
});
