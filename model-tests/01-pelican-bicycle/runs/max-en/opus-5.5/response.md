```html
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Pelican Riding a Bicycle</title>
<style>
html,body{margin:0;padding:0;background:#000;overflow:hidden}
canvas{display:block}
</style>
</head>
<body>
<canvas id="c" width="1280" height="720"></canvas>
<script>
const cv=document.getElementById('c'),ctx=cv.getContext('2d');
const W=1280,H=720,F=1100;
const R=0.34,WB=1.05,V=3.0;
let cam={x:0,y:1,z:-4,p:0};
const A=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const Sc=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const md=(a,m)=>((a%m)+m)%m;
function hs(i){const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x);}

function proj(p){
  const dx=p[0]-cam.x,dy=p[1]-cam.y,dz=p[2]-cam.z;
  const cp=Math.cos(cam.p),sp=Math.sin(cam.p);
  const z=dz*cp-dy*sp, y=dy*cp+dz*sp;
  const s=F/Math.max(z,0.05);
  return {x:W/2+dx*s,y:H/2-y*s,s:s,z:z};
}

let B={};
function L(a,b,c){const p=B.pos,x=B.lx,u=B.u,f=B.f;
  return [p[0]+x[0]*a+u[0]*b+f[0]*c,p[1]+x[1]*a+u[1]*b+f[1]*c,p[2]+x[2]*a+u[2]*b+f[2]*c];}
function Sg(a,b,c){const p=B.fo,x=B.ls,u=B.u,f=B.fs;
  return [p[0]+x[0]*a+u[0]*b+f[0]*c,p[1]+x[1]*a+u[1]*b+f[1]*c,p[2]+x[2]*a+u[2]*b+f[2]*c];}
function PL(a,b,c){return L(a+B.sw*(b-0.9),b+B.bob,c+B.rock*(b-0.9));}

function setBike(pos,psi,phi,delta,dist){
  const f=[Math.sin(psi),0,-Math.cos(psi)],lh=[Math.cos(psi),0,Math.sin(psi)];
  const c=Math.cos(phi),s=Math.sin(phi);
  const u=[lh[0]*s,c,lh[2]*s],lx=[lh[0]*c,-s,lh[2]*c];
  const cd=Math.cos(delta),sd=Math.sin(delta);
  const fs=A(Sc(f,cd),Sc(lx,sd)),ls=A(Sc(lx,cd),Sc(f,-sd));
  B={pos:pos,f:f,lx:lx,u:u,fs:fs,ls:ls,lh:lh,tw:dist/R,tc:dist/R/2.1+0.6};
  B.fo=L(0,0,WB/2);
  B.sw=0.035*Math.sin(B.tc);B.bob=0.012*Math.sin(2*B.tc);B.rock=0.035*Math.sin(2*B.tc+0.8);
}

// ---------- drawing helpers ----------
function ln(p,q,w,col){const P=proj(p),Q=proj(q);ctx.strokeStyle=col;ctx.lineWidth=Math.max(1,w*(P.s+Q.s)/2);
  ctx.beginPath();ctx.moveTo(P.x,P.y);ctx.lineTo(Q.x,Q.y);ctx.stroke();}
function poly(pts,fill,stroke,lw){ctx.beginPath();
  pts.forEach((p,i)=>{const P=proj(p);i?ctx.lineTo(P.x,P.y):ctx.moveTo(P.x,P.y);});
  ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();}}
function rp(c,e1,e2,r,a){return A(c,A(Sc(e1,r*Math.cos(a)),Sc(e2,r*Math.sin(a))));}
function ring(c,e1,e2,r,n){const o=[];for(let i=0;i<n;i++)o.push(rp(c,e1,e2,r,i/n*Math.PI*2));return o;}
function circ3(p,r,fill){const P=proj(p);ctx.fillStyle=fill;ctx.beginPath();ctx.arc(P.x,P.y,Math.max(0.6,r*P.s),0,Math.PI*2);ctx.fill();}
function quadPath(p0,c,p1){const P0=proj(p0),C=proj(c),P1=proj(p1);ctx.beginPath();ctx.moveTo(P0.x,P0.y);ctx.quadraticCurveTo(C.x,C.y,P1.x,P1.y);}

// ---------- bike ----------
function wheel(c,e1,e2){
  const s=proj(c).s,th=-B.tw;
  poly(ring(c,e1,e2,R-0.02,44),null,'#141414',0.05*s);
  poly(ring(c,e1,e2,R-0.047,44),null,'#bfc4ca',0.016*s);
  for(let k=0;k<8;k++){const a=th+k*Math.PI/4;ln(c,rp(c,e1,e2,R-0.05,a),0.008,'#dfe2e6');}
  circ3(c,0.032,'#8d9096');circ3(c,0.016,'#55585d');
  circ3(rp(c,e1,e2,0.2,th),0.03,'#ff7414');
  circ3(rp(c,e1,e2,0.2,th),0.015,'#ffc27a');
  circ3(rp(c,e1,e2,R-0.055,th+Math.PI),0.016,'#2a2a2a');
}
function shadow(){
  const c=[B.pos[0],0.005,B.pos[2]],pts=[];
  for(let i=0;i<30;i++){const a=i/30*Math.PI*2;
    pts.push(A(A(c,Sc(B.f,0.95*Math.cos(a))),Sc(B.lh,0.3*Math.sin(a)+0.08)));}
  poly(pts,'rgba(20,30,10,0.28)');
}
function drive(){
  const s=proj(L(0,0.3,-0.05)).s;
  poly(ring(L(0.06,0.3,-0.05),B.f,B.u,0.1,26),null,'#4a4a4a',0.018*s);
  ln(L(0.06,0.4,-0.05),L(0.06,R+0.045,-WB/2),0.01,'#3b3b3b');
  ln(L(0.06,0.2,-0.05),L(0.06,R-0.045,-WB/2),0.01,'#3b3b3b');
  circ3(L(0.06,R,-WB/2),0.045,'#666');
}
function frame(){
  const red='#d63c2f',dk='#a82c22';
  const BB=L(0,0.3,-0.05),ST=L(0,0.84,-0.27),HT=L(0,0.84,0.46),HB=L(0,0.66,0.49),RA=L(0,R,-WB/2);
  ln(L(0.04,0.3,-0.05),L(0.04,R,-WB/2),0.026,dk);ln(L(-0.04,0.3,-0.05),L(-0.04,R,-WB/2),0.026,red);
  ln(L(0.04,0.8,-0.26),L(0.04,R,-WB/2),0.024,dk);ln(L(-0.04,0.8,-0.26),L(-0.04,R,-WB/2),0.024,red);
  ln(BB,ST,0.04,red);ln(ST,HT,0.038,red);ln(BB,HB,0.045,red);ln(HB,HT,0.055,dk);
  ln(ST,L(0,0.92,-0.3),0.026,'#a0a4a8');
  const s=proj(L(0,0.94,-0.3)).s;
  poly([L(-0.08,0.94,-0.42),L(0.08,0.94,-0.42),L(0.025,0.955,-0.17),L(-0.025,0.955,-0.17)],'#1e1e1e','#1e1e1e',0.025*s);
  circ3(BB,0.04,'#555');
}
function fork(){
  ln(Sg(0.05,R,0),Sg(0.035,0.7,-0.03),0.026,'#b8bcc2');
  ln(Sg(-0.05,R,0),Sg(-0.035,0.7,-0.03),0.026,'#d8dce0');
  ln(Sg(-0.045,0.7,-0.03),Sg(0.045,0.7,-0.03),0.035,'#a82c22');
}
function bars(){
  ln(L(0,0.84,0.46),Sg(0,1.0,-0.06),0.032,'#9ea3a8');
  const l=Sg(-0.28,1.02,-0.12),r=Sg(0.28,1.02,-0.12),m=Sg(0,1.0,-0.05);
  ln(l,m,0.03,'#2e2e2e');ln(m,r,0.03,'#2e2e2e');
  ln(l,Sg(-0.19,1.015,-0.1),0.048,'#101010');ln(r,Sg(0.19,1.015,-0.1),0.048,'#101010');
  circ3(Sg(0,0.93,0.02),0.04,'#333');circ3(Sg(0,0.93,0.045),0.03,'#fff1b8');
  circ3(Sg(0.14,1.04,-0.07),0.025,'#e7c544');
}
function crankA(side){return Math.PI/2-B.tc+(side>0?0:Math.PI);}
function crank(side){
  const a=crankA(side),b=0.3+0.17*Math.sin(a),c=-0.05+0.17*Math.cos(a),x=side*0.14;
  ln(L(side*0.07,0.3,-0.05),L(side*0.11,b,c),0.032,'#3a3a3a');
  const s=proj(L(x,b,c)).s;
  poly([L(x-0.05,b,c-0.05),L(x+0.05,b,c-0.05),L(x+0.05,b,c+0.05),L(x-0.05,b,c+0.05)],'#1d1d1d','#1d1d1d',0.022*s);
}
function ik(h,ft,bend,l1,l2){
  const d=[ft[0]-h[0],ft[1]-h[1],ft[2]-h[2]];let D=Math.hypot(d[0],d[1],d[2]);
  const dir=Sc(d,1/D);D=Math.min(D,l1+l2-0.002);
  const ca=(l1*l1+D*D-l2*l2)/(2*l1*D),sa=Math.sqrt(Math.max(0,1-ca*ca));
  const dp=dot(bend,dir);let p=[bend[0]-dir[0]*dp,bend[1]-dir[1]*dp,bend[2]-dir[2]*dp];
  const pl=Math.hypot(p[0],p[1],p[2])||1;p=Sc(p,1/pl);
  return A(h,A(Sc(dir,l1*ca),Sc(p,l1*sa)));
}
function leg(side){
  const a=crankA(side);
  const hip=PL(side*0.11,0.98,-0.24);
  const b=0.3+0.17*Math.sin(a)+0.04,c=-0.05+0.17*Math.cos(a),x=side*0.14;
  const foot=L(x,b,c);
  const knee=ik(hip,foot,A(B.f,Sc(B.lx,side*0.3)),0.46,0.47);
  ln(hip,knee,0.125,'#c9c1b2');ln(hip,knee,0.105,'#f3eee5');
  ln(knee,foot,0.056,'#b2601e');ln(knee,foot,0.043,'#ee8e3f');
  circ3(knee,0.03,'#ee8e3f');
  const s=proj(foot).s;
  poly([L(x,b+0.03,c-0.045),L(x-0.055,b-0.01,c+0.1),L(x,b-0.015,c+0.135),L(x+0.055,b-0.01,c+0.1)],'#e8802f','#a9561a',Math.max(1.5,0.018*s));
}

// ---------- pelican ----------
function wing(side,col){
  const g=Sg(side*0.25,1.03,-0.11);
  const s=proj(PL(0,1.2,0)).s;
  poly([PL(side*0.2,1.1,-0.4),PL(side*0.23,1.34,-0.06),PL(side*0.26,1.24,0.2),g,PL(side*0.25,1.05,0.1),PL(side*0.22,1.0,-0.15)],col,'#a7a197',Math.max(1,0.008*s));
  ln(PL(side*0.22,1.22,-0.3),PL(side*0.25,1.2,0.12),0.008,'rgba(120,112,100,0.6)');
  ln(PL(side*0.22,1.14,-0.32),PL(side*0.25,1.1,0.06),0.008,'rgba(120,112,100,0.6)');
  poly([PL(side*0.26,1.19,0.24),g,A(g,Sc(B.u,-0.04)),PL(side*0.25,1.06,0.15)],'#262626');
}
function tail(){poly([PL(0,1.14,-0.36),PL(0,1.07,-0.68),PL(0,0.98,-0.63),PL(0,1.0,-0.36)],'#bab3a6');}
function bodySide(){
  const bc=proj(PL(0,1.15,-0.12)),tl=proj(PL(0,1.02,-0.5)),sh=proj(PL(0,1.3,0.14));
  const s=bc.s,ang=Math.atan2(sh.y-tl.y,sh.x-tl.x);
  ctx.save();ctx.translate(bc.x,bc.y);ctx.rotate(ang);
  const g=ctx.createLinearGradient(0,-0.21*s,0,0.21*s);
  g.addColorStop(0,'#ffffff');g.addColorStop(0.6,'#eee8de');g.addColorStop(1,'#cfc6b6');
  ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,0,0.34*s,0.21*s,0,0,Math.PI*2);ctx.fill();
  ctx.restore();
}
function bodyFront(){
  const c=PL(0,1.15,-0.12),C=proj(c),T=proj(PL(0,1.45,-0.12));
  const ang=Math.atan2(T.x-C.x,C.y-T.y),s=C.s;
  ctx.save();ctx.translate(C.x,C.y);ctx.rotate(ang);
  const g=ctx.createRadialGradient(-0.07*s,-0.1*s,0.02*s,0,0,0.32*s);
  g.addColorStop(0,'#ffffff');g.addColorStop(0.7,'#ece6da');g.addColorStop(1,'#c8bfae');
  ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,0,0.27*s,0.3*s,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='rgba(170,160,145,0.5)';ctx.lineWidth=Math.max(1,0.006*s);
  for(let i=-1;i<=1;i++){ctx.beginPath();ctx.arc(i*0.08*s,0.05*s,0.06*s,0.2,Math.PI-0.2);ctx.stroke();}
  ctx.restore();
}
function neck(p0,c,p1){
  const s=proj(c).s;
  quadPath(p0,c,p1);ctx.strokeStyle='#d3ccbf';ctx.lineWidth=0.13*s;ctx.stroke();
  quadPath(p0,c,p1);ctx.strokeStyle='#f7f3ec';ctx.lineWidth=0.105*s;ctx.stroke();
}
function headSide(){
  neck(PL(0,1.25,0.1),PL(0,1.56,-0.07),PL(0,1.67,0.08));
  ln(PL(0,1.74,0.04),PL(0,1.73,-0.09),0.025,'#e6d59c');
  circ3(PL(0,1.69,0.08),0.088,'#f8f4e7');
  circ3(PL(0,1.755,0.05),0.045,'#f2d675');
  poly([PL(0,1.655,0.12),PL(0,1.58,0.3),PL(0,1.53,0.5),PL(0,1.5,0.6),PL(0,1.42,0.43),PL(0,1.41,0.26),PL(0,1.55,0.1)],'#e5875a','#b9603a',1.2);
  poly([PL(0,1.705,0.11),PL(0,1.56,0.5),PL(0,1.505,0.635),PL(0,1.49,0.6),PL(0,1.625,0.13)],'#f2bd4d','#c58c2a',1.2);
  circ3(PL(0,1.497,0.627),0.016,'#d9472b');
  circ3(PL(-0.05,1.705,0.11),0.022,'#f4e1a6');circ3(PL(-0.05,1.705,0.115),0.012,'#161616');
  circ3(PL(-0.06,1.71,0.118),0.004,'#fff');
}
function headFront(){
  neck(PL(0,1.3,0.0),PL(0,1.52,-0.04),PL(0,1.66,0.06));
  circ3(PL(0,1.69,0.06),0.088,'#f8f4e7');
  circ3(PL(0,1.765,0.03),0.05,'#f2d675');
  for(const sd of [-1,1]){circ3(PL(sd*0.058,1.71,0.1),0.022,'#f4e1a6');circ3(PL(sd*0.06,1.71,0.105),0.012,'#161616');}
  poly([PL(-0.04,1.62,0.13),PL(-0.058,1.45,0.33),PL(-0.02,1.44,0.52),PL(0,1.46,0.56),PL(0.02,1.44,0.52),PL(0.058,1.45,0.33),PL(0.04,1.62,0.13)],'#e5875a','#b9603a',1.2);
  poly([PL(-0.036,1.665,0.12),PL(-0.022,1.56,0.4),PL(0,1.47,0.585),PL(0.022,1.56,0.4),PL(0.036,1.665,0.12)],'#f2bd4d','#c58c2a',1.2);
  ln(PL(0,1.665,0.13),PL(0,1.48,0.57),0.006,'#c58c2a');
  circ3(PL(0,1.47,0.585),0.016,'#d9472b');
}

// ---------- scenery ----------
function sky(yh){
  const g=ctx.createLinearGradient(0,0,0,yh);g.addColorStop(0,'#5fa9e6');g.addColorStop(1,'#d8eefa');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,yh+2);
  const sg=ctx.createRadialGradient(1060,90,10,1060,90,160);
  sg.addColorStop(0,'rgba(255,250,220,1)');sg.addColorStop(0.2,'rgba(255,245,200,0.8)');sg.addColorStop(1,'rgba(255,245,200,0)');
  ctx.fillStyle=sg;ctx.fillRect(860,0,400,300);
}
function cloud(x,y,k){ctx.fillStyle='rgba(255,255,255,0.88)';
  [[0,0,40],[45,-15,34],[85,0,38],[40,12,36],[-35,8,26],[120,10,24]].forEach(c=>{ctx.beginPath();ctx.arc(x+c[0]*k,y+c[1]*k,c[2]*k,0,7);ctx.fill();});}
function clouds(t,par){for(let i=0;i<6;i++){const x=md(i*330-cam.x*par-t*10,W+500)-250;cloud(x,50+hs(i)*90,0.6+hs(i+4)*0.6);}}
function ridge(yb,amp,fr,off,col,seed){ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(-10,H);
  for(let x=-10;x<=W+10;x+=8){const u=(x+off)*fr;
    ctx.lineTo(x,yb-amp*(0.55+0.25*Math.sin(u+seed)+0.15*Math.sin(u*2.3+seed*2)+0.08*Math.sin(u*5.1+seed*3)));}
  ctx.lineTo(W+10,H);ctx.closePath();ctx.fill();}
function tree(x,y,s,i){
  ctx.fillStyle='#6b4a2e';ctx.fillRect(x-0.13*s,y-1.6*s,0.26*s,1.6*s);
  const greens=['#3f7f35','#4b8c3a','#357030','#5a9a40'];
  const g=greens[i&3];
  const h=1+hs(i+21)*0.4;
  ctx.fillStyle='rgba(0,0,0,0.15)';ctx.beginPath();ctx.ellipse(x+0.3*s,y,1.1*s,0.18*s,0,0,7);ctx.fill();
  ctx.fillStyle=g;
  [[0,-2.6,1.15],[-0.7,-2.0,0.85],[0.7,-2.1,0.9],[0,-3.4,0.8]].forEach(c=>{ctx.beginPath();ctx.arc(x+c[0]*s,y+c[1]*s*h,c[2]*s,0,7);ctx.fill();});
  ctx.fillStyle='rgba(255,255,200,0.14)';ctx.beginPath();ctx.arc(x-0.35*s,y-2.9*s*h,0.55*s,0,7);ctx.fill();
}
function bush(x,y,s){ctx.fillStyle='#2f5f27';
  [[0,-0.35,0.45],[-0.45,-0.25,0.35],[0.45,-0.25,0.38],[0.15,-0.6,0.3]].forEach(c=>{ctx.beginPath();ctx.arc(x+c[0]*s,y+c[1]*s,c[2]*s,0,7);ctx.fill();});
  ctx.fillStyle='rgba(140,200,90,0.25)';ctx.beginPath();ctx.arc(x-0.1*s,y-0.6*s,0.2*s,0,7);ctx.fill();}

function bg1(t){
  const yh=H/2-F*Math.tan(cam.p);
  sky(yh);clouds(t,6);
  ridge(yh+5,150,0.004,cam.x*3,'#9db8cf',1.3);
  ridge(yh+8,80,0.007,cam.x*9,'#7fae68',4.1);
  const gg=ctx.createLinearGradient(0,yh,0,H);gg.addColorStop(0,'#7cb35a');gg.addColorStop(1,'#4f8a37');
  ctx.fillStyle=gg;ctx.fillRect(0,yh,W,H-yh);
  const list=[];const i0=Math.floor((cam.x-45)/5),i1=Math.floor((cam.x+45)/5);
  for(let i=i0;i<=i1;i++)list.push([i*5+hs(i)*3,8+hs(i+50)*16,i]);
  list.sort((a,b)=>b[1]-a[1]);
  for(const [x,z,i] of list){const P=proj([x,0,z]);if(P.x<-250||P.x>W+250)continue;tree(P.x,P.y,P.s,i);}
  // fence
  const fy1=proj([cam.x,0.45,2.6]).y,fy2=proj([cam.x,0.82,2.6]).y,fs=proj([cam.x,0,2.6]).s;
  ctx.fillStyle='#a07a52';ctx.fillRect(0,fy1-0.03*fs,W,0.06*fs);ctx.fillRect(0,fy2-0.03*fs,W,0.06*fs);
  for(let i=Math.floor((cam.x-6)/2);i<=Math.floor((cam.x+6)/2);i++)ln([i*2,0,2.6],[i*2,0.95,2.6],0.09,'#8a6440');
  // road
  const yA=proj([cam.x,0,1.4]).y,yB=proj([cam.x,0,-1.2]).y;
  const rg=ctx.createLinearGradient(0,yA,0,yB);rg.addColorStop(0,'#6d7178');rg.addColorStop(1,'#565a61');
  ctx.fillStyle=rg;ctx.fillRect(0,yA,W,yB-yA);
  ctx.fillStyle='#e9e6dc';
  let a=proj([cam.x,0,1.32]).y,b=proj([cam.x,0,1.26]).y;ctx.fillRect(0,a,W,b-a);
  a=proj([cam.x,0,-1.06]).y;b=proj([cam.x,0,-1.13]).y;ctx.fillRect(0,a,W,b-a);
  for(let i=Math.floor((cam.x-8)/3);i<=Math.floor((cam.x+8)/3);i++)
    poly([[i*3,0,0.56],[i*3+1.5,0,0.56],[i*3+1.5,0,0.46],[i*3,0,0.46]],'#f1d64a');
}
function fg1(){
  for(let i=Math.floor((cam.x-4)/1.3);i<=Math.floor((cam.x+4)/1.3);i++){
    const x=i*1.3+hs(i+7)*0.8,P=proj([x,0,-1.7]);ctx.fillStyle='#3e7a2c';
    ctx.beginPath();ctx.moveTo(P.x-0.06*P.s,P.y);ctx.lineTo(P.x-0.02*P.s,P.y-0.18*P.s);ctx.lineTo(P.x+0.01*P.s,P.y);
    ctx.lineTo(P.x+0.05*P.s,P.y-0.14*P.s);ctx.lineTo(P.x+0.07*P.s,P.y);ctx.fill();}
  for(let i=Math.floor((cam.x-5)/9);i<=Math.floor((cam.x+5)/9);i++){
    if(hs(i+11)<0.45)continue;const P=proj([i*9+hs(i+3)*4,0,-2.5]);bush(P.x,P.y,P.s);}
}
function bg2(t){
  const yh=H/2-F*Math.tan(cam.p);
  sky(yh);clouds(t,40);
  ridge(yh+3,90,0.004,cam.x*20,'#9db8cf',2.2);
  ridge(yh+4,40,0.009,cam.x*40,'#6f9e5c',5.0);
  const gg=ctx.createLinearGradient(0,yh,0,H);gg.addColorStop(0,'#86b862');gg.addColorStop(1,'#4c8434');
  ctx.fillStyle=gg;ctx.fillRect(0,yh,W,H-yh);
  const z0=cam.z+1.0,z1=cam.z+400;
  poly([[-3,0,z0],[3,0,z0],[3,0,z1],[-3,0,z1]],'#b6a27a');
  poly([[-2.3,0,z0],[2.3,0,z0],[2.3,0,z1],[-2.3,0,z1]],'#62666d');
  poly([[-2.2,0,z0],[-2.08,0,z0],[-2.08,0,z1],[-2.2,0,z1]],'#ece9df');
  poly([[2.08,0,z0],[2.2,0,z0],[2.2,0,z1],[2.08,0,z1]],'#ece9df');
  for(let k=Math.floor(z0/4);k<Math.floor(z0/4)+70;k++){
    const za=Math.max(k*4,z0),zb=k*4+2;if(zb<=za)continue;
    poly([[-0.07,0,za],[0.07,0,za],[0.07,0,zb],[-0.07,0,zb]],'#f1d64a');}
  const list=[];const k0=Math.floor(cam.z/5);
  for(let k=k0;k<k0+32;k++)for(const sd of [-1,1]){
    const Z=k*5+hs(k*3+sd)*2,X=sd*(4.3+hs(k*2+(sd>0?1:0))*3.5);
    if(Z>cam.z+1.5)list.push({p:[X,0,Z],type:0,i:k*2+(sd>0?1:0)});
    const Zp=k*5+2.5;if(Zp>cam.z+1.2)list.push({p:[sd*2.7,0,Zp],type:1,i:k});}
  list.forEach(o=>o.P=proj(o.p));list.sort((a,b)=>b.P.z-a.P.z);
  for(const o of list){const P=o.P;if(P.x<-400||P.x>W+400)continue;
    if(o.type===0)tree(P.x,P.y,P.s,o.i);
    else{ctx.fillStyle='#f4f4f0';ctx.fillRect(P.x-0.05*P.s,P.y-0.8*P.s,0.1*P.s,0.8*P.s);
      ctx.fillStyle='#e8442e';ctx.fillRect(P.x-0.05*P.s,P.y-0.72*P.s,0.1*P.s,0.1*P.s);}}
}

// ---------- scenes ----------
function scene1(t){
  const bx=V*t;
  cam={x:bx+0.15+0.12*Math.sin(t*0.9),y:1.05,z:-4.4+0.15*Math.sin(t*0.6),p:0.04};
  setBike([bx,0,0],Math.PI/2,0.015*Math.sin(t*1.7),0.03*Math.sin(t*1.3),V*t);
  bg1(t);
  shadow();
  crank(1);leg(1);
  wheel(L(0,R,-WB/2),B.f,B.u);
  wheel(Sg(0,R,0),B.fs,B.u);
  drive();frame();fork();bars();
  wing(1,'#c9c3b9');
  tail();bodySide();
  crank(-1);leg(-1);
  wing(-1,'#e6e2da');
  headSide();
  fg1();
}
function scene2(t){
  const tau=t-5,Am=0.75,w=2*Math.PI/2.6;
  const X=tt=>Am*Math.sin(w*tt);
  const psi=tt=>Math.atan(Am*w*Math.cos(w*tt)/V);
  const dpsi=(psi(tau+0.01)-psi(tau-0.01))/0.02;
  const delta=Math.atan(WB*dpsi/V)*1.15;
  const phi=0.4*Math.atan(V*dpsi/9.8);
  const Zb=-V*tau,x=X(tau);
  cam={x:x*0.3+0.05*Math.sin(t*1.1),y:1.9,z:Zb-4.6+0.2*Math.sin(tau*0.8),p:0.2};
  setBike([x,0,Zb],psi(tau),phi,delta,V*t);
  bg2(t);
  shadow();
  wheel(L(0,R,-WB/2),B.f,B.u);
  frame();drive();
  bodyFront();
  crank(1);leg(1);crank(-1);leg(-1);
  wheel(Sg(0,R,0),B.fs,B.u);
  fork();bars();
  wing(1,'#e2ded6');wing(-1,'#e2ded6');
  headFront();
}
function render(t){
  ctx.lineCap='round';ctx.lineJoin='round';
  ctx.clearRect(0,0,W,H);
  if(t<5)scene1(t);else scene2(t);
  const vg=ctx.createRadialGradient(W/2,H/2,H*0.45,W/2,H/2,H*0.95);
  vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,0.28)');
  ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
  if(t>=5&&t<5.3){ctx.fillStyle='rgba(255,255,255,'+(0.5*(1-(t-5)/0.3))+')';ctx.fillRect(0,0,W,H);}
}
const t0=performance.now();
function loop(){
  let t=(performance.now()-t0)/1000;
  if(t>=10){render(10);return;}
  render(t);
  requestAnimationFrame(loop);
}
render(0);
requestAnimationFrame(loop);
</script>
</body>
</html>
```