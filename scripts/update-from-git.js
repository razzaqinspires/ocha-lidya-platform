import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readProcessIdentity } from "../src/runtime/whatsapp-runtime-status.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCK_FILE = path.join(ROOT, "data", "runtime", "ocha-main.lock");
const INACTIVE_PM2_STATES = new Set(["stopped", "errored", "deleted"]);

function run(command, args, stdio = "pipe") {
  const result = spawnSync(command, args, {
    cwd: ROOT, encoding: "utf8", stdio, windowsHide: true
  });
  if (result.error) throw result.error;
  return result;
}

function assertCommand(result, label) {
  if (result.status !== 0) {
    const details = result.stderr?.trim() || result.stdout?.trim() || "unknown error";
    throw new Error(label + ": " + details);
  }
  return result;
}

async function findActiveRuntimeLock() {
  let record;
  try { record = JSON.parse(await fs.readFile(LOCK_FILE, "utf8")); }
  catch (error) {
    if (error?.code === "ENOENT") return null;
    throw new Error("Runtime lock tidak dapat dibaca. Periksa data/runtime/ocha-main.lock sebelum update.");
  }
  if (path.resolve(String(record.root || "")) !== ROOT) {
    throw new Error("Runtime lock menunjuk root proyek lain. Hentikan dan audit proses sebelum update.");
  }
  const identity = await readProcessIdentity(record.pid);
  if (!identity) return null;
  if (process.platform === "linux" && record.startTicks && identity.startTicks
      && String(record.startTicks) !== String(identity.startTicks)) return null;
  return { pid: Number(record.pid), identity };
}

function getPm2Apps() {
  let result;
  try { result = run("pm2", ["jlist"]); }
  catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
  if (result.status !== 0) return null;
  try {
    const value = JSON.parse(result.stdout || "[]");
    return Array.isArray(value) ? value : null;
  } catch {
    throw new Error("PM2 jlist mengembalikan data yang tidak valid; update dibatalkan.");
  }
}

function matchingProjectPm2Apps(apps) {
  if (!Array.isArray(apps)) return [];
  return apps.filter(item => {
    const env = item.pm2_env || {};
    return typeof env.pm_cwd === "string" && env.pm_cwd.trim() !== ""
      && path.resolve(env.pm_cwd) === ROOT;
  });
}

