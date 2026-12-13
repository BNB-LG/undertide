(() => {
'use strict';
const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const roman=['I','II','III','IV'], levels=TIDE_LEVELS;
const r=new TideRenderer($('#world')), sound=new TideAudio();
const held=new Set(), fingers=new Map();
let mode='title', w=null, history=[], selection=0, enabled=[], muted=false;
let accumulator=0, jump=false, echo=false, intro=0, note=0, finish=0, dark=1, ready=false;
let last=performance.now(), hint='', resizeId, scoreClock=0, gamepadKeys=new Set();
const storage='undertide.save.v1', saved={last:0,unlock:0,checks:[0,0,0,0],boats:[false,false,false,false],complete:false,started:false,muted:false};
try{
  let copy=JSON.parse(localStorage.getItem(storage));
  if(copy&&[copy.last,copy.unlock].every(n=>Number.isInteger(n)&&n>=0&&n<4)&&copy.checks?.length===4&&copy.boats?.length===4){
    saved.unlock=copy.unlock;saved.last=clamp(copy.last,0,saved.unlock);
    for(let i=0;i<4;i++){
      saved.checks[i]=clamp(copy.checks[i]|0,0,levels[i].checks.length-1);
      saved.boats[i]=!!copy.boats[i];
    }
    for(let k of ['muted','started','complete'])saved[k]=!!copy[k];
  }
}catch{}
const save=()=>{try{localStorage.setItem(storage,JSON.stringify(saved));return true;}catch{return false;}};
function clear(){
  held.clear();fingers.clear();jump=false;echo=false;accumulator=0;
  all('#touch .on').forEach(b=>b.classList.remove('on'));
}
function buttons(choose=0){
  enabled=all('#'+mode+' button:not(:disabled)');
  selection=clamp(choose,0,enabled.length-1);select(selection,false);
}
function select(at,tick=true){
  if(!enabled.length)return;
  if(selection!==at&&tick)sound.play('move');
  selection=(at+enabled.length)%enabled.length;
  enabled.forEach((a,i)=>a.classList.toggle('chosen',selection===i));
}
function icon(button,id,label){
  $(button+' use').setAttribute('href','#'+id);
  $(button).setAttribute('aria-label',label);$(button).title=label+(button==='#audio'?' (M)':' (F)');
}
function audio(on){
  muted=!on;sound.setMuted(muted);icon('#audio',on?'sound':'mute',on?'静音':'打开声音');
  saved.muted=muted;
}
function full(){
  const a=document.fullscreenElement||document.webkitFullscreenElement;
  icon('#screen',a?'shrink':'expand',a?'退出全屏':'全屏');
}
function change(to,choice=0){
  mode=to;document.body.dataset.mode=mode;
  clear();
  for(let s of ['title','headphones'])$('#'+s).hidden=to!=='title';
  $('#veil').hidden=to==='title'||to==='play';
  for(let sheet of all('.sheet'))sheet.hidden=sheet.id!==mode;
  $('#hud').hidden=$('#pauseKey').hidden=to!=='play';
  if(mode==='title'){
    $('[data-act=begin]').textContent=saved.started?(saved.complete&&saved.last===3&&saved.checks[3]===levels[3].checks.length-1?'再度启程':'继续游戏'):'开始游戏';
  }
  if(mode==='chapters'){
    $('#places').innerHTML=levels.map((l,i)=>{
      const locked=i>saved.unlock;
      return '<button class="place" style="--image:url('+tideAsset(l.image)+');--focal:'+([61,77,39,76][i])+'%" data-act="chapter" data-index="'+i+'" '+(locked?'disabled':'')+'><span>'+roman[i]+'</span><strong>'+l.name+'</strong><svg class="'+(saved.boats[i]?'got':'')+'" aria-label="'+(locked?'未解锁':saved.boats[i]?'已找到纸船':'未找到纸船')+'"><use href="#'+(locked?'lock':'boat')+'"/></svg></button>';
    }).join('');
    choice=saved.last;
  }
  if(mode==='end'){
    const n=saved.boats.filter(Boolean).length;
    $('#end h2').textContent=n===4?'万灯归航':'归航';
    $('#end p').innerHTML=n===4?'四艘纸船穿过海雾。<br>很久以后，海岸那头亮起了回信的灯。':'灯塔重新亮了。<br>你带回了 '+n+' / 4 艘纸船。';
    $('#end .boats').innerHTML=saved.boats.map(b=>'<svg class="'+(b?'got':'')+'"><use href="#boat"/></svg>').join('');
  }
  if(mode==='pause')$('#pauseLabel').textContent=roman[w.index]+'　'+w.l.name;
  if(mode==='play')enabled=[];else buttons(choice);
  sound.scene(mode==='play'?'play':w?'pause':mode==='end'?'end':'title',w?.index||0);
}
function home(){
  history=[];w=null;r.setWorld(null);dark=.54;change('title');
}
function start(i,check=0){
  history=[];
  w=new TideWorld(i,check,saved.boats[i]);
  r.setWorld(w);
  saved.last=i;saved.started=true;saved.unlock=Math.max(saved.unlock,i);saved.checks[i]=check;save();
  $('#chapterMark em').textContent=roman[i];$('#chapterMark span').textContent=w.l.name;
  $('#intro .eyebrow').textContent=w.l.latin;
  $('#intro h2').textContent=w.l.name;$('#intro p').textContent=w.l.line;
  $('#notice').style.opacity=0;
  $('#hint').innerHTML=''; hint='';intro=check===0?3.6:0;note=0;dark=1;finish=0;scoreClock=0;
  change('play');
}
function back(){
  const prev=history.pop();
  if(prev)change(...prev);
  else if(mode==='pause')change('play');
  else if(mode==='end')home();
  else if(mode==='play'&&!finish)change('pause');
}
function go(b){
  if(!b||b.disabled||b.hidden)return;
  const a=b.dataset.act;
  sound.unlock();
  if(a!=='audio'&&a!=='screen')sound.play('select');
  switch(a){
    case 'begin':
      if(saved.complete&&saved.last===3&&saved.checks[3]===levels[3].checks.length-1)start(0);
      else start(saved.last,saved.checks[saved.last]);break;
    case 'chapter':start(Number(b.dataset.index));break;
    case 'guide':case 'chapters':history.push([mode,selection]);change(a);break;
    case 'home':home();break;
    case 'pause':if(!finish)change('pause');break;
    case 'back':back();break;
    case 'resume':change('play');break;
    case 'retry':retry();break;
    case 'audio':audio(muted);save();sound.play('select');break;
    case 'screen':
      if(document.fullscreenElement||document.webkitFullscreenElement)(document.exitFullscreen||document.webkitExitFullscreen).call(document)?.catch(()=>{});
      else (document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen)?.call(document.documentElement)?.catch(()=>{});
      break;
  }
}
function retry(){
  if(finish||!w)return;
  w.events.length=0;w.reset();handleEvents();intro=0;dark=.85;
  change('play');
}
function notice(s,duration=1.7){
  note=duration;
  $('#notice').textContent=s;$('#notice').style.opacity=1;
}
function tutorial(name){
  const touch=matchMedia('(pointer: coarse),(hover: none)').matches||fingers.size;
  const pad=gamepad;
  const key=(kb,g,t)=>touch?t:'<kbd>'+(pad?g:kb)+'</kbd>';
  const call=key('E','X','按回响键'),hop=key('空格','A','按跳跃键');
  const tips={
    move:touch?'按住左下角方向键移动':pad?'左摇杆移动，A 跳跃，X 回响':'<kbd>A</kbd> <kbd>D</kbd> 或 <kbd>←</kbd> <kbd>→</kbd> 移动',
    jump:'靠近岸边，'+hop+' 跳跃',bell:'靠近铜钟，'+call+' 敲响',lever:'靠近拉杆，'+call+' 启动',
    echo:call+' 发出回响，唤起沉桥',exit:'靠近出口的钟，'+call+' 前往下一章',
    push:'向右推箱子，压住踏板。再跳过箱子',ferry:'启动拉杆，跳上吊台渡海',crate:'箱子也能当作垫脚石',
    climb:'把箱子推到挡块旁，踩上去够到高处的拉杆',rail:'先启动机关，再跳上吊台',
    relay:call+' 唤起沉桥。光线消失前可再次回响',together:'乘上吊台，再用回响唤起最后一段沉桥',
    final:'靠近最后一口钟，'+call+' 点亮灯塔',
    song:call+' 依次敲响　'+[2,1,3].map((n,i)=>'<b style="opacity:'+(i<w.solved?.39:1)+'">'+roman[n-1]+'</b>').join('　·　')
  };
  return tips[name]||'';
}
function handleEvents(){
  for(const e of w.events){
    r.event(e);
    sound.play(e.type,e.power,clamp((e.x-w.p.x)/610,-.85,.85));
    switch(e.type){
      case 'death':sound.scene('dead',w.index);break;
      case 'revive':dark=.98;sound.scene('play',w.index);clear();note=0;scoreClock=0;break;
      case 'check': {
        saved.checks[w.index]=w.indexOfCheck;
        const written=save();
        if(note<.2)notice(written?'◇　已存档':'◇　已到检查点，进度仅本次有效',written?1.15:2.5);
        break;
      }
      case 'collect':
        saved.boats[w.index]=true;save();notice('拾起纸船　'+saved.boats.filter(Boolean).length+' / 4',2.4);break;
      case 'wrong':notice('钟声散了，再试一次');break;
      case 'activate':if(w.active.song)notice('钟声相合，闸门已开');break;
      case 'finish':finish=.001;clear();break;
    }
  }
  w.events.length=0;
}
function update(dt){
  if(mode==='play'){
    const values=Array.from(fingers.values());
    const dir=+(held.has('KeyD')||held.has('ArrowRight')||values.includes('right')||gamepadKeys.has('right'))-
      (held.has('KeyA')||held.has('ArrowLeft')||values.includes('left')||gamepadKeys.has('left'));
    accumulator+=dt;
    while(accumulator>=TideWorld.STEP){
      accumulator-=TideWorld.STEP;
      w.step(dir,jump,echo);jump=false;echo=false;
      handleEvents();
    }
    if(w.l.song&&w.p.x>4570&&w.p.x<5540&&!w.active.song){
      const k=Math.floor(scoreClock/.72);
      if(k<3&&Math.floor((scoreClock+dt)/.72)>k)sound.play('tone'+w.l.song[k],.53);
      scoreClock+=dt;
    }
    if(note>0)note-=dt;
    if(note<=0)$('#notice').style.opacity=0;
    intro=Math.max(0,intro-dt);
    if(intro>0&&(dir||w.p.x>w.l.checks[0][0]+30))intro=Math.min(.5,intro);
    $('#intro').style.opacity=intro>.53?1:0;
    const next=w.hint;
    let state=next+w.solved+gamepad;
    if(state!==hint){hint=state;$('#hint').innerHTML=tutorial(next);}
    $('#hint').style.opacity=finish||w.dead?0:1;
    if(finish){
      finish+=dt;
      if(finish>=(w.index===3?3.8:1.72)){
        if(w.index<3)start(w.index+1);
        else{
          saved.complete=true;saved.checks[3]=w.l.checks.length-1;save();
          w=null;r.setWorld(null);finish=0;dark=1;change('end');
        }
      }
    }
  }
  r.update(dt,mode==='play');
  const machine=w?Math.max(0,...w.spans.map(s=>s.type==='ferry'&&w.active[s.trigger]?1-Math.abs(s.x+s.w*.5-w.p.x)/550:0)):0;
  sound.update(dt,{x:w?.p.x||0,speed:w?.p.vx||0,water:w?.ground?.kind==='rock'?.36:.85,machine,wind:.46+.18*Math.sin(r.t*.51),surface:w?.ground?.kind||(w?.ground?'crate':'deck')});
  if(ready)dark=Math.max(0,dark-dt*1.94);
  $('#fade').style.opacity=Math.max(dark,clamp((finish-(w?.index===3?2.9:.92))*1.5),clamp(((w?.dead||0)-.43)*2.25));
}
function input(code,rep=false){
  if(code==='KeyM'){if(!rep)go($('#audio'));return;}
  if(code==='KeyF'){if(!rep&&!$('#screen').hidden)go($('#screen'));return;}
  if(code==='Escape'||code==='KeyP'&&w){if(!rep)back();return;}
  if(mode==='play'){
    if(rep||finish||w.dead)return;
    if(['KeyW','ArrowUp','Space'].includes(code))jump=true;
    if(['KeyE','Enter'].includes(code))echo=true;
    if(code==='KeyR')retry();
  }else{
    if(code==='ArrowUp'||code==='KeyW'||code==='ArrowLeft'||code==='KeyA')select(selection-1);
    if(code==='ArrowDown'||code==='KeyS'||code==='ArrowRight'||code==='KeyD')select(selection+1);
    if((code==='Enter'||code==='Space')&&!rep)go(enabled[selection]);
  }
}
addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||!['KeyA','KeyD','KeyS','KeyW','KeyE','KeyF','KeyM','KeyP','KeyR','Space','Enter','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))return;
  e.preventDefault();
  if(!e.repeat)sound.unlock();
  if((e.code==='Enter'||e.code==='Space')&&document.activeElement?.matches('aside button:focus-visible')&&!e.repeat){
    go(document.activeElement);document.activeElement.blur();return;
  }
  held.add(e.code);input(e.code,e.repeat);
});
addEventListener('keyup',e=>held.delete(e.code));
addEventListener('pointerdown',e=>{
  sound.unlock();
  const b=e.target.closest('[data-pad]');
  if(!b||mode!=='play')return;
  e.preventDefault();b.setPointerCapture(e.pointerId);b.classList.add('on');
  let action=b.dataset.pad;fingers.set(e.pointerId,action);
  if(action==='jump')jump=true;if(action==='echo')echo=true;
});
function up(e){
  let d=fingers.get(e.pointerId);fingers.delete(e.pointerId);
  if(d&&!Array.from(fingers.values()).includes(d))$('[data-pad='+d+']').classList.remove('on');
}
for(let a of ['lostpointercapture','pointerup','pointercancel'])addEventListener(a,up);
addEventListener('click',e=>{
  let b=e.target.closest('[data-act]');
  if(b){go(b);b.blur();}
});
for(let ev of ['pointerover','focusin'])addEventListener(ev,e=>{
  let i=enabled.indexOf(e.target.closest('button'));
  if(i!==-1)select(i);
});
function loseFocus(){clear();if(mode==='play'&&!finish)change('pause');}
addEventListener('blur',loseFocus);
document.addEventListener('visibilitychange',()=>{if(document.hidden)loseFocus();last=performance.now();});
addEventListener('resize',()=>{clearTimeout(resizeId);resizeId=setTimeout(()=>{r.size();r.draw();},120);});
for(let ev of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(ev,full);
if(!document.fullscreenEnabled&&!document.webkitFullscreenEnabled)$('#screen').hidden=true;
let gamepad=false;
addEventListener('gamepadconnected',()=>gamepad=true);
function readPad(){
  if(!gamepad)return;
  const a=Array.from(navigator.getGamepads?.()||[]).find(Boolean);
  if(!a){gamepad=false;gamepadKeys.clear();return;}
  const keys=new Set();
  function press(action,flag,code){
    if(!flag)return;keys.add(action);
    if(!gamepadKeys.has(action)){sound.unlock();input(code);}
  }
  press('right',a.axes[0]>.42||a.buttons[15]?.pressed,'ArrowRight');
  press('left',a.axes[0]<-.42||a.buttons[14]?.pressed,'ArrowLeft');
  press('up',a.axes[1]<-.6||a.buttons[12]?.pressed,mode==='play'?'':'ArrowUp');
  press('down',a.axes[1]>.6||a.buttons[13]?.pressed,'ArrowDown');
  press('jump',a.buttons[0]?.pressed,'Space');press('echo',a.buttons[2]?.pressed,'KeyE');
  press('back',a.buttons[1]?.pressed||a.buttons[9]?.pressed,'Escape');
  gamepadKeys=keys;
}
let frames=0,budget=0;
function frame(now){
  const delta=(now-last)*.001;last=now;
  readPad();update(clamp(delta,0,.08));
  if(!w||mode==='play'||dark>0)r.draw();
  if(delta<.11&&ready&&mode==='play'&&!document.hidden){
    frames++;budget+=delta;
    if(frames>=100){
      if(frames/budget<46&&r.quality>.76){r.quality*=.84;r.size();}
      frames=0;budget=0;
    }
  }
  requestAnimationFrame(frame);
}
audio(!saved.muted);change('title');
r.ready.then(()=>{ready=true;});
requestAnimationFrame(frame);
})();
