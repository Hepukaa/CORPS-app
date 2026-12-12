'use strict';

const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const args = new Set(process.argv.slice(2));

if (args.has('--touch-root')) {
  const lockPath = path.join(rootDir, 'node_modules', '.package-lock.json');
  if (fs.existsSync(lockPath)) {
    const now = new Date();
    fs.utimesSync(lockPath, now, now);
  }
  process.exit(0);
}

if (args.has('--touch-electron')) {
  const lockPath = path.join(rootDir, 'electron', 'node_modules', '.package-lock.json');
  if (fs.existsSync(lockPath)) {
    const now = new Date();
    fs.utimesSync(lockPath, now, now);
  }
  process.exit(0);
}

function getMtimeMs(filePath) {
  try {
    return fs.statSync(filePath).mtimeMs;
  } catch {
    return 0;
  }
}

function getLatestMtimeInTree(targetPath) {
  let latest = 0;
  let stat;
  try {
    stat = fs.statSync(targetPath);
  } catch {
    return 0;
  }
  if (stat.isFile()) {
    return stat.mtimeMs;
  }
  if (!stat.isDirectory()) {
    return 0;
  }
  const entries = fs.readdirSync(targetPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      const sub = getLatestMtimeInTree(full);
      if (sub > latest) latest = sub;
    } else if (entry.isFile()) {
      const t = getMtimeMs(full);
      if (t > latest) latest = t;
    }
  }
  return latest;
}

const forceRebuild = args.has('--rebuild');
const isWin = process.platform === 'win32';

const viteBin = path.join(rootDir, 'node_modules', '.bin', isWin ? 'vite.cmd' : 'vite');
const electronBin = path.join(
  rootDir,
  'electron',
  'node_modules',
  '.bin',
  isWin ? 'electron.cmd' : 'electron'
);

const rootPkgMtime = getMtimeMs(path.join(rootDir, 'package.json'));
const rootLockMtime = getMtimeMs(path.join(rootDir, 'node_modules', '.package-lock.json'));
const needInstall =
  forceRebuild ||
  !fs.existsSync(path.join(rootDir, 'node_modules')) ||
  !fs.existsSync(viteBin) ||
  rootLockMtime === 0 ||
  rootPkgMtime > rootLockMtime;

const elecPkgMtime = getMtimeMs(path.join(rootDir, 'electron', 'package.json'));
const elecLockMtime = getMtimeMs(
  path.join(rootDir, 'electron', 'node_modules', '.package-lock.json')
);
const needDesktopSetup =
  forceRebuild ||
  !fs.existsSync(path.join(rootDir, 'electron', 'node_modules')) ||
  !fs.existsSync(electronBin) ||
  elecLockMtime === 0 ||
  elecPkgMtime > elecLockMtime;

const distIndexMtime = getMtimeMs(path.join(rootDir, 'dist', 'index.html'));
let needBuild = forceRebuild || needInstall || distIndexMtime === 0;
if (!needBuild) {
  const newestSource = Math.max(
    rootPkgMtime,
    getMtimeMs(path.join(rootDir, 'index.html')),
    getMtimeMs(path.join(rootDir, 'vite.config.ts')),
    getLatestMtimeInTree(path.join(rootDir, 'src'))
  );
  if (newestSource > distIndexMtime) {
    needBuild = true;
  }
}

process.stdout.write(
  `NEED_INSTALL=${needInstall ? 1 : 0}\nNEED_DESKTOP_SETUP=${needDesktopSetup ? 1 : 0}\nNEED_BUILD=${needBuild ? 1 : 0}\n`
);
