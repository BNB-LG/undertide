(function(G){
'use strict';
const {min,max,abs,sin,cos,floor,ceil,round,exp,random,PI}=Math;
const {grad,halo,plate,grain,mist,coastSilhouette,stroke,cable,path,seed,grove,gantry,island,tuft,spar}=TideArt;
const mod=(x,w)=>(x%w+w)%w, clamp=(x,a=0,b=1)=>max(a,min(b,x));
const TAU=2*PI;
G.tideAsset=name=>G.TIDE_EMBED?.[name]||new URL('assets/'+name+'.webp',document.baseURI).href;
const images={};
for(const name of ['light','wood','harbor','pumps','elm']){
  let a=new Image();a.src=G.tideAsset(name);images[name]=a;
}
G.TideElm=images.elm;
const STILL=matchMedia('(prefers-reduced-motion: reduce)').matches;
class TideRenderer{
  constructor(canvas){
    this.canvas=canvas; this.c=canvas.getContext('2d',{alpha:false});
    this.shade=null; this.t=0;this.cam=0;this.pan=0;this.offset=0;this.shake=0;
    this.caches=new Map();this.fx=[];this.birds=[];
    this.mist=mist();
    this.quality=1; this.size();this.setWorld(null);
    this.ready=Promise.all(Object.values(images).map(i=>i.decode().catch(()=>{}))).then(()=>{
      if(this.w)this.caches.clear();
    });
  }
  size(){
    let scale=min(window.devicePixelRatio||1,2,Math.sqrt(3600000/(innerWidth*innerHeight)))*this.quality;
    this.canvas.width=round(innerWidth*scale);this.canvas.height=round(innerHeight*scale);
    this.W=720*this.canvas.width/this.canvas.height;
    this.coast=null;this.shade=null;this.sky=null;
    this.rip=plate(ceil(max(1000,this.W)*.72),166,1);
  }
  grab(key,fn){
    if(!this.caches.has(key))this.caches.set(key,fn());
    return this.caches.get(key);
  }
  setWorld(w){
    this.endAge=0;this.sky=null;this.shade=null;this.w=w;this.cam=w?w.p.x-this.view*.36:0;this.pan=0;this.offset=0;
    this.caches.clear();this.fx=[];this.birds=[];this.shake=0;
    if(!w)return;
    let r=seed(w.index*314+19);
    for(const a of w.l.platforms){
      if(a.kind==='deck')continue;
      const x=a.x+a.w-70;
      for(let j=0;j<3;j++)this.birds.push({x:x-r()*95,y:a.y-3,size:8+r()*5,fly:0,phase:r()*6});
    }
    for(const a of w.l.platforms)this.cacheFloor(a);
    for(let k=0;k<3;k++)this.layer(k,false);
  }
  get view(){return max(910,this.W);}
  cacheFloor(a){return this.grab(a,()=>island(a.w,a.kind,abs(a.x+551)));}
  layer(k,front){
    return this.grab((front?'F':'B')+k,()=>[0,3].includes(this.w.index)?grove(k+8,front):gantry(k+8,front));
  }
  event(e){
    let {type,x,y,power}=e;
    if(type==='revive'){this.cam=x-this.view*.36;this.fx=[];this.shake=0;}
    if(type==='death')this.shake=6;
    if(type==='land')this.shake=power*2.3;
    if(type==='rumble'||type==='activate')this.shake=3.5;
    if(['pulse','activate','collect','finish'].includes(type))
      this.fx.push({kind:'wave',x,y,age:0,life:type==='pulse'?1.25:1.6});
    let n=({step:3,land:11,splash:65,jump:6,activate:18,collect:35,pulse:22,finish:75,scrape:3})[type]||0;
    for(let i=0;i<n;i++){
      const spark=['pulse','collect','activate','finish','scrape'].includes(type),water=type==='splash';
      const d=water?1.5:(spark?1:.55);
      this.fx.push({kind:'dust',spark,water,x:x+random()*11-6,y:y-1,
        vx:(random()-.5)*170*d,vy:-random()*(water?300:spark?163:81),
        size:random()*(water?3:2)+.5,life:water?.7:spark?.45+random()*.9:.22+random()*.21,age:0});
    }
  }
  update(dt,live){
    const w=this.w;
    if(w&&!live)return;
    this.t+=dt;
    if(!w)return;
    const p=w.p;
    if(w.done)this.endAge+=dt;
    let want=clamp(p.x-this.view*.36+min(p.vx,0)*.31,-520,w.endX-this.view*.64);
    if(w.dead)want=this.cam;
    this.cam+=(want-this.cam)*(1-exp(-5.8*dt));
    this.offset=(this.offset+(clamp((p.y-502)*.32,-46,6)-this.offset)*(1-exp(-2.6*dt)));
    this.shake*=exp(-7.2*dt);
    for(let b of this.birds){
      if(!b.fly&&abs(b.x-p.x)<145){
        b.fly=.01;
        if(b.size>10)w.event('flap',b.x,b.y,.48);
      }
      if(b.fly>0){
        b.fly+=dt;b.x+=(137+b.size*11)*dt;b.y-=dt*(45+90*max(0,1-b.fly)+4*b.size);
      }
    }
    for(let f of this.fx){
      f.age+=dt;
      if(f.kind==='dust'){
        f.x+=f.vx*dt; f.y+=f.vy*dt;
        f.vy+=dt*(f.water?710:f.spark?62:245);
      }
    }
    this.fx=this.fx.filter(a=>a.age<a.life);
  }
  backdrop(c,name,w,h,amount){
    const img=images[name],title=!this.w;
    c.fillStyle='#7c8789';c.fillRect(0,0,w,h);
    if(!img?.naturalWidth)return;
    const margin=title?1.014:1.12;
    const sw=max(w,720*img.width/img.height)*margin,sh=max(h,720)*margin;
    const ox=title?w<905?w*.8-sw*.775:(w-sw)*.5:(w-sw)*(.06+.9*amount);
    const oy=(h-sh)*.49;
    const scale=this.canvas.width/w;
    if(!this.sky||this.sky.img!==img){
      const texture=plate(sw,sh,scale,b=>{
        b.drawImage(img,0,0,sw,sh);
        if(!title){
          b.fillStyle=grad(b,0,-oy,0,h-oy,[0,'#03091082',.39,'#0f1c2222',.61,'#bbc8cb10',.83,'#30465339',1,'#1119229c']);
          b.fillRect(0,0,sw,sh);
        }
      });
      this.sky={img,texture};
    }
    c.drawImage(this.sky.texture,ox,oy,sw,sh);
    if(name==='light'){
      const x=ox+sw*.775,y=oy+sh*.248;
      c.save();c.globalCompositeOperation='lighter';
      const last=!!this.w;
      const glow=last?clamp((this.endAge-.52)*2.2):0;
      let a=last?.06+glow*.94:.46+.39*cos(this.t*1.12);
      if(last&&this.endAge>0){
        // The last chime carries a ribbon of light from the bell to the tower.
        const fromX=this.w.endX+15-this.cam,fromY=this.w.l.devices.at(-1).y-100-this.offset;
        for(let i=0;i<64;i++){
          let u=clamp(this.endAge*1.58-i*.006);
          if(u<=0||u>=1)continue;
          let xx=fromX+(x-fromX)*u,yy=fromY+(y-fromY)*u-sin(u*PI)*(124+sin(i*4)*i*.46);
          c.globalAlpha=(1-i/65)*.9;
          halo(c,xx,yy,13-i*.125,'#ffaf4dce');c.fillStyle='#fff5be';c.fillRect(xx,yy,3,2);
        }
        c.globalAlpha=glow;
        halo(c,x,y,284,'#ffdc917e');
        halo(c,x,y,118,'#ffbe6ab8');
        if(glow>0){
          c.lineWidth=2;c.strokeStyle='#ffeac294';
          c.globalAlpha=(1-glow)*glow*3;
          c.beginPath();c.arc(x,y,glow*256,0,TAU);c.stroke();
        }
      }
      c.globalAlpha=a;
      halo(c,x,y,74,'#ffcf8c7f');halo(c,x,y,31,'#ffe1a7a2');
      const g=grad(c,x,y,x-580,y,[0,'#ffe7ad41',1,'#f8ebd600']);
      path(c,g,x,y-5,x-600,y-18,x-600,y+190,x,y+5);
      c.restore();
    }
  }
  fog(c,w,y,level,alpha){
    const t=this.t;
    c.save();c.globalAlpha=alpha;
    let off=mod(-this.cam*level-t*level*29,671);
    for(let i=-1;i*671+off<w+300;i++){
      c.drawImage(this.mist,off+i*671-280,y-142+sin(i*3+t*.24)*15,1130,261);
    }
    c.restore();
  }
  flock(c,w,h,t){
    c.save();c.translate(w*.555-42*sin(.13*t),h*.408+7*sin(.41*t));
    for(let i=0;i<9;i++){
      let j=i%4;
      c.save();c.translate(21*i+17*sin(i*1.7+t*.31),-33*cos(i*4.7)+sin(.56*t+i)*14);
      c.rotate(.21*sin(i+t*.9));c.scale(.54+j*.18,.54+j*.18);
      this.gull(c,8+i%3,(.6+.4*sin(i+1.3*t))*(sin(i*13+t*4)*.65+.15),'rgba(7,13,17,'+(.83-j*.11)+')');c.restore();
    }
    c.restore();
  }
  gull(c,w,v,color){
    let y=-w*v;
    c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-w*.38,y-3,-w,y);
    c.quadraticCurveTo(-w*.49,y,-2,2);c.lineTo(1,2);c.quadraticCurveTo(w*.42,y-.1,w,y+1);
    c.quadraticCurveTo(w*.41,y-3,0,0);c.fillStyle=color;c.fill();
    path(c,color,-3,0,1,0,4,2,0,2,-5,4);
  }
  atmosphere(c,w,h,home){
    const t=this.t;
    const r=seed(633);
    c.save();
    for(let i=0;i<(home?86:125);i++){
      let speed=r(),x=mod(r()*w-t*(8+speed*24)-this.cam*(.36+speed*.87),w),
          y=mod(r()*h+sin(i+t)*4-t*(speed*10+7),h),v=.65+speed*speed*1.22;
      c.globalAlpha=(.22+.65*r())*(.5+.5*sin(i+t*.85));
      c.fillStyle=i%7===1?'#ffbb61':'#e6f1ee';c.fillRect(x,y,v,v*.75);
    }
    c.restore();
    // The grain, lens falloff and dark corners share one cached draw.
    const key=[w,h,home].join();
    if(this.shade?.key!==key){
      const screen=plate(w,h,this.canvas.width/w,b=>{
        b.fillStyle=b.createPattern(grain(),'repeat');b.globalAlpha=.53;
        b.fillRect(0,0,w,h);b.globalAlpha=1;
        const g=b.createRadialGradient(w*.53,h*.48,min(w,h)*.2,w*.5,h*.5,Math.hypot(w*.5,h*.5));
        g.addColorStop(0,'#01030800');g.addColorStop(.52,'#060a100e');g.addColorStop(.83,'#02060c56');g.addColorStop(1,'#030508b9');
        b.fillStyle=g;b.fillRect(0,0,w,h);
        if(home){
          b.fillStyle=grad(b,0,0,w,0,[0,'#0003069e',.24,'#040b1068',.47,'#02070a0b',.7,'transparent']);b.fillRect(0,0,w,h);
          b.fillStyle=grad(b,0,569,0,720,[0,'#02060800',1,'#020508b0']);b.fillRect(0,569,w,151);
        }else{
          b.fillStyle=grad(b,0,0,0,720,[0,'#04070c63',.2,'#03070c00',.75,'#04060700',1,'#020508a3']);b.fillRect(0,0,w,h);
        }
      });
      this.shade={key,screen};
    }
    c.drawImage(this.shade.screen,0,0,w,h);
  }
  title(c,w){
    const t=this.t;
    this.backdrop(c,'light',w,720,0);
    this.fog(c,w,500,.32,.26);
    if(w>600)this.flock(c,w,720,t);
    let r=seed(538);
    for(let i=0;i<310;i++){
      const x=w*(.64+(r()+r()+r()-1.5)*.19)+4*sin(i+t*1.22);
      const y=558+r()*183;
      c.fillStyle='rgba(255,243,224,'+(r()*.54*(.5+.5*sin(t*(2+r()*1.7)+i)))+')';
      c.fillRect(x,y+2*sin(i+t*1.15),r()*25+1,.45+r()*.97);
    }
    if(!this.coast)this.coast=coastSilhouette(w,720,1.55);
    c.drawImage(this.coast,0,0,w,720);
    const sx=w<675?.97:1.33;
    const x=w*.529;
    c.save();c.translate(x,548);c.scale(sx,sx);
    drawCourier(c,0,0,{time:t,grounded:true,wind:.93,title:true,dir:1,speed:0,stride:0,vy:0,land:0,dead:0,pulse:0,push:0});
    c.restore();
    this.atmosphere(c,w,720,true);
  }
  mid(c,width){
    const w=this.w,n=w.index,wood=n===0||n===3;
    c.save();
    const step=wood?573:660, pan=this.cam*.57;
    c.translate(-pan,0);
    for(let i=floor(pan/step)-1;i<=(pan+width+step)/step;i++){
      const k=mod(i,3),a=this.layer(k,false),x=i*step,sy=sin(i*16);
      c.globalAlpha=((wood?.44:.26)+.085*sy)*(n===3?clamp((3950-w.p.x)/2250):1);
      c.drawImage(a,x-a.width*.5,sy*43-84,a.width*(1+sy*.19),a.height);
      if(!wood){
        cable(c,x-160,94+sy*36,x+step-177,103+sin(i*16+16)*32,100+sy*71,4,'#111d24');
        cable(c,x-164,97+sy*36,x+step-182,98+sin(i*16+16)*32,132+sy*71,2,'#111d24');
      }
    }
    c.restore();
    this.fog(c,width,456,.56,.88);
    if(n!==2)this.flock(c,width,640,this.t);
    c.fillStyle=grad(c,0,297,0,600,[0,'#dfedee00',.63,'#e0ebed37',1,'#aec4cb08']);
    c.fillRect(0,297,width,303);
  }
  drawMachines(c,lo,hi){
    let w=this.w,t=this.t,m=TideMachinery;
    for(let a of w.l.platforms){
      if(a.x>hi||a.x+a.w<lo)continue;
      let {img,a:offset}=this.cacheFloor(a);
      c.drawImage(img,a.x-16,a.y-offset,a.w+32,offset+306);
    }
    for(let s of w.spans){
      if(s.x>hi||s.x+s.w<lo)continue;
      const echo=s.type==='echo';
      if(echo&&s.amount<1){
        c.save(); c.globalAlpha=(1-s.amount)*(.73+sin(t*3)*.2);
        c.setLineDash([7,10]);
        stroke(c,'#fff2ba',1.4,s.x,s.baseY,s.x+s.w,s.baseY);
        c.setLineDash([]);
        for(let j of [s.x,s.x+s.w]){
          let y=s.baseY+sin(t*2)*3;
          halo(c,j,y,30,'#e08d31ab');path(c,'#fff4c3',j,y-7,j+4,y,j,y+7,j-4,y);
        }
        c.restore();
      }
      if(s.type==='ferry'){
        for(let x of [s.x+15,s.x+s.w-15]){
          stroke(c,'#0a1014',2,x,-90,x,s.y+6);
          stroke(c,'#0f171b',1,x+6,-90,x+4,s.y+6);
        }
      }
      if(s.y>602)continue;
      m.bridge(c,s.x,s.y,s.w,28,t,echo?min(1,w.echo):+!!w.active[s.trigger]);
      if(echo){
        c.fillStyle='#a76321';c.fillRect(s.x,s.y-3,s.w,3);
        let f=w.echo/3.7;
        c.fillStyle='#ffedb6';c.fillRect(s.x+s.w*(1-f)*.5,s.y-3,s.w*f,3);
      }
    }
    for(let d of w.devices)if(d.x>lo&&d.x<hi){
      if(d.kind==='bell'){
        m.beacon(c,d.x,d.y,t,d.state);
        if(d.key.startsWith('tone')||d.key==='exit'){
          c.save();c.translate(d.x+13,d.y-166);
          c.fillStyle='#0a1014da';
          c.beginPath();c.arc(0,0,16,0,TAU);c.fill();
          c.strokeStyle='#f5d89c';c.lineWidth=.9;c.stroke();
          c.fillStyle=d.state?'#ffc160':'#ffedbd';c.textAlign='center';c.font='16px Georgia, serif';
          if(d.key==='exit'){
            stroke(c,'#ffe7a9',1.5,-8,0,7,0,1,-6);stroke(c,'#ffe7a9',1.5,7,0,1,6);
          }else c.fillText(['I','II','III'][d.key.at(-1)-1],0,5);
          c.restore();
        }
      }else m.lever(c,d.x,d.y,t,d.state);
    }
    for(let b of w.weights){
      if(b.end<lo||b.initial>hi)continue;
      if(b.key!=='pad')m.plate(c,b.end-18,b.y,104,t,b.press);
      else{c.fillStyle='#23292c';c.fillRect(b.end+68,b.y-8,9,11);}
      m.crate(c,b.x,b.y-68,68,68,t,b.push);
    }
    for(let g of w.gates){
      if(g.x>hi||g.x<lo)continue;
      m.gate(c,g.x,g.y-265,66,265,t,g.open);
    }
    if(!w.collected&&w.l.shard[0]>lo&&w.l.shard[0]<hi)m.shard(c,...w.l.shard,t);
  }
  effects(c){
    for(const f of this.fx){
      const k=f.age/f.life;
      c.save();
      if(f.kind==='wave'){
        for(let i=0;i<3;i++){
          const a=k-i*.08;
          if(a<0)continue;
          let d=12+390*(1-(1-a)**2);
          c.globalAlpha=(1-k)**2*.9;
          c.lineWidth=2.4/(1+i);
          c.strokeStyle=i?'#ffeec0':'#ffb861';
          c.beginPath();c.arc(f.x,f.y,d,0,TAU);c.stroke();
        }
        c.globalAlpha=(1-k)**3;
        halo(c,f.x,f.y,164+k*140,'#ffad4f99');
      }else{
        c.globalAlpha=1-k;
        if(f.spark)halo(c,f.x,f.y,f.size*4,'#f69517');
        c.fillStyle=f.spark?'#fff7ba':f.water?'#c1d8df':'#292f31';
        c.fillRect(f.x,f.y,f.size,f.size*(f.water?2:1));
      }
      c.restore();
    }
  }
  water(c,width){
    const t=this.t, y=595+sin(t)*1.5,k=this.canvas.width/width;
    let rip=this.rip,rc=rip.getContext('2d');
    rc.drawImage(this.canvas,0,(y-220-this.offset)*k,this.canvas.width,220*k,0,0,rip.width,166);
    c.save();c.translate(0,y);
    c.fillStyle='#121f27';c.fillRect(-8,0,width+16,220);
    c.globalAlpha=.69;
    for(let i=0;i<160;i+=2){
      const d=(1+i*.076)*(sin(i*1.5+t*1.33)+sin(i*2.63+t*2));
      c.drawImage(rip,0,162-i, rip.width,3,-6+d,i,width+12,2.5);
    }
    c.globalAlpha=1;
    c.fillStyle=grad(c,0,0,0,140,[0,'#04142055',.47,'#030c14a2',1,'#03070cf1']);c.fillRect(-4,0,width+8,200);
    const r=seed(7291);
    for(let i=0;i<300;i++){
      const x=mod(-this.cam*.96+r()*width,width);
      c.fillStyle='rgba(196,216,225,'+(r()*.4)+')';
      c.fillRect(x,r()**3*127+sin(t*2+i)*1.75,r()*53+5,.3+r()*.86);
    }
    c.restore();
  }
  play(c,width){
    let w=this.w,p=w.p,cam=this.cam,lo=cam-160,hi=cam+width+160;
    const d=STILL?0:this.shake;
    this.backdrop(c,w.l.image,width,720,clamp(p.x/w.endX));
    c.save();c.translate(0,-this.offset);
    this.mid(c,width);
    c.save();c.translate(-cam+d*sin(76*this.t),d*cos(88*this.t));
    this.drawMachines(c,lo,hi);
    for(let b of this.birds)if(b.x>lo&&b.x<hi&&b.y>-80){
      const {x,y,size}=b;
      if(b.fly){c.save();c.translate(x,y);this.gull(c,size*1.55,sin(b.phase+b.fly*15),'#090f12');c.restore();}
      else{
        const col='#040609';
        c.fillStyle=col;c.beginPath();c.ellipse(x,y-6,size*.58,size*.36,-.41,0,TAU);c.fill();
        const a=sin(this.t*3+b.phase);c.beginPath();c.arc(x+size*.46,y-10+a,3.26,0,TAU);c.fill();
        path(c,col,x+6,y-11+a,x+12,y-10+a,x+6,y-9+a);
        path(c,col,x-3,y-7,x-14,y-1,x,y-3);
        stroke(c,col,1.4,x+1,y-6,x-1,y+3,x+4,y+3);
      }
    }
    drawCourier(c,p.x,p.y,{...p,time:this.t,wind:.56+.26*sin(this.t*.75)});
    this.effects(c);
    c.restore();this.water(c,width);
    // Foreground never obscures the keeper. Thin layers out as they pass the camera.
    c.save();
    for(let j=0;j<2;j++){
      let x=mod(104-cam*1.27+j*1120,2240)-160;
      if(x>width+220)continue;
      let a=this.layer(j,true),v=clamp((abs(x-(p.x-cam))-155)/250);
      if(v<=.02)continue;
      c.globalAlpha=v*(w.index===3?clamp((4790-p.x)/2380)*.8: w.index===0?.81:.57);c.drawImage(a,x-333,-75,664,923);
    }
    c.restore();
    c.restore();this.atmosphere(c,width,720,false);

  }
  draw(){
    const c=this.c,home=!this.w,w=home?this.W:this.view;
    c.setTransform(this.canvas.width/w,0,0,this.canvas.width/w,0,0);
    if(!home&&this.W<w){
      c.fillStyle='#040608';c.fillRect(0,0,w,720*w/this.W);
      c.translate(0,(720*w/this.W-720)*.5);
    }
    if(home)this.title(c,w);
    else this.play(c,w);
  }
}
G.TideRenderer=TideRenderer;
})(globalThis);
