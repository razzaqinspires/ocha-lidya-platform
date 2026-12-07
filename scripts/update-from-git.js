import {spawnSync} from "node:child_process";
import path from "node:path";
import {fileURLToPath} from "node:url";
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
function run(cmd,args,stdio="pipe"){const r=spawnSync(cmd,args,{cwd:ROOT,encoding:"utf8",stdio,windowsHide:true});if(r.error)throw r.error;return r;}
function fail(message){process.stderr.write("[OCHA UPDATE] "+message+"\n");process.exit(1);}
try{
 const top=run("git",["rev-parse","--show-toplevel"]);
 if(top.status!==0||path.resolve(top.stdout.trim())!==ROOT)fail("Direktori ini bukan Git checkout Ocha. Source ZIP tidak akan ditimpa.");
 const branch=run("git",["branch","--show-current"]);
 if(branch.status!==0||branch.stdout.trim()!=="main")fail("Update hanya diizinkan dari branch main; branch saat ini: "+(branch.stdout.trim()||"(detached)"));
 const remote=run("git",["remote","get-url","origin"]);
 if(remote.status!==0||!/github\.com[:/]razzaqinspires\/ocha-lidya-whatsapp-bot(?:\.git)?$/i.test(remote.stdout.trim()))fail("Remote origin bukan repository resmi Ocha Lidya.");
 const dirty=run("git",["status","--porcelain","--untracked-files=normal"]);
 if(dirty.status!==0)fail("Tidak dapat memeriksa status Git.");
 if(dirty.stdout.trim())fail("Working tree memiliki perubahan lokal. Commit/stash dahulu; tidak ada source yang ditimpa.");
 process.stdout.write("[OCHA UPDATE] Fetch origin/main...\n");
 if(run("git",["fetch","--prune","origin","main"],"inherit").status!==0)fail("Git fetch gagal. Periksa jaringan dan akses GitHub.");
 if(run("git",["merge-base","--is-ancestor","HEAD","origin/main"]).status!==0)fail("Update bukan fast-forward. Tidak melakukan reset, force-pull atau rebase otomatis.");
 const before=run("git",["rev-parse","HEAD"]).stdout.trim();const after=run("git",["rev-parse","origin/main"]).stdout.trim();
 if(before===after)process.stdout.write("[OCHA UPDATE] Sudah terbaru: "+after.slice(0,12)+"\n");
 else{if(run("git",["merge","--ff-only","origin/main"],"inherit").status!==0)fail("Fast-forward update gagal.");process.stdout.write("[OCHA UPDATE] Source diperbarui ke "+after.slice(0,12)+"\n");}
 if(run("npm",["run","check"],"inherit").status!==0)fail("Source ter-update tetapi npm run check gagal. Jangan restart sebelum diperbaiki.");
 let pm={status:127,stdout:""};try{pm=run("pm2",["jlist"]);}catch{}
 let apps=[];if(pm.status===0)try{apps=JSON.parse(pm.stdout);}catch{}
 const found=apps.filter(x=>{const e=x.pm2_env||{};return typeof e.pm_cwd==="string"&&e.pm_cwd.trim()!==""&&path.resolve(e.pm_cwd)===ROOT&&["online","launching"].includes(e.status);});
 if(found.length===1){if(run("pm2",["reload",String(found[0].pm_id),"--update-env"],"inherit").status!==0)fail("PM2 reload gagal; periksa supervisor.");process.stdout.write("[OCHA UPDATE] Satu proses PM2 pada root ini diminta reload.\n");}
 else if(found.length>1)fail("Lebih dari satu proses PM2 ditemukan untuk root Ocha. Reload dibatalkan agar sesi tidak ganda.");
 else process.stdout.write("[OCHA UPDATE] Tidak ada proses PM2 aktif untuk root ini. Restart melalui supervisor yang digunakan; jangan jalankan instance kedua.\n");
 process.stdout.write("[OCHA UPDATE] Selesai. Auth state dan sessions tidak disentuh.\n");
}catch(error){fail("Gagal: "+String(error?.message||error));}
