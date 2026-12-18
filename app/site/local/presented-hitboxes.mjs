// Keep a short history for input delivered after a newer frame, including in the worker.
export const PRESENTED_FRAME_LIMIT=8;
const MAX_AGE_MS=50;
const ZERO_OFFSET={x:0,y:0,z:0};
const epoch=()=>performance.timeOrigin+performance.now();
let owner=null;
const frames=[];

export function presentedInputTime(event){
 const stamp=event.aimInputAt??event.timeStamp;
 return Number.isFinite(stamp)?(stamp>1e12?stamp:performance.timeOrigin+stamp):epoch();
}

export function beginPresentedFrame(nextOwner,tick){
 if(owner!==nextOwner||frames.at(-1)?.tick>tick){owner=nextOwner;frames.length=0;}
 return {owner:nextOwner,tick,targets:new Map(),at:0};
}
export function addPresentedTarget(frame,actor,position,yaw,pose){
 frame.targets.set(actor.id,{actor,position:{x:position.x,y:position.y,z:position.z},yaw,pose});
}
export function finishPresentedFrame(frame){
 if(frame.owner!==owner)return;
 frame.at=epoch();
 while(frames.length&&(frames.length>=PRESENTED_FRAME_LIMIT||frame.at-frames[0].at>MAX_AGE_MS))frames.shift();
 frames.push(frame);
}
export function clearPresentedFrames(which){
 if(which===owner){frames.length=0;owner=null;}
}

const sameActor=(a,b)=>a.id===b.id&&a.bornTick===b.bornTick&&a.templateId===b.templateId;

// Preserve start-of-tick state for actors without a displayed pose before spawners and AI run.
export function preparePresentedShot(liveActors,clone,inputAt,tick){
 const now=epoch(),at=Number.isFinite(inputAt)&&now-inputAt<=MAX_AGE_MS?inputAt:now;
 let frame=null;
 for(let i=frames.length-1;i>=0;i--){
  const candidate=frames[i];
  if(now-candidate.at>MAX_AGE_MS)break;
  if(candidate.at<=at&&candidate.tick<tick){frame=candidate;break;}
 }
 const targets=[];
 for(const actor of liveActors){
  if(!actor.alive)continue;
  const shown=frame?.targets.get(actor.id);
  if(shown&&sameActor(shown.actor,actor))targets.push({actor,shown,fallback:null});
  else if(actor.visible)targets.push({actor,shown:null,fallback:clone(actor)});
 }
 return {origin:frame?.camera,targets};
}

export function presentedTargetsForShot({origin,targets}){
 const actors=[];
 for(const {actor,shown,fallback} of targets){
  const pose=shown?.actor??fallback;
  if(!actor.alive||!sameActor(pose,actor))continue;
  // The hitscan resolves the pose only after the actual pellet ray passes its broad phase.
  actors.push(shown?{...pose,position:shown.position,offset:ZERO_OFFSET,
   facingYaw:shown.yaw,__aimPresentedHitboxPose:shown.pose}:pose);
 }
 return {origin,actors};
}
