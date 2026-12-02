```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Pelican Cycling</title>
<style>
  html,body{margin:0;width:100%;height:100%;background:#10151c;overflow:hidden;display:flex;align-items:center;justify-content:center}
  canvas{width:min(100vw,177.78vh);height:min(56.25vw,100vh);display:block;background:#aee2f2}
</style>
</head>
<body>
<canvas id="c" width="1280" height="720"></canvas>
<script>
(function(){
"use strict";
const cv=document.getElementById("c"),ctx=cv.getContext("2d");
const W=1280,H=720,PI=Math.PI,TAU=PI*2;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
const mod=(v,m)=>((v%m)+m)%m;
let seed=9137;
function rnd(){seed=(seed*16807)%2147483647;return (seed-1)/2147483646;}
const clouds=[],sideTrees=[],sideGrass=[],frontProps=[];
for(let i=0;i<9;i++)clouds.push({x:rnd()*1700,y:55+rnd()*190,s:.55+rnd()*.95,v:5+rnd()*9});
for(let i=0;i<12;i++)sideTrees.push({x:i*277+rnd()*130,s:.65+rnd()*.75,k:rnd()});
for(let i=0;i<90;i++)sideGrass.push({x:rnd()*1600,y:500+rnd()*210,s:.5+rnd()*1.1,k:rnd()});
for(let i=0;i<22;i++)frontProps.push({o:i/22,side:i%2?1:-1,k:rnd(),s:.75+rnd()*.7,type:rnd()});

const WHEEL_ANG=t=>t*4.6;
const CAD=t=>t*TAU*0.9+0.45;
const SIDE_S=t=>340*t;

function ell(x,y,rx,ry,color,rot){
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,rot||0,0,TAU);
  if(color){ctx.fillStyle=color;ctx.fill();}
}
function strokePath(color,width){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";ctx.lineJoin="round";ctx.stroke();}
function line(x1,y1,x2,y2,color,width){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);strokePath(color,width);}
function cloud(x,y,s){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  ell(0,10,74,24,"rgba:255,255,255,.88");
  ell(-38,-4,35,29,"rgba:255,255,255,.9)");
  ell(2,-20,44,38,"rgba:255,255,255,.93)");
  ell(43,-2,34,27,"rgba:255,255,255,.9)");
  ctx.restore();
}
function sky(t,sunX){
  const g=ctx.createLinearGradient(0,0,0,430);
  g.addColorStop(0,"#79c7e8");g.addColorStop(.62,"#c8ecdf");g.addColorStop(1,"#f6e8bd");
  ctx.fillStyle=g;ctx.fillRect(0,0,W,460);
  const sg=ctx.createRadialGradient(sunX,112,12,sunX,112,92);
  sg.addColorStop(0,"rgba(255,250,205,.95)");sg.addColorStop(.3,"rgba(255,241,174,.62)");sg.addColorStop(1,"rgba(255,238,170,0)");
  ctx.fillStyle=sg;ctx.fillRect(sunX-100,12,200,200);
  ell(sunX,112,34,34,"#fff6c8");
  for(const c of clouds){
    const x=mod(c.x-t*c.v+200,1700)-200;
    cloud(x,c.y,c.s);
  }
}
function hills(base,off,color1,color2){
  ctx.beginPath();ctx.moveTo(0,base);
  for(let x=0;x<=W;x+=40){
    const y=base-58-34*Math.sin((x+off)*0.006)-20*Math.sin((x+off)*0.014+2);
    ctx.lineTo(x,y);
  }
  ctx.lineTo(W,base+80);ctx.lineTo(0,base+80);ctx.closePath();ctx.fillStyle=color1;ctx.fill();
  ctx.beginPath();ctx.moveTo(0,base+20);
  for(let x=0;x<=W;x+=36){
    const y=base-18-24*Math.sin((x+off*1.5)*0.009+4);
    ctx.lineTo(x,y);
  }
  ctx.lineTo(W,base+100);ctx.lineTo(0,base+100);ctx.closePath();ctx.fillStyle=color2;ctx.fill();
}
function treeSide(x,y,s,k){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  ctx.fillStyle="rgba(40,60,40,.16)";ell(12,5,58,12,"rgba(40,60,40,.16)");
  line(0,0,4,-88,"#7b5a3b",15);
  line(3,-55,-25,-92,"#7b5a3b",8);
  line(4,-64,30,-102,"#7b5a3b",8);
  const c1=k>.5?"#3f8c57":"#4b9858",c2=k>.5?"#58a965":"#65b36a";
  ell(-25,-102,43,37,c1);ell(31,-112,47,40,c1);ell(1,-146,52,44,c2);ell(-4,-121,58,40,c2);
  ell(-18,-153,25,18,"rgba(255,255,210,.18)");
  ctx.restore();
}
function solveKnee(H,F,L1,L2,dir){
  const dx=F.x-H.x,dy=F.y-H.y,d0=Math.max(.001,Math.hypot(dx,dy));
  const d=clamp(d0,Math.abs(L1-L2)+.01,L1+L2-.01);
  const ux=dx/d0,uy=dy/d0;
  const a=(L1*L1-L2*L2+d*d)/(2*d),h=Math.sqrt(Math.max(0,L1*L1-a*a));
  const px=H.x+ux*a,py=H.y+uy*a;
  const k1={x:px-uy*h,y:py+ux*h},k2={x:px+uy*h,y:py-ux*h};
  return dir>0?(k1.x>k2.x?k1:k2):(k1.x<k2.x?k1:k2);
}
function drawWheelSide(x,y,r,ang){
  ctx.save();ctx.translate(x,y);
  ell(0,0,r,r,"#263238");
  ell(0,0,r-7,r-7,"#3d4b50");
  ell(0,0,r-12,r-12,"#d8e2df");
  ell(0,0,r-16,r-16,"#8fa6a6");
  ctx.save();ctx.rotate(ang);
  for(let i=0;i<12;i++){
    const a=i*TAU/12;
    line(Math.cos(a)*13,Math.sin(a)*13,Math.cos(a)*(r-17),Math.sin(a)*(r-17),"rgba(238,246,241,.85)",2);
  }
  ctx.restore();
  ell(0,0,13,13,"#52636a");ell(0,0,6,6,"#d7e0dc");
  ctx.save();ctx.rotate(ang);ell(r-20,0,5,5,"#ffb13b");ctx.restore();
  ctx.beginPath();ctx.arc(0,0,r-3,PI*1.08,PI*1.72);strokePath("rgba(255,255,255,.24)",3);
  ctx.restore();
}
function drawFootSide(F,far){
  ctx.save();ctx.translate(F.x,F.y);
  ell(0,1,20,7,far?"#b86f3c":"#333b3d");
  ctx.beginPath();ctx.moveTo(-10,-7);ctx.quadraticCurveTo(2,-15,13,-7);ctx.lineTo(24,1);ctx.lineTo(10,3);ctx.lineTo(2,0);ctx.lineTo(-7,3);ctx.closePath();
  ctx.fillStyle=far?"#c87d42":"#ed9648";ctx.fill();
  line(8,-5,19,0,far?"#a85f32":"#c97333",2);
  ctx.restore();
}
function drawLegSide(H,F,far){
  const K=solveKnee(H,F,108,112,1);
  const hip=H;
  ctx.lineCap="round";
  line(hip.x,hip.y,K.x,K.y,far?"#c9c5b8":"#f1f0e6",27);
  line(hip.x-3,hip.y-3,K.x,K.y,far?"#b4b2a7":"#d4d7ca",5);
  line(K.x,K.y,F.x,F.y-5,far?"#b96d3b":"#e58b42",11);
  ell(K.x,K.y,8,8,far?"#b96d3b":"#e58b42");
  drawFootSide(F,far);
}
function scarf(x,y,t,flip){
  ctx.save();ctx.translate(x,y);ctx.scale(flip,1);
  ctx.beginPath();ctx.moveTo(0,0);
  const w1=Math.sin(t*11)*9,w2=Math.sin(t*11+1.7)*12;
  ctx.bezierCurveTo(-30,-8+w1,-58,4+w2,-91,-7+w1);
  ctx.bezierCurveTo(-66,13+w2,-35,12+w1,-2,13);
  ctx.closePath();ctx.fillStyle="#d94b45";ctx.fill();
  ctx.beginPath();ctx.moveTo(-76,-5+w1);ctx.lineTo(-101,-15+w1);ctx.lineTo(-93,7+w1);ctx.closePath();ctx.fillStyle="#bd3b39";ctx.fill();
  ctx.restore();
}

function renderSide(t){
  const s=SIDE_S(t),ang=WHEEL_ANG(t),phi=CAD(t);
  sky(t,1050);
  hills(402,s*.08,"#9ac6ad","#76ad91");
  ctx.fillStyle="#80b878";ctx.fillRect(0,400,W,320);
  ell(180,440,420,70,"#8cc586");ell(1000,430,500,80,"#8cc586");
  for(const tr of sideTrees){
    const x=mod(tr.x-s*.45+300,1900)-300;
    treeSide(x,493,tr.s,tr.k);
  }
  ctx.fillStyle="#c7b189";ctx.fillRect(0,503,W,142);
  ctx.fillStyle="#d8c49e";ctx.fillRect(0,503,W,8);
  ctx.fillStyle="#ad926e";ctx.fillRect(0,637,W,8);
  ctx.save();ctx.beginPath();ctx.rect(0,511,W,126);ctx.clip();
  for(let i=0;i<46;i++){
    const x=mod(i*97+((i*i*13)%89)-s,1400)-60;
    const y=520+mod(i*47,110);
    ell(x,y,4+(i%5)*2,2+(i%3),i%2?"rgba(113,89,61,.22)":"rgba(255,244,211,.28)");
  }
  for(let i=0;i<5;i++){
    const x=mod(i*360+80-s*1.02,1800)-220;
    ctx.beginPath();ctx.moveTo(x,589);ctx.quadraticCurveTo(x+65,578,x+142,589);strokePath("rgba(102,80,55,.16)",3);
  }
  ctx.restore();
  const px=465,py=482,bob=3.4*Math.sin(phi*2)+1.3*Math.sin(t*2.13);
  ell(px-5,565,202,18,"rgba(49,54,43,.20)");
  ell(px-116,563,98,11,"rgba(49,54,43,.15)");
  ell(px+118,563,98,11,"rgba(49,54,43,.15)");
  ctx.save();ctx.translate(px,py);
  const rear={x:-122,y:0},front={x:122,y:0},BB={x:-8,y:26};
  const seatTop={x:-58,y:-100},headTop={x:82,y:-104},headBot={x:98,y:-62};
  const hip={x:-52,y:-142+bob};
  const farPhi=phi+PI;
  const farFoot={x:BB.x+Math.cos(farPhi)*36,y:BB.y+Math.sin(farPhi)*36};
  const nearFoot={x:BB.x+Math.cos(phi)*36,y:BB.y+Math.sin(phi)*36};
  drawLegSide({x:hip.x-8,y:hip.y+2},farFoot,true);
  drawWheelSide(rear.x,rear.y,78,ang);
  drawWheelSide(front.x,front.y,78,ang);
  line(rear.x,rear.y,BB.x,BB.y,"#48575b",8);
  line(BB.x,BB.y,seatTop.x,seatTop.y,"#d85845",11);
  line(seatTop.x,seatTop.y,rear.x,rear.y,"#d85845",9);
  line(seatTop.x,seatTop.y,headTop.x,headTop.y,"#e46850",12);
  line(BB.x,BB.y,headBot.x,headBot.y,"#e46850",13);
  line(headBot.x,headBot.y,headTop.x,headTop.y,"#bd493e",13);
  line(headBot.x,headBot.y,front.x,front.y,"#607277",9);
  line(headTop.x+5,headTop.y+4,front.x,front.y,"#78898b",6);
  line(headTop.x,headTop.y,76,-128,"#526166",9);
  line(76,-128,110,-134,"#526166",8);
  line(101,-133,117,-137,"#2c3538",11);
  line(109,-126,114,-115,"#aab7b5",3);
  line(-58,-100,-63,-117,"#526166",8);
  ctx.beginPath();ctx.moveTo(-96,-119);ctx.quadraticCurveTo(-64,-128,-35,-118);ctx.quadraticCurveTo(-57,-108,-92,-110);ctx.closePath();ctx.fillStyle="#343b3d";ctx.fill();
  ell(BB.x,BB.y,25,25,"#415156");
  ctx.save();ctx.translate(BB.x,BB.y);ctx.rotate(ang*.42);
  for(let i=0;i<10;i++){const a=i*TAU/10;ell(Math.cos(a)*23,Math.sin(a)*23,3,3,"#242e31");}
  ctx.restore();
  ell(BB.x,BB.y,17,17,"#81918e");ell(BB.x,BB.y,6,6,"#d9e0da");
  line(rear.x,rear.y-12,BB.x,BB.y-24,"#566266",3);
  line(rear.x,rear.y+12,BB.x,BB.y+24,"#566266",3);
  ell(rear.x,rear.y,12,12,"#6c7a78");
  line(BB.x,BB.y,farFoot.x,farFoot.y,"#6e6258",7);
  line(BB.x,BB.y,nearFoot.x,nearFoot.y,"#39464a",8);
  ell(nearFoot.x,nearFoot.y,7,7,"#20292b");
  ctx.save();ctx.translate(0,bob);
  ctx.save();ctx.translate(-28,-200);ctx.rotate(-.16+Math.sin(t*2.1)*.015);
  ell(0,0,91,70,"#e8ebe3");
  ell(-16,12,70,49,"#d8ddd4");
  ctx.beginPath();ctx.moveTo(-75,-23);ctx.quadraticCurveTo(-122,-50,-128,-19);ctx.quadraticCurveTo(-104,-17,-83,5);ctx.closePath();ctx.fillStyle="#d4d9d1";ctx.fill();
  ctx.beginPath();ctx.moveTo(-83,-11);ctx.lineTo(-134,-3);ctx.lineTo(-106,12);ctx.closePath();ctx.fillStyle="#b9c4bf";ctx.fill();
  for(let i=0;i<5;i++)line(-62+i*16,28,-54+i*16,48,"rgba(150,163,155,.45)",3);
  ctx.restore();
  ctx.beginPath();ctx.moveTo(22,-238);ctx.quadraticCurveTo(42,-282,70,-297);ctx.lineTo(92,-268);ctx.quadraticCurveTo(61,-252,45,-205);ctx.closePath();ctx.fillStyle="#eef0e8";ctx.fill();
  ctx.save();ctx.translate(76,-313);ctx.rotate(-.06+Math.sin(phi*2)*.025);
  ell(0,0,45,42,"#f3f3e9");
  ell(-12,12,31,24,"#e0e4da");
  ctx.beginPath();ctx.moveTo(-24,-33);ctx.quadraticCurveTo(-14,-60,2,-39);ctx.quadraticCurveTo(14,-62,20,-34);ctx.closePath();ctx.fillStyle="#f6f6ec";ctx.fill();
  ctx.beginPath();ctx.moveTo(23,-31);ctx.quadraticCurveTo(24,-52,38,-53);ctx.quadraticCurveTo(34,-34,42,-23);ctx.closePath();ctx.fillStyle="#d7ded6";ctx.fill();
  ctx.beginPath();ctx.moveTo(26,-332);ctx.quadraticCurveTo(110,-334,207,-301);ctx.quadraticCurveTo(218,-294,203,-288);ctx.quadraticCurveTo(103,-302,26,-291);ctx.closePath();ctx.fillStyle="#f2a33c";ctx.fill();
  ctx.beginPath();ctx.moveTo(29,-292);ctx.quadraticCurveTo(107,-296,199,-288);ctx.quadraticCurveTo(167,-247,104,-254);ctx.quadraticCurveTo(54,-259,29,-292);ctx.closePath();ctx.fillStyle="#e98a3e";ctx.fill();
  ctx.beginPath();ctx.moveTo(40,-287);ctx.quadraticCurveTo(110,-276,190,-285);strokePath("rgba(173,90,35,.5)",2);
  ell(204,-295,9,8,"#d77d31");
  ell(15,-324,14,15,"#fff");ell(19,-325,7,8,"#25343a");ell(22,-328,2.5,2.5,"#fff");
  ctx.beginPath();ctx.arc(14,-319,17,.2,1.5);strokePath("rgba(90,100,90,.2)",2);
  ctx.restore();
  scarf(36,-267,t,1);
  ctx.beginPath();ctx.moveTo(5,-231);ctx.quadraticCurveTo(45,-217,57,-172);ctx.quadraticCurveTo(75,-148,108,-132);ctx.lineTo(99,-116);ctx.quadraticCurveTo(61,-126,44,-157);ctx.quadraticCurveTo(18,-181,-11,-183);ctx.closePath();ctx.fillStyle="#e2e6dd";ctx.fill();
  ctx.beginPath();ctx.moveTo(25,-211);ctx.quadraticCurveTo(55,-185,99,-137);ctx.quadraticCurveTo(76,-143,58,-163);ctx.quadraticCurveTo(39,-181,15,-190);ctx.closePath();ctx.fillStyle="#c3cec7";ctx.fill();
  for(let i=0;i<4;i++)line(42+i*8,-173+i*2,88+i*4,-137+i*2,"#aebcb6",3);
  ell(106,-130,14,12,"#d8ded6");
  ctx.restore();
  drawLegSide(hip,nearFoot,false);
  line(nearFoot.x-18,nearFoot.y+7,nearFoot.x+18,nearFoot.y+7,"#2c3538",6);
  ctx.restore();
  for(let i=0;i<4;i++){
    const p=mod(t*.9+i*.27,1);
    const x=px-150-p*105,y=542-p*34+Math.sin(i*8)*8;
    ell(x,y,10+p*15,6+p*8,"rgba(211,195,160,"+(0.32*(1-p))+")");
  }
  for(const g of sideGrass){
    const x=mod(g.x-s*1.06,1600)-100;
    if(g.y<645)continue;
    ctx.save();ctx.translate(x,g.y);ctx.scale(g.s,g.s);
    ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-8,-22,-17,-29);ctx.moveTo(0,0);ctx.quadraticCurveTo(2,-28,10,-36);ctx.moveTo(0,0);ctx.quadraticCurveTo(12,-17,23,-20);strokePath(g.k>.5?"#5c9b55":"#72aa58",4);
    ctx.restore();
  }
  ctx.fillStyle="rgba(255,255,255,.10)";
  for(let i=0;i<4;i++){const x=mod(900+i*170-s*1.3,1500)-80;line(x,250+i*48,x+68,250+i*48,"rgba(255,255,255,.18)",3);}
}

function roadCenter(p,sx,steer,u){
  const d=1-p;
  return sx+steer*250*d+Math.sin(d*3.5+u*.65)*78*d;
}
function roadHalf(p){return 24+Math.pow(p,1.58)*640;}
function roadY(p){return 286+Math.pow(p,1.72)*478;}
function drawFrontTree(x,y,s,k,side){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  ell(8,4,52,11,"rgba(44,64,43,.18)");
  line(0,0,side*4,-94,"#765338",15);
  line(2,-52,side*30,-93,"#765338",8);
  ell(side*27,-103,43,37,k>.5?"#3f8b54":"#4b9657");
  ell(-side*21,-111,40,34,"#4b9859");
  ell(0,-147,49,42,k>.5?"#60b269":"#68b96d");
  ell(-13,-156,23,16,"rgba(255,255,205,.17)");
  ctx.restore();
}
function drawFrontBush(x,y,s,k){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  ell(0,0,54,22,"rgba(44,64,43,.15)");
  ell(-25,-13,34,25,"#4b9454");ell(20,-15,39,28,"#58a55b");ell(0,-30,36,28,k>.5?"#68b768":"#60af62");
  for(let i=0;i<5;i++)ell(-28+i*14,-28-(i%2)*10,4,4,i%2?"#ffd55c":"#f4eee0");
  ctx.restore();
}
function drawFrontWheel(steer,ang){
  const R=82,yaw=steer*.78,sn=Math.sin(yaw);
  const xB=sn*45,xT=-sn*20,cx=(xB+xT)/2;
  const rx=18+55*Math.abs(sn),rot=-Math.atan2(xB-xT,2*R);
  ctx.save();ctx.translate(cx,-R);ctx.rotate(rot);
  ell(0,0,rx+5,R,"#222d32");
  ell(0,0,rx,R-6,"#3d4b50");
  ell(0,0,rx*.58,R-13,"#8b9b98");
  ctx.save();ctx.beginPath();ctx.ellipse(0,0,rx,R-6,0,0,TAU);ctx.clip();
  for(let i=0;i<5;i++){
    const yy=-R+12+mod(i*.21+ang/TAU,1)*(2*R-24);
    line(-rx,yy,rx,yy,"rgba(216,226,218,.18)",3);
  }
  const ry=-R+12+(Math.sin(ang)*.5+.5)*(2*R-24);
  const rxx=Math.cos(ang)*rx*.48;
  ell(rxx,ry,6,9,"#ffae32");
  ell(rxx-1,ry-2,2,3,"#ffe3a1");
  ctx.restore();
  ctx.beginPath();ctx.arc(0,0,R-4,-1.9,-.7);strokePath("rgba(255,255,255,.25)",3);
  ctx.restore();
  return {x:cx+xT*.12,top:-2*R,xB:xB,xT:xT};
}
function handlebarGeom(steer){
  const hy=-238,half=100,yaw=steer*.95,cg=Math.cos(yaw),sg=Math.sin(yaw);
  return {L:{x:-half*cg,y:hy-sg*42},R:{x:half*cg,y:hy+sg*42},yaw:yaw,cg:cg};
}
function drawFrontLeg(side,ph,far){
  const hip={x:side*34,y:-218};
  const foot={x:side*48+Math.cos(ph)*9,y:-118+Math.sin(ph)*36};
  const ankle={x:foot.x,y:foot.y-5};
  const K=solveKnee(hip,ankle,80,86,side);
  line(0,-118,foot.x,foot.y,far?"#665b52":"#3b474a",far?6:8);
  line(foot.x-15,foot.y+7,foot.x+15,foot.y+7,"#283235",7);
  line(hip.x,hip.y,K.x,K.y,far?"#c6c5b9":"#edece2",25);
  line(K.x,K.y,ankle.x,ankle.y,far?"#b66c3b":"#e68c43",11);
  ell(K.x,K.y,7,7,far?"#b66c3b":"#e68c43");
  ctx.save();ctx.translate(foot.x,foot.y-2);
  ctx.beginPath();ctx.moveTo(-12,-6);ctx.quadraticCurveTo(0,-13,12,-6);ctx.lineTo(16,5);ctx.lineTo(6,4);ctx.lineTo(0,8);ctx.lineTo(-6,4);ctx.lineTo(-16,5);ctx.closePath();
  ctx.fillStyle=far?"#bd733e":"#ed9648";ctx.fill();
  line(-8,-3,-11,4,far?"#9e582f":"#ca7030",2);line(1,-3,1,6,far?"#9e582f":"#ca7030",2);line(8,-3,12,4,far?"#9e582f":"#ca7030",2);
  ctx.restore();
}
function wingFront(shoulder,hand,far,t){
  const mx=(shoulder.x+hand.x)/2,my=(shoulder.y+hand.y)/2;
  ctx.beginPath();ctx.moveTo(shoulder.x,shoulder.y-20);
  ctx.quadraticCurveTo(mx+(shoulder.x<0?-24:24),my-26,hand.x,hand.y-7);
  ctx.quadraticCurveTo(hand.x+(shoulder.x<0?-17:17),hand.y+10,hand.x-shoulder.x*.08,hand.y+16);
  ctx.quadraticCurveTo(mx+(shoulder.x<0?-8:8),my+30,shoulder.x,shoulder.y+26);
  ctx.closePath();ctx.fillStyle=far?"#d4d9d1":"#e7eae2";ctx.fill();
  ctx.beginPath();ctx.moveTo(lerp(shoulder.x,hand.x,.42),lerp(shoulder.y,hand.y,.42)-8);
  ctx.quadraticCurveTo(lerp(shoulder.x,hand.x,.72),lerp(shoulder.y,hand.y,.72)+5,hand.x,hand.y+9);
  ctx.quadraticCurveTo(lerp(shoulder.x,hand.x,.62),lerp(shoulder.y,hand.y,.62)+23,lerp(shoulder.x,hand.x,.38),lerp(shoulder.y,hand.y,.38)+19);
  ctx.closePath();ctx.fillStyle="#bcc9c3";ctx.fill();
  for(let i=0;i<3;i++){
    const q=.62+i*.1;
    line(lerp(shoulder.x,hand.x,q),lerp(shoulder.y,hand.y,q)+3,lerp(shoulder.x,hand.x,q+.1,q),lerp(shoulder.y,hand.y,q+.1)+13,"#a5b5ae",2);
  }
  ell(hand.x,hand.y,13,11,far?"#ccd3ca":"#e3e7de");
}
function renderFront(u,t){
  const A=205,w=1.25,sx=640+A*Math.sin(u*w);
  const dx=A*w*Math.cos(u*w);
  const steer=clamp(dx/250,-1,1)*.96;
  const lean=steer*.115+.018*Math.sin(CAD(t)*2);
  const ang=WHEEL_ANG(t),phi=CAD(t);
  sky(t,220);
  hills(300,u*18,"#9ac3aa","#78aa8d");
  ctx.fillStyle="#7fb773";ctx.fillRect(0,292,W,428);
  for(let i=0;i<8;i++)ell(i*210-80,330+(i%3)*25,240,75,"#8bc17c");
  const horizon=286;
  line(0,horizon,W,horizon,"rgba(237,231,184,.6)",3);
  const pts=[];
  for(let i=0;i<=48;i++){
    const p=i/48;
    pts.push({p:p,y:roadY(p),c:roadCenter(p,sx,steer,u),h:roadHalf(p)});
  }
  ctx.beginPath();ctx.moveTo(pts[0].c-pts[0].h,pts[0].y);
  for(const q of pts)ctx.lineTo(q.c-q.h,q.y);
  for(let i=pts.length-1;i>=0;i--)ctx.lineTo(pts[i].c+pts[i].h,pts[i].y);
  ctx.closePath();ctx.fillStyle="#b7a586";ctx.fill();
  ctx.beginPath();ctx.moveTo(pts[0].c-pts[0].h,pts[0].y);
  for(const q of pts)ctx.lineTo(q.c-q.h,q.y);
  for(let i=pts.length-1;i>=0;i--)ctx.lineTo(pts[i].c-pts[i].h+5+pts[i].p*10,pts[i].y);
  ctx.closePath();ctx.fillStyle="#ded0aa";ctx.fill();
  ctx.beginPath();ctx.moveTo(pts[0].c+pts[0].h,pts[0].y);
  for(const q of pts)ctx.lineTo(q.c+q.h,q.y);
  for(let i=pts.length-1;i>=0;i--)ctx.lineTo(pts[i].c+pts[i].h-5-pts[i].p*10,pts[i].y);
  ctx.closePath();ctx.fillStyle="#a78f6c";ctx.fill();
  ctx.save();ctx.beginPath();ctx.moveTo(pts[0].c-pts[0].h,pts[0].y);
  for(const q of pts)ctx.lineTo(q.c-q.h,q.y);
  for(let i=pts.length-1;i>=0;i--)ctx.lineTo(pts[i].c+pts[i].h,pts[i].y);
  ctx.closePath();ctx.clip();
  for(let i=0;i<15;i++){
    const p=mod(i/15+u*.19,1),p2=Math.min(1,p+.035+p*.025);
    if(p<.03)continue;
    const y1=roadY(p),y2=roadY(p2),c1=roadCenter(p,sx,steer,u),c2=roadCenter(p2,sx,steer,u);
    const ww=2+p*7;
    ctx.beginPath();ctx.moveTo(c1-ww,y1);ctx.lineTo(c1+ww,y1);ctx.lineTo(c2+ww*1.3,y2);ctx.lineTo(c2-ww*1.3,y2);ctx.closePath();
    ctx.fillStyle="rgba(246,235,194,.65)";ctx.fill();
  }
  for(let i=0;i<34;i++){
    const p=mod(i*.173+u*.27,1),c=roadCenter(p,sx,steer,u),h=roadHalf(p);
    const xx=c+((i*83)%170-85)/85*h*.82,yy=roadY(p);
    ell(xx,yy,2+p*6,1+p*3,"rgba(103,82,57,.20)");
  }
  ctx.restore();
  const props=[];
  for(const pr of frontProps){
    const p=mod(pr.o+u*.155,1);
    props.push({p:p,pr:pr});
  }
  props.sort((a,b)=>a.p-b.p);
  for(const o of props){
    const p=o.p,pr=o.pr;
    if(p<.025)continue;
    const c=roadCenter(p,sx,steer,u),h=roadHalf(p);
    const x=c+pr.side*h*(1.08+pr.k*.35),y=roadY(p)+4;
    const sc=(.10+p*1.18)*pr.s;
    if(pr.type>.42)drawFrontTree(x,y,sc,pr.k,pr.side);
    else drawFrontBush(x,y,sc,pr.k);
  }
  const gy=622;
  ell(sx,gy+8,150+Math.abs(steer)*20,23,"rgba(44,52,40,.23)");
  ctx.save();ctx.translate(sx,gy);ctx.scale(1.22,1.22);ctx.rotate(lean);
  const hb=handlebarGeom(steer);
  drawFrontWheel(steer,ang);
  line(hb.L.x*.12,-164,0,-178,"#627276",10);
  line(hb.R.x*.12,-164,0,-178,"#7b8a88",7);
  line(0,-176,0,-209,"#b84f40",13);
  line(0,-207,0,-229,"#526166",9);
  line(-30,-197,30,-197,"#343d3f",12);
  ell(-31,-197,10,8,"#252d2f");ell(31,-197,10,8,"#252d2f");
  line(hb.L.x,hb.L.y,hb.R.x,hb.R.y,"#647377",9);
  line(hb.L.x,hb.L.y,hb.R.x,hb.R.y,"#c3ceca",4);
  line(hb.L.x,hb.L.y,hb.L.x+(hb.L.x<0?-7:7),hb.L.y-2,"#293336",13);
  line(hb.R.x,hb.R.y,hb.R.x+(hb.R.x<0?-7:7),hb.R.y-2,"#293336",13);
  ell(0,-231,11,11,"#f5e6ad");ell(0,-231,6,6,"#fff8c9");
  const phR=phi+PI;
  drawFrontLeg(-1,phR,true);
  drawFrontLeg(1,phi,false);
  ell(0,-229,20,19,"#d7ded5");
  ctx.save();ctx.translate(0,-267+Math.sin(phi*2)*2.2);
  ell(0,0,97,113,"#eceee5");
  ell(0,19,83,88,"#e2e6dc");
  ell(-28,54,56,43,"#d6ddd4");ell(28,54,56,43,"#d6ddd4");
  for(let i=0;i<5;i++){
    ctx.beginPath();ctx.arc(0,22+i*12,56-i*6,.15,PI-.15);strokePath("rgba(164,177,166,.28)",3);
  }
  ell(-77,-8,26,56,"#d5dcd4",-.18);ell(77,-8,26,56,"#d5dcd4",.18);
  ctx.restore();
  const bobY=Math.sin(phi*2)*2.2;
  wingFront({x:-66,y:-307+bobY},hb.L,true,t);
  wingFront({x:66,y:-307+bobY},hb.R,false,t);
  ctx.save();ctx.translate(0,-399+bobY*.7);ctx.rotate(lean*.18);
  ell(0,0,64,58,"#f2f3e9");
  ell(-19,20,44,31,"#e1e5da");
  ctx.beginPath();ctx.moveTo(-27,-45);ctx.quadraticCurveTo(-20,-73,-3,-54);ctx.quadraticCurveTo(9,-79,17,-53);ctx.quadraticCurveTo(35,-68,33,-40);ctx.closePath();ctx.fillStyle="#f4f4e9";ctx.fill();
  ctx.beginPath();ctx.moveTo(-29,-410+410);
  const beakG=ctx.createLinearGradient(0,-30,0,70);
  beakG.addColorStop(0,"#f6ad42");beakG.addColorStop(1,"#e58b37");
  ctx.beginPath();ctx.moveTo(-29,-14);ctx.quadraticCurveTo(0,-29,29,-14);ctx.lineTo(23,28);ctx.quadraticCurveTo(0,46,-23,28);ctx.closePath();ctx.fillStyle=beakG;ctx.fill();
  ctx.beginPath();ctx.moveTo(-25,12);ctx.quadraticCurveTo(0,24,25,12);ctx.quadraticCurveTo(25,66,0,73);ctx.quadraticCurveTo(-25,66,-25,12);ctx.closePath();ctx.fillStyle="#eaa052";ctx.fill();
  ctx.beginPath();ctx.moveTo(-17,23);ctx.quadraticCurveTo(0,32,17,23);ctx.quadraticCurveTo(15,55,0,60);ctx.quadraticCurveTo(-15,55,-17,23);ctx.closePath();ctx.fillStyle="rgba(255,190,112,.38)";ctx.fill();
  line(0,-18,0,34,"rgba(178,96,37,.45)",2);
  ell(0,37,4,3,"#bd6d2c");
  const look=steer*3.2;
  ell(-24,-18,14,15,"#fff");ell(24,-18,14,15,"#fff");
  ell(-24+look,-17,7,8,"#26383d");ell(24+look,-17,7,8,"#26383d");
  ell(-21+look,-20,2.5,2.5,"#fff");ell(27+look,-20,2.5,2.5,"#fff");
  ctx.beginPath();ctx.arc(-24,-20,17,PI*1.1,PI*1.8);strokePath("rgba(108,119,107,.28)",3);
  ctx.beginPath();ctx.arc(24,-20,17,PI*1.2,PI*1.9);strokePath("rgba(108,119,107,.28)",3);
  ctx.restore();
  ctx.restore();
  for(let i=0;i<5;i++){
    const p=mod(i*.23+u*.31,1);
    if(p<.72)continue;
    const side=i%2?-1:1;
    const x=sx+side*(190+p*120),y=640+(p-.72)*170;
    ell(x,y,8+p*8,4+p*4,"rgba(219,205,166,.28)");
  }
}
function vignette(){
  const g=ctx.createRadialGradient(640,350,250,640,360,760);
  g.addColorStop(0,"rgba(20,30,35,0)");g.addColorStop(1,"rgba(20,30,35,.16)");
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  const b=ctx.createLinearGradient(0,0,0,H);
  b.addColorStop(0,"rgba(255,245,215,.05)");b.addColorStop(1,"rgba(30,40,60,.05)");
  ctx.fillStyle=b;ctx.fillRect(0,0,W,H);
}
function render(t){
  ctx.clearRect(0,0,W,H);
  if(t<5)renderSide(t);else renderFront(t-5,t);
  vignette();
}
let start=null;
function frame(now){
  if(start===null)start=now;
  let t=(now-start)/1000;
  if(t>=10){render(10);return;}
  render(t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
})();
</script>
</body>
</html>
```