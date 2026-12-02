```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<title>Pelican Cycling</title>
<style>
  html,body{margin:0;padding:0;background:#ffffff;overflow:hidden;}
  canvas{display:block;width:1280px;height:720px;}
</style>
</head>
<body>
<canvas id="c" width="1280" height="720"></canvas>
<script>
(function(){
"use strict";
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
const TAU = Math.PI * 2;
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const mod = (v,m)=>((v%m)+m)%m;
function rnd(i){ const x=Math.sin(i*127.1+311.7)*43758.5453; return x-Math.floor(x); }

/* ---------- 通用小部件 ---------- */
function cloud(x,y,s,alpha){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  ctx.fillStyle="rgba(255,255,255,"+alpha+")";
  ctx.beginPath();
  ctx.arc(-46,8,26,0,TAU);ctx.arc(-14,-8,34,0,TAU);
  ctx.arc(24,0,28,0,TAU);ctx.arc(50,12,20,0,TAU);
  ctx.rect(-46,8,96,22);ctx.fill();ctx.restore();
}
function hills(offset,base,c1,c2){
  for(let layer=0;layer<2;layer++){
    const off=offset*(layer?1.7:1);
    ctx.fillStyle=layer?c2:c1;
    ctx.beginPath();ctx.moveTo(0,base+4);
    for(let x=0;x<=1280;x+=32){
      const w=x+off;
      const y=base-(46+38*Math.sin(w*0.0042+layer)+24*Math.sin(w*0.0097+1.7+layer));
      ctx.lineTo(x,y);
    }
    ctx.lineTo(1280,base+30);ctx.lineTo(0,base+30);ctx.closePath();ctx.fill();
  }
}
function tree(x,y,s,seed){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  ctx.fillStyle="#7a5a3c";ctx.fillRect(-7,-96,14,96);
  const g=rnd(seed);
  ctx.fillStyle=g>0.5?"#3f8a4e":"#4b9653";
  ctx.beginPath();ctx.arc(0,-126,46,0,TAU);ctx.arc(-32,-102,34,0,TAU);
  ctx.arc(34,-102,36,0,TAU);ctx.arc(0,-82,38,0,TAU);ctx.fill();
  ctx.fillStyle="rgba(255,255,255,0.13)";
  ctx.beginPath();ctx.arc(-12,-140,24,0,TAU);ctx.fill();
  ctx.restore();
}
function grassTuft(x,y,s,seed){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  ctx.strokeStyle=rnd(seed)>.5?"#4f8f43":"#5da24b";
  ctx.lineWidth=4;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-12,-18,-20,-24);
  ctx.moveTo(0,0);ctx.quadraticCurveTo(0,-24,5,-32);
  ctx.moveTo(0,0);ctx.quadraticCurveTo(14,-18,24,-22);ctx.stroke();
  ctx.restore();
}
function ik(H,P,l1,l2,sgn,cx){
  const dx=P.x-H.x,dy=P.y-H.y;
  const d0=Math.hypot(dx,dy)||1;
  const d=clamp(d0,Math.abs(l1-l2)+0.01,l1+l2-0.01);
  const ux=dx/d0,uy=dy/d0;
  const a=(l1*l1-l2*l2+d*d)/(2*d);
  const h=Math.sqrt(Math.max(0,l1*l1-a*a));
  const mx=H.x+ux*a,my=H.y+uy*a;
  const k1={x:mx-uy*h,y:my+ux*h},k2={x:mx+uy*h,y:my-ux*h};
  if(sgn===0) return k1.x>k2.x?k1:k2;
  return ((k1.x-cx)*sgn>(k2.x-cx)*sgn)?k1:k2;
}

/* ---------- 侧面背景 ---------- */
function drawSideBackground(dist){
  let g=ctx.createLinearGradient(0,0,0,480);
  g.addColorStop(0,"#9ed8ec");g.addColorStop(1,"#eef7ef");
  ctx.fillStyle=g;ctx.fillRect(0,0,1280,480);
  const sun=ctx.createRadialGradient(1065,112,10,1065,112,110);
  sun.addColorStop(0,"rgba(255,246,200,0.95)");sun.addColorStop(0.35,"rgba(255,238,170,0.55)");
  sun.addColorStop(1,"rgba(255,238,170,0)");
  ctx.fillStyle=sun;ctx.fillRect(930,0,350,260);
  ctx.fillStyle="#fff3b0";ctx.beginPath();ctx.arc(1065,112,38,0,TAU);ctx.fill();
  for(let i=0;i<4;i++){
    const x=mod(150+i*380-dist*0.05,1600)-150;
    cloud(x,82+rnd(i+3)*90,0.75+rnd(i+8)*0.45,0.82);
  }
  hills(dist*0.10,462,"#bcd9cf","#a3c9b6");
  ctx.fillStyle="#86b86a";ctx.fillRect(0,458,1280,262);
  let st=Math.floor((dist-200)/430);
  for(let j=st;j<st+6;j++){
    const x=j*430+180-dist;
    if(x>-160&&x<1440) tree(x,501,0.64+rnd(j)*0.18,j);
  }
  g=ctx.createLinearGradient(0,500,0,660);
  g.addColorStop(0,"#7c858b");g.addColorStop(1,"#5f696f");
  ctx.fillStyle=g;ctx.fillRect(0,500,1280,160);
  ctx.fillStyle="#d9d4c6";ctx.fillRect(0,500,1280,6);
  ctx.fillStyle="#4b555b";ctx.fillRect(0,655,1280,6);
  ctx.fillStyle="rgba(255,255,255,0.78)";
  const d0=Math.floor(dist/150);
  for(let j=d0;j<d0+11;j++){
    const x=j*150-dist;
    if(x>-90&&x<1300){
      ctx.beginPath();
      if(ctx.roundRect) ctx.roundRect(x,628,76,8,4); else ctx.rect(x,628,76,8);
      ctx.fill();
    }
  }
  ctx.fillStyle="#79a95c";ctx.fillRect(0,661,1280,59);
  const g0=Math.floor(dist/230);
  for(let j=g0;j<g0+8;j++){
    const x=j*230+40-dist;
    if(x>-60&&x<1340) grassTuft(x,706,0.8+rnd(j+2)*0.5,j);
  }
}

/* ---------- 侧面自行车轮 ---------- */
function drawWheel(x,y,r,phi){
  ctx.save();ctx.translate(x,y);
  ctx.strokeStyle="#253038";ctx.lineWidth=12;
  ctx.beginPath();ctx.arc(0,0,r-5,0,TAU);ctx.stroke();
  ctx.strokeStyle="#46545c";ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(0,0,r-1,0,TAU);ctx.stroke();
  ctx.strokeStyle="#d6dfe3";ctx.lineWidth=4;
  ctx.beginPath();ctx.arc(0,0,r-13,0,TAU);ctx.stroke();
  ctx.save();ctx.rotate(phi);
  ctx.strokeStyle="rgba(86,101,108,0.85)";ctx.lineWidth=1.6;
  ctx.beginPath();
  for(let i=0;i<12;i++){
    const a=i*TAU/12;
    ctx.moveTo(0,0);ctx.lineTo(Math.cos(a)*(r-15),Math.sin(a)*(r-15));
  }
  ctx.stroke();
  ctx.fillStyle="#f6c453";ctx.fillRect(r-22,-4,12,8);
  ctx.fillStyle="#e8edf0";ctx.beginPath();ctx.arc(0,0,9,0,TAU);ctx.fill();
  ctx.restore();
  ctx.fillStyle="#39474f";ctx.beginPath();ctx.arc(0,0,5,0,TAU);ctx.fill();
  ctx.restore();
}

/* ---------- 侧面鹈鹕骑行 ---------- */
const BB={x:575,y:535};
function pedalPos(a){return {x:BB.x+40*Math.cos(a),y:BB.y+40*Math.sin(a)};}
function drawCrankPedal(P,far){
  ctx.strokeStyle=far?"#3d474c":"#59676e";ctx.lineWidth=7;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(BB.x,BB.y);ctx.lineTo(P.x,P.y);ctx.stroke();
  ctx.fillStyle=far?"#222b30":"#2e3a40";
  ctx.fillRect(P.x-19,P.y+7,40,9);
  ctx.fillStyle="#f6c453";ctx.fillRect(P.x+8,P.y+9,10,4);
}
function drawLegSide(H,P,far){
  const ankle={x:P.x-2,y:P.y-18};
  const K=ik(H,ankle,100,110,0,0);
  ctx.lineCap="round";
  ctx.strokeStyle=far?"#cfd6d8":"#f4f2ea";ctx.lineWidth=far?23:27;
  ctx.beginPath();ctx.moveTo(H.x,H.y);ctx.lineTo(K.x,K.y);ctx.stroke();
  ctx.strokeStyle=far?"#bd732d":"#e58b35";ctx.lineWidth=far?11:13;
  ctx.beginPath();ctx.moveTo(K.x,K.y);ctx.lineTo(ankle.x,ankle.y);ctx.stroke();
  ctx.fillStyle=far?"#bd732d":"#e58b35";
  ctx.beginPath();
  ctx.moveTo(ankle.x-7,ankle.y-3);
  ctx.lineTo(P.x+29,P.y-5);
  ctx.quadraticCurveTo(P.x+36,P.y+1,P.x+30,P.y+7);
  ctx.lineTo(P.x-7,P.y+7);
  ctx.quadraticCurveTo(P.x-13,P.y+1,ankle.x-7,ankle.y-3);
  ctx.fill();
  ctx.strokeStyle="rgba(140,75,20,0.45)";ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(P.x+8,P.y-3);ctx.lineTo(P.x+12,P.y+5);
  ctx.moveTo(P.x+19,P.y-2);ctx.lineTo(P.x+22,P.y+5);ctx.stroke();
}
function drawFrame(){
  ctx.lineCap="round";ctx.lineJoin="round";
  ctx.strokeStyle="#207c80";ctx.lineWidth=10;
  ctx.beginPath();
  ctx.moveTo(450,520);ctx.lineTo(575,535);ctx.lineTo(535,392);ctx.lineTo(450,520);
  ctx.moveTo(575,535);ctx.lineTo(737,433);ctx.lineTo(712,382);ctx.lineTo(535,392);
  ctx.stroke();
  ctx.strokeStyle="#2a9294";ctx.lineWidth=7;
  ctx.beginPath();ctx.moveTo(535,392);ctx.lineTo(712,382);ctx.stroke();
  ctx.strokeStyle="#c6d2d6";ctx.lineWidth=8;
  ctx.beginPath();ctx.moveTo(737,433);ctx.quadraticCurveTo(758,478,770,520);ctx.stroke();
  ctx.strokeStyle="#207c80";ctx.lineWidth=9;
  ctx.beginPath();ctx.moveTo(712,382);ctx.lineTo(737,433);ctx.stroke();
  ctx.strokeStyle="#5c6a70";ctx.lineWidth=7;
  ctx.beginPath();ctx.moveTo(712,382);ctx.lineTo(706,352);ctx.lineTo(738,343);ctx.stroke();
  ctx.strokeStyle="#303b40";ctx.lineWidth=9;
  ctx.beginPath();ctx.moveTo(730,342);ctx.quadraticCurveTo(754,342,755,365);ctx.stroke();
  ctx.fillStyle="#5b3b29";
  ctx.beginPath();ctx.ellipse(536,385,40,10,0,0,TAU);ctx.fill();
  ctx.fillStyle="#f6c453";ctx.beginPath();ctx.arc(738,337,6,0,TAU);ctx.fill();
  ctx.strokeStyle="rgba(40,48,52,0.8)";ctx.lineWidth=3;
  ctx.setLineDash([7,5]);
  ctx.beginPath();ctx.moveTo(450,508);ctx.lineTo(575,508);
  ctx.moveTo(450,532);ctx.lineTo(575,562);