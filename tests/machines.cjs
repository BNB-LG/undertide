// Run with Playwright installed. Pass a PNG path to save a sprite contact sheet.
const { chromium } = require('playwright');
const path = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:1740,height:800}});
    await page.setContent('<body style="margin:0"><canvas width="1740" height="800"></canvas>');
    await page.addScriptTag({path:path.resolve(__dirname,'../src/machines.js')});
    await page.addScriptTag({path:path.resolve(__dirname,'../src/courier.js')});
    const result = await page.evaluate(()=>{
      const cv = document.querySelector('canvas');
      const c = cv.getContext('2d',{willReadFrequently:true});
      const m = window.TideMachinery;
      const checks = [];
      const alpha = (x,y) => c.getImageData(x,y,1,1).data[3];
      const reset = () => c.clearRect(0,0,cv.width,cv.height);
      for (const a of [.45,0,1,.1,.85,.98]) {
        reset();
        m.gate(c,123,100,66,265,1.24,a);
        const bottom = 100 + (1-a)*265;
        if (bottom > 145) checks.push(alpha(127,Math.floor(bottom-2)) > 150);
        checks.push(alpha(127,Math.max(150,Math.ceil(bottom+2))) === 0);
      }
      reset();
      m.bridge(c,213,235,402,27,1.25,1);
      checks.push(alpha(215,236)>210, alpha(613,236)>210, alpha(212,236)<32, alpha(615,236)<32);
      reset();
      const signature = () => [c.getTransform().toString(),c.globalAlpha,c.lineWidth,c.fillStyle,c.lineCap,c.strokeStyle,c.lineJoin].join(',');
      const base = signature();
      for (const a of [0,.5,1]) {
        const items = {crate:[310,221,68,68], plate:[401,289,105],gate:[579,70,66,265],beacon:[838,289],bridge:[970,289,228,28], lever:[1300,289],shard:[1460,239]};
        for(const [name,args] of Object.entries(items)){
          reset();
          m[name](c,...args,1.294,a);
          checks.push(signature()===base);
          checks.push(c.getImageData(args[0]-30,args[1]-80,100,130).data.some((val,i)=>i%4===3&&val>80));
        }
      }
      reset();
      const fog=c.createLinearGradient(0,0,1600,200);
      fog.addColorStop(0,'#66767a');
      fog.addColorStop(.36,'#bbc4c5');
      fog.addColorStop(.65,'#a1afb2');
      fog.addColorStop(1,'#788589');
      c.fillStyle=fog;
      c.fillRect(0,0,cv.width,cv.height);
      c.scale(2,2);
      c.fillStyle='#07090b';
      c.fillRect(0,355,667,60);
      c.fillRect(811,355,90,60);
      const t=2.3;
      m.crate(c,98,287,68,68,t,1);
      window.drawCourier(c,79,355,{time:t,push:1,grounded:true});
      m.plate(c,187,355,105,t,0);
      m.gate(c,345,90,66,265,t,.31);
      m.beacon(c,550,355,t,.33);
      m.lever(c,636,355,t,0);
      m.shard(c,743,260,t);
      m.bridge(c,667,355,144,26,t,1);
      return checks;
    });
    const failed = result.flatMap((v,i)=>v?[]:[i]);
    if (process.argv[2]) await page.screenshot({path:process.argv[2]});
    assert.deepEqual(failed,[]);
    console.log('Passed',result.length,'machine drawing and geometry checks.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e); process.exitCode=1;});
