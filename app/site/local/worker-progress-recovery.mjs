// The UI watchdog only sends one pulse while a running, visible worker stalls.
export function createWorkerProgressRecovery({send,now=()=>performance.now(),timeoutMs=24}={}){
 let lastProgress=now(),lastAttempt=-Infinity,pending=false,running=false;
 return{
  progress(){lastProgress=now();},
  acknowledge(){pending=false;},
  phase(value){running=value==='running';lastProgress=now();},
  tick({ready,paced,visible}){
   const at=now();if(!running||!ready||!paced||!visible||pending||at-lastProgress<timeoutMs||at-lastAttempt<timeoutMs)return false;
   pending=true;lastAttempt=at;send({type:'scheduler-pulse'});return true;
  },
 };
}
