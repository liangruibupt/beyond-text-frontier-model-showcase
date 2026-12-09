(() => {
  const { THREE: T } = window.SHOWCASE_THREE;
  const { scene, camera, registerSystem } = window.CloudTramGame;
  camera.position.y -= 29;
  let seed = 104;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const stone = new T.MeshStandardMaterial({ flatShading: true });
  const glass = new T.MeshStandardMaterial({ color: 0xb8aa83, emissive: 0xffb644 });
  const shapes = {
    box: new T.BoxGeometry(), rock: new T.IcosahedronGeometry(1, 0),
    crown: new T.IcosahedronGeometry(1, 1), drum: new T.CylinderGeometry(1, 1, 1, 12),
    taper: new T.CylinderGeometry(.66, 1, 1, 12), roof: new T.CylinderGeometry(0, 1, 1, 4)
  };
  shapes.roof.rotateY(Math.PI / 4);
  const batches = new Map();
  function place(shape, color, x, y, z, width, height, depth, angle = 0, finish = stone) {
    const key = shape + finish.uuid;
    if (!batches.has(key)) batches.set(key, { shape, finish, items: [] });
    const transform = new T.Object3D();
    transform.position.set(x, y, z);
    transform.scale.set(width, height, depth);
    transform.rotation.y = angle;
    transform.updateMatrix();
    batches.get(key).items.push([transform.matrix, color]);
  }
  // Each ring shares the same angular profile so the turf meets the cliff without gaps.
  function island(name, x, y, z, rx, rz) {
    const vertices = [], colors = [], rings = [];
    const sides = 15;
    const profile = Array.from({ length: sides }, () => .89 + random() * .18);
    for (const [radius, drop] of [[0, 0], [.85, 0], [1, -.08], [.84, -.39], [.49, -.73], [.07, -1.1]]) {
      rings.push(profile.map((rough, i) => {
        const a = i * 2 * Math.PI / sides;
        return [x + Math.cos(a) * rx * rough * radius, y + rx * drop * (.85 + random() * .25), z + Math.sin(a) * rz * rough * radius];
      }));
    }
    const bands = [0x9ab77d, 0x889c68, 0xc29883, 0x977d84, 0x746979];
    for (let j = 0; j < bands.length; j++) for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      for (const tri of [[rings[j][i], rings[j][k], rings[j+1][i]], [rings[j][k], rings[j+1][k], rings[j+1][i]]]) {
        const tint = new T.Color(bands[j]).multiplyScalar(.86 + random() * .22);
        for (const point of tri) { vertices.push(...point); colors.push(...tint.toArray()); }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const cliff = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }));
    cliff.name = name;
    scene.add(cliff);
  }
  const roofs = [0xbc573e, 0x9f4436, 0xd1724f];
  function house(x, y, z, w, h, wall, variant) {
    const depth = w * .8;
    place('box', wall, x,y+h/2,z,w,h,depth);
    place('roof', roofs[variant % 3], x,y+h+.65,z,(w+.8)*.71,1.5,(depth+.8)*.71);
    place('box', 0xb88973, x+w*.29,y+h+1,z-.4,.42,1.25,.48);
    for (const side of [-1,1]) {
      place('box', 0x487373, x+side*w*.29,y+h*.61,z+depth/2,1,.95,.12);
      place('box', 0xffffff, x+side*w*.29,y+h*.61,z+depth/2+.08,.56,.82,.1,0,glass);
      place('box', 0xffffff, x+side*w/2,y+h*.6,z,.12,.8,.65,0,glass);
    }
    place('box', 0x685043,x,y+.67,z+depth/2,.76,1.34,.15);
  }
  function tree(x,y,z,size) {
    place('box',0x765845,x,y+size,z,.35,size*2,.35);
    place('crown',random()>.5?0x436f57:0x638557,x,y+size*2,z,size*.67,size*1.45,size*.7,random()*4);
  }
  const towns = [
    ['Saltlight Terminus',-61,3.35,17,22,14], ['Mango Tide',72,5.35,-36,18,13],
    ["Oliver's Cloudworks",-8,6,-32,13,10]
  ];
  for (const [name,x,y,z,rx,rz] of towns) {
    island(name,x,y,z,rx,rz);
    const walls = [0xf3d5a2,0xe5aa84,0xf5e0b9,0xd5cba2];
    for (let i=0;i<5;i++) {
      const dx=(i%3-1)*rx*.43, dz=i<3?-rz*.41:.2;
      house(x+dx,y,z+dz,3.3+random(),2.8+random()*1.8,walls[i%4],i);
    }
    for (const side of [-1,1]) for (let i=0;i<3;i++) tree(x+side*rx*(.55+i*.055),y,z-i*1.6,1.3+random());
    for (let i=0;i<4;i++) {
      const lx=x+(i-1.5)*3.1, lz=z+2;
      place('drum',0x405354,lx,y+1.2,lz,.10,2.4,.1);
      place('box',0xffffff,lx,y+2.55,lz,.42,.52,.42,0,glass);
      place('roof',0x496359,lx,y+2.9,lz,.42,.24,.42);
    }
  }
  // Saltlight's striped beacon and timber landing project beyond the village skyline.
  for (let i=0;i<5;i++) place('drum',i%2?0xc66149:0xffe6bc,-73,4.35+i*2,13,1.6-i*.12,2,1.6-i*.12);
  place('drum',0x434f57,-73,13.55,13,1.55,.4,1.55);
  place('drum',0xffffff,-73,14.5,13,.92,1.6,.92,0,glass);
  place('roof',0x924436,-73,15.8,13,1.85,1.2,1.85);
  for(let i=0;i<14;i++) place('box',0xb58a66,-65,2.65,28+i*.55,2.8,.25,.5);
  for(const x of [-66,-64]) for(const z of [29,32,35]) place('drum',0x7c634f,x,.8,z,.16,4.7,.16);
  for(let i=0;i<9;i++) {
    const a=i*.72, x=Math.cos(a)*165, z=Math.sin(a)*145;
    island('Outer islands',x,2+i%3*4,z,11+i%4*3,10+i%3*2);
    if(i%3===0) {
      const loop=new T.Mesh(new T.TorusGeometry(22,.26,5,64),new T.MeshStandardMaterial({color:0x687989}));
      loop.rotation.x=Math.PI*.46; loop.position.set(x,4,z); scene.add(loop);
    }
  }
  // Cloudworks has a copper flue and a timber hoist above its repair shed.
  place('taper',0xa8664e,-11,11,-34,.78,8,.78);
  place('drum',0x62505a,-11,15,-34,.69,.36,.69);
  place('box',0x765844,-3,10,-29,.46,8,.46);
  place('box',0x765844,-1,13.8,-29,4.8,.46,.46);
  place('drum',0x504e50,1,12.5,-29,.07,2.4,.07);
  for(let i=0;i<320;i++) {
    place('box',0x94cbd0,(random()-.5)*410,-41.93,(random()-.5)*390,1+random()*6,.04,.13+random()*.3);
  }
  for(const {shape,finish,items} of batches.values()) {
    const mesh=new T.InstancedMesh(shapes[shape],finish,items.length);
    items.forEach(([matrix,color],i)=>{ mesh.setMatrixAt(i,matrix); mesh.setColorAt(i,new T.Color(color)); });
    scene.add(mesh);
  }
  const sea=new T.Mesh(new T.CircleGeometry(770,96),new T.MeshStandardMaterial({color:0x409fb4}));
  sea.rotation.x=-Math.PI/2; sea.position.y=-42; scene.add(sea);
  // A feathered radial texture lets overlapping puffs share a soft cloud bank.
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'), gradient=ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'#ffffffff'); gradient.addColorStop(.55,'#ffffffc9'); gradient.addColorStop(1,'#ffffff00');
  ctx.fillStyle=gradient; ctx.fillRect(0,0,64,64);
  const clouds=new T.SpriteMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false});
  for(let i=0;i<44;i++) {
    const x=(random()-.5)*420,z=(random()-.5)*365;
    for(let j=0;j<4;j++) {
      const puff=new T.Sprite(clouds); puff.position.set(x+j*7,-15-random()*7,z+random()*5);
      puff.scale.set(28+random()*15,8+random()*8,1); scene.add(puff);
    }
  }
  const sky=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{horizon:{value:new T.Color()},zenith:{value:new T.Color()}},
    vertexShader:'varying float altitude; void main(){altitude=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform vec3 horizon,zenith; varying float altitude;
      void main(){gl_FragColor=vec4(mix(horizon,zenith,smoothstep(-.12,.33,altitude)),1.);
      #include <colorspace_fragment>
      }`});
  scene.add(new T.Mesh(new T.SphereGeometry(820,48,32),sky));
  const positions=[];
  for(let i=0;i<1600;i++) {
    const a=random()*Math.PI*2,y=random(),r=Math.sqrt(1-y*y);
    positions.push(790*r*Math.cos(a),790*y,790*r*Math.sin(a));
  }
  const stars=new T.PointsMaterial({size:1.35,transparent:true,depthWrite:false,fog:false});
  const starGeo=new T.BufferGeometry(); starGeo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  scene.add(new T.Points(starGeo,stars));
  scene.fog=new T.FogExp2(0xffcda8,.0032);
  const sun=scene.children.find(light=>light.isDirectionalLight), ambient=scene.children.find(light=>light.isHemisphereLight);
  const mix=(a,b)=>{const start=new T.Color(a),end=new T.Color(b);return (out,t)=>out.copy(start).lerp(end,t);};
  const horizon=mix(0xebbdba,0x555482), zenith=mix(0x718fc8,0x191b43), cloudTint=mix(0xffe7d8,0x857fa4);
  let phase=0, manual=false;
  function illuminate(t) {
    horizon(sky.uniforms.horizon.value,t); zenith(sky.uniforms.zenith.value,t);
    scene.fog.color.copy(sky.uniforms.horizon.value); cloudTint(clouds.color,t);
    sun.intensity=2.15-1.92*t; ambient.intensity=1.55-1.03*t;
    glass.emissiveIntensity=.08+2*t; stars.opacity=t*t;
  }
  window.__showcase.world={timeOfDay(t){
    if(!Number.isFinite(t)) throw new TypeError('Expected a finite time of day');
    phase=T.MathUtils.clamp(t,0,1); manual=true; illuminate(phase);
  }};
  illuminate(phase);
  registerSystem(dt=>{if(!manual && phase<1){phase=Math.min(1,phase+dt/180); illuminate(phase);}});
})();
