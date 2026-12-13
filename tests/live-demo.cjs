// Local Playwright Chromium, FFmpeg, ffprobe. Run node tests/live-demo.cjs [--sample].
// The real index.html, game.js and all assets come from a loopback HTTP server.
'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const assert=require('node:assert/strict'),{once}=require('node:events');
const {execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),output=path.join(root,'output');
const sample=process.argv.includes('--sample'), tapes=require('./walkthrough.cjs')();
const file=path.join(output,sample?'capture-sample.mp4':'Undertide-Gameplay-1080p60.mp4');
const width=1920,height=1080,fps=60,rate=48000;
const server=http.createServer((req,res)=>{
  const name=req.url.slice(1);
  if(!/^(index\.html|src\/[\w-]+\.(js|css)|assets\/[\w-]+\.webp)$/.test(name)){
    res.writeHead(404);return res.end();
  }
  const mime={js:'text/javascript',css:'text/css',html:'text/html',webp:'image/webp'};
  const data=fs.readFileSync(path.join(root,name));
  res.writeHead(200,{'Content-Type':mime[name.split('.').pop()],'Content-Length':data.length});
  res.end(data);
});

// Drive the browser animation clock and original Web Audio graph together.
function installClock(rate){
  let ms=0,draw;
  const raf=requestAnimationFrame.bind(window);
  window.requestAnimationFrame=cb=>{
    if(cb.name!=='frame')return raf(cb);
    draw=cb;return 1;
  };
  Object.defineProperty(performance,'now',{value:()=>ms});
  window.stepClock=ticks=>{ms+=ticks*(1000/120+.00001);draw(ms);};
  const audio=new OfflineAudioContext(2,rate*140,rate);
  const resume=audio.resume.bind(audio);
  // Resume only on a frame boundary, not on key presses.
  audio.resume=()=>Promise.resolve();
  window.AudioContext=function(){return audio;};
  const stopped=audio.suspend(0),rendered=audio.startRendering();
  window.audioClock={
    ready:stopped,
    async advance(t){const wait=audio.suspend(t);await resume();await wait;},
    async finish(){await resume();return rendered;}
  };
}

