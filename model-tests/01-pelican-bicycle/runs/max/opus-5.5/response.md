```html
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Pelican Riding a Bicycle</title>
<style>
html,body{margin:0;padding:0;background:#000;overflow:hidden}
canvas{display:block;margin:0 auto}
</style>
</head>
<body>
<canvas id="c" width="1280" height="720"></canvas>
<script>
const W=1280,H=720,TAU=Math.PI*2;
const cv=document.getElementById('c');
const ctx=cv.getContext('2d');
const off=document.createElement('canvas');off.width=W;off.height=H;
const offx=off.getContext('2d');

function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function ease(x){x=clamp(x,0,1);return x*x*(3-2*x);}
function mod(a,b){return ((a%b)+b)%b;}
function rnd(i){let x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x);}
function line(c,a,b){c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();}
function circle(c,x,y,r){c.beginPath();c.arc(x,y,r,0,TAU);c.fill();}
function ell(c,x,y,rx,ry,rot){c.beginPath();c.ellipse(x,y,Math.max(rx,0.01),Math.max(ry,0.01),rot||0,0,TAU);}

function theta(t){return TAU*1.0*t+0.8;}      // crank angle
function wheelAng(t){return TAU*1.5*t;}       // wheel angle

function ik(h,p,a,b){
  const dx=p[0]-h[0],dy=p[1]-h[1];
  let d=Math.hypot(dx,dy);d=clamp(d,Math.abs(a-b)+1,a+b-0.1);
  const base=Math.atan2(dy,dx);
  const off=Math.acos(clamp((a*a+d*d-b*b)/(2*a*d),-1,1));
  const k1=[h[0]+a*Math.cos(base-off),h[1]+a*Math.sin(base-off)];
  const k2=[h[0]+a*Math.cos(base+off),h[1]+a*Math.sin(base+off)];
  return k1[0]>k2[0]?k1:k2;
}

function cloud(c,x,y,s){
  c.fillStyle='rgba(255,255,255,0.92)';
  circle(c,x,y,30*s);circle(c,x+35*s,y-12*s,36*s);circle(c,x+75*s,y,28*s);circle(c,x+38*s,y+10*s,30*s);
}
function tree(c,x,y,s,seed){
  const cols=['#3f8f45','#4aa04c','#357d3c','#58a84f'];
  c.fillStyle='#7a5232';c.fillRect(x-9*s,y-95*s,18*s,95*s);
  c.fillStyle=cols[Math.floor(rnd(seed)*4)];
  circle(c,x,y-125*s,55*s);circle(c,x-38*s,y-100*s,40*s);circle(c,x+38*s,y-100*s,40*s);circle(c,x,y-170*s,40*s);
  c.fillStyle='rgba(255,255,255,0.12)';circle(c,x-15*s,y-150*s,22*s);
}

/* ================= SIDE VIEW ================= */
function wheelSide(c,x,y,R,ang){
  c.save();c.translate(x,y);
  c.strokeStyle='#1d1d1d';c.lineWidth=8;c.beginPath();c.arc(0,0,R,0,TAU);c.stroke();
  c.strokeStyle='#9a9a9a';c.lineWidth=2.5;c.beginPath();c.arc(0,0,R-6,0,TAU);c.stroke();
  c.rotate(ang);
  c.strokeStyle='#cfcfcf';c.lineWidth=1.8;
  for(let i=0;i<8;i++){const a=i*TAU/8;line(c,[0,0],[Math.cos(a)*(R-6),Math.sin(a)*(R-6)]);}
  c.fillStyle='#ff7a1a';c.save();c.rotate(0.2);c.fillRect(R*0.45,-3,12,6);c.restore();
  c.fillStyle='#555';circle(c,0,0,6);c.fillStyle='#ddd';circle(c,0,0,2.5);
  c.restore();
}
function drawLegSide(c,hip,ped,far){
  const k=ik(hip,ped,64,70);
  c.lineCap='round';
  c.strokeStyle=far?'#cfcfcf':'#f6f6f6';c.lineWidth=13;line(c,hip,k);
  c.strokeStyle=far?'#c46a1c':'#f39a2e';c.lineWidth=6;line(c,k,ped);
  c.fillStyle=far?'#c46a1c':'#f39a2e';
  c.beginPath();c.moveTo(ped[0]-6,ped[1]-4);c.lineTo(ped[0]+20,ped[1]-3);c.lineTo(ped[0]+19,ped[1]+4);c.lineTo(ped[0]-4,ped[1]+3);c.closePath();c.fill();
  c.strokeStyle='rgba(120,50,0,0.6)';c.lineWidth=1;
  line(c,[ped[0]-2,ped[1]],[ped[0]+18,ped[1]-2]);line(c,[ped[0]-2,ped[1]],[ped[0]+18,ped[1]+2]);
}
function drawSideRig(c,th,wa,t){
  const R=68,rear=[-105,-68],front=[105,-68],bb=[-5,-58],sc=[-40,-150],ht=[80,-158],hb=[88,-128];
  const bob=1.6*Math.sin(2*th);
  const p1=[bb[0]+22*Math.cos(th),bb[1]+22*Math.sin(th)];
  const p2=[bb[0]+22*Math.cos(th+Math.PI),bb[1]+22*Math.sin(th+Math.PI)];
  const hip=[-42,-166+bob];
  c.lineCap='round';c.lineJoin='round';
  // far crank & leg
  c.strokeStyle='#555';c.lineWidth=5;line(c,bb,p2);
  c.fillStyle='#333';c.fillRect(p2[0]-8,p2[1]-2,16,5);
  drawLegSide(c,hip,p2,true);
  // wheels
  wheelSide(c,rear[0],rear[1],R,wa);
  wheelSide(c,front[0],front[1],R,wa);
  // chain
  c.strokeStyle='#444';c.lineWidth=2;
  line(c,[bb[0],bb[1]-14],[rear[0],rear[1]-7]);line(c,[bb[0],bb[1]+14],[rear[0],rear[1]+7]);
  // frame
  c.strokeStyle='#d6362f';c.lineWidth=7;
  line(c,rear,bb);line(c,rear,sc);line(c,bb,sc);line(c,sc,ht);line(c,bb,hb);
  c.lineWidth=10;line(c,ht,hb);
  c.strokeStyle='#bdbdbd';c.lineWidth=5;line(c,hb,front);
  // seat post & saddle
  c.strokeStyle='#999';c.lineWidth=5;line(c,sc,[-46,-162]);
  c.fillStyle='#222';ell(c,-46,-165,20,5,0);c.fill();
  // stem & bar
  c.strokeStyle='#888';c.lineWidth=5;line(c,ht,[76,-182]);
  c.strokeStyle='#333';c.lineWidth=5;line(c,[76,-182],[100,-184]);
  c.strokeStyle='#111';c.lineWidth=8;line(c,[92,-184],[104,-184]);
  // lamp
  c.fillStyle='#fff3a0';ell(c,98,-150,7,6,0);c.fill();c.strokeStyle='#777';c.lineWidth=2;c.stroke();
  // chainring
  c.strokeStyle='#666';c.lineWidth=3;c.beginPath();c.arc(bb[0],bb[1],14,0,TAU);c.stroke();
  c.fillStyle='#888';circle(c,rear[0],rear[1],7);
  // near crank & leg
  c.strokeStyle='#3a3a3a';c.lineWidth=6;line(c,bb,p1);
  c.fillStyle='#222';circle(c,bb[0],bb[1],5);
  c.fillStyle='#333';c.fillRect(p1[0]-8,p1[1]-2,16,5);
  drawLegSide(c,hip,p1,false);
  // ---- pelican upper body ----
  c.save();
  c.translate(hip[0],hip[1]);c.rotate(0.03*Math.sin(2*th+0.6));c.translate(-hip[0],-hip[1]);
  c.translate(0,bob);
  // tail
  c.fillStyle='#d8d8d8';c.beginPath();c.moveTo(-70,-200);c.lineTo(-104,-190);c.lineTo(-72,-178);c.closePath();c.fill();
  // body
  let g=c.createLinearGradient(0,-250,0,-160);g.addColorStop(0,'#ffffff');g.addColorStop(1,'#d5d5d5');
  c.fillStyle=g;ell(c,-20,-205,64,42,-0.35);c.fill();
  c.strokeStyle='rgba(0,0,0,0.12)';c.lineWidth=2;c.stroke();
  // folded wing
  c.fillStyle='#e6e6e6';ell(c,-30,-210,44,22,-0.3);c.fill();
  c.fillStyle='#2b2b2b';
  c.beginPath();c.moveTo(-60,-198);c.lineTo(-92,-192);c.lineTo(-62,-188);c.closePath();c.fill();
  c.beginPath();c.moveTo(-58,-204);c.lineTo(-88,-204);c.lineTo(-60,-196);c.closePath();c.fill();
  // arm/wing to handlebar
  c.strokeStyle='#bfbfbf';c.lineWidth=19;
  c.beginPath();c.moveTo(0,-224);c.quadraticCurveTo(58,-205,96,-186-bob);c.stroke();
  c.strokeStyle='#f6f6f6';c.lineWidth=15;
  c.beginPath();c.moveTo(0,-224);c.quadraticCurveTo(58,-205,96,-186-bob);c.stroke();
  c.fillStyle='#222';circle(c,98,-185-bob,8);
  c.beginPath();c.moveTo(92,-190-bob);c.lineTo(112,-186-bob);c.lineTo(94,-180-bob);c.closePath();c.fill();
  // neck
  const nod=1.5*Math.sin(2*th+1.2);
  c.strokeStyle='#cfcfcf';c.lineWidth=25;
  c.beginPath();c.moveTo(25,-230);c.bezierCurveTo(70,-262,0,-292,32,-318+nod);c.stroke();
  c.strokeStyle='#fbfbfb';c.lineWidth=21;
  c.beginPath();c.moveTo(25,-230);c.bezierCurveTo(70,-262,0,-292,32,-318+nod);c.stroke();
  // head
  c.save();c.translate(0,nod);
  c.fillStyle='#fdfdfd';circle(c,36,-322,20);
  c.fillStyle='#f3e6a4';c.beginPath();c.moveTo(22,-334);c.lineTo(12,-346);c.lineTo(30,-340);c.closePath();c.fill();
  // pouch
  c.fillStyle='#f7c86a';c.strokeStyle='#d99a3a';c.lineWidth=1.5;
  c.beginPath();c.moveTo(50,-318);c.quadraticCurveTo(100,-268,146,-302);c.lineTo(50,-322);c.closePath();c.fill();c.stroke();
  // upper mandible
  c.fillStyle='#f29d35';
  c.beginPath();c.moveTo(46,-331);c.lineTo(148,-308);c.quadraticCurveTo(156,-304,150,-299);c.lineTo(50,-317);c.closePath();c.fill();
  c.strokeStyle='rgba(150,70,0,0.5)';c.lineWidth=1.2;line(c,[54,-326],[140,-306]);
  // eye
  c.fillStyle='#fff';circle(c,41,-327,5);c.fillStyle='#111';circle(c,41,-327,3.4);
  c.fillStyle='#fff';circle(c,42.2,-328.2,1.1);
  c.restore();
  c.restore();
}
function drawSide(c,t){
  const th=theta(t),wa=wheelAng(t),dist=wa*68;
  const z=1+0.07*ease(t/4.8);
  c.save();
  c.translate(640,560);c.scale(z,z);c.translate(-640,-560);
  let g=c.createLinearGradient(0,0,0,520);g.addColorStop(0,'#6ec6ff');g.addColorStop(1,'#e2f5ff');
  c.fillStyle=g;c.fillRect(-100,-100,W+200,H+200);
  c.fillStyle='rgba(255,244,190,0.95)';circle(c,1060,110,48);
  c.fillStyle='rgba(255,244,190,0.25)';circle(c,1060,110,80);
  for(let i=0;i<5;i++){const x=mod(i*360+80-dist*0.04,1800)-250;cloud(c,x,70+(i%3)*45,1+(i%2)*0.3);}
  // far hills
  c.fillStyle='#a6d3a6';c.beginPath();c.moveTo(-100,520);
  for(let x=-100;x<=W+100;x+=20){const q=x+dist*0.1;c.lineTo(x,410-40*Math.sin(q*0.005)-25*Math.sin(q*0.013+1));}
  c.lineTo(W+100,520);c.closePath();c.fill();
  // mid hills
  c.fillStyle='#86c375';c.beginPath();c.moveTo(-100,520);
  for(let x=-100;x<=W+100;x+=20){const q=x+dist*0.22;c.lineTo(x,465-25*Math.sin(q*0.008+2)-15*Math.sin(q*0.019));}
  c.lineTo(W+100,520);c.closePath();c.fill();
  // trees
  const to=dist*0.45,f0=Math.floor(to/260);
  for(let k=-2;k<8;k++){const idx=f0+k;const x=idx*260-to+rnd(idx)*90;tree(c,x,528,0.8+rnd(idx+3)*0.4,idx);}
  // grass & road
  c.fillStyle='#69b04f';c.fillRect(-100,520,W+200,300);
  c.fillStyle='#6a6e75';c.fillRect(-100,565,W+200,125);
  c.fillStyle='#ebe6da';c.fillRect(-100,557,W+200,9);
  c.fillStyle='#575b61';c.fillRect(-100,686,W+200,5);
  c.fillStyle='#f4f4ee';
  const dofs=mod(dist,160);for(let x=-dofs-160;x<W+200;x+=160)c.fillRect(x,656,80,6);
  // bike
  const bx=590+18*Math.sin(t*0.9);
  c.fillStyle='rgba(0,0,0,0.22)';ell(c,bx,628,230,11,0);c.fill();
  c.save();c.translate(bx,626+Math.sin(t*21)*0.6);c.scale(1.22,1.22);drawSideRig(c,th,wa,t);c.restore();
  // foreground grass
  c.fillStyle='#4f9a3c';c.fillRect(-100,691,W+200,60);
  const fo=dist*1.25,ff=Math.floor(fo/90);
  c.fillStyle='#3f8a30';
  for(let k=-2;k<18;k++){const idx=ff+k;const x=idx*90-fo+rnd(idx)*40;
    c.beginPath();c.moveTo(x-10,725);c.lineTo(x-4,698-rnd(idx+1)*14);c.lineTo(x,725);c.lineTo(x+5,700-rnd(idx+2)*14);c.lineTo(x+10,725);c.closePath();c.fill();}
  c.restore();
}

/* ================= FRONT VIEW ================= */
function wheelFront(c,cx,cy,R,yaw,ang){
  const sy=Math.sin(yaw),rx=Math.max(R*Math.abs(sy),0.5);
  c.save();c.translate(cx,cy);
  c.strokeStyle='#1d1d1d';c.lineWidth=11;ell(c,0,0,rx,R,0);c.stroke();
  c.strokeStyle='#a8a8a8';c.lineWidth=2;ell(c,0,0,rx*0.92,R-6,0);c.stroke();
  c.strokeStyle='#d0d0d0';c.lineWidth=1.6;
  for(let i=0;i<8;i++){const a=ang+i*TAU/8;line(c,[0,0],[(R-6)*Math.cos(a)*sy,(R-6)*Math.sin(a)]);}
  const ra=ang+0.2;c.fillStyle='#ff7a1a';circle(c,R*0.5*Math.cos(ra)*sy,R*0.5*Math.sin(ra),4);
  c.fillStyle='#555';ell(c,0,0,Math.max(6*Math.abs(Math.cos(yaw)),3),6,0);c.fill();
  c.restore();
}
function drawLegFront(c,sgn,a,bob){
  const hipS=[-42,-166+bob];
  const pedS=[-5+22*Math.cos(a),-58+22*Math.sin(a)];
  const k=ik(hipS,pedS,64,70);
  const kr=[k[0]-hipS[0],k[1]-hipS[1]],pr=[pedS[0]-hipS[0],pedS[1]-hipS[1]];
  const hy=-172+bob;
  const map=v=>hy+v[1]*0.93+v[0]*0.1;
  const hip=[sgn*22,hy];
  const knee=[sgn*(27+Math.max(0,kr[0])*0.2),map(kr)];
  const ped=[sgn*36,map(pr)];
  const fw=1+0.15*Math.cos(a)/1;
  c.lineCap='round';
  c.strokeStyle='#3a3a3a';c.lineWidth=5;line(c,[sgn*20,-68],ped);
  c.fillStyle='#2a2a2a';c.fillRect(ped[0]-9,ped[1]-2,18,5);
  c.strokeStyle='#e9e9e9';c.lineWidth=15;line(c,hip,knee);
  c.strokeStyle='#f39a2e';c.lineWidth=6;line(c,knee,ped);
  c.fillStyle='#f39a2e';
  c.beginPath();c.moveTo(ped[0],ped[1]-5);c.lineTo(ped[0]-13*fw,ped[1]+7*fw);c.quadraticCurveTo(ped[0],ped[1]+11*fw,ped[0]+13*fw,ped[1]+7*fw);c.closePath();c.fill();
  c.strokeStyle='rgba(120,50,0,0.6)';c.lineWidth=1;
  line(c,[ped[0],ped[1]-3],[ped[0]-9,ped[1]+7]);line(c,[ped[0],ped[1]-3],[ped[0]+9,ped[1]+7]);
}
function drawFrontRig(c,th,wa,yf,psi,t){
  const R=80,bob=1.6*Math.sin(2*th);
  c.lineCap='round';c.lineJoin='round';
  // rear wheel
  const rwx=-70*Math.sin(psi),rwy=-26-R*0.84;
  c.save();c.translate(rwx,-26);c.scale(0.84,0.84);wheelFront(c,0,-R,R,psi,wa);c.restore();
  c.strokeStyle='#b52a24';c.lineWidth=5;
  line(c,[rwx-5,rwy],[-8,-150]);line(c,[rwx+5,rwy],[8,-150]);
  line(c,[rwx-5,rwy],[-10,-68]);line(c,[rwx+5,rwy],[10,-68]);
  // seat tube, down tube
  c.strokeStyle='#d6362f';c.lineWidth=8;line(c,[0,-68],[0,-165]);line(c,[0,-68],[0,-190]);
  c.fillStyle='#666';ell(c,13,-68,3,15,0);c.fill();
  // legs (back one first)
  const legs=[[-1,th],[1,th+Math.PI]];
  legs.sort((A,B)=>Math.cos(A[1])-Math.cos(B[1]));
  for(const L of legs)drawLegFront(c,L[0],L[1],bob);
  // body
  c.save();c.translate(0,bob);c.rotate(0.02*Math.sin(2*th));
  let g=c.createRadialGradient(-18,-265,10,0,-236,82);g.addColorStop(0,'#ffffff');g.addColorStop(1,'#d3d3d3');
  c.fillStyle=g;ell(c,0,-236,64,72,0);c.fill();
  c.strokeStyle='rgba(0,0,0,0.12)';c.lineWidth=2;c.stroke();
  c.fillStyle='rgba(245,230,200,0.6)';ell(c,0,-225,34,45,0);c.fill();
  c.restore();
  // front wheel
  wheelFront(c,0,-R,R,yf,wa);
  // fork
  const cy=Math.cos(yf);
  c.strokeStyle='#c4c4c4';c.lineWidth=5;
  line(c,[-14*cy,-184],[-7*cy,-R]);line(c,[14*cy,-184],[7*cy,-R]);
  c.lineWidth=8;line(c,[-15*cy,-186],[15*cy,-186]);
  c.strokeStyle='#d6362f';c.lineWidth=12;line(c,[0,-188],[0,-208]);
  // lamp (moves with steering)
  const lx=24*Math.sin(yf);
  c.fillStyle='rgba(255,245,170,0.35)';circle(c,lx,-196,16);
  c.fillStyle='#fff6b0';circle(c,lx,-196,9);c.strokeStyle='#777';c.lineWidth=2.5;c.beginPath();c.arc(lx,-196,9,0,TAU);c.stroke();
  // handlebar
  const hy=-214+bob*0.3,s=Math.sin(yf);
  const rE=[72*cy,hy-72*s*0.3],lE=[-72*cy,hy+72*s*0.3];
  c.strokeStyle='#888';c.lineWidth=6;line(c,[0,-206],[0,hy]);
  c.strokeStyle='#3a3a3a';c.lineWidth=6;
  c.beginPath();c.moveTo(lE[0],lE[1]);c.quadraticCurveTo(0,hy-6,rE[0],rE[1]);c.stroke();
  c.strokeStyle='#111';
  c.lineWidth=10*(1-0.25*s);line(c,[rE[0]*0.75,rE[1]+(hy-rE[1])*0.25],rE);
  c.lineWidth=10*(1+0.25*s);line(c,[lE[0]*0.75,lE[1]+(hy-lE[1])*0.25],lE);
  c.fillStyle='#f2c230';circle(c,rE[0]*0.5,(rE[1]+hy)/2-6,6);
  // wings to grips
  for(const sg of [-1,1]){
    const gp=sg>0?rE:lE;
    const sh=[sg*50,-262+bob];
    c.strokeStyle='#bdbdbd';c.lineWidth=23;
    c.beginPath();c.moveTo(sh[0],sh[1]);c.quadraticCurveTo(sg*102,-252,gp[0],gp[1]);c.stroke();
    c.strokeStyle='#f7f7f7';c.lineWidth=18;
    c.beginPath();c.moveTo(sh[0],sh[1]);c.quadraticCurveTo(sg*102,-252,gp[0],gp[1]);c.stroke();
    c.fillStyle='#222';circle(c,gp[0],gp[1],10);
    c.beginPath();c.moveTo(gp[0]-sg*2,gp[1]-8);c.lineTo(gp[0]+sg*16,gp[1]+6);c.lineTo(gp[0]+sg*2,gp[1]+9);c.closePath();c.fill();
  }
  // neck & head
  const hx=12*Math.sin(yf),hb=bob*1.3+1.2*Math.sin(2*th+1.2);
  c.strokeStyle='#cfcfcf';c.lineWidth=31;
  c.beginPath();c.moveTo(0,-290+bob);c.quadraticCurveTo(hx*0.3-14,-335,hx,-372+hb);c.stroke();
  c.strokeStyle='#fbfbfb';c.lineWidth=27;
  c.beginPath();c.moveTo(0,-290+bob);c.quadraticCurveTo(hx*0.3-14,-335,hx,-372+hb);c.stroke();
  c.save();c.translate(0,hb);
  c.fillStyle='#fdfdfd';circle(c,hx,-378,27);
  c.strokeStyle='rgba(0,0,0,0.12)';c.lineWidth=2;c.beginPath();c.arc(hx,-378,27,0,TAU);c.stroke();
  c.fillStyle='#f3e6a4';c.beginPath();c.moveTo(hx-6,-402);c.lineTo(hx+2,-418);c.lineTo(hx+8,-401);c.closePath();c.fill();
  const tipx=hx+34*Math.sin(yf*0.9);
  c.fillStyle='#f6c56a';c.strokeStyle='#d99a3a';c.lineWidth=1.5;
  c.beginPath();c.moveTo(hx-12,-370);c.quadraticCurveTo((hx+tipx)/2-28,-312,tipx-3,-272);
  c.lineTo(tipx+3,-272);c.quadraticCurveTo((hx+tipx)/2+28,-312,hx+12,-370);c.closePath();c.fill();c.stroke();
  c.fillStyle='#f29d35';
  c.beginPath();c.moveTo(hx-8,-373);c.lineTo(tipx-5,-277);c.quadraticCurveTo(tipx,-266,tipx+5,-277);c.lineTo(hx+8,-373);c.closePath();c.fill();
  c.strokeStyle='rgba(150,70,0,0.5)';c.lineWidth=1.2;line(c,[hx,-370],[tipx,-280]);
  for(const e of [-1,1]){
    c.fillStyle='#fff';circle(c,hx+e*14,-386,5.5);c.fillStyle='#111';circle(c,hx+e*14+Math.sin(yf)*1.5,-386,3.6);
    c.fillStyle='#fff';circle(c,hx+e*14+1.2,-387.4,1.1);
  }
  c.restore();
}
function drawFront(c,t){
  const tt=t-4.8,th=theta(t),wa=wheelAng(t);
  const p=1.85*tt,A=230;
  const X=A*Math.sin(p);
  const psi=0.42*Math.cos(p),steer=-0.34*Math.sin(p),yf=psi+steer,lean=-0.15*Math.sin(p);
  const camX=0.45*X,HZ=300;
  const proj=(x,z)=>[640+(x-camX)/z,HZ+350/z];
  let g=c.createLinearGradient(0,0,0,HZ);g.addColorStop(0,'#6ec6ff');g.addColorStop(1,'#e2f5ff');
  c.fillStyle=g;c.fillRect(0,0,W,HZ+2);
  c.fillStyle='rgba(255,244,190,0.95)';circle(c,1050-camX*0.02,95,42);
  for(let i=0;i<4;i++)cloud(c,mod(i*380+100-camX*0.05+tt*12,1700)-200,60+(i%2)*50,0.9);
  c.fillStyle='#a6d3a6';c.beginPath();c.moveTo(0,HZ+1);
  for(let x=0;x<=W;x+=20){const q=x+camX*0.05;c.lineTo(x,HZ-30-22*Math.sin(q*0.007)-14*Math.sin(q*0.017+1));}
  c.lineTo(W,HZ+1);c.closePath();c.fill();
  c.fillStyle='#6cb352';c.fillRect(0,HZ,W,H-HZ);
  const v=1.6,sp=1.1,o=mod(v*tt,sp);
  c.fillStyle='#5fa548';
  for(let i=0;i<60;i++){const z1=0.35+i*sp-o,z2=z1+sp/2;if(z1<0.3)continue;
    const y1=HZ+350/z2,y2=HZ+350/z1;c.fillRect(0,y1,W,y2-y1);}
  // road
  const quad=(a,b,cc,d)=>{c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.lineTo(cc[0],cc[1]);c.lineTo(d[0],d[1]);c.closePath();c.fill();};
  c.fillStyle='#62666d';quad(proj(-480,80),proj(480,80),proj(480,0.4),proj(-480,0.4));
  c.fillStyle='#f2f2ec';
  quad(proj(-462,80),proj(-448,80),proj(-448,0.4),proj(-462,0.4));
  quad(proj(448,80),proj(462,80),proj(462,0.4),proj(448,0.4));
  for(let i=0;i<50;i++){const z1=0.35+i*sp-o,z2=z1+0.45;if(z1<0.3||z1>60)continue;
    quad(proj(-6,z1),proj(6,z1),proj(6,z2),proj(-6,z2));}
  // trees
  const tsp=2.2,to=v*tt,tf=Math.floor(to/tsp),tofs=mod(to,tsp);
  const trees=[];
  for(let i=0;i<22;i++){const z=0.6+i*tsp-tofs;if(z<0.5)continue;const idx=i+tf;
    for(const sd of [-1,1])trees.push([z,sd*(640+rnd(idx*3+sd)*320),idx*7+sd]);}
  trees.sort((a,b)=>b[0]-a[0]);
  for(const tr of trees){const pp=proj(tr[1],tr[0]);tree(c,pp[0],pp[1],1.9/tr[0],tr[2]);}
  // bike
  const bx=640+(X-camX);
  c.fillStyle='rgba(0,0,0,0.25)';ell(c,bx+lean*60,652,105,17,0);c.fill();
  c.save();c.translate(bx,650+Math.sin(t*21)*0.6);
  const sc=1.3+0.04*ease(tt/1.5);c.scale(sc,sc);c.rotate(lean);
  drawFrontRig(c,th,wa,yf,psi,t);c.restore();
}

/* ================= MAIN ================= */
function vignette(c){
  const g=c.createRadialGradient(640,360,300,640,360,820);
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,0.28)');
  c.fillStyle=g;c.fillRect(0,0,W,H);
}
function render(t){
  const FA=4.8,FB=5.15;
  ctx.globalAlpha=1;
  if(t<FA){drawSide(ctx,t);}
  else if(t<FB){
    drawSide(ctx,t);
    offx.clearRect(0,0,W,H);drawFront(offx,t);
    ctx.globalAlpha=ease((t-FA)/(FB-FA));ctx.drawImage(off,0,0);ctx.globalAlpha=1;
  } else drawFront(ctx,t);
  vignette(ctx);
}
const start=performance.now();
function loop(){
  let t=(performance.now()-start)/1000;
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