async function main() {
  const top = assertCommand(run("git", ["rev-parse", "--show-toplevel"]), "Tidak dapat membaca Git root");
  if (path.resolve(top.stdout.trim()) !== ROOT) {
    throw new Error("Direktori ini bukan Git checkout Ocha. ZIP operator tanpa .git tidak akan ditimpa.");
  }
  const branch = assertCommand(run("git", ["branch", "--show-current"]), "Tidak dapat membaca branch");
  if (branch.stdout.trim() !== "main") {
    throw new Error("Update hanya diizinkan dari branch main; branch saat ini: " + (branch.stdout.trim() || "(detached)"));
  }
  const remote = assertCommand(run("git", ["remote", "get-url", "origin"]), "Tidak dapat membaca origin");
  if (!/github\.com[:/]razzaqinspires\/ocha-lidya-whatsapp-bot(?:\.git)?$/i.test(remote.stdout.trim())) {
    throw new Error("Remote origin bukan repository resmi Ocha Lidya.");
  }
  const dirty = assertCommand(run("git", ["status", "--porcelain", "--untracked-files=normal"]), "Tidak dapat memeriksa working tree");
  if (dirty.stdout.trim()) {
    throw new Error("Working tree memiliki perubahan lokal. Commit/stash dahulu; updater tidak akan menimpa source lokal.");
  }

  process.stdout.write("[OCHA UPDATE] Fetch origin/main...\n");
  assertCommand(run("git", ["fetch", "--prune", "origin", "main"], "inherit"), "Git fetch gagal");
  assertCommand(run("git", ["merge-base", "--is-ancestor", "HEAD", "origin/main"]), "Update bukan fast-forward; reset/rebase otomatis tidak diizinkan");

  const before = assertCommand(run("git", ["rev-parse", "HEAD"]), "Tidak dapat membaca HEAD").stdout.trim();
  const after = assertCommand(run("git", ["rev-parse", "origin/main"]), "Tidak dapat membaca origin/main").stdout.trim();
  if (before === after) {
    process.stdout.write("[OCHA UPDATE] Sudah terbaru: " + after.slice(0, 12) + "\n");
    return;
  }

  const pm2Apps = getPm2Apps();
  const projectApps = matchingProjectPm2Apps(pm2Apps);
  if (projectApps.length > 1) {
    throw new Error("Lebih dari satu proses PM2 terdaftar untuk root Ocha. Update dibatalkan agar sesi tidak ganda.");
  }

  const pm2App = projectApps[0] || null;
  const pm2WasActive = Boolean(pm2App && !INACTIVE_PM2_STATES.has(String(pm2App.pm2_env?.status || "").toLowerCase()));
  let pm2WasStoppedByUpdater = false;
  let sourceAdvanced = false;

  if (pm2WasActive) {
    process.stdout.write("[OCHA UPDATE] Menghentikan satu instance PM2 sebelum mengganti source...\n");
    assertCommand(run("pm2", ["stop", String(pm2App.pm_id)], "inherit"), "PM2 stop gagal");
    pm2WasStoppedByUpdater = true;
  } else if (!pm2App) {
    const lock = await findActiveRuntimeLock();
    if (lock) {
      throw new Error("Ocha masih berjalan langsung di luar PM2 (PID " + lock.pid + "). Tekan Ctrl+C pada terminal proses tersebut, lalu ulangi npm run update.");
    }
  }

  try {
    assertCommand(run("git", ["merge", "--ff-only", "origin/main"], "inherit"), "Fast-forward merge gagal");
    sourceAdvanced = true;

    const changedPaths = assertCommand(
      run("git", ["diff", "--name-only", before, after]),
      "Tidak dapat memeriksa file hasil update"
    ).stdout.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
    const dependencyFiles = new Set(["package.json", "package-lock.json", "npm-shrinkwrap.json"]);
    if (changedPaths.some(file => dependencyFiles.has(file))) {
      process.stdout.write("[OCHA UPDATE] Manifest dependency berubah; sinkronisasi dependency dimulai...\n");
      assertCommand(
        run("npm", ["install", "--no-package-lock", "--no-audit", "--no-fund"], "inherit"),
        "npm dependency installation gagal"
      );
    }

    assertCommand(run("npm", ["run", "check"], "inherit"), "npm run check gagal setelah update");
    process.stdout.write("[OCHA UPDATE] Source diperbarui ke " + after.slice(0, 12) + " dan pemeriksaan source lulus.\n");

    if (pm2WasActive) {
      assertCommand(run("pm2", ["restart", String(pm2App.pm_id), "--update-env"], "inherit"), "PM2 restart gagal");
      pm2WasStoppedByUpdater = false;
      process.stdout.write("[OCHA UPDATE] Instance PM2 yang sama berhasil dijalankan kembali.\n");
    } else if (pm2App) {
      process.stdout.write("[OCHA UPDATE] Entri PM2 sebelumnya tidak aktif; tetap dibiarkan berhenti sesuai status operator.\n");
    } else {
      process.stdout.write("[OCHA UPDATE] Tidak ditemukan supervisor PM2; Ocha akan dijalankan pada terminal ini.\n");
      assertCommand(run("npm", ["start"], "inherit"), "npm start gagal setelah update");
    }
    process.stdout.write("[OCHA UPDATE] Auth state dan direktori sessions tidak disentuh.\n");
  } catch (error) {
    if (pm2WasStoppedByUpdater && !sourceAdvanced) {
      try {
        run("pm2", ["restart", String(pm2App.pm_id), "--update-env"], "inherit");
        process.stderr.write("[OCHA UPDATE] Source belum berubah; instance PM2 lama dinyalakan kembali.\n");
      } catch (restartError) {
        process.stderr.write("[OCHA UPDATE] Gagal menyalakan kembali instance PM2 lama: " + String(restartError?.message || restartError) + "\n");
      }
    } else if (pm2WasStoppedByUpdater && sourceAdvanced) {
      process.stderr.write("[OCHA UPDATE] Source sudah berubah tetapi validasi/restart gagal. Instance tetap dihentikan agar source yang belum tervalidasi tidak dijalankan.\n");
    }
    throw error;
  }
}

main().catch(error => {
  process.stderr.write("[OCHA UPDATE] Dibatalkan: " + String(error?.message || error) + "\n");
  process.exitCode = 1;
});
