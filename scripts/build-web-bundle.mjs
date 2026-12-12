import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const outDir = path.join(rootDir, 'release-assets');
const outZip = path.join(outDir, 'corps-web-update.zip');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('Missing dist/index.html. Run "npm run build" first.');
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(outZip, { force: true });

if (process.platform === 'win32') {
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Compress-Archive -Path '${distDir}\\*' -DestinationPath '${outZip}' -Force`,
    ],
    { stdio: 'inherit' }
  );
} else {
  // Prefer zip if installed, else bsdtar --format zip
  try {
    execFileSync('zip', ['-r', '-q', outZip, '.'], { cwd: distDir, stdio: 'inherit' });
  } catch {
    execFileSync('tar', ['-a', '-cf', outZip, '-C', distDir, '.'], { stdio: 'inherit' });
  }
}

const kb = Math.round(fs.statSync(outZip).size / 1024);
console.log(`Built lightweight update bundle: ${outZip} (${kb} KB)`);
