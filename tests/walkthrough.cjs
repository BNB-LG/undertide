// A complete input tape for each chapter. Commands are edge-triggered at 120 Hz.
// No player transforms, active flags, checkpoint indices or clocks are patched.
'use strict';
const assert = require('node:assert/strict');
require('../src/levels.js');
require('../src/world.js');
const {TideWorld, TIDE_LEVELS} = globalThis;
const {abs} = Math;

function walkthrough(index) {
  if (index === undefined) return TIDE_LEVELS.map((_, i) => walkthrough(i));
  const world = new TideWorld(index);
  const inputs = [];
  const dump = msg => {
    const {p,active,spans} = world;
    return 'Chapter '+(index+1)+' at '+world.t.toFixed(2)+'s: '+msg+' '+JSON.stringify({
      x:Math.round(p.x), y:Math.round(p.y), active, checkpoint:world.indexOfCheck,
      moving:spans.filter(s=>s.type==='ferry').map(s=>[s.trigger,Math.round(s.x),Math.round(s.y)])
    });
  };
  function step(horizontal=0,jump=false,signal=false) {
    const input = [horizontal,jump,signal];
    inputs.push(input);
    world.step(...input);
    if (world.dead) assert.fail(dump('fell while following the route'));
  }
  function until(done, horizontal=0, msg='target', limit=1200) {
    for (let i=0; i<limit; i++) {
      if (done()) return;
      if (world.done) break;
      step(horizontal);
    }
    assert.ok(done(),dump('could not reach '+msg));
  }
  const run = x => until(()=>world.p.x>=x,1,'x='+x);
  const left = x => until(()=>world.p.x<=x,-1,'x='+x);
  const idle = () => until(()=>world.p.grounded && abs(world.p.vx)<.001,0,'standstill');
  function jump(h=1) {
    assert.ok(world.p.grounded,dump('attempted to jump while airborne'));
    step(h,true);
    assert.ok(world.p.vy<0,dump('jump did not fire'));
  }
  function leap(x) {
    run(x);
    jump();
    until(()=>world.p.grounded,1,'landing');
  }
  function pulse(key,h=1) {
    if (key) assert.equal(world.nearby?.key,key,dump('expected a nearby '+key));
    step(h,false,true);
    assert.ok(world.p.pulse > .9,dump('signal still on cooldown'));
    if (key) assert.ok(world.active[key],dump('could not trigger '+key));
  }
  function reach(key,x) {
    run(x);
    pulse(key);
  }
  function push(key, climb=false) {
    const b=world.weights.find(box=>box.key===key);
    until(()=>world.active[key],1,'pressure plate '+key);
    assert.equal(b.x,b.end);
    jump();
    if (climb) {
      run(b.end+14);
      idle();
      assert.equal(world.ground,b,dump('expected to be on the crate'));
    } else until(()=>world.p.grounded,1,'far side of the crate');
  }
  function board(key,edge,position) {
    const s = world.spans.find(span=>span.trigger===key);
    leap(edge);
    assert.equal(world.ground,s,dump('missed '+key+' ferry'));
    until(()=>world.p.x-s.x>=position,1,'deck position');
    idle();
    return s;
  }
  function ride(key,edge,position,fromX) {
    const s = board(key,edge,position);
    until(()=>s.x>=fromX,0,'far bank');
    assert.equal(world.ground,s,dump('left the ferry unexpectedly'));
    jump();
    until(()=>world.p.grounded,1,'pier landing');
    assert.notEqual(world.ground,s,dump('landed back on ferry'));
  }
  function collectAbove() {
    idle();
    jump(0);
    idle();
    assert.ok(world.collected,dump('missed the paper boat'));
  }

  switch(index) {
    case 0:
      leap(756);
      reach('wake',1495);
      leap(2440);
      run(2680);
      collectAbove();
      leap(2755);
      reach(null,3190);
      leap(3270);
      leap(3600);
      break;
    case 1:
      push('cargo');
      leap(1410);
      reach('ferry',1950);
      ride('ferry',2010,112,2480);
      leap(3155);
      push('lock',true);
      jump(0);
      idle();
      assert.equal(world.p.y,347,dump('missed high platform'));
      run(3900);
      break;
    case 2:
      push('pad',true);
      jump();
      reach('liftgate',1250);
      leap(2090);
      reach('raise',2650);
      board('raise',2710,69);
      until(()=>world.p.x>=3070,0,'boat on the ascent');
      collectAbove();
      leap(3120);
      reach('rail',3730);
      ride('rail',3765,111,4200);
      // Play the middle, left and right bells in order.
      reach('tone2',5060);
      left(4840);
      pulse('tone1',-1);
      reach('tone3',5270);
      assert.ok(world.active.song,dump('wrong chime sequence'));
      break;
    case 3:
      reach(null,635);
      leap(725);
      leap(995);
      run(1246);
      collectAbove();
      pulse(null);
      leap(1330);
      push('tail');
      reach('high',2300);
      ride('high',2380,110,2850);
      reach('last',3600);
      {
        const s = board('last',3645,125);
        until(()=>s.x>=3900,0,'final echo gap');
      }
      pulse(null);
      leap(4060);
      leap(4355);
      leap(4950);
      leap(5310);
      break;
    default:
      throw new RangeError('Unknown chapter');
  }

  reach('exit',world.endX-40);
  assert.ok(world.done,dump('no finish state'));
  assert.ok(world.collected,dump('paper boat was not collected'));
  assert.equal(world.indexOfCheck,world.l.checks.length-1,dump('missed a checkpoint'));
  const count = type=>world.events.filter(e=>e.type===type).length;
  assert.equal(count('collect'),1);
  assert.equal(count('check'),world.l.checks.length-1);
  assert.equal(count('finish'),1);
  assert.equal(count('death'),0);
  return inputs;
}

