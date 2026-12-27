# Third-party code

`three-bundle.js` contains [Three.js](https://github.com/mrdoob/three.js) 0.187.0 (MIT, see `LICENSE-three.txt`): the core library and, from its `examples/jsm/postprocessing/` directory, `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `ShaderPass` and `OutputPass`.

It is a classic script that sets one global, `THREE_BUNDLE`, holding `THREE` and the five classes above. Nothing is downloaded at runtime.

Versions are pinned in `claude-opus-5.6/package-lock.json`. To rebuild the same file from the repository root:

```bash
cd claude-opus-5.6
npm ci
npm run build:vendor:v2
```

The entry point is `claude-opus-5.6/tools/three-entry-v2.js`. Do not edit the bundle by hand.
