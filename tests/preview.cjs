// Offline gameplay capture. Requires a local Playwright Chromium, ffmpeg and ffprobe.
// node tests/preview.cjs [--sample]  -- sample renders short excerpts for pipeline QA.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { mkdirSync } = require('node:fs');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');
const walkthrough = require('./walkthrough.cjs');
const root = path.resolve(__dirname, '..');
const sample = process.argv.includes('--sample');
const fps = 60, width = 1280, height = 720, sr = 48000;
const base = path.join(root, 'output/preview'+(sample ? '-check' : ''));

// [chapter, in, out, sample time] in seconds of the verified 120 Hz input tape.
const cuts = [
  [-1, 0, 2.35, .90],
  [0, .45, 6.55, 4.20],
  [1, 1.60, 5.90, 4.55],
  [2, 10.05, 14.95, 12.83],
  [2, 19.70, 24.85, 23.50],
  [3, 13.90, 18.80, 16.62],
  [3, 18.80, 25.55, 22.65]
].map(([chapter,start,end,test]) => ({
  chapter,
  from:Math.round((sample ? test-.25 : start)*fps),
  to:Math.round((sample ? test+.25 : end)*fps)
}));
const frames = cuts.reduce((a,c) => a+c.to-c.from, 0);
const duration = frames/fps;
const tapes = walkthrough();

async function capture({cuts,tapes,title,fps,width,height,frames,sr,sample}) {
  let seed = 5397;
  Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0)/4294967296;
  const canvas = document.querySelector('canvas');
  const renderer = new TideRenderer(canvas);
  const logo = new Image();
  logo.src = title;
  await Promise.all([renderer.ready,logo.decode()]);
  if (canvas.width !== width || canvas.height !== height) throw new Error('Bad render resolution');
  const config = {
    codec:'avc1.640028',avc:{format:'annexb'},latencyMode:'realtime',
    hardwareAcceleration:'prefer-software',framerate:fps,width,height,bitrate:9500000
  };
  if (!(await VideoEncoder.isConfigSupported(config)).supported) throw new Error('Chromium needs AVC encoding support');
  let videoBytes = [], encoded = 0, encoderError;
  const video = new VideoEncoder({
    output: chunk => {
      if (chunk.timestamp !== Math.round(encoded*1e6/fps)) {
        encoderError = new Error('Encoder skipped/reordered frame '+encoded);
      }
      const dest = new Uint8Array(chunk.byteLength);
      chunk.copyTo(dest);
      videoBytes.push(dest);
      encoded++;
    },
    error: error => {encoderError=error;}
  });
  video.configure(config);
  const blobString = parts => new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(new Blob(parts));
  });
  const sounds = [], counts = {};
  let w, frame = 0, priorChapter = null, chapterFrame = 0, score = 0;
  function step(visible) {
    const events = [];
    if (w) {
      for (let half = 0; half < 120/fps; half++) {
        const input = tapes[w.index][chapterFrame*120/fps + half] || [];
        w.step(...input);
        for (const e of w.events) {
          if (e.type === 'death') throw new Error('Replay diverged');
          renderer.event(e);
          events.push([e.type,e.power,Math.min(.85,Math.max(-.85,(e.x-w.p.x)/610))]);
        }
        w.events.length = 0;
      }
      if (w.l.song && w.p.x>4570 && w.p.x<5540 && !w.active.song) {
        const k=Math.floor(score/.72);
        if (k<3 && Math.floor((score+1/fps)/.72)>k) events.push(['tone'+w.l.song[k],.53,0]);
        score+=1/fps;
      }
    }
    renderer.update(1/fps,!!w);
    chapterFrame++;
    if (!visible) return;
    const machine=w?Math.max(0,...w.spans.map(s=>s.type==='ferry'&&w.active[s.trigger]?1-Math.abs(s.x+s.w*.5-w.p.x)/550:0)):0;
    const environment = {
      x:w?.p.x||0,speed:w?.p.vx||0,water:w?.ground?.kind==='rock'?.36:.85,
      machine,wind:.46+.18*Math.sin(renderer.t*.51),surface:w?.ground?.kind||'deck'
    };
    for (const [name] of events) counts[name]=(counts[name]||0)+1;
    sounds.push({chapter:w?.index??-1,environment,events});
  }
  for (let i=0;i<cuts.length;i++) {
    const {chapter,from,to} = cuts[i];
    const contiguous = priorChapter===chapter && chapterFrame===from;
    if (!contiguous) {
      w = chapter<0 ? null : new TideWorld(chapter);
      renderer.setWorld(w);
      chapterFrame=0; score=0;
      while(chapterFrame<from) step(false);
    }
    priorChapter=chapter;
    console.log('Rendering shot '+(i+1)+' of '+cuts.length+' ('+frame+'/'+frames+')');
    for (let j=from;j<to;j++,frame++) {
      step(true);
      renderer.draw();
      const c=renderer.c;
      c.save(); c.resetTransform();
      if (!w) c.drawImage(logo,0,0);
      if (!sample) {
        // Use the game's own dark transition color, leaving the action unobscured.
        const fade=Math.max(0,1-(frames-frame-1)/(.73*fps),
          i===0?1-(to-j)/(.24*fps):0,i===1?1-(j-from)/(.21*fps):0);
        if (fade) { c.fillStyle='rgba(3,6,9,'+fade+')'; c.fillRect(0,0,width,height); }
      }
      c.restore();
      const vf = new VideoFrame(canvas,{timestamp:Math.round(frame*1e6/fps)});
      video.encode(vf,{keyFrame:(!contiguous && j===from) || (j-from)%(fps*2)===0});
      vf.close();
      if (video.encodeQueueSize>3) {
        await new Promise(resolve=>video.addEventListener('dequeue',resolve,{once:true}));
      }
      if (encoderError) throw encoderError;
    }
    await video.flush();
    if (encoderError) throw encoderError;
    await window.sendEncoded(await blobString(videoBytes));
    videoBytes = [];
  }
  video.close();
  if (frame!==frames || encoded!==frames || sounds.length!==frames) throw new Error('Incomplete capture');

  // Schedule real gameplay cues into WebAudio at matching presentation times.
  // OfflineAudioContext suspends on a render quantum boundary (<3 ms at 48 kHz).
  const ctx = new OfflineAudioContext(2,frames*sr/fps,sr);
  window.AudioContext=function () { return ctx; };
  const audio = new TideAudio();
  audio.unlock();
  function cue({chapter,events,environment}) {
    audio.scene(chapter<0?'title':'play',Math.max(0,chapter));
    for (const event of events) audio.play(...event);
    audio.update(1/fps,environment);
  }
  cue(sounds[0]);
  const tasks=sounds.slice(1).map((frame,i)=>ctx.suspend((i+1)/fps).then(()=>{
    cue(frame);
    return ctx.resume();
  }));
  const result=await ctx.startRendering();
  await Promise.all(tasks);
  const left=result.getChannelData(0),right=result.getChannelData(1);
  const pcm = new Int16Array(left.length*2);
  let peak=0,energy=0;
  for (let i=0;i<left.length;i++) {
    const fade=Math.min(1,(left.length-i)/(sr*(sample ? .15 : 1.05)));
    pcm[2*i]=Math.round(left[i]*32767*fade);
    pcm[2*i+1]=Math.round(right[i]*32767*fade);
    peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
    energy+=left[i]**2+right[i]**2;
  }
  return {encoded,counts,peak,rms:Math.sqrt(energy/pcm.length),pcm:await blobString([pcm])};
}