// On a fresh run, deliberately walk off a pier. This exercises the real
// water/death/respawn path rather than calling World.reset() from the test.
function testRecovery(index, tape, checkpoint) {
  const w = new TideWorld(index);
  for (const input of tape) {
    if (w.indexOfCheck === checkpoint) break;
    w.step(...input);
  }
  assert.equal(w.indexOfCheck,checkpoint);
  const prior = w.collected;
  const before = Object.keys(w.active).filter(key=>w.active[key]);
  for (let i=0;i<1000 && !w.dead;i++) w.step(1);
  assert.ok(w.dead,'expected an unassisted fall into the water');
  for (let i=0;i<180 && w.dead;i++) w.step();
  assert.equal(w.dead,0);
  assert.equal(w.indexOfCheck,checkpoint);
  assert.deepEqual([w.p.x,w.p.y],w.l.checks[checkpoint]);
  assert.ok(w.ground && w.p.grounded);
  assert.equal(w.echo,0);
  assert.equal(w.collected,prior);
  for(const key of before) assert.ok(w.active[key],'lost previously solved device '+key);
  assert.deepEqual(w.events.slice(-3).map(e=>e.type),['splash','death','revive']);
  w.step(1,true);
  assert.ok(w.p.vy<0 && !w.p.grounded,'jump control should recover immediately');
}

function testWrongNote(tape) {
  const w = new TideWorld(2);
  let wrong = false;
  for (const [h,j,s] of tape) {
    if (!wrong && w.nearby?.key==='tone1') {
      w.step(h,j,true);
      assert.equal(w.events.filter(e=>e.type==='wrong').length,1);
      assert.equal(w.solved,0);
      assert.ok(!w.active.song);
      wrong=true;
    } else w.step(h,j,s);
  }
  assert.ok(wrong && w.active.song && w.done,'wrong notes must allow another try');
}

module.exports = walkthrough;
module.exports.walkthrough = walkthrough;
if (require.main===module) {
  for (let i=0; i<TIDE_LEVELS.length; i++) {
    const tape=walkthrough(i);
    testRecovery(i,tape,[3,1,2,3][i]);
    if (i===2) testWrongNote(tape);
    console.log(TIDE_LEVELS[i].name, tape.length, 'inputs,', (tape.length*TideWorld.STEP).toFixed(2)+'s');
  }
  console.log('All boats, checkpoints, respawns and bell-sequence recovery passed.');
}
