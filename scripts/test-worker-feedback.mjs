import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createWorkerAbilityFeedback, createWeaponAudioFrames } from '../app/site/local/worker-ability-feedback.mjs';

const pawn = () => ({ health:100, position:{x:0,y:0,z:0}, velocity:{x:0,y:0}, yaw:0 });
const jett = (tick, overrides = {}) => ({
 tick, player:{...pawn(),...overrides}, jett:{cloudburst:{zones:[]}},
});

test('quiet spray leaves ability audio idle and Jett ability edges keep their tick', () => {
 const calls=[];
 const feedback=createWorkerAbilityFeedback((state,events)=>calls.push({state,events}));
 for(let tick=1;tick<=128;tick++)feedback.update(jett(tick),[{kind:'shot',tick}],true);
 assert.deepEqual(calls.map(c=>c.state.tick),[1]);
 assert.deepEqual(calls[0].events,[]);
 assert.equal(feedback.flush().state.tick,1);
 assert.equal(feedback.flush(),null);

 feedback.update(jett(129,{twSince:129,twPhase:1}),[],true);
 feedback.update(jett(130,{twSince:129,twPhase:1,bsActive:1}),[{kind:'shot',tick:130}],true);
 feedback.update(jett(131,{twSince:129,twPhase:1,bsActive:1,upAt:131}),[],true);
 assert.deepEqual(calls.slice(1).map(c=>c.state.tick),[129,130,131]);
 assert.deepEqual(calls[2].events,[{kind:'shot',tick:130}]);
});

test('Neon emits step events at the simulation clock, not on every moving tick', () => {
 const steps=[];
 const feedback=createWorkerAbilityFeedback(state=>{if(state.neonStep)steps.push(state.tick);});
 const player={...pawn(),velocity:{x:5,y:0}};
 for(let tick=1;tick<=128;tick++){
  feedback.update({tick,player,neon:{sprinting:true}},[],true);
 }
 assert.deepEqual(steps,[38,75,112]);
});

test('ISO records samples and shot events even when several ticks share one HUD batch', () => {
 const feedback=createWorkerAbilityFeedback(()=>{});
 const player=pawn();
 feedback.update({tick:1,player,isoDuel:{t:0,record:true}},[],true);
 feedback.update({tick:2,player,isoDuel:{t:1/128,record:true}},[{kind:'shot',tick:2}],true);
 const batch=feedback.flush();
 assert.equal(batch.state.tick,2);
 assert.deepEqual(batch.recordings.map(([d,,events])=>[d.t,events.length]),[[0,0],[1/128,1]]);
 assert.equal(feedback.flush(),null);
});

function mouseFixture(initial=0) {
 const source=readFileSync(new URL('../app/site/local/worker-game-entry.mjs',import.meta.url),'utf8');
 const start=source.indexOf('let mouseRing=null');
 const end=source.indexOf('globalThis.__aimDrainMouse=',start);
 assert.ok(start>=0&&end>start);
 const load=new Function('dom','performance','globalThis',source.slice(start,end)+
  'return {attach:r=>{mouseRing=r;},drain:drainMouse,smooth:()=>{mouseRetime=true;}}');
 const dispatched=[];
 const input=load({dispatch:(_event,{movementX,movementY})=>dispatched.push([movementX,movementY])},
  {timeOrigin:0,now:()=>20},{});
 const N=8, buffer=new SharedArrayBuffer(16+N*32);
 const idx=new Int32Array(buffer,0,4),slot=new Float64Array(buffer,16,N*4);
 idx[0]=idx[1]=initial;
 input.attach({idx,slot,N});
 function report(x,y,at) {
  const write=idx[0],p=(write>>>0)%N*4;
  slot.set([x,y,at,at],p);
  idx[0]=write+1;
  return idx[0];
 }
 return {...input,report,dispatched};
}

test('mouse batches preserve signed movement and split at the press cursor across wraparound', () => {
 const input=mouseFixture(0x7ffffffe);
 input.report(5,4,8);
 const press=input.report(-1,2,9);
 input.report(7,-2,11);
 input.drain(undefined,'flush',press,10);
 assert.deepEqual(input.dispatched,[[4,6]]);
 input.drain(undefined,'pull');
 assert.deepEqual(input.dispatched,[[4,6],[7,-2]]);
 input.drain(undefined,'pull',press);
 assert.equal(input.dispatched.length,2);
});

test('Smooth Aim keeps report intervals and leaves movement after the press queued', () => {
 const input=mouseFixture();
 input.smooth();
 input.report(2,0,8);
 input.report(6,0,12);
 input.drain(undefined,'pull');
 assert.deepEqual(input.dispatched,[]);
 input.drain(undefined,'flush',undefined,10);
 assert.deepEqual(input.dispatched,[[5,0]]);
 input.drain(16,'frame');
 assert.deepEqual(input.dispatched,[[5,0],[3,0]]);
});

test('weapon audio advances while a reload is active and sends the end edge once', () => {
 const audio={};
 const frames=createWeaponAudioFrames();
 const needed=(seconds,reload=null,phase='running')=>frames.needed('vandal',seconds,null,reload,[],phase,0,audio);
 assert.equal(needed(10),true);
 assert.equal(needed(10.05),false);
 assert.equal(needed(10.2,0),true);
 assert.equal(needed(10.2,0),false);
 assert.equal(needed(11,0.8),true);
 assert.equal(needed(12.7),true);
 assert.equal(needed(12.8),false);
 assert.equal(needed(12.8,null,'paused'),true);
 assert.equal(needed(12.8,null,'paused'),false);
});
