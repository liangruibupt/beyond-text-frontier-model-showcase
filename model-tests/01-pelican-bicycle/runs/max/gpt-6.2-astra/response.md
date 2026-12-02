```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>海岸骑行 · Pelican Ride</title>
<style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#162c31}body{display:grid;place-items:center}canvas{display:block;width:min(100vw,177.77778vh);height:auto}
</style>
</head>
<body><canvas id="film" width="1280" height="720" aria-label="一只鹈鹕骑着绿色自行车沿海岸公路前行"></canvas>
<script>
"use strict";
const c=document.getElementById("film"),g=c.getContext("2d"),W=1280,H=720,PI=Math.PI,TAU=2*PI;
const {sin,cos,sqrt,atan,exp}=Math;
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,s)=>a.map(v=>v*s),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>mul(a,1/(Math.hypot(...a)||1));
const smooth=x=>(x=Math.max(0,Math.min(1,x)),x*x*(3-2*x));
function hash(n){let v=sin(n*723.53+3.13)*43758.5453;return v-Math.floor(v)}
let cam,R,U,F,focal=840,queue=[],t,wx,wz,heading,roll;
function local([x,y,z]){
 let u=x*cos(roll)-y*sin(roll),v=x*sin(roll)+y*cos(roll);
 return [wx+u*cos(heading)+z*sin(heading),v,wz+z*cos(heading)-u*sin(heading)]
}
function view(p){let a=sub(p,cam);return [dot(a,R),dot(a,U),dot(a,F)]}
function screen([x,y,z]){return [640+x*focal/z,360-y*focal/z]}
function poly2(a,color,seam=false){g.beginPath();g.moveTo(...a[0]);for(let i=1;i<a.length;i++)g.lineTo(...a[i]);g.closePath();g.fillStyle=color;g.fill();if(seam){g.strokeStyle=color;g.lineWidth=.62;g.stroke()}}
function ground(points,color){
 let a=points.map(view),b=[];for(let i=0;i<a.length;i++){let p=a[i],q=a[(i+1)%a.length];if(p[2]>.28)b.push(p);if((p[2]>.28)!=(q[2]>.28))b.push(add(p,mul(sub(q,p),(.28-p[2])/(q[2]-p[2]))))}
 if(b.length>=3)poly2(b.map(screen),color)
}
const sun=unit([-0.55,.9,.5]);
function face(points,base){
 let p=points.map(local),n=unit(cross(sub(p[1],p[0]),sub(p[2],p[0])));
 if(dot(n,sub(cam,p[0]))<0)n=mul(n,-1);
 let k=.78+.24*dot(n,sun)+.05*Math.max(0,n[1]),v=p.map(view);
 queue.push([v.reduce((a,b)=>a+b[2],0)/v.length,v.map(screen),`rgb(${base.map(x=>Math.min(255,Math.round(x*k))).join(",")})`])
}
function mesh(rings,base){
 for(let j=1;j<rings.length;j++)for(let i=0;i<rings[j].length;i++){let k=(i+1)%rings[j].length;face([rings[j-1][i],rings[j-1][k],rings[j][k],rings[j][i]],base)}
}
function ball(p,r,color,N=18,M=11,tilt=0){let rings=[];for(let j=0;j<=M;j++){let a=-PI*.499+j/M*PI*.998,row=[];for(let i=0;i<N;i++){let b=i/N*TAU,x=r[0]*cos(a)*cos(b),y=r[1]*sin(a),z=r[2]*cos(a)*sin(b);row.push(add(p,[x,y*cos(tilt)+z*sin(tilt),z*cos(tilt)-y*sin(tilt)]))}rings.push(row)}mesh(rings,color)}
function rod(a,b,r,col,N=9,r2=r){let d=unit(sub(b,a)),u=unit(cross(d,Math.abs(d[1])>.9?[1,0,0]:[0,1,0])),v=cross(d,u);
 mesh([a,b].map((p,j)=>Array.from({length:N},(_,i)=>add(p,mul(add(mul(u,cos(i*TAU/N)),mul(v,sin(i*TAU/N))),j?r2:r)))),col)}
function wire(a,b,width,col){let p=view(local(a)),q=view(local(b));queue.push([(p[2]+q[2])/2,[screen(p),screen(q)],col,width*focal/((p[2]+q[2])/2)])}
const tire=[44,48,47],metal=[188,201,195],green=[43,150,137],dark=[47,66,65],amber=[231,151,63],ivory=[248,244,222],cream=[232,224,202],ink=[58,63,62];
function wheel(z,steer,spin){
 let wp=(x,y,s)=>[x*cos(steer)+s*sin(steer),.49+y,z+s*cos(steer)-x*sin(steer)];
 function torus(rad,thick,col){let rings=[];for(let i=0;i<=52;i++){let a=i*TAU/52;rings.push(Array.from({length:8},(_,j)=>{let b=j*TAU/8,r=rad+thick*cos(b);return wp(thick*sin(b),r*cos(a),r*sin(a))}))}mesh(rings,col)}
 torus(.458,.032,tire);torus(.427,.016,metal);
 for(let i=0;i<26;i++){let a=i*TAU/26+spin;wire(wp(i%2?.047:-.047,.036*cos(a+.6),.036*sin(a+.6)),wp(0,.424*cos(a),.424*sin(a)),.006,"#a6b5ae")}
 rod(wp(-.085,0,0),wp(.085,0,0),.041,metal);ball(wp(.018,.365*cos(spin+1),.365*sin(spin+1)),[.016,.033,.033],[234,159,65],8,5)
 return wp
}
function landscape(){
 let horizon=360+focal*F[1]/U[1];
 let sky=g.createLinearGradient(0,0,0,horizon+60);sky.addColorStop(0,"#87c6d5");sky.addColorStop(.83,"#d7e8e0");sky.addColorStop(1,"#fff0d4");g.fillStyle=sky;g.fillRect(0,0,W,H);
 let pan=Math.atan2(F[0],F[2])*390;
 for(let i=-3;i<12;i++){let x=i*210-pan+hash(i+8)*130,y=horizon-77-hash(i+34)*95;
 for(let j=0;j<5;j++){g.fillStyle="rgba(255,250,230,.30)";g.beginPath();g.ellipse(x+j*18,y+sin(j*1.7)*3,22+hash(i+j)*21,4+hash(i-j)*7,0,0,TAU);g.fill()}}
 g.fillStyle="#91c9c6";g.fillRect(0,horizon,W,H-horizon);
 for(let i=0;i<110;i++){let y=horizon+2+hash(i+5)**2*70,x=(hash(i+200)*1790-pan*.14+t*1.8+1790)%1790-200;g.fillStyle=i%2?"#b2d8d0":"#7fbdbc";g.fillRect(x,y,9+hash(i+11)*65,.7)}
 ground([[-200,-.012,-200],[6.1,-.012,-200],[6.1,-.012,230],[-200,-.012,230]],"#daca9e");
 ground([[-3.15,0,-180],[3.15,0,-180],[3.15,0,200],[-3.15,0,200]],"#a4aaa0");
 for(let s of [-1,1])ground([[s*2.93,.002,-180],[s*2.97,.002,-180],[s*2.97,.002,200],[s*2.93,.002,200]],"#e8e5cb");
 for(let i=-6;i<27;i++){let z=i*3.1;ground([[-.026,.003,z],[.026,.003,z],[.026,.003,z+.92],[-.026,.003,z+.92]],"#e0d7b5")}
 for(let i=0;i<720;i++){
 let z=hash(i+18)*100-29,x=(3.22+hash(i+781)*2.7)*(i%2?1:-1),h=.07+hash(i+96)*.21;
 if(view([x,0,z])[2]<.6)continue;
 for(let j=-1;j<=1;j++)ground([[x-.028,0,z],[x+.028,0,z],[x+j*.077,h*(1-.22*Math.abs(j)),z+.03]],i%4?"#a8ad81":"#bbad7e")
 }
 for(let i=0;i<390;i++){let z=hash(i+401)*61-12,x=hash(i+77)*6-3;ground([[x,0,z],[x+.024,0,z],[x+.032,0,z+.051]],"rgba(73,81,73,.16)")}
}
function path(z){return 1.12*sin((z-8)*.595)*smooth((z-5.8)/4)}
function draw(time){
 t=time;wz=t*2.43;wx=path(wz);let slope=(path(wz+.015)-path(wz-.015))/.03,curv=(path(wz+.02)+path(wz-.02)-2*wx)/.0004;heading=atan(slope);let steer=atan(1.6*curv/(1+slope*slope)**1.5);
 roll=-.052*steer;
 let blend=smooth((t-3.0)/1.95),az=-1.47+1.37*blend,dist=4.75+blend*.72;
 cam=[wx*(1-.79*blend)+dist*sin(az),1.55+.33*blend,wz+dist*cos(az)];
 F=unit(sub([wx*(1-.51*blend),1.49,wz+.16],cam));R=unit(cross(F,[0,1,0]));U=cross(R,F);
 landscape();
 for(let k=0;k<8;k++){let pts=[];for(let i=0;i<48;i++){let a=i*TAU/48;pts.push(local([.21+(.61-k*.048)*cos(a),.004,-.18+(1.52-k*.07)*sin(a)]))}ground(pts,"rgba(52,63,58,.048)")}
 queue=[];let spin=wz/.49+.23*Math.sin(2*(wz-8)*.595)*blend,phase=t*TAU*.96,front=wheel(.83,steer,spin);wheel(-.83,0,spin);
 let A=[0,.54,-.12],B=[0,1.24,-.38],D=[0,1.24,.61],E=[0,1.08,.65],back=[0,.49,-.83];
 rod(A,B,.049,green);rod(A,E,.056,green);rod(B,D,.041,green);rod(E,D,.057,green);
 for(let s of [-1,1]){let b=[s*.082,.49,-.83];rod(b,add(B,[s*.035,0,0]),.024,green);rod(b,add(A,[s*.065,0,0]),.025,green);rod(front(s*.075,0,0),E,.034,green)}
 rod(B,[0,1.38,-.414],.034,metal);ball([0,1.39,-.41],[.177,.065,.245],[103,73,51]);
 let bar=(x,y,z)=>[.60+x*cos(steer)*0+z*sin(steer)+x*cos(steer)-.60,y,.61+z*cos(steer)-x*sin(steer)];
 rod(D,bar(0,1.53,.09),.034,metal);
 for(let s of [-1,1]){rod(bar(0,1.53,.09),bar(s*.38,1.61,.045),.024,metal);rod(bar(s*.38,1.61,.045),bar(s*.49,1.63,-.035),.038,dark)}
 rod([-.15,.54,-.12],[.15,.54,-.12],.047,metal);rod([.085,.54,-.12],[.11,.54,-.12],.145,dark,28);
 for(let a of [-1,1])wire([.11,.54+a*.142,-.12],[.11,.49+a*.064,-.83],.013,"#535a51");
 let bob=.028*cos(phase*2),sway=.043*sin(phase);
 function bird(x,y,z){return [x+sway*(y-1.3),y+bob,z]}
 for(let s of [-1,1]){
 let a=phase+(s<0?PI:0),p=[s*.205,.54+.215*cos(a),-.12+.215*sin(a)],ank=add(p,[s*.022,.075,-.079]),knee=bird(s*.245,1.03+.095*cos(a),.013+.115*sin(a));
 rod([s*.117,.54,-.12],p,.023,metal);ball(p,[.106,.028,.087],dark,12,6);
 rod(bird(s*.23,1.55,-.27),knee,.06,amber,10,.045);rod(knee,ank,.044,amber,10,.029);
 ball(add(p,[0,.054,.029]),[.106,.037,.158],amber,14,7);
 for(let j=-1;j<=1;j++)rod(ank,add(p,[j*.085,.049,.168-.022*Math.abs(j)]),.025,[244,166,72],8,.009)
 }
 ball(bird(0,1.67,-.91),[.197,.115,.48],cream,18,10,-.25);
 ball(bird(0,1.82,-.32),[.405,.5,.745],ivory,24,15,.20);
 for(let s of [-1,1]){
 ball(bird(s*.31,1.85,-.41),[.14,.31,.63],cream,18,12,.23);
 for(let i=0;i<5;i++)ball(bird(s*(.354+.012*i),1.69+i*.068,-.65+i*.065),[.071,.061,.32],[176+i*9,176+i*9,163+i*8],14,7,.27);
 }
 // A continuous tapered neck, arched back into the nape.
 let neck=[[1.77,.00,.30],[1.94,.11,.32],[2.12,.17,.269],[2.29,.13,.21],[2.44,.073,.174],[2.59,.091,.16],[2.72,.16,.175],[2.78,.20,.17]];
 mesh(neck.map(([y,z,r])=>Array.from({length:24},(_,i)=>bird(r*cos(i*TAU/24),y,z+r*sin(i*TAU/24)))),ivory);
 ball(bird(0,2.766,.225),[.233,.234,.303],ivory,24,14,.06);
 for(let i=-2;i<=2;i++)ball(bird(i*.047,2.923,.082),[.052,.058,.145],[245,231,188],12,8,.29);
 // Broad flexible throat pouch, thin upper mandible and hooked tip.
 let bill=[[.31,.165,2.76,2.48],[.43,.182,2.77,2.41],[.64,.155,2.75,2.43],[.86,.112,2.72,2.51],[1.04,.065,2.69,2.60],[1.15,.017,2.664,2.638]];
 function mandible(upper){mesh(bill.map(([z,w,y,lo])=>Array.from({length:20},(_,i)=>{let a=i*TAU/20;return bird(w*cos(a),upper?y+.026+.03*sin(a):(y+lo)/2+(y-lo)/2*sin(a),z)})),upper?[250,185,92]:[237,156,69])}mandible(false);mandible(true);
 ball(bird(0,2.655,1.143),[.026,.044,.037],[210,117,52],12,8);
 for(let s of [-1,1]){
 ball(bird(s*.186,2.798,.345),[.047,.076,.085],[236,183,103],16,9);
 ball(bird(s*.209,2.806,.371),[.038,.052,.054],[245,229,170],16,9);
 ball(bird(s*.229,2.808,.395),[.025,.037,.03],[38,46,44],14,9);
 ball(bird(s*.245,2.822,.407),[.009,.009,.009],[255,252,231],9,5)
 }
 queue.sort((a,b)=>b[0]-a[0]);g.lineCap="round";
 for(let [,pts,color,width] of queue){if(width){g.strokeStyle=color;g.lineWidth=Math.max(.62,width);g.beginPath();g.moveTo(...pts[0]);g.lineTo(...pts[1]);g.stroke()}else poly2(pts,color,true)}
 let vign=g.createRadialGradient(640,330,270,640,340,785);vign.addColorStop(0,"rgba(48,66,61,0)");vign.addColorStop(1,"rgba(48,66,61,.12)");g.fillStyle=vign;g.fillRect(0,0,W,H)
}
const start=performance.now();draw(0);
function frame(){let seconds=Math.min(10,(performance.now()-start)/1000);draw(seconds);if(seconds<10)requestAnimationFrame(frame)}
requestAnimationFrame(frame);
</script></body></html>
```