async function record({width,height,fps,rate,tapes,sample}){
  const $=id=>document.getElementById(id);
  const world=$('world'),render=document.createElement('canvas');
  render.width=width;render.height=height;
  const c=render.getContext('2d',{alpha:false});
  const blob64=parts=>new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=reject;reader.readAsDataURL(new Blob(parts));
  });
  await Promise.all([document.fonts.ready,audioClock.ready,...Array.from(document.images,i=>i.decode())]);
  if(document.body.dataset.mode!=='title'||localStorage.length)throw Error('Expected a fresh title screen');
  if(world.width!==width||world.height!==height)throw Error('Unexpected game canvas size');
  // Capture native transparent UI pixels separately from each moving canvas
  // frame. Reuse those pixels only while their content and CSS stay identical.
  const isolate=document.createElement('style');
  isolate.textContent='html,body,#game{background:transparent!important}#world,#fade{visibility:hidden!important}';
  document.head.append(isolate);
  const animStart=new WeakMap(), hints=new Set(),seen=[],checkpoints=[];
  let bitmap,oldSignature,frame=0,encoded=0,captureCount=0,encoderError,packets=[],clock=0;
  const encoder=new VideoEncoder({
    output(chunk){
      if(chunk.timestamp!==Math.round(encoded*1e6/fps))encoderError=Error('Frame lost or reordered '+encoded);
      const bytes=new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);packets.push(bytes);encoded++;
    },
    error:e=>{encoderError=e;}
  });
  const cfg={codec:'avc1.64002A',avc:{format:'annexb'},latencyMode:'realtime',width,height,
    framerate:fps,bitrate:22000000,hardwareAcceleration:'prefer-software'};
  if(!(await VideoEncoder.isConfigSupported(cfg)).supported)throw Error('No H.264 encoding');
  encoder.configure(cfg);
  async function drain(){
    if(encoderError)throw encoderError;
    await encoder.flush();
    if(encoderError)throw encoderError;
    await sendVideo(await blob64(packets));packets.length=0;
  }
  const style=id=>getComputedStyle($(id));
  async function capture(){
    const mode=document.body.dataset.mode;
    if(mode==='end')isolate.disabled=true;
    if(!['title','play','end'].includes(mode))throw Error('Unexpected game mode '+mode);
    // Sample each original CSS timing function at its presentation time.
    for(const a of document.getAnimations()){
      if(!animStart.has(a)){a.pause();animStart.set(a,frame);}
      a.currentTime=Math.min((frame-animStart.get(a))*1000/fps,a.effect.getComputedTiming().endTime);
    }
    const fade=style('fade');
    const signature=mode==='play'?[
      mode,$('chapterMark').textContent,$('intro').textContent,style('intro').opacity,
      $('hint').innerHTML,style('hint').opacity,$('notice').textContent,style('notice').opacity
    ].join('/'):mode==='title'?[
      mode,$('title').querySelector('.chosen')?.textContent,
      ...Array.from(document.querySelectorAll('#title button'),b=>getComputedStyle(b).color+getComputedStyle(b,'::before').transform)
    ].join('/'):frame;
    if(signature!==oldSignature){
      const image=new Image();
      image.src='data:image/png;base64,'+await captureDOM();
      await image.decode();
      if(image.naturalWidth!==width||image.naturalHeight!==height)throw Error('Wrong HUD dimensions');
      bitmap=image;oldSignature=signature;captureCount++;
      if(mode==='play'&&$('hint').textContent)hints.add($('hint').textContent);
    }
    if(mode!=='end')c.drawImage(world,0,0);
    c.drawImage(bitmap,0,0);
    if(mode!=='end'&&Number(fade.opacity)>0){
      c.globalAlpha=Number(fade.opacity);c.fillStyle=fade.backgroundColor;
      c.fillRect(0,0,width,height);c.globalAlpha=1;
    }
    const vf=new VideoFrame(render,{timestamp:Math.round(frame*1e6/fps)});
    encoder.encode(vf,{keyFrame:frame%(fps*2)===0});vf.close();
    if(encoder.encodeQueueSize>3)await new Promise(resolve=>encoder.addEventListener('dequeue',resolve,{once:true}));
    if(encoderError)throw encoderError;
    if(++frame%(fps*2)===0)await drain();
    if(frame%(fps*5)===0)console.log('Recorded '+frame/fps+'s, '+captureCount+' DOM captures');
  }
  async function tick(steps=2){
    stepClock(steps);clock+=steps;
    await audioClock.advance(clock/120);
    if(clock%2===0)await capture();
  }
  async function wait(n){for(let i=0;i<n;i++)await tick();}
  async function tap(k){await keys([['press',k]]);}
  await wait(46);await tap('ArrowDown');
  await wait(35);await tap('ArrowUp');
  await wait(58);await tap('Enter');
  for(let chapter=0;chapter<tapes.length;chapter++){
    const mark=['I','II','III','IV'][chapter];
    if($('chapterMark').querySelector('em').textContent!==mark)throw Error('Wrong chapter '+chapter);
    seen.push({chapter:$('chapterMark').textContent,frame});
    console.log('Entered '+$('chapterMark').textContent+' at frame '+frame);
    await wait(138);
    const tape=tapes[chapter];
    let held=0;
    const keyFor=dir=>dir===1?'ArrowRight':'ArrowLeft';
    const actions=([dir,j,s])=>{
      const change=[];
      if(dir!==held){
        if(held)change.push(['up',keyFor(held)]);
        if(dir)change.push(['down',keyFor(dir)]);
      }
      if(j)change.push(['press','Space']);
      if(s)change.push(['press','e']);
      return change;
    };
    for(let i=0;i<tape.length;){
      const change=actions(tape[i]);
      if(change.length)await keys(change);
      held=tape[i][0];
      // Dispatch every key edge, even one falling between two recorded frames.
      const n=(clock%2 || (i+1<tape.length&&actions(tape[i+1]).length))?1:2;
      await tick(n);i+=n;
      if(sample&&frame>=fps*7)break;
    }
    if(held)await keys([['up',keyFor(held)]]);
    if(sample)break;
    let grace=0;
    while(document.body.dataset.mode==='play'&&$('chapterMark').querySelector('em').textContent===mark){
      if(++grace>fps*5)throw Error('Replay failed to finish '+mark+' at '+frame+' / '+$('hint').textContent);
      await tick();
    }
    const save=JSON.parse(localStorage.getItem('undertide.save.v1'));
    if(!save.boats[chapter])throw Error('Missed paper boat in '+mark);
    checkpoints.push(save.checks[chapter]);
  }
  if(!sample){
    if(document.body.dataset.mode!=='end'||$('end').querySelector('h2').textContent!=='万灯归航')throw Error('Unexpected ending');
    await wait(192);
  }
  if(clock%2)await tick(1);
  await drain();encoder.close();
  if(frame!==encoded||frame*2!==clock)throw Error('A/V clock mismatch');
  const audio=await audioClock.finish();
  const left=audio.getChannelData(0),right=audio.getChannelData(1);
  const samples=frame*rate/fps,pcm=new Int16Array(samples*2);
  let peak=0,energy=0,diff=0;
  for(let i=0;i<samples;i++){
    const fade=Math.min(1,(samples-i)/(rate*.35));
    peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
    energy+=left[i]**2+right[i]**2;
    diff+=Math.abs(left[i]-right[i]);
    pcm[2*i]=Math.round(left[i]*fade*32767);pcm[2*i+1]=Math.round(right[i]*fade*32767);
  }
  if(peak>=1||energy/samples<.00002||diff/samples<.0001)throw Error('Bad stereo audio');
  for(let i=0;i<pcm.length;i+=rate*8)await sendAudio(await blob64([pcm.subarray(i,i+rate*8)]));
  return {frame,encoded,captureCount,samples,peak,rms:Math.sqrt(energy/pcm.length),seen,checkpoints,
    hints:[...hints],save:JSON.parse(localStorage.getItem('undertide.save.v1'))};
}

