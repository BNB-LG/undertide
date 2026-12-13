// Drive the portable file through every chapter at a deterministic clock rate.
// Real keyboard events feed game.js. Skip intermediate canvas draws only.
const {chromium}=require('playwright');
const path=require('node:path'),assert=require('node:assert/strict');
const url=require('node:url').pathToFileURL(path.join(__dirname,'../output/沉潮.html')).href;
const inputs=require('./walkthrough.cjs')();
(async()=>{
  const browser=await chromium.launch({args:['--mute-audio']});
  const errors=[];
  try{
    const p=await browser.newPage({viewport:{width:1280,height:720}});
    await p.context().setOffline(true);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',req=>{if(req.url().startsWith('http'))errors.push(req.url());});
    await p.addInitScript(()=>{
      const raf=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=fn=>{
        if(fn.name!=='frame')return raf(fn);
        window.nextFrame=fn;return 1;
      };
      let now=0;
      Object.defineProperty(performance,'now',{value:()=>now});
      window.tick=()=>window.nextFrame(now+=1000/120+.00005);
      Object.defineProperty(window,'TideRenderer',{set:K=>{
        window.K=class extends K{
          constructor(...a){super(...a);window.view=this;}
          draw(){if(window.paint)super.draw();}
        };
      },get:()=>window.K});
    });
    await p.goto(url);await p.evaluate(()=>view.ready);
    await p.evaluate(()=>{
      for(let i=0;i<100;i++)tick();
      document.querySelector('[data-act=begin]').click();
    });
    for(let index=0;index<inputs.length;index++){
      const status=await p.evaluate(({index,tape})=>{
        const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true}));
        let dir=0;
        const move=h=>{
          if(h!==dir){
            if(dir)key(dir===1?'KeyD':'KeyA',false);
            if(h)key(h===1?'KeyD':'KeyA',true);
            dir=h;
          }
        };
        const world=view.w;
        if(world.index!==index)throw Error('Bad automatic chapter transition '+index);
        // Each chapter starts with an empty accumulator.
        move(tape[0][0]);
        let i=0;
        for(const [h,j,s] of tape){
          move(h);
          if(j){key('Space',true);key('Space',false);}
          if(s){key('KeyE',true);key('KeyE',false);}
          window.paint=(i%90===0||i===tape.length-1);
          let before=world.t;
          tick();
          if(before===world.t)tick();
          if(world.dead)throw Error('Unexpected death '+[index,i,world.p.x,world.p.y]);
          i++;
        }
        move(0);
        const info={index,boat:world.collected,done:world.done,checkpoint:world.indexOfCheck};
        for(let i=0;view.w===world&&i<600;i++){window.paint=i%80===0;tick();}
        return info;
      },{index,tape:inputs[index]});
      console.log(status);assert.ok(status.done&&status.boat);
    }
    const result=await p.evaluate(()=>{
      window.paint=true;tick();window.paint=false;
      for(let i=0;i<110;i++)tick();
      return {mode:document.body.dataset.mode,end:document.querySelector('#end h2').textContent,
        save:JSON.parse(localStorage.getItem('undertide.save.v1'))};
    });
    assert.equal(result.mode,'end');assert.equal(result.end,'万灯归航');
    assert.deepEqual(result.save.boats,[true,true,true,true]);
    await p.waitForTimeout(510);await p.screenshot({path:path.join(__dirname,'../output/playwright/end.png')});
    await p.reload();await p.evaluate(()=>view.ready);
    const restored=await p.evaluate(()=>{
      document.querySelector('[data-act=chapters]').click();
      const places=document.querySelectorAll('.place:enabled');
      const got=document.querySelectorAll('.place .got').length;
      places[1].click();return [places.length,got,view.w.index,view.w.collected];
    });
    assert.deepEqual(restored,[4,4,1,true]);assert.deepEqual(errors,[]);
    console.log('All four offline chapters, finale, save, reload and replay passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
