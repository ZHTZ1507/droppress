#!/usr/bin/env node
/**
 * Builds DropPress into a single portable Windows executable: release/DropPress.exe
 *
 * Usage:
 *   npm run build:exe
 *
 * Requirements:
 *   - Windows x64 (or macOS/Linux with Wine installed)
 *   - Node.js 20+
 *
 * This script installs nothing inside the web app's package.json; if `electron`
 * or `electron-builder` are missing locally, it tells you the exact command or
 * lets you pass `--install` to fetch them temporarily with `--no-save`.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const autoInstall = args.includes('--install');

function run(cmd, cmdArgs) {
  const res = spawnSync(cmd, cmdArgs, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function hasLocalPackage(pkgName) {
  return fs.existsSync(path.join(rootDir, 'node_modules', pkgName, 'package.json'));
}

function hasBinary(binName) {
  const checker = process.platform === 'win32' ? 'where' : 'which';
  const res = spawnSync(checker, [binName], { stdio: 'ignore' });
  return res.status === 0;
}

if (process.platform !== 'win32' && !hasBinary('wine')) {
  console.error(
    [
      'Cannot compile a Windows .exe directly on this OS because Wine is not installed.',
      'To produce release/DropPress.exe:',
      '  1. Run `npm run build:exe` on a Windows PC, OR',
      '  2. Push to GitHub and trigger the "Build Windows .exe" workflow in Actions.',
    ].join('\n')
  );
  process.exit(1);
}

const iconPath = path.join(rootDir, 'electron', 'icon.ico');
if (!fs.existsSync(iconPath)) {
  console.error('Missing electron/icon.ico. Restore it before building DropPress.exe.');
  process.exit(1);
}

if (!hasLocalPackage('vite')) {
  if (!autoInstall) {
    console.error(
      [
        'Project dependencies are not installed yet (missing node_modules/vite).',
        'Run `npm install` first, or run:',
        '  npm run build:exe -- --install',
      ].join('\n')
    );
    process.exit(1);
  }
  console.log('0/3 Installing project dependencies (npm install)...');
  run('npm', ['install', '--legacy-peer-deps']);
}

console.log('1/3 Building web bundle (dist/)...');
run('npm', ['run', 'build']);

if (!hasLocalPackage('electron') || !hasLocalPackage('electron-builder')) {
  if (!autoInstall) {
    console.error(
      [
        'electron and electron-builder are not installed locally yet.',
        'Run once with:',
        '  npm run build:exe -- --install',
        'or install manually:',
        '  npm install --no-save --legacy-peer-deps electron electron-builder',
      ].join('\n')
    );
    process.exit(1);
  }
  console.log('2/3 Installing electron + electron-builder (--no-save)...');
  run('npm', ['install', '--no-save', '--legacy-peer-deps', 'electron', 'electron-builder']);
} else {
  console.log('2/3 Using installed electron + electron-builder...');
}

console.log('3/3 Packaging single portable DropPress.exe...');
run('npx', ['electron-builder', '--config', 'electron-builder.json', '--win', 'portable', '--x64']);

const exePath = path.join(rootDir, 'release', 'DropPress.exe');
if (fs.existsSync(exePath)) {
  const sizeMb = (fs.statSync(exePath).size / (1024 * 1024)).toFixed(1);
  console.log(`\nReady: release/DropPress.exe (${sizeMb} MB)`);
}