(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const tmp=fs.mkdtempSync(path.join(output,'capture-'));
  const raw=path.join(tmp,'capture.h264'),audio=path.join(tmp,'capture.s16le');
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,args:['--mute-audio']});
  try {
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
    const client=await page.context().newCDPSession(page);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('requestfailed',r=>errors.push(r.url()));
    page.on('console',m=>{if(m.type()==='log')console.log(m.text());});
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.addInitScript(installClock,rate);
    await page.exposeFunction('sendVideo',data=>fs.appendFileSync(raw,Buffer.from(data,'base64')));
    await page.exposeFunction('sendAudio',data=>fs.appendFileSync(audio,Buffer.from(data,'base64')));
    await page.exposeFunction('keys',async actions=>{
      for(const [action,key] of actions)await page.keyboard[action](key);
    });
    await client.send('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}});
    await page.exposeFunction('captureDOM',async()=>(
      await client.send('Page.captureScreenshot',{format:'png',optimizeForSpeed:true,fromSurface:true})
    ).data);
    await page.goto(origin+'/index.html');
    const report=await page.evaluate(record,{width,height,fps,rate,tapes,sample});
    console.log(report);
    assert.deepEqual(errors,[]);
    if(!sample){
      assert.equal(report.save.complete,true);
      assert.deepEqual(report.save.boats,[true,true,true,true]);
      assert.equal(report.seen.length,4);
      assert(report.hints.length>10);
    }
    assert.equal(fs.statSync(audio).size,report.samples*4);
    execFileSync('ffmpeg',['-hide_banner','-v','error','-y','-r',String(fps),'-f','h264','-i',raw,
      '-f','s16le','-ar',String(rate),'-ac','2','-i',audio,'-map','0:v','-map','1:a',
      '-c:v','copy','-c:a','aac','-b:a','224k','-movflags','+faststart',file]);
    const [v,a]=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',file])).streams;
    assert.equal(v.codec_name,'h264');assert.equal(v.pix_fmt,'yuv420p');
    assert.equal(v.width,width);assert.equal(v.height,height);
    assert.equal(v.avg_frame_rate,fps+'/1');assert.equal(+v.nb_frames,report.encoded);
    assert.equal(a.codec_name,'aac');assert.equal(a.channels,2);assert.equal(+a.sample_rate,rate);
    assert(Math.abs(+v.duration-report.encoded/fps)<.001&&Math.abs(+a.duration-+v.duration)<.025);
    execFileSync('ffmpeg',['-v','error','-xerror','-i',file,'-f','null','-']);
    console.log(path.basename(file),v.duration+' s',v.bit_rate+' bps',report.encoded+' frames','full decode OK');
  }finally{
    await browser.close();server.close();
    fs.rmSync(tmp,{recursive:true,force:true});
  }
})().catch(e=>{server.close();console.error(e);process.exitCode=1;});