(async () => {
  mkdirSync(path.dirname(base),{recursive:true});
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
    const chunks=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='log')console.log(m.text());});
    await page.exposeFunction('sendEncoded',s=>{ chunks.push(Buffer.from(s,'base64')); });
    // Resolve locally, no live server or network. The deterministic loop replaces only
    // game.js's browser event handler and wall clock, leaving all game code untouched.
    await page.route('**/*',route=>{
      const file=new URL(route.request().url()).pathname.slice(1);
      if (file==='src/game.js') return route.fulfill({body:'',contentType:'text/javascript'});
      if (!/^(index\.html|(assets|src)\/[\w-]+\.\w+)$/.test(file)) return route.abort();
      return route.fulfill({path:path.join(root,file)});
    });
    await page.goto('http://localhost/index.html');
    await page.addStyleTag({content:'body,html,#game{background:transparent!important}#game>:not(#title),#title nav{display:none!important}'});
    await page.evaluate(()=>document.fonts.ready);
    const title='data:image/png;base64,'+(await page.screenshot({omitBackground:true})).toString('base64');
    const {pcm,...report}=await page.evaluate(capture,{cuts,tapes,title,fps,width,height,frames,sr,sample});
    console.log(report);
    assert.deepEqual(errors,[]);
    assert.equal(report.encoded,frames);
    assert(report.peak<1 && report.rms>.003);
    assert(report.counts.collect && report.counts.activate && report.counts.finish);
    if(!sample) assert(report.counts.tone1 && report.counts.tone2 && report.counts.tone3);
    const av=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y',
      '-r',String(fps),'-f','h264','-i','pipe:0',
      '-f','s16le','-ar',String(sr),'-ac','2','-i','pipe:3',
      '-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','192k',
      '-movflags','+faststart',base+'.mp4'],{stdio:['pipe','ignore','inherit','pipe']});
    const done=once(av,'close');
    av.stdin.end(Buffer.concat(chunks));
    av.stdio[3].end(Buffer.from(pcm,'base64'));
    assert.equal((await done)[0],0);
    const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',base+'.mp4']));
    const [v,a]=probe.streams;
    assert.equal(v.codec_name,'h264');
    assert.equal(v.width,width);
    assert.equal(v.height,height);
    assert.equal(v.pix_fmt,'yuv420p');
    assert.equal(a.codec_name,'aac');
    assert.equal(v.nb_frames, String(frames));
    assert.equal(v.r_frame_rate, fps+'/1');
    assert.equal(a.channels,2);
    assert(Math.abs(+v.duration-duration)<.02 && Math.abs(+a.duration-duration)<.03);
    execFileSync('ffmpeg',['-v','error','-xerror','-i',base+'.mp4','-f','null','-']);
    console.log(base+'.mp4', v.width+'x'+v.height, fps+' fps', duration+'s');
  } finally { await browser.close(); }
})().catch(error=>{ console.error(error); process.exitCode=1; });
