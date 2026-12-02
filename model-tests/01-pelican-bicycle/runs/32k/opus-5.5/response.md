```html
<!DOCTYPE html>
<html lang="zh">
<head>
<meta charset="UTF-8">
<title>鹈鹕骑自行车</title>
<style>
  html,body{margin:0;padding:0;background:#000;overflow:hidden;}
  canvas{display:block;margin:0 auto;}
</style>
</head>
<body>
<canvas id="c" width="1280" height="720"></canvas>
<script>
const cv=document.getElementById('c'), ctx=cv.getContext('2d');
const W=1280,H=720,TAU=Math.PI*2;
const CAD=1.05, GEAR=1.8;           // 踏频(圈/秒)、齿比
const off=document.createElement('canvas'); off.width=W; off.height=H;
const octx=off.getContext('2d');

function mod(a,n){return ((a%n)+n)%n;}
function ell(c,x,y,rx,ry,rot){c.beginPath();c.ellipse(x,y,Math.max(rx,0.1),Math.max(ry,0.1),rot||0,0,TAU);}
function circ(c,x,y,r){c.beginPath();c.arc(x,y,Math.max(r,0.1),0,TAU);}
function line(c,x1,y1,x2,y2){c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();}
function ik(hx,hy,px,py,L1,L2,dir){
  let dx=px-hx,dy=py-hy,d=Math.hypot(dx,dy);
  d=Math.min(d,L1+L2-0.01);
  const a=Math.acos(Math.max(-1,Math.min(1,(L1*L1+d*d-L2*L2)/(2*L1*d))));
  const phi=Math.atan2(dy,dx), k=phi-a*dir;
  return [hx+L1*Math.cos(k),hy+L1*Math.sin(k)];
}
function cloud(c,x,y,s){
  c.fillStyle='rgba(255,255,255,0.92)';
  circ(c,x,y,26*s);c.fill();circ(c,x+30*s,y-12*s,32*s);c.fill();
  circ(c,x+64*s,y,24*s);c.fill();ell(c,x+32*s,y+8*s,60*s,16*s);c.fill();
}
function tree(c,x,y,p,shade){
  c.fillStyle='#7a5330';c.fillRect(x-0.12*p,y-1.3*p,0.24*p,1.3*p);
  c.fillStyle=shade?'#3f8a3a':'#4d9e45';
  circ(c,x,y-2.2*p,1.0*p);c.fill();
  c.fillStyle=shade?'#4a9a42':'#5bb052';
  circ(c,x-0.6*p,y-1.7*p,0.75*p);c.fill();circ(c,x+0.6*p,y-1.75*p,0.75*p);c.fill();
}

/* ================= 侧面视角 ================= */
function wheelSide(c,x,y,R,a){
  c.save();c.translate(x,y);
  c.fillStyle='rgba(140,140,140,0.10)';circ(c,0,0,R-6);c.fill();
  c.strokeStyle='#c4cad0';c.lineWidth=1.4;c.beginPath();
  for(let i=0;i<18;i++){const g=a+i*TAU/18;c.moveTo(Math.cos(g)*5,Math.sin(g)*5);c.lineTo(Math.cos(g)*(R-7),Math.sin(g)*(R-7));}
  c.stroke();
  c.strokeStyle='#9aa1a8';c.lineWidth=4;circ(c,0,0,R-6);c.stroke();
  c.strokeStyle='#1c1c1f';c.lineWidth=9;circ(c,0,0,R-1);c.stroke();
  c.strokeStyle='#45454a';c.lineWidth=2;c.beginPath();
  for(let i=0;i<30;i++){const g=a+i*TAU/30;c.moveTo(Math.cos(g)*(R+3),Math.sin(g)*(R+3));c.lineTo(Math.cos(g)*(R-4),Math.sin(g)*(R-4));}
  c.stroke();
  // 反光片 & 气门芯（显示旋转）
  c.save();c.rotate(a);c.fillStyle='#ff9a1a';c.fillRect(R*0.5,-4,16,8);c.restore();
  c.fillStyle='#e8e8e8';circ(c,Math.cos(a+2.2)*(R-9),Math.sin(a+2.2)*(R-9),3);c.fill();
  c.fillStyle='#666';circ(c,0,0,7);c.fill();c.fillStyle='#bbb';circ(c,0,0,3);c.fill();
  c.restore();
}
function webFoot(c,x,y,dark){
  c.fillStyle=dark?'#c46f17':'#f39a2b';
  c.beginPath();c.moveTo(x-6,y-2);c.lineTo(x+24,y-3);c.lineTo(x+22,y+5);c.lineTo(x-4,y+6);c.closePath();c.fill();
}
function sideLeg(c,hip,ped,dark){
  const kn=ik(hip[0],hip[1],ped[0],ped[1],82,80,1);
  c.lineCap='round';
  c.strokeStyle=dark?'#cfcfcf':'#ffffff';c.lineWidth=18;
  line(c,hip[0],hip[1],(hip[0]+kn[0])/2,(hip[1]+kn[1])/2);
  c.strokeStyle=dark?'#c46f17':'#f39a2b';c.lineWidth=8;
  c.beginPath();c.moveTo((hip[0]+kn[0])/2,(hip[1]+kn[1])/2);c.lineTo(kn[0],kn[1]);c.lineTo(ped[0],ped[1]);c.stroke();
  webFoot(c,ped[0],ped[1]-4,dark);
}
function sidePedal(c,bb,ped,dark){
  c.lineCap='round';c.strokeStyle=dark?'#444':'#2b2b2e';c.lineWidth=6;line(c,bb[0],bb[1],ped[0],ped[1]);
  c.fillStyle=dark?'#333':'#111';c.fillRect(ped[0]-11,ped[1]-3,22,6);
}
function pelicanSide(c,bx,gy,theta,wa){
  c.save();c.translate(bx,gy);
  c.fillStyle='rgba(0,0,0,0.25)';ell(c,0,4,200,10);c.fill();
  wheelSide(c,-120,-78,78,wa);wheelSide(c,125,-78,78,wa);
  const bob=2.5*Math.sin(2*theta), sway=1.5*Math.sin(theta);
  const BB=[-10,-72], hip=[-36+sway*0.3,-198+bob];
  const pN=[BB[0]+32*Math.cos(theta),BB[1]+32*Math.sin(theta)];
  const pF=[BB[0]+32*Math.cos(theta+Math.PI),BB[1]+32*Math.sin(theta+Math.PI)];
  // 远侧腿与曲柄
  sidePedal(c,BB,pF,true);
  sideLeg(c,hip,pF,true);
  // 链条
  c.strokeStyle='#555';c.lineWidth=2;
  line(c,BB[0],BB[1]-17,-120,-78-9);line(c,BB[0],BB[1]+17,-120,-78+9);
  c.fillStyle='#9aa0a6';circ(c,BB[0],BB[1],18);c.fill();c.fillStyle='#666';circ(c,BB[0],BB[1],7);c.fill();
  // 车架
  c.lineCap='round';c.strokeStyle='#d8352a';c.lineWidth=8;
  c.beginPath();
  c.moveTo(-120,-78);c.lineTo(BB[0],BB[1]);c.lineTo(-42,-186);c.lineTo(-120,-78);
  c.moveTo(BB[0],BB[1]);c.lineTo(100,-158);c.moveTo(-42,-186);c.lineTo(92,-194);
  c.stroke();
  c.lineWidth=10;line(c,92,-196,100,-156);
  c.strokeStyle='#b0b6bc';c.lineWidth=6;line(c,100,-158,125,-78);
  c.strokeStyle='rgba(255,255,255,0.35)';c.lineWidth=2;line(c,-38,-188,88,-196);
  // 座垫、车把
  c.fillStyle='#1b1b1b';c.beginPath();c.moveTo(-70,-196);c.quadraticCurveTo(-45,-206,-18,-196);c.lineTo(-40,-188);c.closePath();c.fill();
  c.strokeStyle='#888';c.lineWidth=5;line(c,92,-196,86,-220);
  c.strokeStyle='#222';c.lineWidth=8;line(c,82,-221,112,-217);
  // 身体
  c.save();c.translate(sway,bob);
  c.fillStyle='#9a9a9a';c.beginPath();c.moveTo(-78,-258);c.lineTo(-118,-236);c.lineTo(-76,-226);c.closePath();c.fill();
  const g=c.createRadialGradient(-5,-262,10,-15,-245,85);g.addColorStop(0,'#ffffff');g.addColorStop(1,'#d9d9d9');
  c.fillStyle=g;ell(c,-15,-245,74,46,-0.15);c.fill();
  c.fillStyle='rgba(250,225,160,0.55)';ell(c,32,-262,24,20,-0.4);c.fill();
  c.restore();
  // 近侧腿与曲柄
  sideLeg(c,hip,pN,false);
  sidePedal(c,BB,pN,false);
  // 翅膀（握把）
  const grip=[108,-219];
  c.fillStyle='#ececec';c.strokeStyle='#bdbdbd';c.lineWidth=2;
  c.beginPath();c.moveTo(-40+sway,-272+bob);
  c.quadraticCurveTo(50+sway,-268+bob,grip[0],grip[1]-6);
  c.lineTo(grip[0]-2,grip[1]+6);
  c.quadraticCurveTo(40+sway,-226+bob,-45+sway,-236+bob);c.closePath();c.fill();c.stroke();
  c.fillStyle='#262626';
  c.beginPath();c.moveTo(62+sway,-246+bob);c.lineTo(grip[0]+6,grip[1]-4);c.lineTo(grip[0]+2,grip[1]+8);c.lineTo(70+sway,-232+bob);c.closePath();c.fill();
  c.strokeStyle='#cfcfcf';c.lineWidth=1.5;
  for(let i=0;i<3;i++)line(c,-20+i*25+sway,-262+bob+i*2,-10+i*25+sway,-240+bob+i*2);
  // 脖子与头
  const hb=bob*0.5;
  c.lineCap='round';
  c.strokeStyle='#c8c8c8';c.lineWidth=30;
  c.beginPath();c.moveTo(32,-268+bob);c.bezierCurveTo(85,-300+hb,35,-330+hb,62,-362+hb);c.stroke();
  c.strokeStyle='#ffffff';c.lineWidth=26;
  c.beginPath();c.moveTo(32,-268+bob);c.bezierCurveTo(85,-300+hb,35,-330+hb,62,-362+hb);c.stroke();
  c.fillStyle='#ffffff';circ(c,66,-368+hb,23);c.fill();
  c.fillStyle='#f3e19a';ell(c,58,-390+hb,14,6,-0.5);c.fill();
  // 喉囊
  const pj=3*Math.sin(2*theta+1);
  c.fillStyle='#f0803c';c.beginPath();c.moveTo(80,-362+hb);
  c.quadraticCurveTo(130,-318+hb+pj,198,-349+hb);c.lineTo(80,-366+hb);c.closePath();c.fill();
  // 上喙
  c.fillStyle='#f4bd3a';c.beginPath();c.moveTo(76,-382+hb);c.lineTo(200,-358+hb);
  c.quadraticCurveTo(210,-352+hb,200,-346+hb);c.lineTo(80,-362+hb);c.closePath();c.fill();
  c.strokeStyle='#d79a22';c.lineWidth=1.5;line(c,84,-372+hb,198,-354+hb);
  c.fillStyle='#d6402a';circ(c,201,-349+hb,4);c.fill();
  // 眼睛
  c.fillStyle='#f6b9a6';circ(c,72,-373+hb,6);c.fill();
  c.fillStyle='#111';circ(c,73,-373+hb,3.2);c.fill();
  c.fillStyle='#fff';circ(c,74,-374.5+hb,1.1);c.fill();
  c.restore();
}
function hills(c,offx,base,amp,col,f,seed){
  c.fillStyle=col;c.beginPath();c.moveTo(0,H);
  for(let x=0;x<=W;x+=10){const u=x+offx;
    c.lineTo(x,base-amp*(0.5+0.5*Math.sin(u*f+seed))-amp*0.4*Math.sin(u*f*2.3+seed*2));}
  c.lineTo(W,H);c.closePath();c.fill();
}
function sideView(c,t){
  const theta=t*TAU*CAD, wa=theta*GEAR, speed=GEAR*CAD*TAU*78, s=speed*t;
  let g=c.createLinearGradient(0,0,0,470);g.addColorStop(0,'#5cb2ea');g.addColorStop(1,'#dcf2ff');
  c.fillStyle=g;c.fillRect(0,0,W,H);
  c.fillStyle='rgba(255,250,210,0.9)';circ(c,1080,105,46);c.fill();
  for(let i=0;i<6;i++){cloud(c,mod(i*290-s*0.02-t*8,1740)-220,60+(i*53)%130,0.8+(i%3)*0.3);}
  hills(c,s*0.04,410,60,'#a8d0b4',0.0035,1);
  hills(c,s*0.12,455,40,'#7cb872',0.006,2);
  for(let i=0;i<10;i++){const x=mod(i*170-s*0.3,W+340)-170;tree(c,x,478,26+(i%3)*5,i%2);}
  c.fillStyle='#86c45c';c.fillRect(0,475,W,250);
  c.fillStyle='rgba(60,120,40,0.35)';
  for(let i=0;i<40;i++){const x=mod(i*67-s*0.55,W+60)-30;c.fillRect(x,500+(i*37)%60,18,4);}
  c.fillStyle='#5b5d63';c.fillRect(0,572,W,74);
  c.fillStyle='#e9e9e9';c.fillRect(0,575,W,4);c.fillRect(0,640,W,3);
  c.fillStyle='#f5d33c';for(let x=mod(-s,120)-120;x<W;x+=120)c.fillRect(x,618,60,5);
  c.fillStyle='#6aa847';c.fillRect(0,646,W,74);
  c.strokeStyle='#8a6038';c.lineWidth=5;line(c,0,672,W,672);line(c,0,698,W,698);
  c.fillStyle='#7a5330';
  for(let x=mod(-s*1.25,260)-260;x<W+20;x+=260){c.fillRect(x,650,16,70);c.fillStyle='#93683d';c.fillRect(x,650,16,6);c.fillStyle='#7a5330';}
  pelicanSide(c,610+30*Math.sin(t*0.7),612,theta,wa);
}

/* ================= 正面视角 ================= */
const HY=280,F=1200,CH=1.8,V=5,ZB=6;
function wheelFront(c,cx,cy,R,yaw,ang){
  const sy=Math.sin(yaw), ex=Math.abs(sy)*R, cw=Math.max(Math.cos(yaw),0.3);
  c.strokeStyle='rgba(200,205,210,0.9)';c.lineWidth=1.4;c.beginPath();
  for(let i=0;i<18;i++){const a=-ang+i*TAU/18;c.moveTo(cx,cy);c.lineTo(cx+Math.cos(a)*(R-7)*sy,cy-Math.sin(a)*(R-7));}
  c.stroke();
  c.strokeStyle='#9aa1a8';c.lineWidth=4;ell(c,cx,cy,ex*0.92,R-6);c.stroke();
  c.strokeStyle='#1c1c1f';c.lineWidth=12*cw+2;ell(c,cx,cy,ex,R);c.stroke();
  // 胎纹（朝向镜头的一面，随转动下移）
  c.strokeStyle='#55555b';c.lineWidth=2.2;c.beginPath();
  for(let i=0;i<30;i++){const a=-ang+i*TAU/30;if(Math.cos(a)<=0.05)continue;
    const px=cx+Math.cos(a)*R*sy, py=cy-Math.sin(a)*R, hw=(6*cw+1)*Math.cos(a);
    c.moveTo(px-hw,py);c.lineTo(px+hw,py);}
  c.stroke();
  // 反光片
  const ra=-ang, rf=Math.cos(ra);
  if(Math.abs(sy)>0.15||rf>0){c.fillStyle='#ff9a1a';circ(c,cx+rf*R*0.55*sy,cy-Math.sin(ra)*R*0.55,4);c.fill();}
  c.fillStyle='#666';ell(c,cx,cy,8*cw,8);c.fill();
}
function pelicanFront(c,x,y,theta,wa,psi,gam,lean){
  c.save();c.translate(x,y);
  c.fillStyle='rgba(0,0,0,0.25)';ell(c,-Math.sin(psi)*75,3,55+80*Math.abs(Math.sin(psi)),12);c.fill();
  c.rotate(lean);
  const k=0.9, bobS=2.5*Math.sin(2*theta), bob=bobS*k;
  const rx=-Math.sin(psi)*150;
  wheelFront(c,rx,-60,60,psi,wa);
  const sx=-Math.sin(psi)*105, bbx=-Math.sin(psi)*90, bby=-72*k;
  c.lineCap='round';c.strokeStyle='#d8352a';c.lineWidth=8;
  line(c,0,-140,bbx,bby);line(c,0,-170,sx,-168);line(c,sx,-168,bbx,bby);
  c.fillStyle='#1b1b1b';ell(c,sx,-176,16,7);c.fill();
  c.fillStyle='#9aa0a6';circ(c,bbx,bby,9);c.fill();
  // 腿与踏板
  const hipS=[-36,-198+bobS], cw=26*Math.cos(psi)+5;
  for(const side of [-1,1]){
    const th=side>0?theta:theta+Math.PI;
    const pS=[-10+32*Math.cos(th),-72+32*Math.sin(th)];
    const kS=ik(hipS[0],hipS[1],pS[0],pS[1],82,80,1);
    const fwd=Math.cos(th); // 踏板朝镜头的分量
    const hipF=[sx*0.8+side*24,hipS[1]*k];
    const kneeF=[hipF[0]+side*(10+(kS[0]-hipS[0])*0.32),kS[1]*k];
    const footF=[bbx+side*(cw+9),pS[1]*k];
    c.strokeStyle='#2b2b2e';c.lineWidth=6;line(c,bbx+side*cw,bby,footF[0],footF[1]);
    c.fillStyle='#111';const pw=20+4*fwd;c.fillRect(footF[0]-pw/2,footF[1]-3,pw,6);
    c.strokeStyle='#ffffff';c.lineWidth=18;line(c,hipF[0],hipF[1],(hipF[0]+kneeF[0])/2,(hipF[1]+kneeF[1])/2);
    c.strokeStyle='#f39a2b';c.lineWidth=8;c.beginPath();
    c.moveTo((hipF[0]+kneeF[0])/2,(hipF[1]+kneeF[1])/2);c.lineTo(kneeF[0],kneeF[1]);c.lineTo(footF[0],footF[1]-4);c.stroke();
    c.fillStyle='#f39a2b';const fs=1+0.15*fwd;
    c.beginPath();c.moveTo(footF[0]-12*fs,footF[1]+1);c.lineTo(footF[0]+12*fs,footF[1]+1);
    c.lineTo(footF[0]+7*fs,footF[1]-8);c.lineTo(footF[0]-7*fs,footF[1]-8);c.closePath();c.fill();
    c.strokeStyle='#c46f17';c.lineWidth=1.2;line(c,footF[0],footF[1]-7,footF[0],footF[1]+1);
  }
  // 身体
  const bc=[sx*0.6+1.5*Math.sin(theta),-224+bob];
  const g=c.createRadialGradient(bc[0]-10,bc[1]-15,8,bc[0],bc[1],70);
  g.addColorStop(0,'#ffffff');g.addColorStop(1,'#d6d6d6');
  c.fillStyle=g;ell(c,bc[0],bc[1],60,54);c.fill();
  c.fillStyle='rgba(250,225,160,0.55)';ell(c,bc[0],bc[1]-28,26,16);c.fill();
  // 前轮与前叉
  wheelFront(c,0,-70,70,gam,wa);
  const fc=Math.cos(gam);
  c.strokeStyle='#b0b6bc';c.lineWidth=5;
  line(c,10*fc,-70,8*fc,-138);line(c,-10*fc,-70,-8*fc,-138);
  c.lineWidth=7;line(c,-9*fc,-140,9*fc,-140);
  c.strokeStyle='#d8352a';c.lineWidth=11;line(c,0,-142,0,-170);
  c.strokeStyle='#888';c.lineWidth=6;line(c,0,-170,0,-188);
  // 车把（随转向旋转）
  const L=66, dy=L*Math.sin(gam)*0.28;
  const gR=[L*fc,-192-dy], gL=[-L*fc,-192+dy];
  c.strokeStyle='#c9ced3';c.lineWidth=6;line(c,gL[0],gL[1],gR[0],gR[1]);
  c.strokeStyle='#1d1d1d';const sR=1-0.18*Math.sin(gam), sL=1+0.18*Math.sin(gam);
  c.lineWidth=11*sR;line(c,gR[0]*0.72,gR[1]+(-192-gR[1])*0.28,gR[0],gR[1]);
  c.lineWidth=11*sL;line(c,gL[0]*0.72,gL[1]+(-192-gL[1])*0.28,gL[0],gL[1]);
  c.fillStyle='#444';circ(c,0,-190,5);c.fill();
  // 翅膀握把
  for(const [gp,side,sc] of [[gL,-1,sL],[gR,1,sR]]){
    const sh=[bc[0]+side*48,bc[1]-22];
    c.fillStyle='#ececec';c.strokeStyle='#bdbdbd';c.lineWidth=2;
    c.beginPath();c.moveTo(sh[0]-side*8,sh[1]-16);
    c.quadraticCurveTo(sh[0]+side*28,sh[1]-4,gp[0]+side*4,gp[1]-6);
    c.lineTo(gp[0]-side*6,gp[1]+8);
    c.quadraticCurveTo(sh[0]+side*2,sh[1]+30,sh[0]-side*16,sh[1]+20);
    c.closePath();c.fill();c.stroke();
    c.fillStyle='#262626';ell(c,gp[0],gp[1],11*sc,9*sc);c.fill();
  }
  // 脖子、头、喙
  const hx=bc[0]*0.5+14*Math.sin(gam), hy=-334+bob*0.6;
  c.lineCap='round';
  c.strokeStyle='#c8c8c8';c.lineWidth=30;
  c.beginPath();c.moveTo(bc[0],-262+bob);c.quadraticCurveTo(bc[0]-14*Math.sin(gam),-300+bob,hx,hy);c.stroke();
  c.strokeStyle='#ffffff';c.lineWidth=26;
  c.beginPath();c.moveTo(bc[0],-262+bob);c.quadraticCurveTo(bc[0]-14*Math.sin(gam),-300+bob,hx,hy);c.stroke();
  c.fillStyle='#ffffff';circ(c,hx,hy,24);c.fill();
  c.fillStyle='#f3e19a';ell(c,hx,hy-23,12,6);c.fill();
  for(const s of [-1,1]){
    c.fillStyle='#f6b9a6';circ(c,hx+s*11,hy-5,5.5);c.fill();
    c.fillStyle='#111';circ(c,hx+s*11,hy-5,3);c.fill();
    c.fillStyle='#fff';circ(c,hx+s*11+1,hy-6,1);c.fill();
  }
  const bt=hx+8*Math.sin(gam), pj=3*Math.sin(2*theta+1);
  c.fillStyle='#f0803c';c.beginPath();c.moveTo(hx-9,hy+8);
  c.bezierCurveTo(hx-20,hy+30,bt-18+pj*0.3,hy+60,bt-4,hy+82);
  c.lineTo(bt+4,hy+82);
  c.bezierCurveTo(bt+18-pj*0.3,hy+60,hx+20,hy+30,hx+9,hy+8);c.closePath();c.fill();
  c.fillStyle='#f4bd3a';c.beginPath();c.moveTo(hx-7,hy+4);c.lineTo(bt-4,hy+80);c.lineTo(bt+4,hy+80);c.lineTo(hx+7,hy+4);c.closePath();c.fill();
  c.strokeStyle='#d79a22';c.lineWidth=1.5;line(c,hx,hy+6,bt,hy+78);
  c.fillStyle='#d6402a';circ(c,bt,hy+82,5);c.fill();
  c.restore();
}
function frontView(c,t){
  const tau=t-4.8, theta=t*TAU*CAD, wa=theta*GEAR, d=V*tau;
  const A=1.5, om=TAU/3.0;
  const X=A*Math.sin(om*tau);
  const head=(tt)=>Math.atan(A*om*Math.cos(om*tt)/V);
  const psi=head(tau);
  const gam=Math.max(-0.75,Math.min(0.75,1.45*head(tau+0.2)));
  const acc=-A*om*om*Math.sin(om*tau);
  const lean=0.4*Math.atan(acc/9.8);
  const camX=0.3*X;
  const P=(x,z)=>[640+(x-camX)*F/z,HY+CH*F/z];
  // 天空
  let g=c.createLinearGradient(0,0,0,HY);g.addColorStop(0,'#5cb2ea');g.addColorStop(1,'#e2f4ff');
  c.fillStyle=g;c.fillRect(0,0,W,HY+2);
  c.fillStyle='rgba(255,250,210,0.9)';circ(c,200-camX*4,95,42);c.fill();
  for(let i=0;i<5;i++)cloud(c,mod(i*310+t*10-camX*6,1650)-200,55+(i*47)%110,0.8+(i%2)*0.35);
  c.fillStyle='#a8c6c4';c.beginPath();c.moveTo(0,HY+1);
  for(let x=0;x<=W;x+=20){const u=x+camX*8;c.lineTo(x,HY-35-28*Math.sin(u*0.009+1)-16*Math.sin(u*0.023));}
  c.lineTo(W,HY+1);c.closePath();c.fill();
  // 草地
  g=c.createLinearGradient(0,HY,0,H);g.addColorStop(0,'#9bd26c');g.addColorStop(1,'#5ea443');
  c.fillStyle=g;c.fillRect(0,HY,W,H-HY);
  // 远处树
  for(let kk=14;kk>=0;kk--){const Z=8+kk*7+mod(d,7);
    for(const s of [-1,1]){const p=P(s*(6.5+(kk%2)*1.5),Z);tree(c,p[0],p[1],F/Z,kk%2);}}
  // 道路
  const a=P(-3,300),b=P(3,300),cc=P(3,1.0),dd=P(-3,1.0);
  c.fillStyle='#5b5d63';c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.lineTo(cc[0],cc[1]);c.lineTo(dd[0],dd[1]);c.closePath();c.fill();
  c.fillStyle='#e9e9e9';
  for(const s of [-1,1]){const q1=P(s*2.85,300),q2=P(s*2.95,300),q3=P(s*2.95,1.0),q4=P(s*2.85,1.0);
    c.beginPath();c.moveTo(q1[0],q1[1]);c.lineTo(q2[0],q2[1]);c.lineTo(q3[0],q3[1]);c.lineTo(q4[0],q4[1]);c.closePath();c.fill();}
  c.fillStyle='#f5d33c';
  for(let kk=60;kk>=0;kk--){const Z=kk*3+mod(d,3);if(Z<0.8)continue;
    const q1=P(-0.07,Z),q2=P(0.07,Z),q3=P(0.07,Z+1.5),q4=P(-0.07,Z+1.5);
    c.beginPath();c.moveTo(q1[0],q1[1]);c.lineTo(q2[0],q2[1]);c.lineTo(q3[0],q3[1]);c.lineTo(q4[0],q4[1]);c.closePath();c.fill();}
  const bp=P(X,ZB);
  pelicanFront(c,bp[0],bp[1],theta,wa,psi,gam,lean);
}

/* ================= 主循环 ================= */
function vignette(c){
  const g=c.createRadialGradient(640,360,300,640,360,820);
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,0.28)');
  c.fillStyle=g;c.fillRect(0,0,W,H);
}
function render(t){
  if(t<4.8){sideView(ctx,t);}
  else if(t<5.3){
    sideView(ctx,t);
    frontView(octx,t);
    const a=(t-4.8)/0.5, e=a*a*(3-2*a);
    ctx.globalAlpha=e;ctx.drawImage(off,0,0);ctx.globalAlpha=1;
  } else {frontView(ctx,t);}
  vignette(ctx);
}
let start=null;
function frame(){
  const now=performance.now();
  if(start===null)start=now;
  let t=(now-start)/1000;
  if(t>=10){t=10;render(t);return;}
  render(t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
</script>
</body>
</html>
```