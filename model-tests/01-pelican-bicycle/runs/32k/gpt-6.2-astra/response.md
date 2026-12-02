```html
<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>鹈鹕的海岸骑行</title>
<style>
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#172b32;overflow:hidden}body{display:grid;place-items:center}canvas{display:block;width:min(100vw,177.77778vh);height:auto}
</style>
</head>
<body>
<canvas id="film" width="1280" height="720" aria-label="一只白鹈鹕沿海岸小路骑着青绿色自行车"></canvas>
<script>
const c=document.getElementById('film').getContext('2d'),PI=Math.PI,T=2*PI;
const sin=Math.sin,cos=Math.cos,clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>(x=clamp(x),x*x*(3-2*x));
let eye,right,up,look,pos,yaw,steer,phase,bob,rock;
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function proj(p){let d=sub(p,eye),z=dot(d,look),k=1190/z;return [640+k*dot(d,right),360-k*dot(d,up),k,z]}
function world(p){let [x,y,z]=p;return [pos[0]+x*cos(yaw)+z*sin(yaw),y,pos[2]+z*cos(yaw)-x*sin(yaw)]}
const P=p=>proj(world(p));
function shape(pts,fill,edge,w=1,closed=true){if(!pts.length)return;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(closed)c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke()}}
function poly(a,f,e,w){shape(a.map(P),f,e,w)}
function line(a,col,w){let q=a.map(P);shape(q,null,col,Math.max(.55,w*q[0][2]),false)}
function ellipse(x,y,rx,ry,col,rot=0){c.beginPath();c.ellipse(x,y,rx,ry,rot,0,T);c.fillStyle=col;c.fill()}
function oval(p,r,colors,tilt=0){
 let o=P(p),axes=[[r[0],0,0],[0,r[1]*cos(tilt),r[1]*sin(tilt)],[0,-r[2]*sin(tilt),r[2]*cos(tilt)]].map(a=>{let q=P(add(p,a.map(v=>v*.01)));return [(q[0]-o[0])*100,(q[1]-o[1])*100]});
 let A=0,B=0,D=0;for(let [x,y] of axes){A+=x*x;B+=x*y;D+=y*y}let d=Math.hypot(A-D,2*B),rx=Math.sqrt((A+D+d)/2),ry=Math.sqrt(Math.max(.01,(A+D-d)/2)),ang=.5*Math.atan2(2*B,A-D);
 let h=Math.sqrt(D)||1,g=c.createLinearGradient(o[0]-h*.3,o[1]-h,o[0]+h*.3,o[1]+h);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));ellipse(o[0],o[1],rx,ry,g,ang)
}
let seed=261;function rnd(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
let tufts=Array.from({length:3200},()=>[(rnd()<.5?-1:1)*(3.4+rnd()*20),rnd()*100-24,rnd(),rnd()]),trees=Array.from({length:160},()=>[(rnd()<.5?-1:1)*(10+rnd()*60),rnd()*145-30,1+rnd()*3,rnd()]);
function env(t){
 let hor=360+1190*look[1]/up[1],g=c.createLinearGradient(0,0,0,hor+40);g.addColorStop(0,'#88cbd9');g.addColorStop(.74,'#c6e5df');g.addColorStop(1,'#f8eacb');c.fillStyle=g;c.fillRect(0,0,1280,720);
 for(let j=0;j<3;j++){let a=[[0,hor+30]];for(let x=0;x<=1300;x+=10){let u=x/180+Math.atan2(right[2],right[0])*6+pos[2]*.012;a.push([x,hor-12-j*0+sin(u*.7+j)*10+cos(u*1.8+j)*7+j*6])}a.push([1300,hor+40]);shape(a,['#a6c6c2','#94b8b3','#80a9a3'][j])}
 g=c.createLinearGradient(0,hor,0,720);g.addColorStop(0,'#aac19e');g.addColorStop(.4,'#adc284');g.addColorStop(1,'#8aa46c');c.fillStyle=g;c.fillRect(0,hor+7,1280,720-hor);
 // Clip road polygons in camera space before projection.
 function ground(a,col){let out=[];for(let i=0;i<a.length;i++){let p=a[i],q=a[(i+1)%a.length],u=dot(sub(p,eye),look),v=dot(sub(q,eye),look);if(u>.3)out.push(p);if((u>.3)!=(v>.3))out.push(p.map((n,k)=>n+(q[k]-n)*(.3-u)/(v-u)))}shape(out.map(proj),col)}
 for(let [w,col] of [[3.55,'#c4bd99'],[3.34,'#e7d6b7'],[3.2,'#d6c7af']])ground([[-w,0,-180],[w,0,-180],[w,0,230],[-w,0,230]],col);
 let order=trees.map(a=>[proj([a[0],0,a[1]]),a]).filter(([p])=>p[3]>4&&p[0]>-220&&p[0]<1500).sort((a,b)=>b[0][3]-a[0][3]);
 for(let [p,[x,z,h,r]] of order){let k=p[2],X=p[0],Y=p[1];c.fillStyle='#848d74';c.fillRect(X-.08*k,Y-h*k,.16*k,h*k);for(let i=0;i<4;i++)ellipse(X+sin(i*2+r)*h*k*.32,Y-h*k-i*.07*h*k,h*k*(.45-i*.05),h*k*.34,['#789b85','#87a88c','#96b397','#a4bc98'][i])}
 for(let [x,z,r,s] of tufts){let p=proj([x,0,z]);if(p[3]<1||p[0]<-10||p[0]>1290||p[1]>730)continue;let k=p[2];shape([[p[0]-k*.04,p[1]],[p[0]-k*.08,p[1]-k*.08*r],[p[0],p[1]-k*.035],[p[0]+k*.06,p[1]-k*.11*s],[p[0]+k*.035,p[1]]],s>.65?'#c9cb8e':'#91a773')}
 for(let i=0;i<1200;i++){let x=sin(i*523.73)*3.18,z=(i*.6473)%69-14,p=proj([x,.001,z]);if(p[3]>1&&p[0]>0&&p[0]<1280&&p[1]<720)ellipse(p[0],p[1],p[2]*.009,p[2]*.003,'#c7b8a1')}
}
function swivel(p){let [x,y,z]=p;z-=.82;return [x*cos(steer)+z*sin(steer),y,.82+z*cos(steer)-x*sin(steer)]}
function ring(fn,r,color,w,spin=0){line(Array.from({length:73},(_,i)=>fn(r,spin+T*i/72)),color,w)}
function wheel(front){
 let z=front?.82:-.82,f=(r,a,x=0)=>{let p=[x,.455+r*cos(a),z+r*sin(a)];return front?swivel(p):p};
 for(let i=0;i<28;i++)line([f(.042,phase+i*T/28+.43,(i%2-.5)*.095),f(.409,phase+i*T/28)],'#95a2a0',.006);
 ring(f,.434,'#27373a',.042);ring(f,.411,'#c5c1ad',.018);ring(f,.397,'#708083',.014);oval(f(0,0),[.088,.051,.051],['#dfe7dc','#5b6b70']);
 for(let i of [0,PI])line([f(.325,phase+i),f(.388,phase+i)],'#eab361',.026)
}
function tube(a,b,w,col='#257571'){line([a,b],col,w);line([add(a,[0,.009,0]),add(b,[0,.009,0])],'#ffffff49',w*.23)}
const hub=[0,.455,-.82],bb=[0,.49,-.04],seat=[0,1.18,-.32],head=[0,1.13,.64];
function bike(){
 wheel(false);wheel(true);
 for(let s of [-1,1]){tube([s*.084,.455,-.82],bb,.042);tube([s*.084,.455,-.82],seat,.033);tube(swivel([s*.085,.455,.82]),swivel([s*.075,1.01,.68]),.049)}
 tube(bb,seat,.073);tube(bb,[0,.96,.68],.087);tube(seat,head,.065);tube([0,.96,.68],head,.081);
 tube(seat,[0,1.31,-.35],.045,'#9ca9a6');oval([0,1.32,-.35],[.17,.052,.211],['#956844','#463c36']);
 line([[.091,.57,-.82],[.091,.64,-.04],[.091,.343,-.04],[.091,.398,-.82],[.091,.57,-.82]],'#414c48',.017);
 ring((r,a)=>[.106,.49+r*cos(a),-.04+r*sin(a)],.14,'#61706b',.023);
 let bar=[[-.39,1.38,.60],[-.27,1.39,.74],[-.2,1.33,.80],[.2,1.33,.80],[.27,1.39,.74],[.39,1.38,.60]].map(swivel);
 tube(swivel([0,1.10,.64]),swivel([0,1.33,.80]),.049,'#98a6a2');line(bar,'#a5afab',.037);
 for(let s of [-1,1])line([swivel([s*.3,1.39,.71]),swivel([s*.4,1.38,.59])],'#6b4935',.055)
}
function leg(s){
 let a=phase*.455/.455/2.3+(s<0?PI:0),y=.49+.202*cos(a),z=-.04+.202*sin(a),x=s*.20;
 line([[x*.55,.49,-.04],[x*.63,y,z],[x,y,z]],'#758783',.031);oval([x,y,z],[.109,.029,.079],['#494e47','#1d3134']);
 let ankle=[x,y+.073,z-.045],hip=[s*.17,1.42+bob,-.31],knee=[s*.19,(hip[1]+ankle[1])*.5,-.38+.11*sin(a)];
 tube(hip,knee,.07,'#ae7042');tube(knee,ankle,.053,'#cb8950');
 poly([[x,y+.095,z-.075],[x-.082,y+.048,z+.081],[x-.043,y+.045,z+.064],[x,y+.04,z+.133],[x+.034,y+.043,z+.072],[x+.082,y+.044,z+.095]],'#dc9d56','#a97040',1)
}
const white=['#fffdf0','#f1edda','#becac2'];
function bird(){
 function b(x,y,z){return [x+rock*(y-1.28),y+bob,z]}
 oval(b(0,1.66,-.67),[.196,.135,.41],['#e8e5cf','#727c78','#394c50'],.3);
 oval(b(0,1.75,-.32),[.32,.422,.56],white,-.32);
 oval(b(0,2.05,-.046),[.224,.433,.254],white,.28);
 oval(b(0,2.39,.084),[.159,.337,.174],white,-.17);
 for(let s of [-1,1]){
 oval(b(s*.253,1.79,-.38),[.101,.226,.455],['#fdf9e9','#d8dccc','#a5b2ad'],.13);
 for(let j=0;j<4;j++)oval(b(s*(.30+.007*j),1.72+j*.056,-.51+j*.015),[.031,.043,.239],['#e8e8d9','#acb9b5'],.18);
 let pts=[b(s*.292,1.92,-.21),b(s*.36,1.85,-.05),b(s*.414,1.53,.31),swivel([s*.372,1.41,.621]),b(s*.336,1.54,.21),b(s*.27,1.69,-.12)];
 poly(pts,'#d9dfd2');line(pts.slice(0,4),'#f6f2e4',.029)
 }
 oval(b(0,2.62,.14),[.218,.211,.254],['#fff5d6','#faf4e1','#ccd0be'],-.12);
 for(let s of [-1,1]){
 oval(b(s*.178,2.634,.239),[.044,.071,.077],['#ffe6a4','#d9a159']);
 oval(b(s*.204,2.648,.254),[.026,.042,.04],['#5a6860','#152a32']);
 oval(b(s*.222,2.663,.266),[.009,.012,.011],['#fff','#d7e7dd'])
 }
 // Tapered, deep elastic throat pouch and a flatter upper mandible.
 let sections=[[.28,.154,2.617,2.437],[.41,.175,2.605,2.354],[.58,.148,2.59,2.343],[.81,.094,2.56,2.396],[1.032,.034,2.527,2.453],[1.087,.011,2.504,2.457]];
 for(let s of [1,-1])for(let i=0;i<sections.length-1;i++){
 let [z,w,h,l]=sections[i],[Z,W,H,L]=sections[i+1];poly([b(s*w,h,z),b(s*W,H,Z),b(s*W*.50,L,Z),b(s*w*.50,l,z)],s<0?'#e8aa5c':'#d89a50');poly([b(-w*.50,l,z),b(w*.50,l,z),b(W*.50,L,Z),b(-W*.50,L,Z)],'#dc9a4e')
 }
 for(let i=0;i<sections.length-1;i++){let [z,w,h]=sections[i],[Z,W,H]=sections[i+1];for(let s of [-1,1]){poly([b(0,h+.042,z),b(s*w,h,z),b(s*W,H,Z),b(0,H+.042,Z)],s<0?'#f8cd89':'#efb879');line([b(s*w,h,z),b(s*W,H,Z)],'#ad7547',.009)}}
 oval(b(0,2.493,1.077),[.026,.047,.028],['#eaac66','#c87946'])
}
function frame(t){
 let v=3.9,z=v*t;
 function path(t){return 1.12*smooth((t-3.0)/1.5)*sin((t-4)*1.63)}
 let x=path(t),dx=(path(t+.002)-path(t-.002))/.004,dd=(path(t+.004)-2*x+path(t-.004))/.000016;
 pos=[x,0,z];yaw=Math.atan2(dx,v);steer=Math.atan(1.64*dd/(v*v*Math.pow(1+(dx/v)**2,1.5)));phase=t*v/.455;bob=.022*cos(phase/2.3*2);rock=.052*sin(phase/2.3)-.045*steer;
 let blend=smooth((t-3.05)/2.05),angle=-PI/2*(1-blend),radius=6.35+.50*blend;
 let target=[x*(1-.72*blend),1.39,z+.12];eye=[target[0]+radius*sin(angle),1.55+.36*blend,z+radius*cos(angle)];look=unit(sub(target,eye));right=unit(cross(look,[0,1,0]));up=cross(right,look);c.lineJoin='round';c.lineCap='round';env(t);
 for(let i=0;i<13;i++){let a=[];for(let j=0;j<60;j++){let q=j*T/60;a.push([.18+(.61-i*.027)*cos(q),.002,-.12+(1.34-i*.036)*sin(q)])}poly(a,'rgba(69,73,65,.023)')}
 let near=dot(sub(eye,pos),[cos(yaw),0,-sin(yaw)])<0?-1:1;
 leg(-near);bike();leg(near);bird();
 let vign=c.createRadialGradient(640,315,250,640,315,790);vign.addColorStop(0,'#ffffff00');vign.addColorStop(1,'#34483c1a');c.fillStyle=vign;c.fillRect(0,0,1280,720)
}
frame(0);
const start=performance.now();
function tick(){let t=Math.min(10,(performance.now()-start)/1000);frame(t);if(t<10)requestAnimationFrame(tick)}
requestAnimationFrame(tick);
</script>
</body>
</html>
```