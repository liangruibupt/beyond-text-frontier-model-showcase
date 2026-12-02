```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pelican Bicycle Ride</title>
<style>
  html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#79c7ec}
  canvas{display:block;width:100vw;height:100vh}
</style>
</head>
<body>
<canvas id="c" width="1280" height="720"></canvas>
<script>
(() => {
  const c = document.getElementById('c');
  const g = c.getContext('2d');
  const W = 1280, H = 720, TAU = Math.PI * 2;
  const CUT = 4.0, DUR = 10.0;
  const start = performance.now();
  const clamp = (v,a,b) => v < a ? a : v > b ? b : v;
  const lerp = (a,b,p) => a + (b-a) * p;
  const smooth = (a,b,v) => { const p = clamp((v-a)/(b-a),0,1); return p*p*(3-2*p); };
  const mod = (v,m) => ((v % m) + m) % m;

  function line(x1,y1,x2,y2){ g.beginPath(); g.moveTo(x1,y1); g.lineTo(x2,y2); g.stroke(); }
  function disc(x,y,r,fill,stroke,lw=1){ g.beginPath(); g.arc(x,y,r,0,TAU); if(fill){g.fillStyle=fill; g.fill();} if(stroke){g.strokeStyle=stroke; g.lineWidth=lw; g.stroke();} }
  function ell(x,y,rx,ry,rot,fill,stroke,lw=1){ g.beginPath(); g.ellipse(x,y,rx,ry,rot,0,TAU); if(fill){g.fillStyle=fill; g.fill();} if(stroke){g.strokeStyle=stroke; g.lineWidth=lw; g.stroke();} }
  function rr(x,y,w,h,r,fill,stroke,lw=1){ g.beginPath(); g.moveTo(x+r,y); g.lineTo(x+w-r,y); g.quadraticCurveTo(x+w,y,x+w,y+r); g.lineTo(x+w,y+h-r); g.quadraticCurveTo(x+w,y+h,x+w-r,y+h); g.lineTo(x+r,y+h); g.quadraticCurveTo(x,y+h,x,y+h-r); g.lineTo(x,y+r); g.quadraticCurveTo(x,y,x+r,y); if(fill){g.fillStyle=fill; g.fill();} if(stroke){g.strokeStyle=stroke; g.lineWidth=lw; g.stroke();} }
  function cloud(x,y,s){ g.fillStyle='rgba(255,255,255,.92)'; ell(x,y,42*s,22*s,0,g.fillStyle); ell(x+34*s,y-10*s,34*s,24*s,0,g.fillStyle); ell(x+72*s,y,42*s,20*s,0,g.fillStyle); ell(x+34*s,y+12*s,58*s,18*s,0,g.fillStyle); }
  function tree(x,y,s,leaf='#2f9e57'){ g.strokeStyle='#7a4b25'; g.lineWidth=8*s; line(x,y,x,y-42*s); disc(x,y-62*s,28*s,leaf); disc(x-22*s,y-46*s,22*s,leaf); disc(x+24*s,y-48*s,24*s,leaf); }
  function leg(x1,y1,x2,y2,color,w=13){ const mx=(x1+x2)/2, my=(y1+y2)/2; let nx=-(y2-y1), ny=(x2-x1); const L=Math.hypot(nx,ny)||1; nx/=L; ny/=L; g.strokeStyle=color; g.lineWidth=w; g.lineCap='round'; g.beginPath(); g.moveTo(x1,y1); g.quadraticCurveTo(mx+nx*22,my+ny*22,x2,y2); g.stroke(); g.lineCap='butt'; }
  function sideFoot(x,y,color){ g.save(); g.translate(x,y); g.fillStyle=color; ell(7,0,17,8,0,color); for(let k=-1;k<=1;k++){ g.beginPath(); g.moveTo(18,k*5); g.lineTo(39,k*9-4); g.lineTo(23,k*5+5); g.closePath(); g.fill(); } g.restore(); }
  function frontFoot(x,y,s,color,dir){ g.save(); g.translate(x,y); g.rotate(dir*.16); g.fillStyle=color; ell(0,0,16*s,9*s,0,color); for(let k=-1;k<=1;k++){ g.beginPath(); g.moveTo(8*s,k*4*s); g.lineTo(31*s,(k*8-4)*s); g.lineTo(12*s,(k*4+5)*s); g.closePath(); g.fill(); } g.restore(); }
  function wheelSide(cx,cy,r,rot){ disc(cx,cy,r,'#1d2229','#0d1117',5); disc(cx,cy,r-13,'#aeb9c2','#68727c',4); g.strokeStyle='#e8eef2'; g.lineWidth=3; for(let k=0;k<12;k++){ const a=rot+k*TAU/12; line(cx,cy,cx+Math.cos(a)*(r-18),cy+Math.sin(a)*(r-18)); } disc(cx,cy,8,'#39414b','#10141a',3); disc(cx+Math.cos(rot)*(r-25),cy+Math.sin(rot)*(r-25),6,'#e53935'); }
  function wheelFront(cx,cy,rx,ry,rot,turn,dark){ g.save(); g.translate(cx,cy); g.rotate(turn); ell(0,0,rx,ry,0,dark?'#171c22':'#20262e','#0b0f14',Math.max(3,rx*.09)); ell(0,0,rx*.76,ry*.80,0,dark?'#87939e':'#b4c0ca',dark?'#57616b':'#6d7882',Math.max(2,rx*.055)); g.strokeStyle=dark?'#c7d0d7':'#eef4f7'; g.lineWidth=Math.max(2,rx*.055); for(let k=0;k<12;k++){ const a=rot+k*TAU/12; line(0,0,Math.cos(a)*rx*.68,Math.sin(a)*ry*.72); } disc(0,0,Math.max(5,rx*.13),dark?'#2c333b':'#46505b','#11161c',3); disc(Math.cos(rot)*rx*.61,Math.sin(rot)*ry*.65,Math.max(4,rx*.11),'#e53935'); g.restore(); }

  function sky(off,front){
    const gr=g.createLinearGradient(0,0,0,H); gr.addColorStop(0,'#63bdee'); gr.addColorStop(.62,'#bfeaff'); gr.addColorStop(1,'#e9fbff'); g.fillStyle=gr; g.fillRect(0,0,W,H);
    disc(1120,96,48,'#fff2a8','#ffd84d',6);
    for(let i=0;i<6;i++){ const x=mod(i*353-off*(front?.10:.16),W+280)-140; cloud(x,72+(i%3)*46, .75+(i%2)*.25); }
    for(let layer=0;layer<2;layer++){ g.fillStyle=layer?'#79c98b':'#a7dba6'; g.beginPath(); g.moveTo(0,372+layer*42); for(let x=0;x<=W;x+=70){ const y=306+layer*48+Math.sin((x+off*(.10+layer*.05))*.011+layer*2.1)*28; g.lineTo(x,y); } g.lineTo(W,H); g.lineTo(0,H); g.closePath(); g.fill(); }
  }

  function drawSide(t,crank,wrot){
    const settle=smooth(0,1.15,t), rx=462+78*settle, ground=580;
    const bob=Math.sin(crank*2)*3.2+Math.sin(t*7)*1.1, wy=ground-58+bob*.25, off=286*t+80*settle;
    sky(off,false);
    for(let i=0;i<12;i++){ const x=mod(i*206-off*.40,W+260)-130; tree(x,452+(i%2)*22,.72+(i%3)*.12,i%2?'#2f9e57':'#45b86a'); }
    g.fillStyle='#71bf68'; g.fillRect(0,512,W,H-512); g.fillStyle='#3c424a'; g.fillRect(0,548,W,H-548);
    g.fillStyle='#c7cdd3'; g.fillRect(0,540,W,12); g.fillStyle='#f6d65b'; for(let x=-mod(off,168); x<W; x+=168) rr(x,632,82,10,5,g.fillStyle);
    ell(rx-108,ground+8,72,16,0,'rgba(0,0,0,.22)'); ell(rx+108,ground+8,72,16,0,'rgba(0,0,0,.22)');
    const rearX=rx-108, frontX=rx+108, r=58, bbX=rx-2, bbY=wy-46, seatX=rx-48, seatY=wy-112, headX=rx+70, headY=wy-96, barX=rx+105, barY=wy-132;
    wheelSide(rearX,wy,r,wrot); wheelSide(frontX,wy,r,wrot);
    g.strokeStyle='#242b34'; g.lineWidth=8; line(rearX,wy,bbX,bbY); line(bbX,bbY,frontX,wy); line(bbX,bbY,seatX,seatY); line(seatX,seatY,headX,headY); line(headX,headY,frontX,wy); line(headX,headY,barX,barY);
    g.strokeStyle='#11161c'; g.lineWidth=7; line(barX,barY,barX+28,barY-10); g.strokeStyle='#6c747d'; g.lineWidth=3; line(rearX,wy-8,bbX,bbY-8); line(rearX,wy+8,bbX,bbY+8);
    const crankR=36, aN=crank, aF=crank+Math.PI;
    const pF=[bbX+Math.cos(aF)*crankR, bbY+Math.sin(aF)*crankR], pN=[bbX+Math.cos(aN)*crankR, bbY+Math.sin(aN)*crankR];
    const bcx=rx-8, bcy=wy-166+bob, rot=Math.sin(crank)*.055+Math.sin(t*5)*.025;
    g.strokeStyle='#8d949c'; g.lineWidth=6; line(bbX,bbY,pF[0],pF[1]); g.save(); g.translate(pF[0],pF[1]); g.rotate(aF); rr(-15,-4,30,8,3,'#3b424a'); g.restore();
    leg(bcx-30,bcy+44,pF[0],pF[1]-4,'#c9792b',12); sideFoot(pF[0],pF[1]-8,'#c9792b');
    g.save(); g.translate(bcx,bcy); g.rotate(rot);
    g.fillStyle='#eef1ee'; g.beginPath(); g.moveTo(-70,8); g.lineTo(-122,-14); g.lineTo(-96,34); g.closePath(); g.fill();
    ell(0,0,94,63,0,'#f8f8f3','#ccd3d8',3); ell(-18,-8,58,39,-.12,'#d9e0e5','#b8c1c8',2);
    g.strokeStyle='#aeb8bf'; g.lineWidth=3; line(-58,-18,-12,18); line(-48,-28,4,8); line(-34,-36,18,-2);
    g.strokeStyle='#f8f8f3'; g.lineWidth=24; g.lineCap='round'; g.beginPath(); g.moveTo(56,-24); g.quadraticCurveTo(86,-50,105,-80); g.stroke(); g.lineCap='butt';
    disc(108,-84,27,'#f8f8f3','#ccd3d8',2);
    g.fillStyle='#f2a23a'; g.beginPath(); g.moveTo(126,-96); g.lineTo(250,-62); g.lineTo(132,-62); g.closePath(); g.fill();
    g.fillStyle='#f6bf82'; g.beginPath(); g.moveTo(132,-62); g.quadraticCurveTo(190,-28,244,-54); g.quadraticCurveTo(184,-72,132,-62); g.fill();
    g.strokeStyle='#c97e24'; g.lineWidth=3; line(132,-62,248,-61); disc(115,-91,4,'#101318'); g.strokeStyle='#e6edf0'; g.lineWidth=3; line(96,-108,112,-128); line(108,-108,126,-126);
    g.restore();
    g.strokeStyle='#9aa2aa'; g.lineWidth=7; line(bbX,bbY,pN[0],pN[1]); g.save(); g.translate(pN[0],pN[1]); g.rotate(aN); rr(-15,-4,30,8,3,'#454d56'); g.restore();
    leg(bcx+8,bcy+40,pN[0],pN[1]-4,'#f39c32',14); sideFoot(pN[0],pN[1]-9,'#f39c32');
  }

  function drawFront(u,t,crank,wrot){
    const horizon=246;
    const pathX=135*Math.sin(.9*u)+55*Math.sin(1.65*u+.4);
    const steer=clamp(.50*Math.cos(.9*u)+.30*Math.cos(1.65*u+1.0),-.68,.68);
    const approach=smooth(0,6,u), s=.86+.25*approach;
    const cx=640+pathX*.50, baseY=562+38*approach, bob=Math.sin(crank*2)*4*s, lean=steer*.22+Math.sin(crank)*.035;
    sky(160*u,true);
    g.fillStyle='#69bd66'; g.fillRect(0,horizon,W,H-horizon);
    function rp(p){ const y=lerp(horizon,H,p); const half=lerp(72,620,Math.pow(p,1.28)); const ahead=(1-p)*1.8; const center=640+(150*Math.sin(.9*(u+ahead))+55*Math.sin(1.65*(u+ahead)+.4))*(1-p*.55); return {y,half,center}; }
    const L=[],R=[]; for(let j=0;j<=30;j++){ const p=j/30, q=rp(p); L.push({x:q.center-q.half,y:q.y}); R.push({x:q.center+q.half,y:q.y}); }
    g.fillStyle='#454b54'; g.beginPath(); g.moveTo(L[0].x,L[0].y); for(const p of L) g.lineTo(p.x,p.y); for(let i=R.length-1;i>=0;i--) g.lineTo(R[i].x,R[i].y); g.closePath(); g.fill();
    g.strokeStyle='#d8dee4'; g.lineWidth=5; g.beginPath(); g.moveTo(L[0].x,L[0].y); for(const p of L) g.lineTo(p.x,p.y); g.stroke(); g.beginPath(); g.moveTo(R[0].x,R[0].y); for(const p of R) g.lineTo(p.x,p.y); g.stroke();
    for(let j=0;j<36;j++){ const p=j/36; if(mod(p+u*1.12,.12)<.055){ const a=rp(p), b=rp(Math.min(1,p+.026)); g.strokeStyle='#ffe27a'; g.lineWidth=lerp(2,9,p); line(a.center,a.y,b.center,b.y); } }
    for(let i=0;i<12;i++){ const p=mod(i*.091+u*.48,1), q=rp(p), side=i%2?-1:1; const x=q.center+side*(q.half+70*(1-p)+42); tree(x,q.y+8,.18+p*1.25,i%2?'#2e9b56':'#48b96b'); }
    ell(cx,baseY+26*s,165*s,30*s,0,'rgba(0,0,0,.25)');
    const fR={x:54*s,y:86*s}, fx=cx+38*s+steer*110*s, fy=baseY-fR.y;
    const rR={x:39*s,y:70*s}, rx2=cx-64*s-steer*28*s, ry=baseY-rR.y;
    const ccx=cx-8*s, ccy=baseY-116*s, bcx=cx-12*s, bcy=baseY-232*s+bob;
    const stemX=cx+10*s+steer*50*s, stemY=baseY-252*s, seatX=bcx-26*s, seatY=bcy+74*s;
    wheelFront(rx2,ry,rR.x,rR.y,wrot,steer*.10,true);
    wheelFront(fx,fy,fR.x,fR.y,wrot,steer*.62,false);
    g.strokeStyle='#202a35'; g.lineWidth=9*s; line(rx2,ry,ccx,ccy); line(ccx,ccy,fx,fy); line(ccx,ccy,seatX,seatY); line(seatX,seatY,stemX,stemY); line(stemX,stemY,fx,fy);
    g.strokeStyle='#68727c'; g.lineWidth=3*s; line(rx2,ry-8*s,ccx,ccy-8*s); line(rx2,ry+8*s,ccx,ccy+8*s);
    g.save(); g.translate(bcx,bcy); g.rotate(lean);
    ell(0,0,82*s,108*s,0,'#f8f8f3','#ccd3d8',3*s);
    ell(-70*s,12*s,34*s,72*s,.24,'#d9e0e5','#b8c1c8',2*s); ell(70*s,12*s,34*s,72*s,-.24,'#d9e0e5','#b8c1c8',2*s);
    ell(0,38*s,46*s,58*s,0,'#ffffff'); g.fillStyle='#eef1ee'; g.beginPath(); g.moveTo(-34*s,96*s); g.lineTo(0,142*s); g.lineTo(36*s,96*s); g.closePath(); g.fill();
    disc(0,-128*s,37*s,'#f8f8f3','#ccd3d8',2*s);
    g.fillStyle='#f2a23a'; g.beginPath(); g.moveTo(-22*s,-151*s); g.quadraticCurveTo(0,-166*s,22*s,-151*s); g.lineTo(0,-48*s); g.closePath(); g.fill();
    ell(0,-82*s,27*s,45*s,0,'#f6bf82','#d99138',2*s); g.strokeStyle='#c97e24'; g.lineWidth=3*s; line(0,-150*s,0,-52*s);
    disc(-14*s,-151*s,4.5*s,'#101318'); disc(14*s,-151*s,4.5*s,'#101318'); g.strokeStyle='#e6edf0'; g.lineWidth=3*s; line(-12*s,-164*s,-26*s,-184*s); line(0,-166*s,0,-190*s); line(12*s,-164*s,26*s,-184*s);
    g.restore();
    const a1=crank, a2=crank+Math.PI;
    const p1=[ccx+Math.cos(a1)*48*s, ccy+Math.sin(a1)*27*s], p2=[ccx+Math.cos(a2)*48*s, ccy+Math.sin(a2)*27*s];
    disc(ccx,ccy,10*s,'#333b44','#10141a',3*s);
    for(const [a,p,hipX,col,dir] of [[a2,p2,bcx-44*s,'#c9792b',-1],[a1,p1,bcx+44*s,'#f39c32',1]]){
      g.strokeStyle='#9aa2aa'; g.lineWidth=6*s; line(ccx,ccy,p[0],p[1]);
      g.save(); g.translate(p[0],p[1]); g.rotate(a); rr(-17*s,-4*s,34*s,8*s,3*s,'#3d454e'); g.restore();
      leg(hipX,bcy+72*s,p[0],p[1]-3*s,col,14*s); frontFoot(p[0],p[1]-8*s,s,col,dir);
    }
    g.save(); g.translate(stemX,stemY); g.rotate(steer*.38);
    g.strokeStyle='#1a222c'; g.lineWidth=10*s; g.beginPath(); g.moveTo(-112*s,-8*s); g.quadraticCurveTo(0,-36*s,112*s,-8*s); g.stroke();
    rr(-132*s,-19*s,38*s,17*s,8*s,'#11161c'); rr(94*s,-19*s,38*s,17*s,8*s,'#11161c');
    rr(-36*s,18*s,72*s,48*s,10*s,'#ffd75e','#8a6b16',3*s); g.fillStyle='#8a6b16'; g.font=`${24*s}px sans-serif`; g.textAlign='center'; g.fillText('GO',0,52*s);
    g.restore();
  }

  function draw(t){
    g.imageSmoothingEnabled=true; g.imageSmoothingQuality='high';
    const crank=TAU*(t*1.32), wrot=(286*t)/58;
    g.clearRect(0,0,W,H);
    if(t < CUT) drawSide(t,crank,wrot); else drawFront(t-CUT,t,crank,wrot);
    g.fillStyle='rgba(255,255,255,.0)'; g.fillRect(0,0,1,1);
  }
  function frame(now){
    const raw=(now-start)/1000, t=Math.min(raw,DUR);
    draw(t);
    if(raw < DUR) requestAnimationFrame(frame);
  }
  draw(0);
  requestAnimationFrame(frame);
})();
</script>
</body>
</html>
```