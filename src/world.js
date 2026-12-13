(function (G){
  'use strict';
  const {abs,min,max,cos,PI}=Math;
  const approach=(v,b,by)=>v<b?min(b,v+by):max(b,v-by);
  const clamp=(v,lo=0,hi=1)=>min(hi,max(lo,v));
  const ease=u=>u*u*(3-2*u);
  const dt=1/120;
  const inside=(p,x,r=7)=>x>=p.x-r&&x<=p.x+p.w+r;
  class World {
    static STEP=dt;
    constructor(index=0,check=0,collected=false){
      this.index=index;
      this.l=G.TIDE_LEVELS[index];
      this.indexOfCheck=clamp(check,0,this.l.checks.length-1);
      this.collected=collected;
      this.events=[];
      this.t=0;
      this.spawn();
    }
    spawn(){
      const l=this.l;
      const [x,y]=l.checks[this.indexOfCheck];
      this.p={x,y,vx:0,vy:0,dir:1,grounded:true,land:0,push:0,pulse:0,stride:0,dead:0,speed:0};
      this.ground=l.platforms.find(a=>inside(a,x)&&a.y===y);
      this.active={};
      this.coyote=.105; this.buffer=0; this.cool=0; this.echo=0; this.dead=0; this.done=false;
      this.solved=0; this.scrape=0;
      this.devices=l.devices.map(o=>{
        const used=o.x<x-96;
        if(used) this.active[o.key]=true;
        return {...o,state:+used};
      });
      this.weights=l.weights.map(o=>{
        const used=o.end<x-65;
        if(used) this.active[o.key]=true;
        return {...o,initial:o.x,x:used?o.end:o.x,press:+used,push:0};
      });
      this.gates=l.gates.map(g=>{
        if (g.x<x-70) this.active[g.key]=true;
        return {...g,open:+!!this.active[g.key]};
      });
      if (this.active.song) this.solved=3;
      this.spans=l.spans.map(o=>{
        let ready=!!this.active[o.trigger]||o.type==='ferry';
        return {...o,baseX:o.x,baseY:o.y,age:0,kind:o.type,solid:ready,amount:+ready,y:ready?o.y:640};
      });
      this.floors=[...l.platforms,...this.spans];
      this.endX=l.devices.at(-1).x;
    }
    event(type,x=this.p.x,y=this.p.y,power=1) {this.events.push({type,x,y,power});}
    reset(){
      this.spawn();
      this.event('revive');
    }
    get nearby(){
      const p=this.p;
      return this.devices.find(d=>abs(p.x-d.x)<=87&&abs(p.y-d.y)<85&&(!this.active[d.key]||d.key.startsWith('tone')&&!this.active.song));
    }
    get hint(){
      let d=this.nearby;
      if(d) return d.key.startsWith('tone')?'song':d.key==='exit'?(this.index===3?'final':'exit'):d.kind;
      for(const [a,b,key] of this.l.hints) if(this.p.x>=a&&this.p.x<b){
        if (key==='bell'&&this.active.wake||key==='song'&&this.active.song||
            key==='push'&&this.active.cargo||key==='climb'&&this.p.y<400||
            key==='lever'&&this.active.liftgate||key==='crate'&&this.active.lock||
            key==='ferry'&&this.active.ferry||key==='rail'&&this.devices.some(d=>abs(this.p.x-d.x)<260&&this.active[d.key])) return '';
        return key;
      }
      return '';
    }
    signal(){
      const d=this.nearby, p=this.p;
      if(this.cool>0) return;
      this.cool=.34; p.pulse=1;
      this.echo=3.7;
      this.event('pulse',p.x+23*p.dir,p.y-35,d?.key.startsWith('tone') ? .23 : .78);
      if(!d) return;
      if(d.key.startsWith('tone')){
        const tone=Number(d.key.at(-1));
        this.event(d.key,d.x,d.y-100);
        if(tone===this.l.song[this.solved]){
          this.active[d.key]=true;
          if(++this.solved===3){this.active.song=true;this.event('activate',d.x,d.y-100);}
        }else{
          this.solved=0;
          for(let i=1;i<=3;i++)this.active['tone'+i]=false;
          this.event('wrong',d.x,d.y);
          if(tone===this.l.song[0]){this.active[d.key]=true;this.solved=1;}
        }
        return;
      }
      this.active[d.key]=true;
      this.event(d.kind==='bell'?'bell':'click',d.x,d.y-90);
      if(d.key==='exit'){
        this.done=true;
        this.event('finish',d.x,d.y-90);
      }else this.event('rumble',d.x+150,d.y);
    }
    moveMachines(){
      for(const d of this.devices)d.state=approach(d.state,+!!this.active[d.key],dt*2.75);
      for(const g of this.gates)g.open=approach(g.open,+!!this.active[g.key],dt*1.22);
      for(const b of this.weights){
        b.press=approach(b.press,+!!this.active[b.key],dt*6);
        b.push=max(0,b.push-dt*8);
      }
      for(const s of this.spans){
        const lastY=s.y,lastX=s.x;
        if(s.type==='ferry'){
          if(this.active[s.trigger]) s.age+=dt;
          const u=.5-.5*cos(2*PI*s.age/s.period);
          s.x=s.baseX+s.dx*u;
          s.y=s.baseY+s.dy*u;
        }else{
          const on=s.type==='echo'?this.echo>0:!!this.active[s.trigger];
          s.amount=approach(s.amount,+on,dt*(on?3.4:2.6));
          s.y=s.baseY+(640-s.baseY)*(1-ease(s.amount));
          s.solid=s.amount>.15;
        }
        if(this.ground===s){this.p.x+=s.x-lastX;this.p.y+=s.y-lastY;}
      }
    }
    step(horizontal=0,jump=false,signal=false){
      this.t+=dt;
      const p=this.p;
      if(this.dead){
        this.dead+=dt;
        p.dead=min(1,this.dead*1.65);p.y+=dt*(115-80*p.dead);
        if(this.dead>.94)this.reset();
        return;
      }
      if(this.done){
        this.moveMachines();p.speed=0;p.push=0;p.land=0;p.pulse=max(0,p.pulse-dt);
        return;
      }
      this.cool-=dt; this.echo=max(0,this.echo-dt);
      this.scrape-=dt;
      p.pulse=max(0,p.pulse-dt*1.4);
      p.push=max(0,p.push-dt*9);
      p.land=max(0,p.land-dt*4.2);
      if(signal)this.signal();
      this.moveMachines();
      if(jump)this.buffer=.14;
      if(this.buffer>0&&this.coyote>0){
        p.vy=-657; p.grounded=false; p.push=0; this.ground=null;
        this.buffer=0;this.coyote=0;
        this.event('jump');
      }
      this.buffer-=dt;this.coyote-=dt;
      const oldX=p.x,oldY=p.y,wasOn=p.grounded;
      if(horizontal)p.dir=horizontal;
      p.vx=approach(p.vx,horizontal*295,dt*(p.grounded?(horizontal?2450:3350):1580));
      p.x=clamp(p.x+p.vx*dt,60,this.endX+64);
      p.vy=min(1000,p.vy+1750*dt);
      p.y+=p.vy*dt;
      // The top of a box is a platform. Walking against its side engages the hands.
      for(const b of this.weights){
        const edge=b.x-19,back=b.x+87;
        if(oldY>b.y-67&&oldY<b.y+68){
          if(oldX<=edge+.01&&p.x>edge){
            if(wasOn&&horizontal>0&&!this.active[b.key]){
              const moved=min(b.end-b.x,dt*112,p.x-edge);
              b.x+=moved;b.push=1;p.push=1;
              if(this.scrape<=0){this.event('scrape');this.scrape=.19;}
              if(b.x>=b.end-.001){
                b.x=b.end; this.active[b.key]=true;
                this.event('activate',b.x+34,b.y);
              }
            }
            p.x=b.x-19; p.vx=min(112,p.vx);
          }
          if(oldX>=back-.01&&p.x<back){
            if(wasOn&&horizontal<0&&!this.active[b.key]){
              b.x=max(b.initial,b.x-dt*95);p.push=1;b.push=1;
            }
            p.x=b.x+87;p.vx=max(-95,p.vx);
          }
        }
      }
      for(const g of this.gates){
        if(p.y-70<g.y-265*g.open&&p.y>g.y-265){
          if(oldX<=g.x-14&&p.x>g.x-14){p.x=g.x-14;p.vx=0;}
          if(oldX>=g.x+80&&p.x<g.x+80){p.x=g.x+80;p.vx=0;}
        }
      }
      let ground=null,best=Infinity;
      if(p.vy>=0){
        for(const a of this.floors){
          if(a.solid===false||!inside(a,p.x))continue;
          if(oldY<=a.y+.15&&p.y>=a.y&&a.y<best){ground=a;best=a.y;}
        }
        for(const b of this.weights){
          if(oldY<=b.y-67&&p.y>=b.y-68&&p.x>=b.x-8&&p.x<=b.x+76&&b.y-68<best){
            ground=b;best=b.y-68;
          }
        }
      }
      if(ground){
        if(!wasOn&&p.vy>140){p.land=min(1,p.vy/710);this.event('land',p.x,best,p.land);}
        p.y=best; p.vy=0; this.coyote=.105;
      }
      this.ground=ground;p.grounded=!!ground;
      const delta=abs(p.x-oldX);
      p.speed=approach(p.speed,min(1,delta/(295*dt)),dt*9);
      const oldStride=p.stride;
      p.stride+=delta*2*PI/115;
      if(ground&&Math.floor(p.stride/PI)>Math.floor(oldStride/PI))this.event('step',p.x,p.y,.45+p.speed*.52);
      if(p.y>=595){
        this.dead=.001;this.event('splash',p.x,595);this.event('death');return;
      }
      const [sx,sy]=this.l.shard;
      if(!this.collected&&abs(p.x-sx)<32&&abs(p.y-43-sy)<48){
        this.collected=true;
        this.event('collect',sx,sy);
      }
      const next=this.l.checks[this.indexOfCheck+1];
      if(next&&ground&&p.x>=next[0]&&abs(p.y-next[1])<2){
        this.indexOfCheck++; this.event('check',...next);
      }
    }
  }
  G.TideWorld=World;
})(globalThis);
