// Genera las capturas de pantalla programáticas de TrustLoop en docs/capturas/.
// Uso: pnpm run build && pnpm run docs:screenshots
// Lanza la app compilada con un perfil temporal en os.tmpdir() sin tocar %LOCALAPPDATA%\TrustLoop.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const mainEntry = path.join(root, 'dist-electron', 'electron', 'main.js');
const rendererEntry = path.join(root, 'dist', 'index.html');

if (!fs.existsSync(mainEntry) || !fs.existsSync(rendererEntry)) {
  console.error('Falta compilación en dist-electron/ o dist/. Ejecute primero: pnpm run build');
  process.exit(1);
}

const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'trustloop-shots-'));
const outDir = path.join(root, 'docs', 'capturas');
fs.mkdirSync(outDir, { recursive: true });

const dataDir = path.join(tmpProfile, 'Local', 'TrustLoop');
const GLOBAL_TIMEOUT_MS = 180_000;
let cleaned = false;

function cleanupTmp() {
  if (cleaned) return;
  cleaned = true;
  try {
    fs.rmSync(tmpProfile, { recursive: true, force: true });
  } catch (err) {
    console.warn('No se pudo limpiar el directorio temporal:', err);
  }
}

const child = spawn(
  electronPath,
  [path.join(root, 'scripts', 'capture-screenshots-main.cjs')],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      TRUSTLOOP_SHOTS_PROFILE: tmpProfile,
      TRUSTLOOP_SHOTS_OUT: outDir,
      TRUSTLOOP_DATA_DIR: dataDir,
    },
  },
);

let timedOut = false;
const globalTimer = setTimeout(() => {
  timedOut = true;
  console.error(`Tiempo límite global agotado (${GLOBAL_TIMEOUT_MS} ms). Terminando Electron...`);
  try {
    child.kill('SIGKILL');
  } catch {
    // ignore
  }
}, GLOBAL_TIMEOUT_MS);

function handleSignal(signal) {
  console.error(`Señal ${signal} recibida. Cerrando Electron y limpiando perfil temporal...`);
  clearTimeout(globalTimer);
  try {
    child.kill('SIGKILL');
  } catch {
    // ignore
  }
  cleanupTmp();
  process.exit(1);
}

process.on('SIGINT', () => handleSignal('SIGINT'));
process.on('SIGTERM', () => handleSignal('SIGTERM'));

child.on('error', (err) => {
  clearTimeout(globalTimer);
  console.error('Error al lanzar Electron:', err);
  cleanupTmp();
  process.exit(1);
});

child.on('exit', (code) => {
  clearTimeout(globalTimer);
  cleanupTmp();
  if (timedOut) {
    process.exit(1);
  }
  process.exit(code ?? 1);
});
