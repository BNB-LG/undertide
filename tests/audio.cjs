// Run with Playwright available: node tests/audio.cjs
// Renders locally in Chromium without playing the test through the speakers.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({headless: true});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addScriptTag({path: path.join(__dirname, '../src/audio.js')});
    const stats = await page.evaluate(async () => {
      const names = 'move select step jump land splash death revive pulse activate click rumble scrape chime finish collect flap bell tone1 tone2 tone3 wrong'.split(' ');
      const sr = 44100;
      const Native = window.AudioContext;
      // No Web Audio must leave controls and gameplay usable.
      window.AudioContext = window.webkitAudioContext = null;
      const silent = new TideAudio();
      silent.unlock(); silent.scene('play',1); silent.update(.016); silent.play('step'); silent.dispose();
      let seed = 838;
      Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      const summary = {cues: [], scenes: [], pitches: []};
      // Isolate each voice to avoid counting a previous effect's reverb tail.
      const surfaces = ['pier','bridge','deck','ferry','crate','echo'];
      for (const name of [...names,...surfaces,'scenes']) {
        const isCue = name !== 'scenes';
        const frames = (isCue ? 1 : 21) * sr;
        const ctx = new OfflineAudioContext(2, frames, sr);
        window.AudioContext = function () { return ctx; };
        const sound = new TideAudio();
        sound.unlock();
        if (!sound.ctx || sound.failed) throw new Error('Sound failed to initialise');
        if (isCue) sound.bed.disconnect();
        const tasks = [];
        const interval = isCue ? 1 : .25;
        for (let i = 0; i < frames / sr; i += interval) {
          const tick = () => {
            if (isCue) {
              if (surfaces.includes(name)) sound.update(.016,{surface:name});
              sound.play(surfaces.includes(name) ? 'step' : name, 1, .5);
            } else {
              const s = Math.floor(i/3);
              sound.scene(['title','play','pause','dead','play','end','end'][s], Math.min(s,3));
              if (i === 18) sound.setMuted(true);
              if (i === 20) sound.setMuted(false);
              if (i === 4) {
                for (let k=0;k<90;k++) sound.play('scrape');
                if (sound.active > 16) throw new Error('Repeated effects bypassed cooldown');
              }
              sound.update(.25, {water: 1, wind: .9, machine: .8, speed: 170, x: 80*i});
            }
          };
          if (!i) tick();
          else tasks.push(ctx.suspend(i).then(() => { tick(); return ctx.resume(); }));
        }
        const result = await ctx.startRendering();
        await Promise.all(tasks);
        const left = result.getChannelData(0), right = result.getChannelData(1);
        if (name.startsWith('tone')) {
          // Compare spectral energy at each expected puzzle note.
          const candidates = [293.66,440,659.26].map(hz => {
            let a = 0, b = 0;
            for (let i = 4400; i < 22050; i++) {
              a += left[i] * Math.cos(2*Math.PI*i*hz/sr);
              b += left[i] * Math.sin(2*Math.PI*i*hz/sr);
            }
            return Math.hypot(a,b);
          });
          summary.pitches.push(1 + candidates.indexOf(Math.max(...candidates)));
        }
        const levels = [];
        for (let start = 0; start < frames; start += sr) {
          let sum = 0, max = 0, stereo = 0;
          for (let i = start; i < start+sr; i++) {
            max = Math.max(max, Math.abs(left[i]), Math.abs(right[i]));
            sum += (left[i]**2 + right[i]**2) / 2;
            stereo += Math.abs(left[i] - right[i]);
          }
          levels.push({segment: isCue ? name : start/sr,
            peak: +max.toFixed(5), rms: +Math.sqrt(sum/sr).toFixed(5), width: +(stereo/sr).toFixed(5)});
        }
        summary[isCue ? 'cues' : 'scenes'].push(...levels);
        sound.dispose();
      }
      window.AudioContext = Native;
      const live = new TideAudio();
      live.setMuted(true);
      live.unlock();
      live.unlock();
      live.play('step');
      await new Promise(resolve => setTimeout(resolve, 260));
      summary.live = [live.ctx?.state, live.active, live.master.gain.value];
      live.dispose();
      return summary;
    });
    console.table(stats.cues);
    console.table(stats.scenes);
    assert.deepEqual(errors, []);
    assert.deepEqual(stats.live, ['running', 0, 0]);
    assert.deepEqual(stats.pitches, [1,2,3]);
    for (const cue of stats.cues) assert(cue.peak > .003 && cue.peak < 1 && cue.width > 0, JSON.stringify(cue));
    for (const scene of stats.scenes) assert(Number.isFinite(scene.rms) && scene.peak < 1, JSON.stringify(scene));
    assert(stats.scenes[1].rms > .003);
    assert(stats.scenes[8].rms < stats.scenes[5].rms);
    assert(stats.scenes[19].peak < .0001);
    assert(stats.scenes[20].rms > .003);
    console.log('Audio checks passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
