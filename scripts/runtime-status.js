import {readWhatsAppRuntimeStatus} from "../src/runtime/whatsapp-runtime-status.js";
const result=await readWhatsAppRuntimeStatus();const s=result.status;
const output={checkedAt:new Date().toISOString(),state:result.liveState,reason:result.reason,processAlive:result.processAlive,heartbeatFresh:result.heartbeatFresh,heartbeatAgeMs:result.heartbeatAgeMs,pid:s?.pid??null,startedAt:s?.startedAt??null,connectionState:s?.connectionState??null,socket:s?.socket??null,socketGeneration:s?.socketGeneration??null,reconnectPending:s?.reconnectPending??null,reconnectAttempt:s?.reconnectAttempt??null,interventionRequired:s?.interventionRequired??null,lastDisconnect:s?.lastDisconnect??null,lastInboundAt:s?.lastInboundAt??null,eventLoopDelayMs:s?.eventLoopDelayMs??null};
process.stdout.write(JSON.stringify(output,null,2)+"\n");
if(process.env.OCHA_RUNTIME_STATUS_STRICT==="1"&&result.liveState!=="SOCKET_OPEN")process.exitCode=1;
