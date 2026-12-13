// The salvage yard. All distances are world pixels. Keep lights and moving parts
// live, but paint the salt stains, joinery and wood grain only once per sprite.
(() => {
  'use strict';
  const TAU = 2 * Math.PI;
  const black = '#07090b', dark = '#0e1215', iron = '#1c2226', steel = '#383e40';
  const rim = '#747d7c', rust = '#554534', ember = '#efab58', ivory = '#fff2ca';
  const {sin, cos} = Math;
  const art = new Map();

  function stamp(c, key, x, y, w, h, paint) {
    let sheet = art.get(key);
    if (!sheet) {
      if (typeof document === 'undefined') return paint(c);
      sheet = document.createElement('canvas');
      sheet.width = Math.ceil(2*w);
      sheet.height = Math.ceil(2*h);
      const brush = sheet.getContext('2d');
      brush.setTransform(2, 0, 0, 2, -2*x, -2*y);
      paint(brush);
      if (art.size >= 32) art.delete(art.keys().next().value);
      art.set(key, sheet);
    }
    c.drawImage(sheet, x, y, sheet.width/2, sheet.height/2);
  }

  function seed(n) {
    return () => ((n = Math.imul(n, 1664525) + 1013904223 >>> 0) / 4294967296);
  }
  function local(c, x, y) {
    c.save();
    c.translate(x, y);
    c.lineCap = 'butt';
    c.lineJoin = 'round';
  }
  function rect(c, fill, x, y, w, h) {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  }
  function line(c, color, width, ...points) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i+1]);
    c.stroke();
  }
  function poly(c, color, ...points) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i+1]);
    c.closePath();
    c.fill();
  }
  function disc(c, color, x, y, r) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x,y,r,0,TAU);
    c.fill();
  }
  function ring(c, color, width, x, y, r) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.arc(x,y,r,0,TAU);
    c.stroke();
  }
  function cable(c, stroke, width, x,y, a,b, u,v, endX,endY) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(a,b,u,v,endX,endY);
    c.stroke();
  }
  function glow(c, brightness) {
    // The halo is independent of the solids so it can wash over the scenery.
    const alpha = c.globalAlpha;
    c.globalAlpha *= Math.min(1, Math.max(0, brightness));
    stamp(c, 'aureole', -64, -64, 128, 128, b => {
      const l = b.createRadialGradient(0,0,0,0,0,64);
      l.addColorStop(0,'rgba(255,229,167,1)');
      l.addColorStop(.11,'rgba(255,188,96,.76)');
      l.addColorStop(.38,'rgba(255,144,50,.26)');
      l.addColorStop(1,'rgba(255,134,42,0)');
      rect(b,l,-64,-64,128,128);
    });
    c.globalAlpha = alpha;
  }
  function light(c, x,y,r,a) {
    local(c,x,y);
    c.scale(r/64,r/64);
    glow(c,a);
    c.restore();
  }
  function bolt(c, x,y,r = 1.6) {
    disc(c, black,x,y+.4,r+.35);
    disc(c, steel,x,y,r*.8);
    disc(c, rim,x-.2*r,y-.36*r,r*.32);
  }
  function salt(c, random, x,y,w,h,n) {
    for (let i=0; i<n; i++) {
      const d = random();
      const a = x+w*random(), b = y+h*random();
      rect(c,d<.5?'#00000073':d<.83?'#83664a55':'#b7b7a54d',a,b,.35+random()*1.4,.3+random()*1.4);
      if (d>.92) rect(c,'#54453455',a,b,.54,random()*4);
    }
  }

  function cargo(c) {
    const random = seed(3579);
    poly(c,black,0,2,2,.1,65,0,68,3,67.3,66,66,68,1,68);
    for (let i=0; i<5; i++) {
      const x = 3+i*12.6;
      rect(c,['#292622','#1e1e1c','#302b25','#232321','#292825'][i], x,4,11.1,60);
      line(c,'#594d3b',.7,x+.4,7,x+.15,52,x+.8,62);
      for(let j=0;j<15;j++) {
        const u=x+random()*11, v=5+random()*53;
        const end=Math.min(64,v+3+random()*22);
        poly(c, random()>.63?'#806a4e66':'#05090d99', u,v,u+.75,v+1,u+.2,end,u-.33,end-3);
      }
    }
    for (const y of [1,58]) {
      rect(c,black,1,y,66,10);
      rect(c,'#322f28',2,y,64,7.3);
      line(c,'#796c51',.8,2,y+.4,30,y+.2,49,y+.8,65,y+.4);
      for(let i=0;i<9;i++) rect(c,'#171614',2+random()*49,y+1+random()*6,random()*14,.6);
    }
    poly(c,'#05070bd9',1,60,59,1,67,1,67,11,11,67,1,67);
    poly(c,'#463c30',3,60,59,3,65,9,10,65,3,65);
    line(c,'#80755b',1.1,4,60,34,28.5,41,22,43,20,59,3);
    for (let i=0;i<25;i++) {
      const u=9+random()*42, v=65-u+random()*9;
      const len = 1+random()*11;
      line(c,i%3?'#13141188':'#a5927166',.65,u,v,u+len,v-len-.4);
    }
    salt(c,random,2,2,63,62,160);
    for(const a of [0,1,2,3]) {
      local(c,34,34);
      c.rotate(a*Math.PI/2);
      c.translate(-34,-34);
      poly(c,black,0,2,2,0,19,0,19,7,12,7,7,12,7,19,0,19);
      poly(c,iron,1,2,2,1,18,1,18,5,11,6,6,11,5,18,1,18);
      line(c,a===0||a===3?rim:steel,1,1,16,1,2,3,.6,18,.6);
      bolt(c,4,4,2.2); bolt(c,15,3); bolt(c,3,15);
      c.restore();
    }
    // Ratchet straps and a salt-stiff knot.
    line(c,black,5,12,1,12,19,13,33,12,67);
    line(c,'#746245',2.9,11.5,1,12,19,12.8,33,12,67);
    for(let i=0;i<22;i++) {
      const x=10+(i<11?i:22-i)*.1;
      line(c,'#181610',.9,x,1+3*i,x+3,3+3*i);
      line(c,'#b9a17a',.68,x,2+3*i,x+1,3+3*i);
    }
    line(c,black,5,9,15,15,15);
    line(c,rust,3,9,15,15,15);
    cable(c,'#8f7959',1.35,14,15,26,8,24,18,14,16);
    cable(c,'#806442',1.5,13,15,16,15,15,24,20,26);
    line(c,rim,.82,2,.5,23,.5,37,.2,50,.7,60,.5);
    bolt(c,56,11); bolt(c,21,52);
  }

  function crate(c, x,y,w,h,t=0,push=0) {
    local(c,x,y);
    c.scale(w/68,h/68);
    stamp(c,'cargo',-2,-2,72,72,cargo);
    if(push>.01) {
      const q=1.3*sin(12*t)*push;
      line(c,'#8f7959',1.15,19,25,22+q,27,23+q,30);
      line(c,'rgba(216,198,159,.4)',1,2,1,16,1);
    }
    c.restore();
  }

  function plate(c,x,y,w,t=0,active=0) {
    local(c,x,y);
    const drop=5*active;
    rect(c,black,-4,-3,w+8,7);
    const count=Math.floor(w/10);
    for(let i=1;i<count;i++) {
      const u=i*w/count;
      line(c,iron,3,u-3,-3,u,-7+drop);
    }
    for (const u of [-2,w-8]) {
      rect(c,iron,u,-6,10,7);
      bolt(c,u+5,-3);
    }
    c.translate(0,drop);
    poly(c,black,0,-7,5,-11,w-5,-11,w,-7,w-2,-5,1,-5);
    line(c,rim,1,2,-8,5,-11,w-5,-11,w-2,-8);
    for(let u=9;u<w-5;u+=8) line(c,steel,3,u,-10,u+3,-7);
    rect(c,black,w/2-12,-10,24,6);
    const a=.18+.06*sin(t*3)+.66*active;
    for(const u of [w/2-8,w/2+8]) {
      light(c,u,-8,17,a);
      rect(c,active>.65?ivory:ember,u-3,-9,6,2);
    }
    c.restore();
  }

  function rack(c,w,h) {
    const random=seed(71995);
    const bays=Math.ceil(h/63);
    const size=(h-10)/bays;
    const cols=Math.round(w/13);
    for(let i=0;i<bays;i++) {
      const y=i*size;
      line(c,black,4,3,y+1,w-3,y+size);
      line(c,black,3,w-3,y+1,3,y+size);
      line(c,steel,.75,4,y+1,w-4,y+size-.7);
      line(c,iron,.6,w-4,y+1,3,y+size-1);
      rect(c,black,3,y+size-4,w-6,8);
      line(c,steel,.75,3,y+size-4,w-3,y+size-4);
    }
    for(let j=0;j<=cols;j++) {
      const x=4+(w-8)*j/cols;
      const u=(j===0||j===cols)?8:5;
      rect(c,black,x-u/2,0,u,h-4);
      rect(c,iron,x-u/2+.7,0,u*.42,h-4);
      line(c,steel,.7,x-u/2+.6,0,x-u/2+.6,h-10);
      for(let i=1;i<bays;i++) {
        rect(c,dark,x-u/2-1,i*size-3,u+2,6);
        bolt(c,x,i*size);
      }
      salt(c,random,x-u/2,0,u-1,h-10,68);
    }
    rect(c,black,-1,h-17,w+2,17);
    rect(c,iron,-1,h-15,w+2,5);
    line(c,rim,.8,0,h-15.8,w,h-15.8);
    for (let j=0;j<6;j++) {
      const u=5+j*(w-10)/5;
      line(c,'#574934',2.75,u-1,h-8,u+2,h-3);
      bolt(c,u,h-13,1.35);
    }
    salt(c,random,0,h-15,w-1,13,60);
  }

  function wheel(c,r,teeth) {
    ring(c,black,5,0,0,r-1);
    ring(c,steel,1.2,0,0,r-2.5);
    for(let i=0;i<teeth;i++) {
      c.rotate(TAU/teeth);
      rect(c,black,-1.65,r,3.3,4);
      if(i%4===0) {
        line(c,black,4,0,0,0,r-2);
        line(c,steel,.85,-1,3,-1,r-4);
        bolt(c,0,r-1,1.15);
      }
    }
    disc(c,black,0,0,7);
    ring(c,steel,1.2,0,0,5.55);
    bolt(c,0,0,3);
  }

  function gantry(c,w) {
    const random=seed(61);
    for (const u of [-40,w+40]) {
      line(c,black,4,u,-13,w/2,-51);
      line(c,dark,2,u,-21,w/2,-47);
    }
    for(let i=0;i<9;i++) {
      const u=-40+i*(w+80)/9;
      line(c,black,3.5,u,-21,u+8,-11);
      line(c,black,2.5,u,-11,u+8,-21);
    }
    for (const u of [-37,w+27,4,w-10]) {
      rect(c,black,u,-35,10,30);
      rect(c,iron,u+1,-34,2,26);
      rect(c,dark,u-1,-36,12,5);
      bolt(c,u+5,-33);
    }
    // Winch, guide rail and the throat of the gate.
    rect(c,black,-44,-25,w+88,6);
    rect(c,black,-42,-13,w+84,8);
    line(c,rim,.86,-43,-25,w+42,-25);
    line(c,steel,.85,-40,-12,w+39,-12);
    rect(c,black,w/2-10,-57,20,42);
    rect(c,iron,w/2-8,-56,3,32);
    rect(c,black,w/2-13,-56,26,7);
    rect(c,dark,w/2-12,-43,24,13);
    rect(c,black,-6,-17,w+12,27);
    rect(c,iron,-9,-4,w+18,8);
    line(c,steel,1,-9,-4,w+9,-4);
    for(let u=-4;u<=w+6;u+=9) bolt(c,u,0);
    for(const u of [-4,w-5]) {
      rect(c,black,u,-11,9,30);
      rect(c,iron,u-2,8,13,8);
      bolt(c,u+4.5,12,2.1);
      line(c,steel,1,u+1,6,u+1,-9);
    }
    salt(c,random,-42,-25,w+83,5,125);
    salt(c,random,-6,-10,w+10,16,92);
    cable(c,black,2.8,w+39,-11,w+14,1,w+38,43,w+6,9);
    cable(c,black,1.2,w+40,-10,w+5,-13,w+48,60,w+8,8);
    line(c,black,2,w+31,5,w+26,21,w+26,32);
    disc(c,black,w+26,32,2.2);
    for(let i=0;i<17;i++) {
      const x= random()>.5 ? -38+random()*27 : w+12+random()*30;
      const y= random()>.5 ? -25 : -7;
      poly(c,black,x-1,y,x+1,y,x-1+random()*2,y+4+random()*9);
    }
  }

  function gate(c,x,y,w,h,t=0,open=0) {
    local(c,x,y);
    const lift = h*open;
    const r = w/2;
    // Cables stay thin as they recede into the mist overhead.
    for(const u of [-31,w+31]) {
      const s=u<0?-1:1;
      line(c,black,2.7,u,-31,u+16*s,-340,u+36*s,-1400);
      line(c,black,1.1,u+4,-34,u+16*s+2,-350,u+36*s+4,-1400);
      line(c,black,1.8,u,-30,r,-118);
      line(c,black,1.35,r,-49,u+6*s,-130);
    }
    line(c,black,4,r,-45,r,-1400);
    cable(c,black,1.25,-31,-32,-5,-18,14,-77,r,-94);
    if(lift<h) {
      c.save();
      c.beginPath();
      c.rect(-5,0,w+10,h);
      c.clip();
      c.translate(0,-lift);
      stamp(c,'rack-'+w+'-'+h,-2,0,w+4,h,b=>rack(b,w,h));
      c.restore();
    }
    stamp(c,'gantry-'+w,-48,-62,w+96,102,b=>gantry(b,w));
    for(const [u,v,radius,d] of [[-15,-2,20,-1],[w+19,-29,12,1],[r,-49,14,1]]) {
      local(c,u,v);
      c.rotate(d*lift/radius);
      stamp(c,'gear-'+radius,-radius-5,-radius-5,2*radius+10,2*radius+10,b=>wheel(b,radius,radius>15?32:20));
      c.restore();
    }
    disc(c,black,r,-3,11);
    ring(c,steel,1.2,r,-3,9.5);
    light(c,r,-3,27+open*14,.33+.42*open+.06*sin(t*3));
    disc(c,open>.86?ivory:ember,r,-3,2.3+1.5*open);
    c.restore();
  }

  function frame(c) {
    const random = seed(754);
    poly(c,black,-33,2,-27,-5,-27,-8,-22,-13,-19,-131,-10,-131,-7,-12,1,0);
    rect(c,dark,-32,-6,37,7);
    rect(c,iron,-27,-13,24,5);
    line(c,steel,1,-31,-6,3,-6);
    for (const y of [-21,-89,-127]) {
      rect(c,black,-23,y,17,6);
      bolt(c,-15,y+3);
    }
    line(c,steel,2,-18,-127,-20,-15);
    line(c,steel,.7,-11,-87,-9,-27);
    line(c,black,5,-15,-101,9,-128);
    line(c,steel,.7,-15,-105,6,-128);
    line(c,black,3,-18,-144,26,-125);
    rect(c,black,-20,-145,11,20);
    rect(c,iron,-22,-146,15,5);
    line(c,rim,1,-21,-146,-8,-146);
    rect(c,black,-24,-132,58,8);
    line(c,steel,1,-23,-132,32,-132);
    rect(c,black,30,-134,4,12);
    for(const u of [-17,-12,7,25,32]) bolt(c,u,-128);
    for(let u=-21;u<-8;u+=3) {
      line(c,'#6c563c',1.65,u,-134,u+2,-122);
    }
    ring(c,black,2.7,15,-124,5);
    ring(c,black,2.8,29,-126,4.1);
    cable(c,black,1.9,-18,-128,-26,-89,-47,-88,-19,-39);
    cable(c,black,1.3,-22,-127,-28,-94,-38,-73,-11,-61);
    line(c,black,1.4,-33,-80,-35,-61,-39,-53);
    cable(c,black,2,-17,-49,3,-33,-20,-4,22,1);
    cable(c,black,1.1,-14,-61,3,-46,-15,-37,2,-26);
    for(let i=0;i<8;i++) {
      line(c,i%2?iron:steel,2,-23,-49-i*3,-8,-46-i*3);
    }
    salt(c,random,-19,-123,8,106,79);
    salt(c,random,-22,-132,53,6,60);
    bolt(c,-23,-10); bolt(c,-8,-10);
  }

  function bronze(c) {
    const bronze = c.createLinearGradient(-19,0,18,-1);
    const colors = ['#352412','#957447','#483318','#211b14','#0a0b0d','#19150f','#855939'];
    colors.forEach((v,i) => bronze.addColorStop(i/6,v));
    ring(c,black,3,0,5,4);
    c.fillStyle=bronze;
    c.strokeStyle=black;
    c.lineWidth=1.8;
    c.beginPath();
    c.moveTo(-19,31);
    c.bezierCurveTo(-7,23,-18,8,0,7);
    c.bezierCurveTo(18,8,7,23,19,31);
    c.lineTo(19,34);
    c.lineTo(-19,34);
    c.closePath();
    c.fill();
    c.stroke();
    line(c,'#aa8050',1,-10,13,-7,12,6,12,10,13);
    line(c,black,1.25,-14,27,12,27);
    line(c,'#a5844a',1.1,-15,28.5,14,28.5);
    rect(c,'#110f0e',-21,32,42,4);
    line(c,'#f4bc70',1.3,-20,32,19,32);
    line(c,'#b89658',1.15,-9,16,-11,24,-15,30);
    poly(c,'#a07841',0,14,3.3,20,0,25,-3.3,20);
    poly(c,black,0,16,1.7,20,0,23,-1.7,20);
    salt(c,seed(289),-10,13,19,16,40);
  }

  function beacon(c,x,y,t=0,active=0) {
    local(c,x,y);
    const a = active;
    const flicker = .5+.5*sin(t*2.9);
    const bx = 15, by = -122;
    const hit = Math.sin(Math.PI*a);
    light(c,bx,-99,51+18*a,.2+.4*a+.1*flicker);
    for (let i=0;i<2;i++) {
      const phase=(t*(.34+.1*a)+.5*i)%1;
      const intensity=(.27+.33*a)*sin(Math.PI*phase);
      ring(c,'rgba(255,211,135,'+intensity+')',1.3-phase,bx,-99,24+phase*(29+27*a));
    }
    stamp(c,'belfry',-43,-152,84,160,frame);
    local(c,bx,by);
    const tilt = .016*sin(t*1.4) + a*.085*sin(t*4.2) + hit*.28*sin(t*11);
    c.rotate(tilt);
    local(c,0,22);
    c.rotate(-tilt*2.4);
    line(c,black,2.8,0,0,0,16);
    disc(c,black,0,17,4.4);
    disc(c,rust,-1,16,2.3);
    disc(c,'#c08846',-2,15,1);
    c.restore();
    stamp(c,'bell',-24,-1,48,43,bronze);
    const power = .34+.12*flicker+.37*a;
    light(c,0,35,27+6*a,power);
    rect(c,ivory,-14,33,28,1.6);
    disc(c,ivory,0,20,1.2+1.15*a);
    light(c,0,20,14,power);
    c.restore();
    const end=32+3*sin(t*1.1)+a*4*sin(t*3.2);
    cable(c,black,1.25,31,-125,37,-101,end+7,-79,end,-54);
    line(c,dark,3,end,-56,end-.6,-49);
    disc(c,iron,end,-53,2.7);
    c.restore();
  }

  function truss(c,w,h) {
    const random=seed(Math.round(w+95*h));
    const top=7, bottom=h-4;
    const n=Math.round(w/29), step=(w-6)/n;
    rect(c,black,0,0,w,top);
    rect(c,iron,0,.8,w,2.3);
    rect(c,black,1,bottom,w-2,4);
    line(c,steel,.9,2,bottom,w-2,bottom);
    for(let i=0;i<n;i++) {
      const x=3+i*step;
      line(c,dark,3.2,x,top-1,x+step,bottom+1);
      line(c,black,4,x,bottom+1,x+step,top-2);
      line(c,steel,.85,x,bottom,x+step,top-3);
      line(c,black,4,x,5,x,h-1);
      bolt(c,x+step/2,(bottom+top)/2-1,1.25);
      poly(c,black,x-3,top-1,x+7,top-1,x+1,top+6);
      bolt(c,x+1,top,1.4);
      bolt(c,x,bottom+1,1.15);
    }
    for(let x=0;x<w-3;x+=8+random()*7) {
      line(c,random()>.65?'#a7aca7':'#727b7a',.86,x,.4,x+3+random()*5,.4);
      rect(c,black,x+2,1,1.4,4);
    }
    salt(c,random,0,.1,w-1,5,Math.floor(w*.8));
    salt(c,random,1,bottom,w-1,2,Math.floor(w*.25));
    for(const x of [0,w-10]) {
      rect(c,black,x,1,10,h-2);
      rect(c,iron,x+.5,2,9,h-5);
      line(c,steel,1,x+.55,1,x+.55,h-3);
      bolt(c,x+5,5);
      bolt(c,x+5,h-6);
      rect(c,black,x+1,h*.5-3,8,6);
    }
    cable(c,black,1.3,step+3,bottom+1,step*2,h+10,step*3,h+2,step*3+4,bottom);
    if(w>170) {
      cable(c,black,1.2,w-56,bottom,w-50,h+16,w-37,h-7,w-29,h+4);
      line(c,black,1.6,w-30,h+2,w-27,h+8);
    }
  }

  function bridge(c,x,y,w,h,t=0,active=0) {
    local(c,x,y);
    stamp(c,'span-'+w+'-'+h,-2,-2,w+4,h+14,b=>truss(b,w,h));
    for (const u of [5,w-5]) {
      const b=active*(.68+.08*sin(4*t));
      light(c,u,h/2,17,.07+b);
      rect(c,active>.1?ember:'#846041',u-2.5,h/2-1.32,5,2.64);
      if(active>.5) rect(c,ivory,u-1.65,h/2-.6,3.3,1.2);
    }
    c.restore();
  }

  function lever(c,x,y,t=0,active=0) {
    local(c,x,y);
    stamp(c,'switch',-41,-51,90,58,b=>{
      cable(b,black,2.6,37,0,19,-1,25,-20,6,-20);
      cable(b,black,1.4,23,0,15,-1,21,-14,5,-15);
      rect(b,black,-22,-5,44,6);
      rect(b,iron,-21,-7,42,4);
      poly(b,black,-17,-5,-11,-24,11,-24,17,-5);
      poly(b,iron,-11,-10,-7,-24,7,-24,11,-10);
      b.strokeStyle = black;
      b.lineWidth=4;
      b.beginPath();
      b.arc(0,-24,19,-Math.PI*.78,-Math.PI*.22);
      b.stroke();
      for(let j=-3;j<=3;j++) {
        const a = -Math.PI/2+j*.265;
        line(b,steel,1,18*cos(a),-24+18*sin(a),21*cos(a),-24+21*sin(a));
      }
      for(const u of [-1,1]) {
        line(b,black,3,u*15,-39,u*5,-20);
        bolt(b,u*17,-5);
      }
      salt(b,seed(671),-12,-17,23,13,20);
    });
    c.translate(0,-24);
    c.rotate((active-.5)*1.35);
    rect(c,black,-3,-42,6,42);
    rect(c,steel,-2.3,-42,1,36);
    rect(c,dark,-5,-47,10,12);
    disc(c,black,0,-47,7.5);
    disc(c,rust,0,-47,5.75);
    light(c,0,-47,25,.48+.3*active+.11*sin(3*t));
    disc(c,active>.8?ivory:ember,0,-47,4);
    disc(c,ivory,-1,-48,1.65);
    disc(c,black,0,0,10);
    ring(c,steel,1.5,0,0,7);
    bolt(c,0,0,4);
    c.restore();
  }

  function shard(c,x,y,t=0) {
    const phase=t*1.9;
    const pulse=.5+.5*sin(phase);
    local(c,x,y+3.7*sin(phase));
    light(c,0,0,41+6*pulse,.66+.18*pulse);
    for (let i=0;i<11;i++) {
      const u=(i*.721+t*.29)%1, theta=.9*t+2.41*i;
      const d=sin(u*Math.PI);
      const px=cos(theta)*(14+11*d)+4*sin(3*u);
      const py=11-33*u+4*sin(theta);
      disc(c,i%3?ivory:ember,px,py,d*(.55+i%3*.28));
    }
    c.rotate(.085*sin(phase-.2));
    poly(c,'#bd692a',-16,-3,0,-.8,16,-3,8,6,-9,6);
    poly(c,'#e79b48',-16,-3,0,1,0,5,-9,6);
    poly(c,'#e48a33',-8,0,1,-11,9,0);
    poly(c,'#fffbe2',-8,0,1,-11,0,2);
    poly(c,'#ffe29b',1,-11,9,0,0,2);
    poly(c,'#ffe4a4',-17,-3.5,0,2,8,6,-9,6);
    poly(c,'#fffad6',17,-3.5,8,6,-9,6);
    line(c,'#fffef0',1,-17,-3.5,0,1.6,17,-3.5);
    c.restore();
  }

  window.TideMachinery = Object.freeze({crate, plate, gate, beacon, bridge, lever, shard});
})();
