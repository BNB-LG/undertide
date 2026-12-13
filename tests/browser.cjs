// End-to-end local smoke test and reproducible performance sample.
const {chromium}=require('playwright');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const dir=path.resolve(__dirname,'../output/playwright');
const url=process.argv[2]||pathToFileURL(path.resolve(__dirname,'../index.html')).href;
fs.mkdirSync(dir,{recursive:true});
async function measure(page,label){
  const data=await page.evaluate(async()=>{
    const a=[];
    for(let i=0;i<110;i++)a.push(await new Promise(requestAnimationFrame));
    const v=a.slice(10).map((t,i)=>t-a[i+9]);
    return {fps:+(100000/(a[109]-a[9])).toFixed(2),msP95:+v.sort((a,b)=>a-b)[94].toFixed(2),resolution:[world.width,world.height]};
  });
  console.log(label,JSON.stringify(data));
}
(async()=>{
  const browser=await chromium.launch({args:['--mute-audio']});
  try{
    const errors=[];
    const prepare=async(viewport,opts={})=>{
      const page=await browser.newPage({viewport,...opts});
      page.on('pageerror',e=>errors.push(e.message));
      page.on('requestfailed',req=>errors.push(req.url()+' '+req.failure()?.errorText));
      await page.addInitScript(()=>{
        // Observe the production game without changing the simulation.
        Object.defineProperty(window,'TideRenderer',{set:K=>{window.Renderer=class extends K{constructor(...a){super(...a);window.view=this;}};},get:()=>window.Renderer});
      });
      await page.goto(url);
      await page.waitForFunction(()=>document.querySelector('#fade').style.opacity==='0');
      return page;
    };
    const p=await prepare({width:1440,height:810});
    const shot=(name,page=p)=>page.screenshot({path:path.join(dir,name+'.png')});
    const action=async(a)=>p.locator('[data-act="'+a+'"]:visible').first().click();
    await shot('title');
    await measure(p,'title');
    await action('chapters');await p.waitForTimeout(410);await shot('chapters');
    assert.equal(await p.locator('.place:disabled').count(),3);
    await p.keyboard.press('Escape');await action('guide');await p.waitForTimeout(410);await shot('guide');await action('back');
    await p.keyboard.press('m');assert.equal(await p.locator('#audio').getAttribute('aria-label'),'打开声音');
    await p.keyboard.press('m');
    await action('begin'); await p.waitForTimeout(1100);await shot('woods-intro');
    await measure(p,'play');
    await p.keyboard.down('d');await p.waitForFunction(()=>view.w.p.x>565);
    await p.keyboard.up('d');await p.waitForTimeout(110);await shot('jump-hint');
    await p.keyboard.press('Space');await p.waitForFunction(()=>view.w.p.vy<0);
    await p.keyboard.press('Escape'); await p.waitForTimeout(410);await shot('pause');
    assert.equal(await p.getAttribute('body','data-mode'),'pause');
    await action('guide');await p.keyboard.press('Escape');await action('resume');
    await p.keyboard.press('r');await p.waitForFunction(()=>view.w.p.x===308);
    await p.keyboard.down('ArrowRight');await p.waitForFunction(()=>view.w.dead>0);await p.keyboard.up('ArrowRight');
    await p.waitForFunction(()=>!view.w.dead&&view.w.p.x===308);
    console.log('Keyboard, menu, audio toggle, pause, reset, drowning & respawn passed');
    await p.close();
    const m=await prepare({width:852,height:393},{isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await shot('mobile',m);await m.locator('[data-act=begin]').tap();
    await m.waitForTimeout(1100);await shot('mobile-woods',m);
    await m.locator('[data-pad=jump]').tap();await m.waitForFunction(()=>view.w.p.vy<0);
    const loc=await m.locator('[data-pad=right]').boundingBox();
    const client=await m.context().newCDPSession(m);
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:loc.x+20,y:loc.y+20}]});
    await m.waitForFunction(()=>view.w.p.x>402);
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await m.locator('#pauseKey').tap();await m.locator('#pause [data-act=home]').tap();
    await m.setViewportSize({width:393,height:852});await m.waitForTimeout(900);
    await shot('portrait',m);await m.close();
    console.log('Touch movement, jump, pause and rotation passed');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
