import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const nodeModulesDir = path.join(rootDir, 'node_modules');

if (!fs.existsSync(nodeModulesDir)) {
  process.exit(0);
}

let removedBytes = 0;
let removedCount = 0;

function safeSize(target) {
  let total = 0;
  let stat;
  try {
    stat = fs.lstatSync(target);
  } catch {
    return 0;
  }
  if (stat.isSymbolicLink()) return 0;
  if (stat.isFile()) return stat.size;
  if (!stat.isDirectory()) return 0;
  let entries;
  try {
    entries = fs.readdirSync(target);
  } catch {
    return 0;
  }
  for (const name of entries) {
    total += safeSize(path.join(target, name));
  }
  return total;
}

function removePath(target) {
  if (!fs.existsSync(target)) return;
  try {
    const bytes = safeSize(target);
    fs.rmSync(target, { recursive: true, force: true });
    removedBytes += bytes;
    removedCount += 1;
  } catch {
    // Ignore read-only or concurrently modified entries.
  }
}

function stripSourceMaps(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      stripSourceMaps(fullPath);
    } else if (entry.isFile() && entry.name.endsWith('.map')) {
      try {
        const size = fs.statSync(fullPath).size;
        fs.unlinkSync(fullPath);
        removedBytes += size;
        removedCount += 1;
      } catch {
        // Ignore locked or read-only source maps.
      }
    }
  }
}

// 1. Remove source map files across node_modules (not needed for build/typecheck/runtime).
stripSourceMaps(nodeModulesDir);

// 2. Remove unused @firebase/firestore build targets (app only uses browser ESM + index.d.ts).
const firestoreDist = path.join(nodeModulesDir, '@firebase', 'firestore', 'dist');
if (fs.existsSync(firestoreDist)) {
  for (const dirName of ['intermediate', 'lite', 'firestore']) {
    removePath(path.join(firestoreDist, dirName));
  }
  let entries = [];
  try {
    entries = fs.readdirSync(firestoreDist);
  } catch {
    entries = [];
  }
  for (const name of entries) {
    const isUnusedBundle =
      name.endsWith('.rn.js') ||
      name.endsWith('.node.cjs.js') ||
      name.endsWith('.node.mjs') ||
      name.endsWith('.cjs.js') ||
      name.includes('pipelines') ||
      name === 'tsdoc-metadata.json';
    if (isUnusedBundle) {
      removePath(path.join(firestoreDist, name));
    }
  }
}

// 3. Remove unused @firebase/auth targets (app only uses browser ESM + auth-public.d.ts).
const authDist = path.join(nodeModulesDir, '@firebase', 'auth', 'dist');
if (fs.existsSync(authDist)) {
  for (const unused of [
    'browser-cjs',
    'cordova',
    'rn',
    'web-extension-cjs',
    'web-extension-esm',
    'node',
    'node-esm',
    'index.webworker.js',
    'index.webworker.d.ts',
  ]) {
    removePath(path.join(authDist, unused));
  }
}

// 4. Remove unused lucide-react UMD/CJS bundles and duplicate prefixed/suffixed/dynamic stubs.
const lucideRoot = path.join(nodeModulesDir, 'lucide-react');
if (fs.existsSync(lucideRoot)) {
  for (const unused of [
    path.join('dist', 'umd'),
    path.join('dist', 'cjs'),
    path.join('dist', 'lucide-react.prefixed.d.ts'),
    path.join('dist', 'lucide-react.suffixed.d.ts'),
    'dynamic.d.ts',
    'dynamicIconImports.d.ts',
  ]) {
    removePath(path.join(lucideRoot, unused));
  }
}

if (removedCount > 0) {
  const mb = (removedBytes / (1024 * 1024)).toFixed(1);
  console.log(`[prune-node-modules] Removed ${removedCount} unused entries (${mb} MB).`);
}
