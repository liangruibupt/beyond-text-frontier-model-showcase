# Control handlers

Paths are relative to `gpt-6.2-astra/01-turbofan/`, except `OrbitControls.js`, which is `../node_modules/three/examples/jsm/controls/OrbitControls.js` after `npm ci`.

| README control | Handler and effect |
| --- | --- |
| Left drag / one finger | `app.js:41` attaches OrbitControls. `OrbitControls.js:358,371,1662,1813` map both inputs to rotation. |
| Wheel / pinch | `OrbitControls.js:1783,1855` handle wheel and two-finger dolly. |
| Right drag / two-finger slide | `OrbitControls.js:358,371,1672,1855` map these gestures to pan and dolly-pan. |
| Four view buttons | `index.html:52`, `app.js:90–109` select the camera and set clipping for side view. |
| Explode slider | `index.html:63`, `explode.js:55–60,98` set offset and clear step progress. |
| Step selector / progress slider | `explode.js:45–47,62–76,99–100` populate steps and set disassembly progress. |
| Previous / next / arrow keys | `explode.js:101–102,115–117` route buttons and shortcuts to adjacent steps. |
| Play / pause / Space | `explode.js:93–97,103–105,115–120` toggle playback and preserve focused control behaviour. |
| Working principle | `principle.js:64–79` animates rotors and flow paths. |
| Section cut | `principle.js:78`, `app.js:85–88` toggle the clipping plane. |
| Click / tap a part | `panel.js:36–45,17–32` pick the part, fill the panel and fade other parts. |
| Escape / close | `panel.js:47–48` clear the selection. |
| R | `explode.js:106–113` stops playback, resets the assembly, principle mode, selection, hover and camera. |
