```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>鹈鹕骑车</title>
<style>
html,body{margin:0;padding:0;background:#000;overflow:hidden}
canvas{display:block}
</style>
</head>
<body>
<canvas id="cv" width="1280" height="720"></canvas>
<script>
"use strict";
const cv=document.getElementById('cv');
const ctx=cv.getContext('2d');
const W=1280,H=720,DUR=10,TAU=Math.PI*2;
let t0=null;

/* ---------- helpers ---------- */
function circle(x,y,r){ctx.beginPath();ctx.arc(x,y,r,0,TAU);}
function ellipse(x,y,rx,ry){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);}
function line(x1,y1,x2,y2){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+r,y,r);ctx.closePath();}

function cloud(x,y,s){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  ctx.fillStyle='rgba(255,255,255,0.93)';
  ellipse(0,0,54,20);ctx.fill();
  ellipse(-36,7,30,14);ctx.fill();
  ellipse(36,7,32,15);ctx.fill();
  ellipse(8,-14,32,17);ctx.fill();
  ctx.restore();
}
function treeSide(x,by,s){
  ctx.save();ctx.translate(x,by);ctx.scale(s,s);
  ctx.fillStyle='#8a5a32';ctx.fillRect(-6,-70,12,70);
  ctx.fillStyle='#3f9e4d';
  circle(-24,-78,26);ctx.fill();circle(24,-80,28);ctx.fill();circle(0,-108,32);ctx.fill();
  ctx.fillStyle='#54b765';circle(-8,-100,20);ctx.fill();
  ctx.restore();
}
function treeFront(x,y,s){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  ctx.fillStyle='#8a5a32';ctx.fillRect(-7,-80,14,80);
  ctx.fillStyle='#3f9e4d';
  circle(0,-122,42);ctx.fill();circle(-31,-92,29);ctx.fill();circle(31,-92,29);ctx.fill();
  ctx.fillStyle='#54b765';circle(-10,-130,25);ctx.fill();
  ctx.restore();
}
/* two-bone IK, returns knee */
function ik(x0,y0,x1,y1,l1,l2,bend){
  let dx=x1-x0,dy=y1-y0,d=Math.hypot(dx,dy);
  const md=l1+l2-0.01;
  if(d>md){dx*=md/d;dy*=md/d;d=md;}
  if(d<1)d=1;
  const a=(l1*l1-l2*l2+d*d)/(2*d);
  const h=Math.sqrt(Math.max(0,l1*l1-a*a));
  const ux=dx/d,uy=dy/d;
  return [x0+ux*a-uy*h*bend, y0+uy*a+ux*h*bend];
}

/* ---------- side view ---------- */
function wheelSide(x,y,r,a){
  ctx.lineWidth=11;ctx.strokeStyle='#2b2f36';circle(x,y,r);ctx.stroke();
  ctx.lineWidth=4;ctx.strokeStyle='#cdd2da';circle(x,y,r-9);ctx.stroke();
  ctx.strokeStyle='#9aa2ad';ctx.lineWidth=2;
  for(let k=0;k<8;k++){const an=a+k*Math.PI/4;line(x,y,x+Math.cos(an)*(r-11),y+Math.sin(an)*(r-11));}
  ctx.fillStyle='#69707c';circle(x,y,7);ctx.fill();
}
function legSide(hx,hy,fx,fy,col,near){
  const k=ik(hx,hy,fx,fy,95,105,-1);
  ctx.strokeStyle=col;ctx.lineCap='round';
  ctx.lineWidth=near?13:11;
  ctx.beginPath();ctx.moveTo(hx,hy);ctx.lineTo(k[0],k[1]);ctx.stroke();
  ctx.lineWidth=near?10:8.5;
  ctx.beginPath();ctx.moveTo(k[0],k[1]);ctx.lineTo(fx,fy);ctx.stroke();
  ctx.fillStyle=near?'#f0915c':'#cf7346';
  ctx.beginPath();
  ctx.moveTo(fx-8,fy-4);ctx.lineTo(fx+20,fy-2);ctx.lineTo(fx+23,fy+5);ctx.lineTo(fx-6,fy+5);
  ctx.closePath();ctx.fill();
}
function pelicanSide(cx,gy,bob,cA,gx,gy2){
  const by=bob, tilt=Math.sin(cA*2)*0.03;
  const bcx=cx-42, bcy=gy-262+by;
  ctx.fillStyle='#d9d9d9';
  ctx.beginPath();
  ctx.moveTo(bcx-4,bcy-38);
  ctx.quadraticCurveTo(bcx+70,bcy-46,gx-6,gy2-10);
  ctx.quadraticCurveTo(bcx+58,bcy-2,bcx-10,bcy+2);
  ctx.closePath();ctx.fill();
  ctx.fillStyle='#efefef';
  ctx.beginPath();
  ctx.moveTo(bcx-70,bcy-26);
  ctx.lineTo(bcx-140,bcy-34);ctx.lineTo(bcx-128,bcy-6);ctx.lineTo(bcx-142,bcy+12);ctx.lineTo(bcx-66,bcy+16);
  ctx.closePath();ctx.fill();
  ctx.strokeStyle='#d5d5d5';ctx.lineWidth=2;ctx.stroke();
  ctx.save();ctx.translate(bcx,bcy);ctx.rotate(-0.10+tilt);
  ctx.fillStyle='#ffffff';ellipse(0,0,90,62);ctx.fill();
  ctx.strokeStyle='#e0e0e0';ctx.lineWidth=2.5;ctx.stroke();
  ctx.fillStyle='#f2f2f2';ellipse(-6,22,72,34);ctx.fill();
  ctx.restore();
  const hxx=cx+72, hyy=gy-408+by*1.3;
  ctx.lineCap='round';
  ctx.strokeStyle='#e2e2e2';ctx.lineWidth=31;
  ctx.beginPath();ctx.moveTo(bcx+52,bcy-30);
  ctx.quadraticCurveTo(cx+84,gy-330+by,hxx-4,hyy+18);ctx.stroke();
  ctx.strokeStyle='#ffffff';ctx.lineWidth=25;
  ctx.beginPath();ctx.moveTo(bcx+52,bcy-30);
  ctx.quadraticCurveTo(cx+84,gy-330+by,hxx-4,hyy+18);ctx.stroke();
  ctx.fillStyle='#ffffff';circle(hxx,hyy,24);ctx.fill();
  ctx.strokeStyle='#e0e0e0';ctx.lineWidth=2;ctx.stroke();
  ctx.strokeStyle='#f2d13c';ctx.lineWidth=3;
  line(hxx-14,hyy-20,hxx-26,hyy-30);
  line(hxx-8,hyy-23,hxx-18,hyy-35);
  ctx.save();ctx.translate(hxx,hyy);
  ctx.fillStyle='#f79e6d';
  ctx.beginPath();
  ctx.moveTo(12,2);
  ctx.quadraticCurveTo(90,8,150,20);
  ctx.quadraticCurveTo(126,54,62,42);
  ctx.quadraticCurveTo(20,32,10,12);
  ctx.closePath();ctx.fill();
  ctx.strokeStyle='#e88a58';ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle='#f6b73c';
  ctx.beginPath();
  ctx.moveTo(14,-10);
  ctx.quadraticCurveTo(92,-8,154,16);
  ctx.lineTo(152,23);
  ctx.quadraticCurveTo(90,6,12,4);
  ctx.closePath();ctx.fill();
  ctx.fillStyle='#e09a2e';
  ctx.beginPath();ctx.moveTo(146,14);ctx.lineTo(158,18);ctx.lineTo(148,24);ctx.closePath();ctx.fill();
  ctx.restore();
  ctx.fillStyle='#26282e';circle(hxx+9,hyy-6,4);ctx.fill();
  ctx.fillStyle='#fff';circle(hxx+10,hyy-7.5,1.4);ctx.fill();
  ctx.fillStyle='#f6f6f6';
  ctx.beginPath();
  ctx.moveTo(bcx+8,bcy-34);
  ctx.quadraticCurveTo(bcx+80,bcy-40,gx+2,gy2-2);
  ctx.quadraticCurveTo(gx-4,gy2+10,bcx+60,bcy+6);
  ctx.quadraticCurveTo(bcx+22,bcy+10,bcx-2,bcy+4);
  ctx.closePath();ctx.fill();
  ctx.strokeStyle='#dcdcdc';ctx.lineWidth=2.5;ctx.stroke();
  ctx.strokeStyle='#d8d8d8';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(bcx+40,bcy-18);ctx.quadraticCurveTo(bcx+90,bcy-20,gx-8,gy2+2);ctx.stroke();
  ctx.beginPath();ctx.moveTo(bcx+34,bcy-6);ctx.quadraticCurveTo(bcx+84,bcy-6,gx-14,gy2+6);ctx.stroke();
}
function bikeSide(t,cx,gy){
  const wr=78, wA=t*6.9;
  const cA=t*TAU*1.15;
  const bob=Math.sin(cA*2)*3;
  const rearX=cx-150, frontX=cx+150, hubY=gy-wr;
  const BBx=cx+4, BBy=gy-54, cl=44;
  const p1x=BBx+Math.cos(cA)*cl, p1y=BBy+Math.sin(cA)*cl;
  const p2x=BBx-Math.cos(cA)*cl, p2y=BBy-Math.sin(cA)*cl;
  const seatX=cx-64, seatY=gy-208;
  const htX=cx+112, htY=gy-216;
  const hbX=cx+128, hbY=gy-158;
  const gripX=cx+98, gripY=gy-232;
  ctx.strokeStyle='#3c4048';ctx.lineWidth=6;ctx.lineCap='round';
  line(BBx,BBy,p2x,p2y);
  ctx.fillStyle='#2b2f36';rr(p2x-14,p2y-4,28,8,4);ctx.fill();
  legSide(cx-42,gy-192+bob,p2x,p2y-6,'#b9784f',false);
  wheelSide(rearX,hubY,wr,wA);
  wheelSide(frontX,hubY,wr,wA);
  ctx.strokeStyle='#e0455a';ctx.lineWidth=7;
  line(rearX,hubY,BBx,BBy);
  line(BBx,BBy,seatX,seatY);
  line(seatX,seatY,htX,htY);
  line(BBx,BBy,hbX,hbY);
  line(hbX,hbY,htX,htY);
  line(hbX,hbY,frontX,hubY);
  line(rearX,hubY,seatX,seatY);
  ctx.strokeStyle='#545a64';ctx.lineWidth=3;
  line(rearX,hubY-4,BBx,BBy-8);
  line(rearX,hubY+4,BBx,BBy+8);
  ctx.fillStyle='#2b2f36';rr(seatX-24,seatY-12,48,14,7);ctx.fill();
  ctx.strokeStyle='#37414f';ctx.lineWidth=6;
  line(htX,htY,gripX+8,gripY-6);
  ctx.lineWidth=7;
  line(gripX-2,gripY-16,gripX+14,gripY+2);
  ctx.strokeStyle='#4a4f58';ctx.lineWidth=6;
  line(BBx,BBy,p1x,p1y);
  ctx.fillStyle='#2b2f36';rr(p1x-14,p1y-4,28,8,4);ctx.fill();
  ctx.fillStyle='#37414f';circle(BBx,BBy,8);ctx.fill();
  legSide(cx-30,gy-190+bob,p1x,p1y-6,'#e8987c',true);
  pelicanSide(cx,gy,bob,cA,gripX,gripY);
}
function drawSide(t){
  const g=ctx.createLinearGradient(0,0,0,600);
  g.addColorStop(0,'#63b8f2');g.addColorStop(0.7,'#a5dcf7');g.addColorStop(1,'#e3f5ff');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  ctx.fillStyle='rgba(255,226,110,0.35)';circle(1090,105,78);ctx.fill();
  ctx.fillStyle='#ffe27a';circle(1090,105,52);ctx.fill();
  for(let i=0;i<5;i++){
    const x=((i*330-t*36)%1700+1700)%1700-210;
    cloud(x,60+(i%3)*58,0.8+(i%3)*0.35);
  }
  ctx.fillStyle='#a9d6b2';
  for(let i=0;i<4;i++){
    const x=((i*520-t*70)%2100+2100)%2100-320;
    ellipse(x,600,340,130);ctx.fill();
  }
  ctx.fillStyle='#8ecf6d';ctx.fillRect(0,520,W,200);
  for(let i=0;i<7;i++){
    const x=((i*300-t*240)%2100+2100)%2100-300;
    treeSide(x,560,0.8+((i*37)%40)/60);
  }
  ctx.fillStyle='#5b606b';ctx.fillRect(0,560,W,160);
  ctx.fillStyle='#767c88';ctx.fillRect(0,560,W,8);
  ctx.fillStyle='#f7f7f7';ctx.fillRect(0,700,W,6);
  ctx.fillStyle='#ffd94d';
  for(let i=0;i<10;i++){
    const x=((i*170-t*540)%(W+340)+(W+340))%(W+340)-170;
    rr(x,626,80,12,6);ctx.fill();
  }
  ctx.fillStyle='rgba(0,0,0,0.16)';ellipse(620,606,230,20);ctx.fill();
  bikeSide(t,620,600);
}

/* ---------- front view ---------- */
function wheelFront(x,y,r,asx,a,dim){
  const rx=r*asx*0.95+14, ry=r;
  ctx.save();ctx.globalAlpha=dim;
  ctx.lineWidth=12;ctx.strokeStyle='#2b2f36';ellipse(x,y,rx,ry);ctx.stroke();
  ctx.lineWidth=5;ctx.strokeStyle='#cdd2da';ellipse(x,y,Math.max(2,rx-10),ry-10);ctx.stroke();
  ctx.strokeStyle='#9aa2ad';ctx.lineWidth=2.5;
  for(let k=0;k<8;k++){
    const an=a+k*Math.PI/4;
    line(x,y,x+Math.cos(an)*Math.max(2,rx-12),y+Math.sin(an)*(ry-12));
  }
  ctx.fillStyle='#69707c';circle(x,y,8);ctx.fill();
  ctx.restore();
}
function legFront(hx,hy,fx,fy,right){
  const k=ik(hx,hy,fx,fy,85,95,right?-1:1);
  ctx.strokeStyle=right?'#e8987c':'#b9784f';ctx.lineCap='round';
  ctx.lineWidth=14;ctx.beginPath();ctx.moveTo(hx,hy);ctx.lineTo(k[0],k[1]);ctx.stroke();
  ctx.lineWidth=11;ctx.beginPath();ctx.moveTo(k[0],k[1]);ctx.lineTo(fx,fy);ctx.stroke();
  ctx.fillStyle=right?'#f0915c':'#cf7346';
  ellipse(fx,fy+2,20,10);ctx.fill();
  ctx.strokeStyle=right?'#f0915c':'#cf7346';ctx.lineWidth=3;
  line(fx-8,fy+4,fx-16,fy+12);line(fx,fy+6,fx,fy+14);line(fx+8,fy+4,fx+16,fy+12);
}
function pelicanFront(bob,cA){
  const by=bob;
  ctx.save();ctx.translate(0,-346+by);ctx.rotate(Math.sin(cA*2)*0.02);
  ctx.fillStyle='#ffffff';ellipse(0,0,102,108);ctx.fill();
  ctx.strokeStyle='#e0e0e0';ctx.lineWidth=3;ctx.stroke();
  ctx.fillStyle='#f2f2f2';ellipse(0,40,78,58);ctx.fill();
  ctx.strokeStyle='#e6e6e6';ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(-30,10,26,0.3,2.2);ctx.stroke();
  ctx.beginPath();ctx.arc(30,10,26,0.9,2.8);ctx.stroke();
  ctx.restore();
  ctx.fillStyle='#ffffff';
  rr(-27,-472+by,54,80,24);ctx.fill();
  ctx.strokeStyle='#e2e2e2';ctx.lineWidth=2.5;rr(-27,-472+by,54,80,24);ctx.stroke();
}
function headFront(bob){
  const hy=-492+bob*1.2;
  ctx.fillStyle='#f8a174';
  ctx.beginPath();
  ctx.moveTo(-34,hy+16);
  ctx.quadraticCurveTo(-38,hy+72,0,hy+94);
  ctx.quadraticCurveTo(38,hy+72,34,hy+16);
  ctx.quadraticCurveTo(0,hy+34,-34,hy+16);
  ctx.closePath();ctx.fill();
  ctx.strokeStyle='#e88a58';ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle='#ffffff';circle(0,hy,46);ctx.fill();
  ctx.strokeStyle='#e0e0e0';ctx.lineWidth=2.5;ctx.stroke();
  ctx.fillStyle='#f6b73c';
  ctx.beginPath();
  ctx.moveTo(0,hy-40);
  ctx.quadraticCurveTo(13,hy-6,8,hy+66);
  ctx.quadraticCurveTo(0,hy+76,-8,hy+66);
  ctx.quadraticCurveTo(-13,hy-6,0,hy-40);
  ctx.closePath();ctx.fill();
  ctx.strokeStyle='#e09a2e';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(0,hy-34);ctx.quadraticCurveTo(3,hy+10,0,hy+62);ctx.stroke();
  ctx.fillStyle='#e09a2e';circle(0,hy+70,4);ctx.fill();
  ctx.fillStyle='#26282e';circle(-21,hy-10,5);ctx.fill();circle(21,hy-10,5);ctx.fill();
  ctx.fillStyle='#fff';circle(-19.5,hy-12,1.6);ctx.fill();circle(22.5,hy-12,1.6);ctx.fill();
  ctx.strokeStyle='#f2d13c';ctx.lineWidth=3.5;ctx.lineCap='round';
  line(-10,hy-40,-16,hy-56);line(0,hy-44,0,hy-60);line(10,hy-40,16,hy-56);
}
function wingsFront(rot,sx,bob){
  const gR=[sx*14+92*Math.cos(rot),-316+92*Math.sin(rot)];
  const gL=[sx*14-92*Math.cos(rot),-316-92*Math.sin(rot)];
  ctx.fillStyle='#f6f6f6';
  ctx.beginPath();
  ctx.moveTo(58,-420+bob);
  ctx.quadraticCurveTo(140,-398,gR[0],gR[1]+2);
  ctx.quadraticCurveTo(120,-352,40,-360+bob);
  ctx.quadraticCurveTo(30,-392,58,-420+bob);
  ctx.closePath();ctx.fill();
  ctx.strokeStyle='#dcdcdc';ctx.lineWidth=2.5;ctx.stroke();
  ctx.strokeStyle='#d8d8d8';ctx.lineWidth=2;
  line(96,-386,gR[0]-6,gR[1]-2);
  line(90,-372,gR[0]-10,gR[1]+3);
  ctx.fillStyle='#efefef';
  ctx.beginPath();
  ctx.moveTo(-58,-420+bob);
  ctx.quadraticCurveTo(-140,-398,gL[0],gL[1]+2);
  ctx.quadraticCurveTo(-120,-352,-40,-360+bob);
  ctx.quadraticCurveTo(-30,-392,-58,-420+bob);
  ctx.closePath();ctx.fill();
  ctx.strokeStyle='#d5d5d5';ctx.lineWidth=2.5;ctx.stroke();
  ctx.strokeStyle='#d2d2d2';ctx.lineWidth=2;
  line(-96,-386,gL[0]+6,gL[1]-2);
  line(-90,-372,gL[0]+10,gL[1]+3);
}
function bikeFront(t,steer){
  const cA=t*TAU*1.15;
  const wA=t*6.9;
  const bob=Math.sin(cA*2)*3;
  const sx=Math.sin(steer), asx=Math.abs(sx);
  wheelFront(-sx*66,-88,86,asx,wA+0.6,0.9);
  wheelFront(0,-96,95,asx,wA,1);
  ctx.strokeStyle='#e0455a';ctx.lineWidth=8;ctx.lineCap='round';
  line(-12,-90,-8,-288);
  line(12,-90,8,-288);
  line(0,-150,0,-210);
  const p1x=-54, p2x=54;
  const p1y=-158+Math.sin(cA)*48, p2y=-158-Math.sin(cA)*48;
  ctx.strokeStyle='#3c4048';ctx.lineWidth=7;
  line(0,-158,p1x,p1y);
  line(0,-158,p2x,p2y);
  ctx.fillStyle='#2b2f36';
  rr(p1x-16,p1y-5,32,10,5);ctx.fill();
  rr(p2x-16,p2y-5,32,10,5);ctx.fill();
  ctx.fillStyle='#37414f';circle(0,-158,9);ctx.fill();
  legFront(-38,-268,p1x,p1y,false);
  legFront(38,-268,p2x,p2y,true);
  pelicanFront(bob,cA);
  const rot=steer*0.55;
  ctx.save();ctx.translate(sx*14,-316);ctx.rotate(rot);
  ctx.strokeStyle='#37414f';ctx.lineWidth=11;ctx.lineCap='round';
  line(-92,0,92,0);
  ctx.fillStyle='#20242b';
  circle(-92,0,10);ctx.fill();circle(92,0,10);ctx.fill();
  ctx.restore();
  wingsFront(rot,sx,bob);
  headFront(bob);
}
function drawFront(t){
  const g=ctx.createLinearGradient(0,0,0,340);
  g.addColorStop(0,'#63b8f2');g.addColorStop(1,'#e3f5ff');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  ctx.fillStyle='rgba(255,226,110,0.35)';circle(1110,95,72);ctx.fill();
  ctx.fillStyle='#ffe27a';circle(1110,95,46);ctx.fill();
  for(let i=0;i<5;i++){
    const x=((i*340-t*20)%1700+1700)%1700-210;
    cloud(x,50+(i%3)*52,0.7+(i%2)*0.4);
  }
  const hz=312;
  ctx.fillStyle='#6fae62';
  ctx.beginPath();ctx.moveTo(0,hz);
  for(let x=0;x<=W;x+=40){ctx.lineTo(x,hz-8-Math.sin(x*0.05)*6-((x*37)%13));}
  ctx.lineTo(W,hz);ctx.closePath();ctx.fill();
  ctx.fillStyle='#8ecf6d';ctx.fillRect(0,hz,W,H-hz);
  const th=TAU*0.55*(t-6);
  const lat=165*Math.sin(th);
  const steer=0.5*Math.sin(th+0.5);
  const cB=-lat*0.35;
  ctx.fillStyle='#5b606b';
  ctx.beginPath();
  ctx.moveTo(640-95,hz);ctx.lineTo(640+95,hz);
  ctx.lineTo(640+cB+540,H);ctx.lineTo(640+cB-540,H);
  ctx.closePath();ctx.fill();
  ctx.strokeStyle='#f2f2f2';ctx.lineWidth=5;
  line(640-95,hz,640+cB-540,H);
  line(640+95,hz,640+cB+540,H);
  ctx.fillStyle='#ffd94d';
  for(let i=0;i<9;i++){
    const z=(i/9+t*0.55)%1;
    const zz=Math.pow(z,1.7);
    const y=hz+(H-hz)*zz;
    const cxr=640+cB*zz;
    const wdt=3+13*zz, len=8+52*zz;
    rr(cxr-wdt,y,wdt*2,len,4);ctx.fill();
  }
  for(let i=0;i<8;i++){
    const z=(i/8+t*0.5)%1;
    if(z<0.06)continue;
    const zz=Math.pow(z,1.7);
    const y=hz+(H-hz)*zz;
    const side=(i%2===0)?-1:1;
    const x=640+cB*zz+side*(150+460*zz);
    treeFront(x,y,0.25+z*1.1);
  }
  ctx.fillStyle='rgba(0,0,0,0.18)';
  ellipse(640+lat-Math.sin(steer)*20,692,150,16);ctx.fill();
  ctx.save();
  ctx.translate(640+lat,688);
  ctx.rotate(steer*0.30);
  bikeFront(t,steer);
  ctx.restore();
}

/* ---------- compositor ---------- */
function draw(t){
  ctx.setTransform(1,0,0,1,0,0);
  if(t<5){
    const s=1+t*0.012;
    ctx.save();ctx.translate(640,420);ctx.scale(s,s);ctx.translate(-640,-420);
    drawSide(t);
    ctx.restore();
  }else if(t<6){
    const s1=1+t*0.012;
    ctx.save();ctx.translate(640,420);ctx.scale(s1,s1);ctx.translate(-640,-420);
    drawSide(t);
    ctx.restore();
    ctx.globalAlpha=(t-5);
    const s2=1+0.018*Math.max(0,t-6);
    ctx.save();ctx.translate(640,430);ctx.scale(s2,s2);ctx.translate(-640,-430);
    drawFront(t);
    ctx.restore();
    ctx.globalAlpha=1;
  }else{
    const s=1+0.018*(t-6);
    ctx.save();ctx.translate(640,430);ctx.scale(s,s);ctx.translate(-640,-430);
    drawFront(t);
    ctx.restore();
  }
}

function frame(now){
  if(t0===null)t0=now;
  const t=(now-t0)/1000;
  if(t>=DUR){
    draw(DUR);
    return; /* stop on the last frame */
  }
  draw(t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
</script>
</body>
</html>
```