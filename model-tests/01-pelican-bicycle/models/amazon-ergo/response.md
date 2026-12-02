```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Pelican Bicycle Ride</title>
<style>
  html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#10161c;}
  body{display:flex;align-items:center;justify-content:center;}
  canvas{
    display:block;
    width:min(100vw,calc(100vh * 16 / 9));
    height:auto;
    aspect-ratio:16/9;
    background:#87c9e8;
    box-shadow:0 0 40px rgba(0,0,0,.35);
  }
</style>
</head>
<body>
<canvas id="c" width="1280" height="720"></canvas>
<script>
'use strict';

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720;
const TAU = Math.PI * 2;

const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const lerp = (a,b,t)=>a+(b-a)*t;
const mod = (n,m)=>((n%m)+m)%m;
const smooth = (a,b,x)=>{
  const t=clamp((x-a)/(b-a),0,1);
  return t*t*(3-2*t);
};

function ellipse(x,y,rx,ry,fill,stroke,lw=1,rot=0){
  ctx.beginPath();
  ctx.ellipse(x,y,Math.max(0.01,rx),Math.max(0.01,ry),rot,0,TAU);
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();}
}

function strokePath(color,width,fn,cap='round',join='round'){
  ctx.beginPath();
  fn();
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.lineCap=cap;
  ctx.lineJoin=join;
  ctx.stroke();
}

function fillPath(fill,fn,stroke,lw=1){
  ctx.beginPath();
  fn();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();}
}

function solveLeg(H,F,l1,l2,bend){
  let dx=F.x-H.x, dy=F.y-H.y;
  let d=Math.hypot(dx,dy);
  d=clamp(d,Math.abs(l1-l2)+0.01,l1+l2-0.01);
  const ux=dx/(Math.hypot(dx,dy)||1);
  const uy=dy/(Math.hypot(dx,dy)||1);
  const a=(l1*l1-l2*l2+d*d)/(2*d);
  const h=Math.sqrt(Math.max(0,l1*l1-a*a));
  const bx=H.x+ux*a, by=H.y+uy*a;
  return {x:bx-uy*h*bend,y:by+ux*h*bend};
}

function eyeOpen(t){
  return (t%4.4)>4.24 ? 0.12 : 1;
}

/* ------------------------- shared scenery ------------------------- */

function drawCloud(x,y,s,alpha=1){
  ctx.save();
  ctx.globalAlpha*=alpha;
  ctx.translate(x,y);
  ctx.scale(s,s);
  ellipse(-42,8,54,23,'rgba(255,255,255,.88)');
  ellipse(8,0,64,31,'rgba(255,255,255,.94)');
  ellipse(52,11,47,21,'rgba(255,255,255,.85)');
  ellipse(-3,20,103,19,'rgba(255,255,255,.78)');
  ctx.restore();
}

function drawSideTree(x,y,s,tone=0){
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(s,s);
  ellipse(10,4,72,12,'rgba(40,65,45,.15)');
  fillPath(tone?'#76543a':'#805b3d',()=>{
    ctx.moveTo(-9,0);ctx.lineTo(-5,-91);ctx.lineTo(8,-91);ctx.lineTo(14,0);ctx.closePath();
  });
  strokePath('rgba(74,48,31,.35)',3,()=>{ctx.moveTo(1,-5);ctx.lineTo(3,-78);});
  const c1=tone?'#3f8155':'#4c8d5b';
  const c2=tone?'#559567':'#62a46b';
  const c3=tone?'#337149':'#3f8251';
  ellipse(-29,-91,46,42,c1);
  ellipse(25,-102,51,47,c2);
  ellipse(0,-137,48,43,c2);
  ellipse(45,-71,36,31,c3);
  ellipse(-12,-119,29,24,'rgba(255,255,255,.10)');
  ctx.restore();
}

function drawFrontTree(x,y,h,side,tone){
  const w=h*(0.34+0.03*tone);
  ctx.save();
  ellipse(x+side*h*.05,y+3,w*.58,h*.055,'rgba(31,52,39,.18)');
  const trunk=ctx.createLinearGradient(x-w*.08,0,x+w*.1,0);
  trunk.addColorStop(0,'#65452f');
  trunk.addColorStop(.5,'#936946');
  trunk.addColorStop(1,'#5b3e2c');
  fillPath(trunk,()=>{
    ctx.moveTo(x-w*.09,y);
    ctx.lineTo(x-w*.045,y-h*.55);
    ctx.lineTo(x+w*.055,y-h*.55);
    ctx.lineTo(x+w*.11,y);
    ctx.closePath();
  });
  const dark=tone?['#326c49','#3f7f53','#2b6142']:['#3d7950','#4d8b5b','#356d47'];
  ellipse(x-w*.25,y-h*.57,w*.40,h*.25,dark[0]);
  ellipse(x+w*.24,y-h*.61,w*.42,h*.27,dark[1]);
  ellipse(x,y-h*.82,w*.43,h*.28,dark[1]);
  ellipse(x-w*.06,y-h*.72,w*.39,h*.25,dark[2]);
  ellipse(x-w*.12,y-h*.88,w*.18,h*.11,'rgba(255,255,255,.12)');
  ctx.restore();
}

/* ------------------------- side view ------------------------- */

function drawSideBackground(dist,t){
  let g=ctx.createLinearGradient(0,0,0,470);
  g.addColorStop(0,'#69b9e5');
  g.addColorStop(.58,'#b8e2ef');
  g.addColorStop(1,'#f5e6bd');
  ctx.fillStyle=g;
  ctx.fillRect(0,0,W,H);

  const sun=ctx.createRadialGradient(1050,112,8,1050,112,95);
  sun.addColorStop(0,'rgba(255,251,214,1)');
  sun.addColorStop(.25,'rgba(255,241,174,.85)');
  sun.addColorStop(1,'rgba(255,236,164,0)');
  ctx.fillStyle=sun;
  ctx.fillRect(940,0,220,225);
  ellipse(1050,112,34,34,'#fff6c9');

  for(let i=0;i<5;i++){
    const x=mod(i*337+70-dist*.055,1620)-170;
    drawCloud(x,76+(i%3)*61,.62+(i%2)*.24,.8);
  }

  fillPath('#9bb9b2',()=>{
    ctx.moveTo(0,430);
    for(let x=0;x<=W;x+=80){
      ctx.lineTo(x,330+Math.sin(x*.008+1)*42+Math.sin(x*.019)*18);
    }
    ctx.lineTo(W,470);ctx.lineTo(0,470);ctx.closePath();
  });
  fillPath('#7fa493',()=>{
    ctx.moveTo(0,450);
    for(let x=0;x<=W;x+=70){
      ctx.lineTo(x,382+Math.sin(x*.011+2)*30);
    }
    ctx.lineTo(W,490);ctx.lineTo(0,490);ctx.closePath();
  });

  g=ctx.createLinearGradient(0,420,0,535);
  g.addColorStop(0,'#86b96c');g.addColorStop(1,'#5d9856');
  ctx.fillStyle=g;ctx.fillRect(0,425,W,105);

  for(let i=0;i<10;i++){
    const x=mod(i*223+40-dist*.24,1900)-180;
    drawSideTree(x,486,.58+(i%3)*.08,i%2);
  }
  for(let i=0;i<7;i++){
    const x=mod(i*357+180-dist*.48,1970)-210;
    drawSideTree(x,532,.92+(i%2)*.13,(i+1)%2);
  }

  g=ctx.createLinearGradient(0,525,0,660);
  g.addColorStop(0,'#8d9698');
  g.addColorStop(.45,'#747f83');
  g.addColorStop(1,'#626d71');
  ctx.fillStyle=g;ctx.fillRect(0,525,W,135);
  ctx.fillStyle='#b8b39c';ctx.fillRect(0,525,W,6);
  ctx.fillStyle='#4d595d';ctx.fillRect(0,652,W,8);

  strokePath('rgba(255,255,255,.12)',2,()=>{ctx.moveTo(0,548);ctx.lineTo(W,548);});
  for(let i=0;i<12;i++){
    const x=mod(i*157-dist,1640)-120;
    fillPath('rgba(248,244,213,.9)',()=>{
      ctx.moveTo(x,616);ctx.lineTo(x+82,616);ctx.lineTo(x+76,624);ctx.lineTo(x-5,624);ctx.closePath();
    });
  }

  g=ctx.createLinearGradient(0,660,0,720);
  g.addColorStop(0,'#579353');g.addColorStop(1,'#3f7747');
  ctx.fillStyle=g;ctx.fillRect(0,660,W,60);

  ctx.save();
  ctx.globalAlpha=.55;
  for(let i=0;i<28;i++){
    const x=mod(i*83-dist*.9,1500)-60;
    const y=674+(i*29%42);
    strokePath(i%2?'#87b85e':'#a4ca6c',3,()=>{
      ctx.moveTo(x,y);ctx.quadraticCurveTo(x-5,y-13,x-11,y-17);
      ctx.moveTo(x,y);ctx.quadraticCurveTo(x+4,y-15,x+10,y-20);
    });
  }
  ctx.restore();
}

function drawSideWheel(x,y,r,a){
  ctx.save();
  ctx.translate(x,y);

  ellipse(0,5,r+4,r+4,'rgba(20,27,29,.18)');
  ellipse(0,0,r,r,'#252d31');
  ellipse(0,0,r-9,r-9,'#414b50');
  ellipse(0,0,r-14,r-14,'#d4dcde');
  ellipse(0,0,r-19,r-19,'#7f8d92');

  ctx.save();
  ctx.beginPath();ctx.arc(0,0,r-19,0,TAU);ctx.clip();
  ctx.fillStyle='rgba(124,151,157,.10)';
  ctx.fillRect(-r,-r,r*2,r*2);
  ctx.restore();

  for(let i=0;i<16;i++){
    const q=a+i*TAU/16;
    const ex=Math.cos(q)*(r-20), ey=Math.sin(q)*(r-20);
    strokePath(i%2?'#718087':'#a8b5b9',1.6,()=>{ctx.moveTo(0,0);ctx.lineTo(ex,ey);});
  }

  ellipse(0,0,14,14,'#5c696e','#d7dfe1',3);
  ellipse(0,0,5,5,'#27343a');

  const mx=Math.cos(a)*(r-14), my=Math.sin(a)*(r-14);
  ellipse(mx,my,4,4,'#f4d35e');
  ctx.restore();
}

function sidePedal(a){
  return {x:520+Math.cos(a)*44,y:500+Math.sin(a)*44};
}

function drawSideLeg(H,F,far,crank){
  const ankle={x:F.x-5,y:F.y-9};
  const K=solveLeg(H,ankle,104,116,-1);
  const col=far?'#cc812b':'#ed9833';
  const dark=far?'#a96825':'#c87925';

  strokePath(dark,far?12:15,()=>{ctx.moveTo(H.x,H.y);ctx.lineTo(K.x,K.y);ctx.lineTo(ankle.x,ankle.y);});
  strokePath(col,far?8:10,()=>{ctx.moveTo(H.x,H.y);ctx.lineTo(K.x,K.y);ctx.lineTo(ankle.x,ankle.y);});
  ellipse(K.x,K.y,far?6:7,far?6:7,col);

  strokePath('#343b3e',5,()=>{ctx.moveTo(F.x-17,F.y+6);ctx.lineTo(F.x+19,F.y+6);});
  ellipse(F.x,F.y+6,4,4,'#1f282c');

  fillPath(col,()=>{
    ctx.moveTo(ankle.x-6,ankle.y-1);
    ctx.quadraticCurveTo(F.x-8,F.y-5,F.x-18,F.y+2);
    ctx.lineTo(F.x+21,F.y+2);
    ctx.quadraticCurveTo(F.x+25,F.y+5,F.x+17,F.y+7);
    ctx.lineTo(F.x-13,F.y+6);
    ctx.quadraticCurveTo(ankle.x-10,F.y+2,ankle.x-6,ankle.y-1);
    ctx.closePath();
  },dark,1.5);

  strokePath(dark,1.3,()=>{
    ctx.moveTo(F.x-3,F.y);ctx.lineTo(F.x-8,F.y+5);
    ctx.moveTo(F.x+4,F.y);ctx.lineTo(F.x+2,F.y+6);
    ctx.moveTo(F.x+11,F.y);ctx.lineTo(F.x+14,F.y+5);
  });
}

function drawSideRider(t,crank,wheel){
  const bob=Math.sin(crank*2)*2.2;
  const nearP=sidePedal(crank);
  const farP=sidePedal(crank+Math.PI);
  const nearHip={x:491,y:348+bob};
  const farHip={x:476,y:347+bob};

  ellipse(543,589,253,22,'rgba(25,36,35,.20)');
  ellipse(535,585,177,12,'rgba(25,36,35,.15)');

  drawSideLeg(farHip,farP,true,crank);

  drawSideWheel(405,500,82,wheel);
  drawSideWheel(690,500,82,wheel);

  strokePath('#4c4a42',5,()=>{
    ctx.moveTo(405,486);ctx.lineTo(520,473);
    ctx.moveTo(405,514);ctx.lineTo(520,527);
  });
  ellipse(405,500,14,14,'#606a6d','#c3ccce',2);

  const frame='#c84338';
  const frameLight='#ed6854';
  strokePath(frame,10,()=>{
    ctx.moveTo(405,500);ctx.lineTo(520,500);ctx.lineTo(474,363);ctx.closePath();
    ctx.moveTo(474,363);ctx.lineTo(632,371);ctx.lineTo(520,500);
    ctx.moveTo(632,371);ctx.lineTo(646,448);
  });
  strokePath(frameLight,3,()=>{
    ctx.moveTo(414,494);ctx.lineTo(514,494);
    ctx.moveTo(481,371);ctx.lineTo(625,379);
    ctx.moveTo(528,490);ctx.lineTo(633,380);
  });

  strokePath('#aeb9bc',9,()=>{ctx.moveTo(638,378);ctx.lineTo(690,500);});
  strokePath('#e7edef',3,()=>{ctx.moveTo(641,382);ctx.lineTo(692,496);});
  strokePath('#7e898d',7,()=>{ctx.moveTo(628,374);ctx.lineTo(622,346);ctx.lineTo(647,342);});

  strokePath('#5b3b2c',7,()=>{ctx.moveTo(474,365);ctx.lineTo(470,350);});
  fillPath('#573a2d',()=>{
    ctx.moveTo(442,349);ctx.quadraticCurveTo(469,337,505,345);
    ctx.quadraticCurveTo(512,353,496,357);ctx.lineTo(449,359);
    ctx.quadraticCurveTo(438,357,442,349);ctx.closePath();
  });
  ellipse(468,348,26,4,'rgba(255,255,255,.16)');

  strokePath('#69767a',7,()=>{ctx.moveTo(623,348);ctx.lineTo(650,346);ctx.quadraticCurveTo(666,346,668,360);});
  strokePath('#252c30',10,()=>{ctx.moveTo(657,352);ctx.lineTo(670,362);});
  strokePath('#353e42',3,()=>{ctx.moveTo(655,350);ctx.lineTo(645,371);});

  ellipse(520,500,28,28,'#343d41','#9da9ad',3);
  for(let i=0;i<8;i++){
    const q=i*TAU/8;
    strokePath('#b7c1c4',2,()=>{ctx.moveTo(Math.cos(q)*8,Math.sin(q)*8);ctx.lineTo(Math.cos(q)*23,Math.sin(q)*23);});
  }

  strokePath('#30393d',6,()=>{
    ctx.moveTo(520,500);ctx.lineTo(farP.x,farP.y);
    ctx.moveTo(520,500);ctx.lineTo(nearP.x,nearP.y);
  });
  ellipse(520,500,8,8,'#d4dcde','#465257',2);

  drawSideLeg(nearHip,nearP,false,crank);

  ctx.save();
  ctx.translate(0,bob);
  const pivotX=520,pivotY=430;
  ctx.translate(pivotX,pivotY);
  ctx.rotate(Math.sin(crank*2)*.012);
  ctx.translate(-pivotX,-pivotY);

  fillPath('#d8dfe0',()=>{
    ctx.moveTo(433,299);ctx.quadraticCurveTo(392,310,370,346);
    ctx.quadraticCurveTo(409,339,431,350);
    ctx.quadraticCurveTo(398,361,389,383);
    ctx.quadraticCurveTo(431,371,456,353);ctx.closePath();
  },'#b9c4c6',1.5);

  fillPath('#c4cfd2',()=>{
    ctx.moveTo(504,246);ctx.quadraticCurveTo(559,258,590,309);
    ctx.lineTo(652,345);ctx.lineTo(632,360);ctx.lineTo(562,329);
    ctx.quadraticCurveTo(512,312,484,275);ctx.closePath();
  });

  const scarfWave=Math.sin(t*8)*7;
  fillPath('#c93636',()=>{
    ctx.moveTo(558,208);
    ctx.bezierCurveTo(513,194,475,207+scarfWave*.25,431,190+scarfWave*.35);
    ctx.bezierCurveTo(452,218+scarfWave*.2,486,220,522,229);
    ctx.closePath();
  });
  fillPath('#e54b42',()=>{
    ctx.moveTo(548,215);
    ctx.bezierCurveTo(500,222,475,238+scarfWave*.25,438,235+scarfWave*.4);
    ctx.bezierCurveTo(474,253,512,241,545,232);ctx.closePath();
  });

  const bodyGrad=ctx.createRadialGradient(511,239,15,481,301,126);
  bodyGrad.addColorStop(0,'#ffffff');
  bodyGrad.addColorStop(.52,'#f5f3ec');
  bodyGrad.addColorStop(1,'#cfdadd');
  ctx.save();
  ctx.translate(485,293);
  ctx.rotate(-.22);
  ellipse(0,0,83,103,bodyGrad,'rgba(151,169,174,.45)',1.5);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha=.36;
  strokePath('#a8b9be',2,()=>{
    ctx.moveTo(434,287);ctx.quadraticCurveTo(455,301,446,325);
    ctx.moveTo(446,323);ctx.quadraticCurveTo(467,335,456,355);
    ctx.moveTo(474,350);ctx.quadraticCurveTo(493,355,505,342);
    ctx.moveTo(422,265);ctx.quadraticCurveTo(441,275,443,291);
  });
  ctx.restore();

  strokePath('#e8e8e3',58,()=>{
    ctx.moveTo(526,255);
    ctx.bezierCurveTo(566,229,548,181,588,159);
  });
  strokePath('rgba(188,202,205,.48)',11,()=>{
    ctx.moveTo(537,253);
    ctx.bezierCurveTo(568,224,557,188,591,170);
  });

  fillPath('#f7f4ed',()=>{
    ctx.moveTo(500,239);
    ctx.bezierCurveTo(538,237,558,277,584,308);
    ctx.lineTo(652,346);
    ctx.quadraticCurveTo(661,354,648,360);
    ctx.lineTo(615,351);
    ctx.lineTo(627,362);
    ctx.quadraticCurveTo(615,365,601,351);
    ctx.lineTo(576,339);
    ctx.bezierCurveTo(535,323,502,299,480,267);
    ctx.closePath();
  },'#b8c5c8',1.5);

  const wingGrad=ctx.createLinearGradient(505,250,636,350);
  wingGrad.addColorStop(0,'#ffffff');
  wingGrad.addColorStop(1,'#d5dfe1');
  fillPath(wingGrad,()=>{
    ctx.moveTo(502,244);
    ctx.bezierCurveTo(545,248,558,303,597,328);
    ctx.lineTo(650,346);
    ctx.quadraticCurveTo(657,355,643,359);
    ctx.lineTo(607,348);
    ctx.lineTo(616,358);
    ctx.quadraticCurveTo(603,360,589,344);
    ctx.lineTo(567,335);
    ctx.bezierCurveTo(527,318,495,285,487,259);
    ctx.closePath();
  },'#b7c5c9',1.5);

  strokePath('rgba(145,163,169,.55)',2,()=>{
    ctx.moveTo(525,270);ctx.quadraticCurveTo(559,305,608,337);
    ctx.moveTo(514,287);ctx.quadraticCurveTo(550,321,593,343);
    ctx.moveTo(552,277);ctx.quadraticCurveTo(580,315,626,348);
  });
  ellipse(649,351,13,10,'#e9eeec');

  const hx=596,hy=151;
  const crest=Math.sin(t*9)*3;
  strokePath('#eef0eb',8,()=>{
    ctx.moveTo(570,126);ctx.quadraticCurveTo(550,108,552+crest,94);
    ctx.moveTo(579,120);ctx.quadraticCurveTo(568,96,574+crest,84);
    ctx.moveTo(588,119);ctx.quadraticCurveTo(587,99,598+crest,89);
  });

  const headGrad=ctx.createRadialGradient(610,132,5,596,153,55);
  headGrad.addColorStop(0,'#ffffff');
  headGrad.addColorStop(1,'#e3e6e1');
  ellipse(hx,hy,48,46,headGrad,'rgba(160,175,177,.45)',1.2);

  const beakGrad=ctx.createLinearGradient(620,148,786,218);
  beakGrad.addColorStop(0,'#ffc558');
  beakGrad.addColorStop(.55,'#f3a33b');
  beakGrad.addColorStop(1,'#df812b');
  fillPath(beakGrad,()=>{
    ctx.moveTo(618,149);
    ctx.bezierCurveTo(680,138,749,155,800,184);
    ctx.bezierCurveTo(749,178,685,176,621,176);
    ctx.closePath();
  },'#ce7c29',1.5);

  const pouchGrad=ctx.createLinearGradient(635,177,749,244);
  pouchGrad.addColorStop(0,'#ffc765');
  pouchGrad.addColorStop(1,'#eb9437');
  fillPath(pouchGrad,()=>{
    ctx.moveTo(623,174);
    ctx.bezierCurveTo(673,188,738,184,793,184);
    ctx.bezierCurveTo(776,225,735,249,690,236);
    ctx.bezierCurveTo(652,225,633,201,623,174);
    ctx.closePath();
  },'#ce7c29',1.6);

  strokePath('rgba(166,91,29,.65)',1.7,()=>{
    ctx.moveTo(631,176);ctx.quadraticCurveTo(706,184,787,184);
  });
  strokePath('rgba(255,232,164,.65)',2,()=>{
    ctx.moveTo(641,157);ctx.quadraticCurveTo(713,153,779,179);
  });
  strokePath('rgba(170,94,30,.5)',1.3,()=>{
    ctx.moveTo(658,197);ctx.quadraticCurveTo(680,224,713,232);
    ctx.moveTo(683,194);ctx.quadraticCurveTo(704,220,735,226);
  });
  ellipse(788,184,7,5,'#c87228');
  ellipse(642,161,10,2.5,'rgba(151,81,29,.55)',null,0,-.1);

  const open=eyeOpen(t);
  ellipse(610,137,14,13,'#f2d98d');
  if(open>.3){
    ellipse(612,136,8,8*open,'#fff');
    ellipse(614,137,5.2,5.5*open,'#172329');
    ellipse(616,134,1.8,1.8*open,'#fff');
  }else{
    strokePath('#4b3b2c',2.5,()=>{ctx.moveTo(604,137);ctx.quadraticCurveTo(612,141,620,137);});
  }
  strokePath('rgba(112,102,78,.55)',2,()=>{ctx.moveTo(600,124);ctx.quadraticCurveTo(611,119,621,125);});

  fillPath('#d9413b',()=>{
    ctx.moveTo(551,205);ctx.quadraticCurveTo(567,196,579,210);
    ctx.lineTo(571,229);ctx.quadraticCurveTo(555,229,551,205);ctx.closePath();
  });
  ellipse(556,213,6,6,'#f05a4e');

  ctx.restore();
}

function drawSide(t,alpha){
  if(alpha<=0)return;
  ctx.save();
  ctx.globalAlpha=alpha;
  const dist=t*330;
  const crank=t*TAU*1.02+.35;
  const wheel=dist/82;
  drawSideBackground(dist,t);
  drawSideRider(t,crank,wheel);
  ctx.restore();
}

/* ------------------------- front view ------------------------- */

function frontProjection(z){
  return 290+4393/z;
}

function drawFrontBackground(ft,bikeX,s,t){
  let g=ctx.createLinearGradient(0,0,0,330);
  g.addColorStop(0,'#63b3e2');
  g.addColorStop(.68,'#b9e1ed');
  g.addColorStop(1,'#f3e3b7');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,330);

  const sun=ctx.createRadialGradient(1080,92,5,1080,92,90);
  sun.addColorStop(0,'rgba(255,252,218,1)');
  sun.addColorStop(.3,'rgba(255,241,177,.8)');
  sun.addColorStop(1,'rgba(255,236,164,0)');
  ctx.fillStyle=sun;ctx.fillRect(975,0,210,200);

  for(let i=0;i<4;i++){
    drawCloud(mod(i*390+100+ft*4,1550)-100,72+(i%3)*54,.62+(i%2)*.2,.75);
  }

  fillPath('#9db8ae',()=>{
    ctx.moveTo(0,302);
    for(let x=0;x<=W;x+=60)ctx.lineTo(x,240+Math.sin(x*.009+1)*29+Math.sin(x*.023)*11);
    ctx.lineTo(W,330);ctx.lineTo(0,330);ctx.closePath();
  });

  g=ctx.createLinearGradient(0,290,0,720);
  g.addColorStop(0,'#8ab46d');g.addColorStop(1,'#4d874d');
  ctx.fillStyle=g;ctx.fillRect(0,290,W,430);

  const travel=ft*29;
  const horizon=290;

  function roadCenter(z){
    const f=14/z;
    const near=Math.min(1.35,f);
    return 640+(bikeX-640)*near+
      Math.sin(s*.75+z*.032)*105*(1-Math.min(1,f));
  }
  function roadHalf(z){
    return 1.04*(frontProjection(z)-horizon)+10;
  }

  const left=[],right=[];
  for(let z=180;z>=10;z-=3){
    const y=frontProjection(z),c=roadCenter(z),w=roadHalf(z);
    left.push([c-w,y]);right.push([c+w,y]);
  }

  const roadGrad=ctx.createLinearGradient(0,290,0,720);
  roadGrad.addColorStop(0,'#969b96');
  roadGrad.addColorStop(1,'#626e71');
  fillPath(roadGrad,()=>{
    ctx.moveTo(left[0][0],left[0][1]);
    for(const p of left)ctx.lineTo(p[0],p[1]);
    for(let i=right.length-1;i>=0;i--)ctx.lineTo(right[i][0],right[i][1]);
    ctx.closePath();
  });

  strokePath('rgba(238,225,179,.8)',3,()=>{
    ctx.moveTo(left[0][0],left[0][1]);
    for(const p of left)ctx.lineTo(p[0],p[1]);
  });
  strokePath('rgba(238,225,179,.8)',3,()=>{
    ctx.moveTo(right[0][0],right[0][1]);
    for(const p of right)ctx.lineTo(p[0],p[1]);
  });

  for(let i=0;i<13;i++){
    const z=11+mod(i*17.5-travel,184);
    const z2=Math.min(190,z+6.5);
    if(z<11)continue;
    const y1=frontProjection(z),y2=frontProjection(z2);
    const c1=roadCenter(z),c2=roadCenter(z2);
    const w1=Math.max(1.5,(y1-horizon)*.018);
    const w2=Math.max(.5,(y2-horizon)*.018);
    fillPath('rgba(250,246,215,.9)',()=>{
      ctx.moveTo(c1-w1,y1);ctx.lineTo(c1+w1,y1);
      ctx.lineTo(c2+w2,y2);ctx.lineTo(c2-w2,y2);ctx.closePath();
    });
  }

  const trees=[];
  for(let i=0;i<18;i++){
    const z=14+mod(i*21.7+43-travel,179);
    const side=i%2?1:-1;
    const y=frontProjection(z);
    const c=roadCenter(z),w=roadHalf(z);
    const h=3350/z;
    const x=c+side*(w+h*.19);
    trees.push({z,x,y,h,side,tone:i%3});
  }
  trees.sort((a,b)=>b.z-a.z);
  for(const tr of trees){
    if(tr.h>12)drawFrontTree(tr.x,tr.y,tr.h,tr.side,tr.tone);
  }

  for(let i=0;i<8;i++){
    const z=16+mod(i*29+12-travel*1.03,175);
    const y=frontProjection(z);
    const c=roadCenter(z),w=roadHalf(z);
    const side=i%2?1:-1;
    const x=c+side*(w+15+300/z);
    const h=12+500/z;
    strokePath('#e8e2c9',Math.max(1,600/z),()=>{ctx.moveTo(x,y);ctx.lineTo(x,y-h);});
    ellipse(x,y-h,Math.max(1,260/z),Math.max(1,260/z),'#f7d76c');
  }
}

function drawFrontWheel(x,y,r,wheelAng,viewAngle,tilt,far){
  const rx=r*(.13+.91*Math.abs(Math.sin(viewAngle)));
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(tilt);

  ctx.beginPath();
  ctx.ellipse(0,0,rx+4,r+4,0,0,TAU);
  ctx.ellipse(0,0,(rx+4)*.79,(r+4)*.79,0,0,TAU);
  ctx.fillStyle=far?'#283237':'#20292e';
  ctx.fill('evenodd');

  ctx.beginPath();
  ctx.ellipse(0,0,rx*.82,r*.82,0,0,TAU);
  ctx.ellipse(0,0,rx*.70,r*.70,0,0,TAU);
  ctx.fillStyle=far?'#879499':'#bcc7ca';
  ctx.fill('evenodd');

  for(let i=0;i<14;i++){
    const a=wheelAng+i*TAU/14;
    const ex=Math.cos(a)*rx*.73;
    const ey=Math.sin(a)*r*.73;
    strokePath(far?'#778489':'#a2afb3',1.3,()=>{ctx.moveTo(0,0);ctx.lineTo(ex,ey);});
  }

  ellipse(0,0,Math.max(5,rx*.25),9,far?'#566368':'#718086','#d4dcde',2);
  ellipse(0,0,Math.max(2,rx*.09),3.5,'#26343a');

  const ma=wheelAng;
  ellipse(Math.cos(ma)*rx*.82,Math.sin(ma)*r*.82,Math.max(1.5,rx*.07),3.2,'#f6d75f');
  ctx.restore();
}

function drawFrontLeg(H,F,bend,far){
  const ankle={x:F.x,y:F.y-8};
  const K=solveLeg(H,ankle,84,96,bend);
  const col=far?'#ce802b':'#f09b35';
  const outline=far?'#a86625':'#c77827';

  strokePath(outline,far?12:14,()=>{ctx.moveTo(H.x,H.y);ctx.lineTo(K.x,K.y);ctx.lineTo(ankle.x,ankle.y);});
  strokePath(col,far?8:10,()=>{ctx.moveTo(H.x,H.y);ctx.lineTo(K.x,K.y);ctx.lineTo(ankle.x,ankle.y);});
  ellipse(K.x,K.y,far?6:7,far?6:7,col);

  strokePath('#30393d',5,()=>{ctx.moveTo(F.x-17,F.y+7);ctx.lineTo(F.x+17,F.y+7);});
  fillPath(col,()=>{
    ctx.moveTo(ankle.x-6,ankle.y);
    ctx.lineTo(F.x-18,F.y+1);
    ctx.quadraticCurveTo(F.x-20,F.y+7,F.x+18,F.y+6);
    ctx.lineTo(F.x+15,F.y);
    ctx.lineTo(ankle.x+6,ankle.y);
    ctx.closePath();
  },outline,1.4);
  strokePath(outline,1.2,()=>{
    ctx.moveTo(F.x-7,F.y+1);ctx.lineTo(F.x-10,F.y+5);
    ctx.moveTo(F.x,F.y+1);ctx.lineTo(F.x,F.y+6);
    ctx.moveTo(F.x+8,F.y+1);ctx.lineTo(F.x+11,F.y+5);
  });
}

function drawFrontWing(side,grip,bob,t){
  const sx=side*57, sy=-278;
  const gx=grip.x, gy=grip.y-bob;
  const ruffle=Math.sin(t*5+side)*2;

  const g=ctx.createLinearGradient(sx,sy,gx,gy);
  g.addColorStop(0,'#ffffff');
  g.addColorStop(1,'#d5dfe1');

  fillPath(g,()=>{
    ctx.moveTo(sx-side*13,sy-20);
    ctx.bezierCurveTo(sx+side*26,sy-25,gx-side*14,gy-40,gx,gy-9);
    ctx.quadraticCurveTo(gx+side*15,gy+2,gx+side*4,gy+14+ruffle*.2);
    ctx.bezierCurveTo(gx-side*22,gy+9,sx+side*34,sy+36,sx+side*17,sy+43);
    ctx.quadraticCurveTo(sx-side*10,sy+33,sx-side*13,sy-20);
    ctx.closePath();
  },'#b7c6ca',1.6);

  strokePath('rgba(140,160,166,.55)',2,()=>{
    ctx.moveTo(sx+side*6,sy-7);
    ctx.quadraticCurveTo(gx-side*20,gy-24,gx+side*2,gy+7);
    ctx.moveTo(sx+side*15,sy+7);
    ctx.quadraticCurveTo(gx-side*17,gy-10,gx+side*6,gy+10);
    ctx.moveTo(sx+side*19,sy+20);
    ctx.quadraticCurveTo(gx-side*12,gy-1,gx+side*2,gy+13);
  });
  ellipse(gx,gy+4,12,9,'#edf0ed');
}

function drawFrontBike(t,crank,wheelAng,yaw,steer,roll,s){
  const bob=Math.sin(crank*2)*2.1;
  const fx=Math.sin(yaw)*88+Math.sin(steer)*43;
  const rx=-Math.sin(yaw)*88;
  const fy=-88, ry=-104;
  const hb={x:fx*.34,y:-214};
  const hc=Math.cos(steer),hs=Math.sin(steer);
  const gripL={x:hb.x-82*hc,y:hb.y-82*hs*.28};
  const gripR={x:hb.x+82*hc,y:hb.y+82*hs*.28};

  const pL={x:-42+Math.cos(crank)*14,y:-96+Math.sin(crank)*38};
  const pR={x:42-Math.cos(crank)*14,y:-96-Math.sin(crank)*38};
  const hipL={x:-43,y:-181+bob};
  const hipR={x:43,y:-181+bob};

  ctx.save();
  ctx.translate(640+185*Math.sin(s),608);
  ctx.rotate(roll);
  ctx.scale(1.12,1.12);

  ellipse(0,5,151,22,'rgba(23,34,34,.22)');
  ellipse(fx,3,55,11,'rgba(20,28,29,.20)');

  drawFrontWheel(rx,ry,74,wheelAng,yaw,0,true);
  drawFrontWheel(fx,fy,88,wheelAng,yaw+steer*.74,-steer*.09,false);

  strokePath('#a6312d',9,()=>{
    ctx.moveTo(rx,ry);ctx.lineTo(0,-100);ctx.lineTo(-12,-190);ctx.closePath();
  });
  strokePath('#d94b40',8,()=>{
    ctx.moveTo(0,-100);ctx.lineTo(13,-198);ctx.lineTo(-12,-190);
    ctx.moveTo(0,-100);ctx.lineTo(10,-201);
  });
  strokePath('#f07460',2.5,()=>{
    ctx.moveTo(3,-106);ctx.lineTo(13,-191);
    ctx.moveTo(-8,-184);ctx.lineTo(9,-194);
  });

  strokePath('#87979c',8,()=>{ctx.moveTo(10,-197);ctx.lineTo(fx,fy);});
  strokePath('#e3e9ea',3,()=>{ctx.moveTo(12,-194);ctx.lineTo(fx+2,fy);});
  strokePath('#68777c',7,()=>{ctx.moveTo(11,-198);ctx.lineTo(hb.x,hb.y+8);});

  fillPath('#43352d',()=>{
    ctx.moveTo(-46,-195);ctx.quadraticCurveTo(-16,-206,27,-197);
    ctx.quadraticCurveTo(32,-187,16,-184);ctx.lineTo(-35,-185);
    ctx.quadraticCurveTo(-50,-187,-46,-195);ctx.closePath();
  });

  ctx.beginPath();
  ctx.moveTo(gripL.x,gripL.y);
  ctx.quadraticCurveTo(hb.x,hb.y-7,gripR.x,gripR.y);
  ctx.strokeStyle='#c4cfd2';ctx.lineWidth=7;ctx.lineCap='round';ctx.stroke();

  strokePath('#252d31',12,()=>{
    ctx.moveTo(gripL.x-Math.sign(hc)*2,gripL.y);ctx.lineTo(gripL.x+hc*10,gripL.y+hs*3);
    ctx.moveTo(gripR.x+Math.sign(hc)*2,gripR.y);ctx.lineTo(gripR.x-hc*10,gripR.y-hs*3);
  });
  strokePath('#5c696d',2.5,()=>{
    ctx.moveTo(gripL.x,gripL.y+5);ctx.quadraticCurveTo(hb.x-25,-160,8,-164);
    ctx.moveTo(gripR.x,gripR.y+5);ctx.quadraticCurveTo(hb.x+25,-158,12,-153);
  });

  ellipse(0,-100,27,15,'#364146','#a7b4b8',3);
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    strokePath('#bcc7ca',1.7,()=>{ctx.moveTo(Math.cos(a)*7,Math.sin(a)*5-100);ctx.lineTo(Math.cos(a)*22,Math.sin(a)*11-100);});
  }

  strokePath('#4a5458',6,()=>{
    ctx.moveTo(-5,-100);ctx.lineTo(pL.x,pL.y);
    ctx.moveTo(5,-100);ctx.lineTo(pR.x,pR.y);
  });
  ellipse(0,-100,7,7,'#d5dddf','#465358',2);

  drawFrontLeg(hipL,pL,1,true);
  drawFrontLeg(hipR,pR,-1,false);

  ctx.save();
  ctx.translate(0,bob);

  const scarfWave=Math.sin(t*7.5)*9;
  fillPath('#c93436',()=>{
    ctx.moveTo(-24,-326);
    ctx.bezierCurveTo(-68,-345,-88,-309+scarfWave*.3,-135,-325+scarfWave*.45);
    ctx.bezierCurveTo(-107,-298+scarfWave*.3,-75,-309,-34,-305);
    ctx.closePath();
  });
  fillPath('#e44b40',()=>{
    ctx.moveTo(-20,-317);
    ctx.bezierCurveTo(-64,-315,-89,-283+scarfWave*.35,-124,-291+scarfWave*.45);
    ctx.bezierCurveTo(-87,-270+scarfWave*.25,-57,-293,-20,-302);
    ctx.closePath();
  });

  const bodyGrad=ctx.createRadialGradient(-26,-286,8,0,-244,124);
  bodyGrad.addColorStop(0,'#ffffff');
  bodyGrad.addColorStop(.55,'#f6f4ed');
  bodyGrad.addColorStop(1,'#ccd8db');
  ellipse(0,-245,87,92,bodyGrad,'rgba(150,168,173,.48)',1.5);

  ellipse(0,-220,57,52,'rgba(223,230,227,.48)');
  ctx.save();
  ctx.globalAlpha=.34;
  strokePath('#a7b9be',2,()=>{
    ctx.moveTo(-63,-233);ctx.quadraticCurveTo(-46,-219,-55,-200);
    ctx.moveTo(61,-230);ctx.quadraticCurveTo(46,-215,54,-198);
    ctx.moveTo(-38,-175);ctx.quadraticCurveTo(-25,-166,-15,-176);
    ctx.moveTo(28,-174);ctx.quadraticCurveTo(39,-164,49,-176);
  });
  ctx.restore();

  drawFrontWing(-1,gripL,bob,t);
  drawFrontWing(1,gripR,bob,t);

  const hx=Math.sin(steer)*12;
  const hy=-358;

  strokePath('#efeee8',54,()=>{
    ctx.moveTo(0,-306);ctx.quadraticCurveTo(-5,-332,hx,-345);
  });
  strokePath('rgba(187,201,204,.45)',10,()=>{
    ctx.moveTo(9,-306);ctx.quadraticCurveTo(7,-329,hx+7,-344);
  });

  const crest=Math.sin(t*8)*3;
  strokePath('#f2f2ed',7,()=>{
    ctx.moveTo(hx-18,hy-34);ctx.quadraticCurveTo(hx-32,hy-54,hx-26+crest,hy-66);
    ctx.moveTo(hx-5,hy-40);ctx.quadraticCurveTo(hx-9,hy-63,hx-2+crest,hy-72);
    ctx.moveTo(hx+9,hy-38);ctx.quadraticCurveTo(hx+12,hy-59,hx+22+crest,hy-64);
  });

  const headGrad=ctx.createRadialGradient(hx-14,hy-19,4,hx,hy,55);
  headGrad.addColorStop(0,'#ffffff');
  headGrad.addColorStop(1,'#dfe5e2');
  ellipse(hx,hy,49,46,headGrad,'rgba(152,169,172,.45)',1.3);

  const tipX=hx+Math.sin(steer)*17;
  const tipY=hy+122;

  const pouch=ctx.createLinearGradient(hx,hy+5,tipX,tipY);
  pouch.addColorStop(0,'#ffc766');
  pouch.addColorStop(.58,'#f5a641');
  pouch.addColorStop(1,'#df832d');
  fillPath(pouch,()=>{
    ctx.moveTo(hx-20,hy+7);
    ctx.bezierCurveTo(hx-32,hy+45,hx-22,hy+88,tipX,tipY);
    ctx.bezierCurveTo(hx+25,hy+89,hx+33,hy+44,hx+20,hy+7);
    ctx.quadraticCurveTo(hx,hy+21,hx-20,hy+7);
    ctx.closePath();
  },'#cb7929',1.7);

  const bill=ctx.createLinearGradient(hx,hy,tipX,tipY);
  bill.addColorStop(0,'#ffd06b');
  bill.addColorStop(1,'#ed9834');
  fillPath(bill,()=>{
    ctx.moveTo(hx-13,hy+1);
    ctx.quadraticCurveTo(tipX-4,hy+58,tipX,tipY);
    ctx.quadraticCurveTo(hx+17,hy+56,hx+13,hy+1);
    ctx.quadraticCurveTo(hx,hy+14,hx-13,hy+1);
    ctx.closePath();
  },'#ce7d2a',1.2);

  strokePath('rgba(255,236,174,.7)',2,()=>{
    ctx.moveTo(hx-7,hy+10);ctx.quadraticCurveTo(tipX-3,hy+62,tipX,tipY-5);
  });
  strokePath('rgba(163,85,28,.55)',1.4,()=>{
    ctx.moveTo(hx-18,hy+15);ctx.quadraticCurveTo(hx,hy+25,hx+18,hy+15);
    ctx.moveTo(hx-16,hy+48);ctx.quadraticCurveTo(hx-14,hy+83,tipX,tipY-8);
    ctx.moveTo(hx+16,hy+47);ctx.quadraticCurveTo(hx+15,hy+79,tipX,tipY-9);
  });
  ellipse(tipX,tipY-1,5,6,'#c67128');
  ellipse(hx-6,hy+20,5,1.8,'rgba(146,77,27,.6)',null,0,-.3);
  ellipse(hx+6,hy+20,5,1.8,'rgba(146,77,27,.6)',null,0,.3);

  const open=eyeOpen(t);
  const look=Math.cos(s)*2.1;
  for(const side of [-1,1]){
    const ex=hx+side*20, ey=hy-9;
    ellipse(ex,ey,12,12,'#efd18a');
    if(open>.3){
      ellipse(ex,ey,8,8*open,'#fffdf4');
      ellipse(ex+look,ey,5,5.3*open,'#18262c');
      ellipse(ex+look+1.6,ey-1.8,1.6,1.7*open,'#fff');
    }else{
      strokePath('#554633',2.4,()=>{ctx.moveTo(ex-7,ey);ctx.quadraticCurveTo(ex,ey+4,ex+7,ey);});
    }
  }
  strokePath('rgba(110,103,80,.5)',2,()=>{
    ctx.moveTo(hx-30,hy-24);ctx.quadraticCurveTo(hx-20,hy-29,hx-11,hy-24);
    ctx.moveTo(hx+11,hy-24);ctx.quadraticCurveTo(hx+21,hy-29,hx+30,hy-24);
  });

  fillPath('#d93e39',()=>{
    ctx.moveTo(hx-30,-328);ctx.quadraticCurveTo(hx,-338,hx+30,-328);
    ctx.lineTo(hx+27,-315);ctx.quadraticCurveTo(hx,-323,hx-28,-314);ctx.closePath();
  });
  ellipse(hx-30,-319,10,11,'#ed574b');
  strokePath('rgba(255,255,255,.28)',2,()=>{ctx.moveTo(hx-18,-327);ctx.quadraticCurveTo(hx,-331,hx+17,-326);});

  ctx.restore();
  ctx.restore();
}

function drawFront(t,alpha){
  if(alpha<=0)return;
  ctx.save();
  ctx.globalAlpha=alpha;

  const ft=Math.max(0,t-4.35);
  const s=.35+ft*1.42;
  const bikeX=640+185*Math.sin(s);
  const yaw=.42*Math.cos(s);
  const steer=.72*Math.cos(s);
  const roll=.115*Math.cos(s);
  const crank=t*TAU*1.02+.35;
  const wheelAng=t*330/82;

  drawFrontBackground(ft,bikeX,s,t);
  drawFrontBike(t,crank,wheelAng,yaw,steer,roll,s);

  ctx.restore();
}

/* ------------------------- composition ------------------------- */

function render(t){
  ctx.clearRect(0,0,W,H);
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality='high';

  const mix=smooth(4.35,4.9,t);
  if(t<4.9)drawSide(t,1-mix);
  if(t>4.35)drawFront(t,mix);

  const v=ctx.createRadialGradient(640,350,245,640,360,760);
  v.addColorStop(0,'rgba(0,0,0,0)');
  v.addColorStop(.78,'rgba(0,0,0,.025)');
  v.addColorStop(1,'rgba(7,20,26,.18)');
  ctx.fillStyle=v;
  ctx.fillRect(0,0,W,H);

  const top=ctx.createLinearGradient(0,0,0,80);
  top.addColorStop(0,'rgba(255,255,255,.07)');
  top.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=top;
  ctx.fillRect(0,0,W,80);
}

let startTime=null;
function frame(now){
  if(startTime===null)startTime=now;
  const t=Math.min(10,(now-startTime)/1000);
  render(t);
  if(t<10)requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
</script>
</body>
</html>
```