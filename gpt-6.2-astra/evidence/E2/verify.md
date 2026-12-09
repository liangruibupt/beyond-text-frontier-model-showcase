# E2 verification

Run from `gpt-6.2-astra` with Node, Blender 4.0 with its glTF add-on and NumPy, and Playwright Chromium installed.

```sh
npm ci && blender --background --python-exit-code 1 --python 01-turbofan/tools/build_engine.py && git diff --exit-code -- 01-turbofan/assets/engine-model.js && npm test && npm run verify:browser
```

`commands.log` records the system Python path used by the distro Blender package. Both exports produced the same SHA-256. The exporter reports an unavailable optional Draco library. The generator writes uncompressed GLB.

The unit test decodes the asset and verifies the core assemblies, rotor counts, HPC stator rows and geometry budgets. The browser suite covers the existing smoke and tram pages. For `core.png` the following standalone preview starts on the local smoke page and loads the generated asset with the repository's GLTFLoader. Its debug handle reports the rendered draw calls and triangles. E2 supplies model data only. Part selection, disassembly, animation and full-engine rendering are outside this check. Intermediate profiles, stator counts and nozzle spacing are illustrative.

```sh
node <<'JS'
const {chromium} = require(process.cwd()+'/node_modules/playwright');
const path = require('node:path');
(async()=>{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try {
 const page=await browser.newPage({viewport:{width:1100,height:660}});
 await page.goto('file://'+path.resolve('00-smoke/index.html'));
 await page.evaluate(()=>{document.body.replaceChildren(); document.body.style='margin:0';});
 await page.addScriptTag({path:path.resolve('01-turbofan/assets/engine-model.js')});
 const stats=await page.evaluate(async()=>{
 const {THREE:T,GLTFLoader,RoomEnvironment}=SHOWCASE_THREE;
 const model=await new GLTFLoader().parseAsync(Uint8Array.from(atob(TURBOFAN_GLTF),c=>c.charCodeAt(0)).buffer,'');
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 renderer.setSize(innerWidth,innerHeight); document.body.append(renderer.domElement);
 const scene=new T.Scene(); scene.background=new T.Color(0xe8edf2);
 scene.environment=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.03).texture;
 scene.add(model.scene); const camera=new T.PerspectiveCamera(31,innerWidth/innerHeight,.01,50);
 camera.position.set(-1.1,1.15,3.45); camera.lookAt(1.12,0,0);
 renderer.render(scene,camera); window.__showcase={...renderer.info.render}; return window.__showcase;
 });
 require('node:assert/strict').ok(stats.triangles>100000 && stats.calls<=300); console.log(stats);
 await page.screenshot({path:'evidence/E2/core.png'});
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
JS
```
