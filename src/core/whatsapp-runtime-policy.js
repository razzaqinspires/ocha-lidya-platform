export const DEFAULT_WHATSAPP_WATCHDOG_INTERVAL_MS = 15_000;
export const DEFAULT_WHATSAPP_CONNECTING_TIMEOUT_MS = 75_000;
export const DEFAULT_WHATSAPP_OPEN_MISMATCH_TIMEOUT_MS = 20_000;
export const DEFAULT_WHATSAPP_CLOSED_SOCKET_GRACE_MS = 5_000;
function elapsedSince(value, now) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.max(0, now - n) : Infinity;
}
export function evaluateWhatsAppSocketHealth({ socketPresent=false, connectionState="disconnected", stateSinceAt=null, wsState=null, now=Date.now(), connectingTimeoutMs=DEFAULT_WHATSAPP_CONNECTING_TIMEOUT_MS, openMismatchTimeoutMs=DEFAULT_WHATSAPP_OPEN_MISMATCH_TIMEOUT_MS, closedGraceMs=DEFAULT_WHATSAPP_CLOSED_SOCKET_GRACE_MS }={}) {
  if (!socketPresent) return { state:"NO_SOCKET", action:"OBSERVE", reason:"socket_not_created", ageMs:null };
  if (!wsState || typeof wsState!=="object" || typeof wsState.isOpen!=="boolean") return { state:"UNVERIFIABLE", action:"OBSERVE", reason:"baileys_transport_state_unavailable", ageMs:null };
  const ageMs=elapsedSince(stateSinceAt,now);
  const connection=String(connectionState||"disconnected").toLowerCase();
  if (connection==="open" && wsState.isOpen===true && wsState.isClosed!==true && wsState.isClosing!==true) return { state:"HEALTHY",action:"NONE",reason:null,ageMs:Number.isFinite(ageMs)?ageMs:null };
  if (wsState.isClosed===true || wsState.isClosing===true) return ageMs>=closedGraceMs ? {state:"CLOSED_SOCKET_STILL_ATTACHED",action:"RECOVER",reason:"closed_socket_still_attached",ageMs} : {state:"CLOSING",action:"NONE",reason:null,ageMs:Number.isFinite(ageMs)?ageMs:null};
  if (wsState.isConnecting===true || connection==="connecting") return ageMs>=connectingTimeoutMs ? {state:"STUCK_CONNECTING",action:"RECOVER",reason:"connecting_timeout",ageMs} : {state:"CONNECTING",action:"NONE",reason:null,ageMs:Number.isFinite(ageMs)?ageMs:null};
  if (connection==="open" && wsState.isOpen!==true) return ageMs>=openMismatchTimeoutMs ? {state:"SOCKET_STATE_MISMATCH",action:"RECOVER",reason:"connection_open_transport_not_open",ageMs} : {state:"SUSPECT",action:"NONE",reason:"connection_open_transport_not_open",ageMs:Number.isFinite(ageMs)?ageMs:null};
  return {state:"TRANSITIONING",action:"NONE",reason:null,ageMs:Number.isFinite(ageMs)?ageMs:null};
}
export function shouldRecoverMissingWhatsAppSocket({socketPresent=false,reconnectPending=false,startInFlight=false,recoveryInFlight=false,interventionRequired=false,restarting=false,shuttingDown=false}={}) {
  return !socketPresent&&!reconnectPending&&!startInFlight&&!recoveryInFlight&&!interventionRequired&&!restarting&&!shuttingDown;
}
export function waitForWhatsAppCloseEvent(emitter,{timeoutMs=5000,setTimer=setTimeout,clearTimer=clearTimeout}={}) {
  if (!emitter || typeof emitter.on!=="function") return Promise.resolve({closed:false,reason:"connection_update_emitter_unavailable"});
  return new Promise(resolve=>{
    let settled=false; let timer;
    const cleanup=()=>{if(timer)clearTimer(timer);if(typeof emitter.off==="function")emitter.off("connection.update",onUpdate);else if(typeof emitter.removeListener==="function")emitter.removeListener("connection.update",onUpdate);};
    const finish=result=>{if(settled)return;settled=true;cleanup();resolve(result);};
    const onUpdate=update=>{if(update?.connection==="close")finish({closed:true,reason:"connection_update_close"});};
    emitter.on("connection.update",onUpdate);
    timer=setTimer(()=>finish({closed:false,reason:"close_event_timeout"}),timeoutMs);
  });
}
export function summarizeEventLoopDelay(histogram) {
  if(!histogram||typeof histogram!=="object"||typeof histogram.percentile!=="function")return{meanMs:null,p95Ms:null,maxMs:null};
  const ms=value=>{const n=Number(value);return Number.isFinite(n)&&n>=0?Math.round(n/1_000_000*100)/100:null;};
  return{meanMs:ms(histogram.mean),p95Ms:ms(histogram.percentile(95)),maxMs:ms(histogram.max)};
}
