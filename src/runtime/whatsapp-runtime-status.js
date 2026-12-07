import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
export const WHATSAPP_RUNTIME_STATUS_RELATIVE_PATH=path.join("data","runtime","whatsapp-runtime.json");
export async function readProcessIdentity(pid) {
  const id=Number(pid);
  if(!Number.isSafeInteger(id)||id<=1)return null;
  try{process.kill(id,0);}catch(error){if(error?.code!=="EPERM")return null;}
  if(process.platform!=="linux")return{pid:id,startTicks:null,commandHash:null,platform:process.platform};
  try{
    const [stat,command]=await Promise.all([fs.readFile("/proc/"+id+"/stat","utf8"),fs.readFile("/proc/"+id+"/cmdline","utf8")]);
    const close=stat.lastIndexOf(")");
    const fields=close>=0?stat.slice(close+1).trim().split(/\s+/):[];
    if(["Z","X"].includes(fields[0])||!fields[19])return null;
    return{pid:id,startTicks:String(fields[19]),commandHash:crypto.createHash("sha256").update(command).digest("hex"),platform:"linux"};
  }catch(error){if(error?.code==="EPERM"||error?.code==="EACCES")return{pid:id,startTicks:null,commandHash:null,platform:"linux"};return null;}
}
export async function writeWhatsAppRuntimeStatus(snapshot,{root=process.cwd()}={}) {
  const file=path.resolve(root,WHATSAPP_RUNTIME_STATUS_RELATIVE_PATH);
  await fs.mkdir(path.dirname(file),{recursive:true,mode:0o700});
  const temp=file+"."+process.pid+"."+crypto.randomUUID()+".tmp";let handle;
  try{handle=await fs.open(temp,"wx",0o600);await handle.writeFile(JSON.stringify(snapshot,null,2)+"\n");await handle.sync();await handle.close();handle=null;await fs.rename(temp,file);await fs.chmod(file,0o600);}
  catch(error){await handle?.close().catch(()=>{});await fs.rm(temp,{force:true}).catch(()=>{});throw error;}
  return file;
}
export async function readWhatsAppRuntimeStatus({root=process.cwd(),now=Date.now(),heartbeatMaxAgeMs=45_000}={}) {
  const file=path.resolve(root,WHATSAPP_RUNTIME_STATUS_RELATIVE_PATH);let status;
  try{status=JSON.parse(await fs.readFile(file,"utf8"));}
  catch(error){return{filePath:file,status:null,processAlive:false,identityVerified:false,heartbeatFresh:false,liveState:error?.code==="ENOENT"?"NOT_STARTED":"UNREADABLE",reason:error?.code==="ENOENT"?"runtime_status_missing":"runtime_status_unreadable"};}
  const pid=Number(status?.pid);const current=await readProcessIdentity(pid);const saved=status?.processIdentity;
  const identityVerified=Boolean(current&&(process.platform!=="linux"||(saved?.startTicks&&saved?.commandHash&&String(current.startTicks)===String(saved.startTicks)&&current.commandHash===saved.commandHash)));
  const at=Date.parse(status?.updatedAt||"");const age=Number.isFinite(at)?Math.max(0,now-at):Infinity;const heartbeatFresh=age<=heartbeatMaxAgeMs;
  let liveState="PROCESS_RUNNING_STATE_UNKNOWN";let reason=null;
  if(!identityVerified){liveState="PROCESS_STOPPED";reason="process_identity_not_alive";}
  else if(!heartbeatFresh){liveState="PROCESS_HEARTBEAT_STALE";reason="runtime_heartbeat_stale";}
  else if(status.interventionRequired?.active===true){liveState="INTERVENTION_REQUIRED";reason=status.interventionRequired.reason||"whatsapp_owner_intervention_required";}
  else if(status.connectionState==="open"&&status.socket?.isOpen===true)liveState="SOCKET_OPEN";
  else if(status.reconnectPending===true||status.connectionState==="connecting")liveState="RECONNECTING";
  else{liveState="PROCESS_RUNNING_SOCKET_NOT_OPEN";reason=status.lastDisconnect?.statusCode?"last_disconnect_"+status.lastDisconnect.statusCode:"socket_not_open";}
  return{filePath:file,status,processAlive:identityVerified,identityVerified,heartbeatFresh,heartbeatAgeMs:Number.isFinite(age)?age:null,liveState,reason};
}
