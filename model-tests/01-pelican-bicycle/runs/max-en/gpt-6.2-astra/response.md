```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Pelican on the coast road</title>
<style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;background:#182b30;overflow:hidden}body{display:grid;place-items:center}canvas{display:block;width:min(100vw,177.77778vh);height:auto}
</style>
</head>
<body>
<canvas id="film" width="1280" height="720" aria-label="A white pelican cycles beside the ocean, then weaves toward the camera."></canvas>
<script>
"use strict";
const c=document.getElementById("film").getContext("2d"), W=1280,H=720,TAU=Math.PI*2;
const V=(x,y,z)=>[x,y,z],add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>mul(a,1/(Math.hypot(...a)||1));
let seed=711;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function grad(x,y,X,Y,stops){let g=c.createLinearGradient(x,y,X,Y);stops.forEach(([p,col])=>g.addColorStop(p,col));return g}
function poly2(p,fill){c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill()}
const shimmer=Array.from({length:420},()=>[rand(),rand(),rand()]);
const grit=Array.from({length:3600},()=>[(rand()-.5)*12,rand()*110-22,rand()]);
const grasses=Array.from({length:640},()=>[(rand()<.5?-1:1)*(3.2+rand()*4),rand()*115-22,rand()]);
let eye,right,up,look,focal=870,CY=360,Q=[],origin,yaw,roll;
function proj(a){let d=sub(a,eye),z=dot(d,look);return [640+focal*dot(d,right)/z,CY-focal*dot(d,up)/z,z]}
function world(a){let [x,y,z]=a,X=x*Math.cos(roll)-y*Math.sin(roll),Y=y*Math.cos(roll)+x*Math.sin(roll);return [origin[0]+X*Math.cos(yaw)+z*Math.sin(yaw),Y,origin[2]+z*Math.cos(yaw)-X*Math.sin(yaw)]}
function wp(a){return proj(world(a))}
function face(points,col,bias=0){let p=points.map(wp);if(p.some(a=>a[2]<.15))return;Q.push([p.reduce((s,a)=>s+a[2],0)/p.length+bias,()=>poly2(p,col)])}
function rod(a,b,r,col,bias=0){let A=wp(a),B=wp(b),d=(A[2]+B[2])/2;Q.push([d+bias,()=>{c.strokeStyle=col;c.lineWidth=Math.max(.65,2*r*focal/d);c.lineCap="round";c.beginPath();c.moveTo(A[0],A[1]);c.lineTo(B[0],B[1]);c.stroke()}])}
function shade(base,k){return `rgb(${base.map(x=>Math.min(255,Math.round(x*k))).join(",")})`}
const light=unit([-.55,.88,.42]);
function mesh(rings,color,bias=0){for(let i=1;i<rings.length;i++)for(let j=0;j<rings[i].length;j++){let n=(j+1)%rings[i].length,p=[rings[i-1][j],rings[i-1][n],rings[i][n],rings[i][j]],normal=unit(cross(sub(p[1],p[0]),sub(p[3],p[0])));face(p,shade(color,.81+.20*dot(normal,light)),bias)}}
// Transverse elliptical sections sculpt the bird from tail to bill.
function loft(sections,col,N=28,bias=0){mesh(sections.map(([z,y,rx,ry,x=0])=>Array.from({length:N},(_,i)=>{let a=i*TAU/N;return [x+rx*Math.cos(a),y+ry*Math.sin(a),z]})),col,bias)}
function oval(x,y,z,rx,ry,rz,col,N=20){let s=[];for(let i=0;i<=12;i++){let a=-Math.PI/2+i*Math.PI/12;s.push([z+rz*Math.sin(a),y,Math.max(.001,rx*Math.cos(a)),Math.max(.001,ry*Math.cos(a)),x])}loft(s,col,N)}
function groundPoly(p,col){let coords=p.map(proj);if(coords.every(a=>a[2]>.12))poly2(coords,col)}
function scenery(t,front){
 let horizon=CY+focal*look[1]/Math.sqrt(1-look[1]*look[1]);
 c.fillStyle=grad(0,0,0,horizon,[[0,"#80c5de"],[.74,"#cce8e8"],[1,"#fff1d6"]]);c.fillRect(0,0,W,H);
 // Low islands and a sunlit band of distant water.
 let shift=front?140+origin[0]*8:-t*3;
 c.beginPath();c.moveTo(0,horizon+8);
 for(let x=0;x<=1284;x+=4){let u=x+shift;c.lineTo(x,horizon-3-15*Math.pow(.5+.5*Math.sin(u*.009+Math.sin(u*.016)),2)-5*Math.cos(u*.032))}
 c.lineTo(W,horizon+10);c.fillStyle="#a2bdba";c.fill();
 c.fillStyle=grad(0,horizon,0,horizon+240,[[0,"#90c9cd"],[.38,"#73bcbe"],[1,"#408f98"]]);c.fillRect(0,horizon,W,H);
 for(let [x,y,k] of shimmer){let Y=y*y*240;c.fillStyle=`rgba(248,251,223,${.16+k*.35})`;c.fillRect((x*1350-t*(1+Y*.06)+1350)%1350-35,horizon+Y,2+k*19,.6+y)}
 // Continuous coastal causeway; short strips stay well behaved near camera.
 for(let z= Math.floor(origin[2]+(front?-105:65));front?z<origin[2]+7:z>origin[2]-65;z+=front?1:-1){
 let z1=z+(front?1:-1);
 for(let [l,r,col] of [[-7,-3.08,"#b1ae83"],[-3.08,-2.95,"#decda5"],[-2.95,2.95,"#92958d"],[2.95,3.08,"#decda5"],[3.08,7,"#b1ae83"],[-2.74,-2.70,"#efe7cd"],[2.70,2.74,"#efe7cd"]]){
 groundPoly([[l,0,z],[r,0,z],[r,0,z1],[l,0,z1]],col)}
 }
 for(let [x,z,k] of grit){let p=proj([x,.003,z]);if(p[2]<.4||p[0]<0||p[0]>1280||p[1]>720)continue;c.fillStyle=k>.5?"#ffffff35":"#34392e30";c.fillRect(p[0],p[1],Math.max(.5,12/p[2]),Math.max(.5,3/p[2]))}
 for(let [x,z,k] of grasses){let a=proj([x,0,z]),b=proj([x+.045,.07+.14*k,z]);if(a[2]<1||a[0]<-5||a[0]>1285)continue;poly2([[a[0]-3/a[2],a[1]],[b[0],b[1]],[a[0]+6/a[2],a[1]]],k>.5?"#939464":"#c3b687")}
 // Weathered timber posts along the ocean side.
 for(let i=-20;i<52;i++){let z=4*i,a=proj([4.25,0,z]),b=proj([4.25,.58,z]);if(a[2]<.7||a[0]<-60||a[0]>1340)continue;c.strokeStyle="#9b8971";c.lineWidth=90/a[2];c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();c.strokeStyle="#e4d5b3";c.lineWidth=65/a[2];c.beginPath();c.moveTo(b[0],b[1]);c.lineTo(b[0]+1,b[1]);c.stroke()}
}
function bicycle(t,steer,phase){
 const R=.46,rear=-.85,front=.85,cream="#f0d9ab",teal="#197e80",dark="#263a3c";
 function wheel(z,s){let f=(x,y,Z)=>[x*Math.cos(s)+Z*Math.sin(s),R+y,z+Z*Math.cos(s)-x*Math.sin(s)];
 for(let i=0;i<64;i++){let a=TAU*i/64,b=TAU*(i+1)/64,P=(ang,r,x=0)=>f(x,r*Math.cos(ang),r*Math.sin(ang));rod(P(a,.426),P(b,.426),.034,"#2b3638");for(let h of [-1,1]){rod(P(a,.414,h*.021),P(b,.414,h*.021),.010,cream);rod(P(a,.387,h*.012),P(b,.387,h*.012),.010,"#abb9b5")}}
 for(let i=0;i<28;i++){let a=phase+TAU*i/28;rod(f(i%2?.048:-.048,0,0),f(0,.383*Math.cos(a),.383*Math.sin(a)),.0036,"#b8c6c4")}
 rod(f(-.075,0,0),f(.075,0,0),.027,dark);let a=phase+.3;rod(f(.006,.28*Math.cos(a),.28*Math.sin(a)),f(.006,.353*Math.cos(a),.353*Math.sin(a)),.013,"#eca244")}
 wheel(rear,0);wheel(front,steer);
 let crank=[0,.48,-.14],seat=[0,1.09,-.36],head=[0,1.11,.55],lower=[0,.91,.62];
 for(let h of [-1,1]){rod([h*.065,R,rear],seat,.021,teal);rod([h*.065,R,rear],crank,.025,teal);rod([h*.065,R,front],lower,.03,cream)}
 rod(crank,seat,.041,teal);rod(crank,lower,.049,teal);rod(seat,head,.035,teal);rod(head,lower,.044,cream);rod(seat,[0,1.2,-.39],.024,"#b7c0bc");oval(0,1.21,-.40,.135,.049,.18,[112,67,44]);
 function handle(x,y,z){return [x*Math.cos(steer)+z*Math.sin(steer),y,.56+z*Math.cos(steer)-x*Math.sin(steer)]}
 rod(head,handle(0,1.34,.045),.025,"#b9c6c2");
 for(let h of [-1,1]){rod(handle(0,1.34,.045),handle(h*.27,1.39,.02),.021,"#c4cfca");rod(handle(h*.27,1.39,.02),handle(h*.4,1.40,-.10),.028,"#794c33")}
 let spin=t*5.3, bob=.018*Math.cos(2*spin);
 for(let h of [-1,1]){let a=spin+(h===1?0:Math.PI),y=.48+.17*Math.cos(a),z=-.14+.17*Math.sin(a),x=.158*h;rod([.08*h,.48,-.14],[x,y,z],.022,"#b9c6c2");rod([x-.06,y,z],[x+.06,y,z],.027,dark);
 let hip=[h*.135,1.31+bob,-.30],ank=[x,y+.063,z-.056],dy=ank[1]-hip[1],dz=ank[2]-hip[2],L=Math.hypot(dy,dz),off=Math.sqrt(Math.max(0,.54*.54-L*L/4)),joint=[x,(hip[1]+ank[1])/2+dz/L*off,(hip[2]+ank[2])/2-dy/L*off];
 rod(hip,joint,.041,"#d79b56");rod(joint,ank,.030,"#dba05b");loft([[z-.088,y+.064,.024,.022,x],[z-.014,y+.051,.043,.025,x],[z+.094,y+.037,.069,.012,x],[z+.117,y+.037,.025,.009,x]],[235,163,81],16)}
 // White pelican: tapered primaries, full breast, folded neck and long pouch.
 const L=(arr,col,n)=>loft(arr.map(([z,y,...rest])=>[z,y+bob,...rest]),col,n);
 L([[-1.06,1.57,.012,.015],[-.85,1.56,.14,.095],[-.52,1.54,.25,.24],[-.22,1.57,.31,.32],[.04,1.60,.26,.31],[.21,1.63,.15,.20],[.26,1.65,.012,.015]],[252,247,231]);
 for(let h of [-1,1]){
 L([[-1.10,1.56,.008,.01,h*.09],[-.81,1.56,.065,.065,h*.17],[-.42,1.63,.075,.14,h*.22],[-.18,1.65,.04,.10,h*.244]],[58,62,62]);
 L([[-.90,1.60,.008,.016,h*.17],[-.68,1.62,.05,.087,h*.205],[-.41,1.65,.073,.157,h*.245],[-.19,1.65,.062,.145,h*.262],[-.06,1.63,.01,.045,h*.25]],[239,234,216]);
 for(let j=0;j<4;j++)rod([h*(.297-j*.005),1.62+bob+j*.021,-.35],[h*(.237-j*.006),1.55+bob+j*.018,-.68],.006,"#d4cebb")}
 L([[-.31,1.85,.04,.10],[-.23,1.89,.135,.27],[-.09,1.93,.166,.36],[.045,1.96,.154,.34],[.14,1.91,.09,.25],[.18,1.89,.015,.13]],[253,248,231]);
 L([[-.19,2.22,.035,.075],[-.12,2.24,.13,.15],[.01,2.25,.157,.175],[.14,2.24,.145,.144],[.24,2.21,.08,.075]],[255,249,231]);
 L([[.12,2.185,.13,.058],[.24,2.15,.132,.097],[.42,2.135,.106,.092],[.62,2.14,.077,.062],[.80,2.15,.037,.023],[.88,2.15,.004,.008]],[248,165,69]);
 L([[.14,2.224,.132,.042],[.32,2.216,.118,.033],[.61,2.19,.080,.025],[.82,2.173,.038,.023],[.89,2.15,.008,.018]],[255,201,129]);
 for(let h of [-1,1]){oval(h*.128,2.274+bob,.101,.03,.044,.053,[241,191,105],16);oval(h*.15,2.277+bob,.11,.016,.026,.027,[39,43,39],16);oval(h*.161,2.286+bob,.119,.007,.008,.008,[255,254,237],12)}
}
function render(t){let cut=4.2,front=t>=cut,u=Math.max(0,t-cut),k=1.19,A=1.02,v=3.05,ang=k*u;
 origin=[front?A*(1-Math.cos(ang)):0,0,v*t];yaw=front?Math.atan2(A*k*Math.sin(ang),v):0;
 roll=.016*Math.sin(t*5.3)+(front?-.087*Math.cos(ang)*Math.min(1,u*3):0);
 if(!front){eye=add(origin,[-4.25,1.38,.60]);look=unit(sub(add(origin,[0,1.17,-.02]),eye));focal=1050}
 else{eye=[.52+.18*origin[0],1.32,origin[2]+4.25];look=unit(sub([.68+.29*origin[0],1.16,origin[2]],eye));focal=1010}
 right=unit(cross(look,[0,1,0]));up=cross(right,look);
 scenery(t,front);
 for(let i=0;i<14;i++){let p=[];for(let j=0;j<52;j++){let a=TAU*j/52;p.push(world([.12+(.61-.023*i)*Math.cos(a),.003, (.0+1.37-.036*i)*Math.sin(a)]))}groundPoly(p,"rgba(43,49,43,.031)")}
 Q=[];bicycle(t,front?Math.atan(1.7*A*k*k*Math.cos(ang)/(v*v*Math.pow(1+(A*k*Math.sin(ang)/v)**2,1.5))):0,t*v/.46);Q.sort((a,b)=>b[0]-a[0]);for(let item of Q)item[1]();
}
let start=performance.now();function frame(){let t=Math.min(10,(performance.now()-start)/1000);render(t);if(t<10)requestAnimationFrame(frame)}frame();
</script>
</body>
</html>
```