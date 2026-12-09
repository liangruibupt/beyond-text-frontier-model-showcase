# E3 model verification

From `gpt-6.2-astra`, with Blender 4.0, its glTF exporter and NumPy, Node 22 and Playwright Chromium installed, run

```sh
npm ci && blender --background --python-exit-code 1 --python 01-turbofan/tools/build_engine.py && git diff --exit-code -- 01-turbofan/assets/engine-model.js && npm test && npm run verify:browser
```

The command log includes the Python path for the distribution build of Blender. The model test reads every assembly ID from the catalogue, checks blade counts, guide-vane and fastener instancing, service runs and their mountings, and counts triangles and mesh primitives across the exported scene. Three clearance tests load the embedded GLB with GLTFLoader. They compare each fixed triangle's radial lower bound with the maximum swept radius of every axially overlapping rotor row and drum. This includes all four service runs and their clamps and brackets. On the reviewed asset, the tests detected booster stage 2 at the guide vanes, low-pressure turbine stage 1 at the air line and stage 2 at the wiring loom.

The browser suite opens the smoke and tram pages. The turbofan viewer is a later task. The following Chromium preview loads the embedded asset over `file://`, reads the assembled render counts through `window.__showcase`, then hides the outer shells for a second view of the accessory drive and pipes. Picking, animated disassembly, frame rate and physical routing accuracy are outside this check.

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
 camera.position.set(-1.45,1.35,4.2); camera.lookAt(1.12,0,0);
 renderer.render(scene,camera); window.previewServices=()=>{ for(const id of ["nacelle","inlet-lip","fan-case"]) model.scene.getObjectByName(id).visible=false; camera.position.set(1.8,0.85,3.25); camera.lookAt(1.25,0,0); renderer.render(scene,camera); }; window.__showcase={...renderer.info.render}; return window.__showcase;
 });
 require('node:assert/strict').ok(stats.triangles>100000 && stats.calls<=300); console.log(stats);
 await page.screenshot({path:'evidence/E3/assembled.png'});
 await page.evaluate(()=>window.previewServices());
 await page.screenshot({path:"evidence/E3/services.png"});
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
JS
```
