import { createNeonStepClock } from '../aim-audio/neon.mjs';

const abilityEvents = new Set([
 'devourStart','devourEnd','dismissStart','dismissEnd',
 'isoFocusStart','isoFocusRefresh','isoShieldForm','isoShieldRefresh','isoOrbSpawn',
 'isoOrbPop','isoOrbTimeout','isoShieldBreak','isoShieldTimeout','isoFocusEnd','isoRecharge',
 'razeSatchelThrow','razeSatchelBoom','razeUltEquip','razeRocketFire','razeRocketBoom','razeRun',
]);

function feedback(s) {
 return {
  tick:s.tick, player:s.player, jett:s.jett, neon:s.neon, chamber:s.chamber, waves:s.waves,
  reyna:s.reyna, iso:s.iso, isoDuel:s.isoDuel, razeIntercept:s.razeIntercept, raze:s.raze,
 };
}

function smokeChanged(cloud, previous, tick, previousTick) {
 if(!!cloud?.ball!==!!previous?.ball)return true;
 const zones=cloud?.zones, oldZones=previous?.zones;
 return zones?.length!==oldZones?.length ||
  !!zones?.some((zone,index)=>tick-zone.ageTicks!==previousTick-oldZones[index].ageTicks);
}

function jettChanged(s, old) {
 if(!s.jett)return false;
 const p=s.player, prev=old?.player, tick=s.tick;
 return p.twSince===tick || p.cbSince===tick || p.upAt===tick || p.bsActive===1&&p.equipTick===tick ||
  p.twPhase!==prev?.twPhase || p.bsActive!==prev?.bsActive ||
  (p.cbBlock>tick)!==(prev?.cbBlock>old?.tick) || p.cbPhase!==prev?.cbPhase ||
  smokeChanged(s.jett.cloudburst,old?.jett?.cloudburst,tick,old?.tick);
}

function duelChanged(d, old) {
 if(!d)return false;
 return !old || d.t<old.t-.5 || d.result!==old.result || !!d.botShield!==!!old.botShield ||
  old.t<d.dropAt-1&&d.t>=d.dropAt-1 || old.t<d.dropAt&&d.t>=d.dropAt;
}

export function createWorkerAbilityFeedback(notify) {
 let previous=null, latest=null, recordings=[], hudActive=false, agent, lastEnabled=null, spatial=null, lastSpatialTick=-Infinity;
 const neonStep=createNeonStepClock();

 return {
  update(s, events, enabled) {
   const old=previous, p=s.player, n=s.neon, before=old?.neon, d=s.isoDuel;
   const agentNow=s.raze?'raze':s.iso?'iso':s.reyna?'reyna':n?'neon':s.chamber?'chamber':s.jett?'jett':null;
   const isAlive=(p.health??100)>0;
   const reset=!old || s.tick<old.tick || isAlive!==((old.player.health??100)>0);
   const step=neonStep.update(s,enabled);
   const sounds=events.length?events.filter(e=>abilityEvents.has(e.kind)||e.kind==='shot'&&p.bsActive===1):events;
   const intercept=s.razeIntercept, prevIntercept=old?.razeIntercept;
   const newCues=intercept&&!intercept.waiting&&(
    intercept.attempt!==prevIntercept?.attempt ||
    prevIntercept?.waiting ||
    intercept.cues?.some(c=>!prevIntercept?.cues?.some(prior=>prior.tick===c.tick&&prior.kind===c.kind))
   );
   const cloud=s.jett?.cloudburst, point=p.position;
   // Active smoke voices need new listener coordinates for panning, even with no new sound.
   const movingSmoke=!!(cloud?.ball||cloud?.zones?.length)&&s.tick-lastSpatialTick>=2&&
    (cloud.ball || !spatial || point.x!==spatial.x || point.y!==spatial.y || point.z!==spatial.z || p.yaw!==spatial.yaw);
   if(reset || sounds.length || agentNow!==agent || enabled!==lastEnabled ||
      jettChanged(s,old) || movingSmoke || newCues || duelChanged(d,old?.isoDuel) ||
      !!d!==!!old?.isoDuel || !!intercept!==!!prevIntercept ||
      n&&(step||n.equipAt!==before?.equipAt||n.sliding!==before?.sliding||
      n.airborne!==before?.airborne||n.sprinting!==before?.sprinting) ||
      !!s.reyna?.devour!==!!old?.reyna?.devour || !!s.reyna?.dismiss!==!!old?.reyna?.dismiss) {
    notify({...feedback(s),neonStep:step},sounds);
    if(cloud?.ball||cloud?.zones?.length){
     spatial={x:point.x,y:point.y,z:point.z,yaw:p.yaw};lastSpatialTick=s.tick;
    }else{
     spatial=null;lastSpatialTick=-Infinity;
    }
   }
   const drawHud=!!(n||s.reyna||s.chamber||s.waves||s.iso||d||s.raze||intercept);
   if(drawHud||hudActive||agentNow!==agent)latest=feedback(s);
   // The recorder interpolates exact simulation samples, independently of HUD paint pacing.
   if(d?.record)recordings.push([d,p,events.filter(e=>e.kind==='shot'||e.kind==='isoShieldBreak')]);
   else if(old?.isoDuel?.record)recordings.push([null,null,[]]);
   hudActive=drawHud;agent=agentNow;
   previous=s;lastEnabled=enabled;
  },
  flush(){
   if(!latest&&!recordings.length)return null;
   const batch={state:latest,recordings};
   latest=null;recordings=[];
   return batch;
  },
  clear(reset=true){previous=null;latest=null;spatial=null;lastSpatialTick=-Infinity;if(reset)neonStep.reset();},
  resume(){previous=null;},
 };
}

// Weapon action handlers advance during equip/reload/inspect, and receive one
// more update on exit to stop loops or keep the tail of a completed reload.
export function createWeaponAudioFrames() {
 let previous=null, preferencesChanged=false;
 return {
  preferencesChanged(){preferencesChanged=true;},
  needed(weapon,seconds,equipTick,reloadSince,events,phase,ads,audio) {
   const event=events.at(-1);
   const inspectWindow=event?.inspect&&weapon==='vandal'&&/^champions-vandal(?:-mvp)?$/.test(globalThis.__aimVandalSkin||'')?45:5;
   const active=phase==='running'&&(reloadSince!=null&&reloadSince>=0||
    equipTick!=null&&seconds-equipTick/128<5||!!event&&seconds-event.at<inspectWindow);
   const changed=!previous||preferencesChanged||weapon!==previous.weapon||phase!==previous.phase||
    equipTick!==previous.equipTick||ads!==previous.ads||audio!==previous.audio||
    seconds<previous.seconds||active!==previous.active;
   preferencesChanged=false;
   if(!changed&&(!active||seconds===previous.seconds)){
    previous.seconds=seconds;
    return false;
   }
   previous={weapon,seconds,equipTick,phase,ads,audio,active};
   return true;
  },
 };
}
