'use strict';
// Measure the live browser animation clock under motion. Feed the same sequence
// at each physics tick as walkthrough.cjs, leaving rendering and audio enabled.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const url=pathToFileURL(path.resolve(__dirname,'../output/沉潮.html')).href;
const tapes=require('./walkthrough.cjs')();
(async()=>{
  const browser=await chromium.launch({args:['--mute-audio']});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:810}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(url);
    await p.evaluate(tapes=>{
      const step=TideWorld.prototype.step;
      const draw=TideRenderer.prototype.draw;
      window.stats=[[],[],[],[]];
      let last=performance.now();
      TideWorld.prototype.step=function(...input){
        let tick=this.t;
        const tape=tapes[this.index];
        return step.call(this,...(tape[Math.round(tick*120)]||input));
      };
      TideRenderer.prototype.draw=function(...args){
        draw.apply(this,args);
        const now=performance.now();
        if(this.w&&this.w.t>.25&&!this.w.done)stats[this.w.index].push(now-last);
        last=now;
      };
    },tapes);
    await p.getByRole('button',{name:'开始游戏'}).click();
    await p.waitForSelector('body[data-mode="end"]',{timeout:150000});
    const result=await p.evaluate(()=>({chapters:stats.map(times=>{
      const sorted=times.slice().sort((a,b)=>a-b);
      return {frames:times.length,fps:+(1000*times.length/times.reduce((a,b)=>a+b,0)).toFixed(1),p95ms:+sorted[Math.floor(times.length*.95)].toFixed(1)};
    }),resolution:[world.width,world.height],end:document.querySelector('#end h2').textContent}));
    console.log(JSON.stringify(result));
    assert.equal(result.end,'万灯归航');assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
