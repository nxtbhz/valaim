import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
 PRESENTED_FRAME_LIMIT, addPresentedTarget, beginPresentedFrame, clearPresentedFrames,
 finishPresentedFrame, preparePresentedShot, presentedInputTime, presentedTargetsForShot,
} from '../app/site/local/presented-hitboxes.mjs';

test('uses the frame at the press and defers the displayed pose until requested',t=>{
 const owner={};
 let now=100, builds=0;
 t.mock.method(performance,'now',()=>now);
 t.after(()=>clearPresentedFrames(owner));
 const actor={id:1,bornTick:0,templateId:'bot',alive:true,visible:true,position:{x:40,y:0,z:0}};
 const shapes=new Float32Array([1,2,3]);
 const publish=(tick,x)=>{
  const frame=beginPresentedFrame(owner,tick);
  frame.camera={x,y:2,z:0};
  addPresentedTarget(frame,{...actor},{x,y:0,z:0},0.3,()=>{builds++;return shapes;});
  finishPresentedFrame(frame);
 };
 publish(2,1);
 const press=presentedInputTime({timeStamp:101});
 now=102;
 publish(3,8);
 const shot=preparePresentedShot([actor],()=>assert.fail('cloned a displayed actor'),press,4);
 const {origin,actors}=presentedTargetsForShot(shot);
 assert.equal(origin.x,1);
 assert.equal(actors[0].position.x,1);
 assert.equal(actors[0].facingYaw,0.3);
 assert.equal(builds,0);
 assert.equal(actors[0].__aimPresentedHitboxPose(),shapes);
 assert.equal(builds,1);
 assert.equal(presentedTargetsForShot(preparePresentedShot([actor],structuredClone,null,4)).origin.x,8);

 actor.bornTick=4;
 assert.deepEqual(presentedTargetsForShot(shot).actors,[]);
});

test('bounds the history by frame count and age and keeps the initial fallback pose',t=>{
 const owner={};
 let now=200;
 t.mock.method(performance,'now',()=>now);
 t.after(()=>clearPresentedFrames(owner));
 const actor={id:1,bornTick:0,templateId:'bot',alive:true,visible:true,position:{x:4,y:0,z:0}};
 const press=presentedInputTime({aimInputAt:performance.timeOrigin+201,timeStamp:200});
 for(let tick=1;tick<=PRESENTED_FRAME_LIMIT+1;tick++){
  now=200+tick;
  const frame=beginPresentedFrame(owner,tick);
  frame.camera={x:tick,y:2,z:0};
  finishPresentedFrame(frame);
 }
 const shot=preparePresentedShot([actor],structuredClone,press,PRESENTED_FRAME_LIMIT+2);
 actor.position.x=20;
 const {origin,actors}=presentedTargetsForShot(shot);
 assert.equal(origin,undefined);
 assert.equal(actors[0].position.x,4);

 now+=51;
 const expired=preparePresentedShot([actor],structuredClone,null,PRESENTED_FRAME_LIMIT+2);
 assert.equal(expired.origin,undefined);
 assert.equal(presentedTargetsForShot(expired).actors[0].position.x,20);
 actor.alive=false;
 assert.deepEqual(presentedTargetsForShot(expired).actors,[]);
});
