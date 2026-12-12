'use strict';

const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

const REPO_SLUG_REGEX = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;
const PREFERRED_PORT = 4173;
const BUNDLE_ASSET_NAME = 'corps-web-update.zip';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

let mainWindow = null;
let localServer = null;
let localServerPort = PREFERRED_PORT;

function getRepoRoot() {
  return path.resolve(__dirname, '..');
}

function getBundledDistDir() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'web-dist');
  }
  return path.join(getRepoRoot(), 'dist');
}

function getUserBundleDir() {
  return path.join(app.getPath('userData'), 'web-bundle');
}

function getBundleMetaPath() {
  return path.join(app.getPath('userData'), 'bundle-meta.json');
}

function getUpdaterConfigPath() {
  return path.join(app.getPath('userData'), 'updater-config.json');
}

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // ignore non-fatal persistence errors
  }
}

function getActiveWebDir() {
  const userDir = getUserBundleDir();
  if (fs.existsSync(path.join(userDir, 'index.html'))) {
    return userDir;
  }
  return getBundledDistDir();
}

function parseGithubSlugFromRemoteUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const sshMatch = s.match(/github\.com[:/]([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+?)(?:\.git)?$/i);
  if (sshMatch && REPO_SLUG_REGEX.test(sshMatch[1])) return sshMatch[1];
  return '';
}

function detectGitRepoDir() {
  if (app.isPackaged) return null;
  const root = getRepoRoot();
  if (fs.existsSync(path.join(root, '.git'))) {
    return root;
  }
  return null;
}

async function detectDefaultRepoSlug() {
  const cfg = readJsonSafe(getUpdaterConfigPath(), {});
  if (cfg.repoSlug && REPO_SLUG_REGEX.test(cfg.repoSlug)) {
    return cfg.repoSlug;
  }
  if (process.env.CORPS_GITHUB_REPO && REPO_SLUG_REGEX.test(process.env.CORPS_GITHUB_REPO)) {
    return process.env.CORPS_GITHUB_REPO;
  }
  const gitRoot = detectGitRepoDir();
  if (gitRoot) {
    try {
      const { stdout } = await execFileAsync('git', ['remote', 'get-url', 'origin'], { cwd: gitRoot });
      const slug = parseGithubSlugFromRemoteUrl(stdout);
      if (slug) return slug;
    } catch {
      // ignore
    }
  }
  const rootPkg = readJsonSafe(path.join(getRepoRoot(), 'package.json'), {});
  if (rootPkg.repository) {
    const repoUrl = typeof rootPkg.repository === 'string' ? rootPkg.repository : rootPkg.repository.url;
    const slug = parseGithubSlugFromRemoteUrl(repoUrl);
    if (slug) return slug;
  }
  return '';
}

function sanitizeRepoSlug(raw) {
  const trimmed = String(raw || '').trim();
  const fromUrl = parseGithubSlugFromRemoteUrl(trimmed);
  const candidate = fromUrl || trimmed.replace(/^\/+|\/+$/g, '');
  return REPO_SLUG_REGEX.test(candidate) ? candidate : '';
}

function normalizeVersion(v) {
  return String(v || '0.0.0')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0];
}

function compareSemver(a, b) {
  const pa = normalizeVersion(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function httpsGetJson(url, maxRedirects = 4) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': '3G3-CORPS-Workbench-Desktop',
          Accept: 'application/vnd.github+json',
        },
        timeout: 15000,
      },
      (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && maxRedirects > 0) {
          res.resume();
          resolve(httpsGetJson(res.headers.location, maxRedirects - 1));
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            reject(new Error(`GitHub API HTTP ${res.statusCode}`));
            return;
          }
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('GitHub request timed out'));
    });
  });
}

function downloadFile(url, destPath, maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': '3G3-CORPS-Workbench-Desktop',
          Accept: 'application/octet-stream',
        },
        timeout: 60000,
      },
      (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && maxRedirects > 0) {
          res.resume();
          resolve(downloadFile(res.headers.location, destPath, maxRedirects - 1));
          return;
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`Download failed (HTTP ${res.statusCode})`));
          return;
        }
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        const out = fs.createWriteStream(destPath);
        res.pipe(out);
        out.on('finish', () => {
          out.close(() => resolve(destPath));
        });
        out.on('error', (err) => {
          fs.rmSync(destPath, { force: true });
          reject(err);
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Download timed out'));
    });
  });
}

async function extractZip(zipPath, targetDir) {
  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(targetDir, { recursive: true });
  // Windows 10/11+, macOS, and Linux all ship with bsdtar/tar capable of extracting .zip archives
  try {
    await execFileAsync('tar', ['-xf', zipPath, '-C', targetDir], { timeout: 60000 });
    return;
  } catch (tarErr) {
    if (process.platform === 'win32') {
      await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Expand-Archive -LiteralPath $args[0] -DestinationPath $args[1] -Force',
          zipPath,
          targetDir,
        ],
        { timeout: 60000 }
      );
      return;
    }
    try {
      await execFileAsync('unzip', ['-o', zipPath, '-d', targetDir], { timeout: 60000 });
      return;
    } catch {
      throw tarErr;
    }
  }
}

function resolveExtractedIndexRoot(dir) {
  if (fs.existsSync(path.join(dir, 'index.html'))) return dir;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.isDirectory()) {
      const nested = path.join(dir, e.name);
      if (fs.existsSync(path.join(nested, 'index.html'))) {
        return nested;
      }
    }
  }
  return null;
}

function getCurrentEffectiveVersion() {
  const bundleMeta = readJsonSafe(getBundleMetaPath(), null);
  const appVer = app.getVersion() || '1.0.0';
  if (bundleMeta && bundleMeta.version && compareSemver(bundleMeta.version, appVer) >= 0) {
    return bundleMeta.version;
  }
  return appVer;
}

async function checkForUpdates(rawSlug) {
  const repoSlug = sanitizeRepoSlug(rawSlug) || (await detectDefaultRepoSlug());
  const currentVersion = getCurrentEffectiveVersion();
  const gitRoot = detectGitRepoDir();

  // 1. If running from a local git clone, check git upstream first
  if (gitRoot) {
    try {
      await execFileAsync('git', ['fetch', '--quiet'], { cwd: gitRoot, timeout: 20000 });
      const { stdout: localSha } = await execFileAsync('git', ['rev-parse', '--short', 'HEAD'], { cwd: gitRoot });
      let behindCount = 0;
      let remoteSha = localSha.trim();
      try {
        const { stdout: countOut } = await execFileAsync('git', ['rev-list', '--count', 'HEAD..@{u}'], { cwd: gitRoot });
        behindCount = parseInt(countOut.trim(), 10) || 0;
        const { stdout: remOut } = await execFileAsync('git', ['rev-parse', '--short', '@{u}'], { cwd: gitRoot });
        remoteSha = remOut.trim();
      } catch {
        // Upstream not tracked; fall through to GitHub Releases check
      }
      if (behindCount > 0) {
        return {
          ok: true,
          mode: 'git',
          hasUpdate: true,
          currentVersion: `${currentVersion} (${localSha.trim()})`,
          latestVersion: `${currentVersion} (${remoteSha}, +${behindCount} commit${behindCount > 1 ? 's' : ''})`,
          repoSlug,
          releaseNotes: `${behindCount} new commit${behindCount > 1 ? 's' : ''} ready to pull from GitHub.`,
          releaseUrl: repoSlug ? `https://github.com/${repoSlug}` : '',
        };
      }
      if (!repoSlug) {
        return {
          ok: true,
          mode: 'git',
          hasUpdate: false,
          currentVersion: `${currentVersion} (${localSha.trim()})`,
          latestVersion: `${currentVersion} (${remoteSha})`,
          repoSlug: '',
          releaseNotes: 'Up to date with origin.',
          releaseUrl: '',
        };
      }
    } catch {
      // Fall through to GitHub Releases API check
    }
  }

  if (!repoSlug) {
    return {
      ok: false,
      mode: 'unconfigured',
      hasUpdate: false,
      currentVersion,
      latestVersion: currentVersion,
      repoSlug: '',
      error: 'Enter your GitHub repository (owner/repo) to check for updates.',
    };
  }

  // 2. Check GitHub Releases API for lightweight web bundle or newer release
  try {
    const release = await httpsGetJson(`https://api.github.com/repos/${repoSlug}/releases/latest`);
    const latestTag = String(release.tag_name || release.name || '0.0.0');
    const latestClean = normalizeVersion(latestTag);
    const hasNewer = compareSemver(latestClean, currentVersion) > 0;
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const bundleAsset = assets.find(
      (a) =>
        a &&
        typeof a.name === 'string' &&
        (a.name.toLowerCase() === BUNDLE_ASSET_NAME || a.name.toLowerCase().endsWith('web-update.zip'))
    );

    return {
      ok: true,
      mode: bundleAsset ? 'release-bundle' : 'release-installer',
      hasUpdate: hasNewer,
      currentVersion,
      latestVersion: latestClean,
      repoSlug,
      releaseNotes: String(release.body || '').slice(0, 600),
      releaseUrl: String(release.html_url || `https://github.com/${repoSlug}/releases/latest`),
      assetUrl: bundleAsset ? String(bundleAsset.browser_download_url || '') : '',
      assetSizeKb: bundleAsset ? Math.round((Number(bundleAsset.size) || 0) / 1024) : 0,
    };
  } catch (relErr) {
    // Fallback to checking latest commit on default branch if no GitHub Releases exist yet
    try {
      const repoInfo = await httpsGetJson(`https://api.github.com/repos/${repoSlug}`);
      const branch = repoInfo.default_branch || 'main';
      const commit = await httpsGetJson(`https://api.github.com/repos/${repoSlug}/commits/${encodeURIComponent(branch)}`);
      const sha = String(commit.sha || '').slice(0, 7);
      const bundleMeta = readJsonSafe(getBundleMetaPath(), {});
      const hasNewer = Boolean(sha && bundleMeta.commitSha && bundleMeta.commitSha !== sha);
      return {
        ok: true,
        mode: gitRoot ? 'git' : 'github-commit',
        hasUpdate: hasNewer,
        currentVersion,
        latestVersion: `${branch}@${sha}`,
        repoSlug,
        releaseNotes: String(commit.commit?.message || '').split('\n')[0],
        releaseUrl: `https://github.com/${repoSlug}`,
      };
    } catch {
      return {
        ok: false,
        mode: 'error',
        hasUpdate: false,
        currentVersion,
        latestVersion: currentVersion,
        repoSlug,
        error: relErr instanceof Error ? relErr.message : 'Could not reach GitHub.',
      };
    }
  }
}

async function applyUpdate(rawSlug) {
  const status = await checkForUpdates(rawSlug);
  if (!status.ok) return status;

  const gitRoot = detectGitRepoDir();

  // Fast hot-bundle swap from GitHub Release (~1-2 MB zip instead of full 120 MB Electron installer)
  if (status.mode === 'release-bundle' && status.assetUrl) {
    const tmpZip = path.join(app.getPath('temp'), `corps-update-${Date.now()}.zip`);
    const stagingDir = path.join(app.getPath('userData'), `web-bundle-staging-${Date.now()}`);
    try {
      await downloadFile(status.assetUrl, tmpZip);
      await extractZip(tmpZip, stagingDir);
      const validRoot = resolveExtractedIndexRoot(stagingDir);
      if (!validRoot) {
        throw new Error('Update archive does not contain index.html.');
      }
      const userBundle = getUserBundleDir();
      fs.rmSync(userBundle, { recursive: true, force: true });
      fs.cpSync(validRoot, userBundle, { recursive: true, force: true });
      writeJsonSafe(getBundleMetaPath(), {
        version: status.latestVersion,
        repoSlug: status.repoSlug,
        updatedAt: new Date().toISOString(),
      });
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.reloadIgnoringCache();
      }
      return {
        ok: true,
        applied: true,
        reloaded: true,
        version: status.latestVersion,
        message: `Updated cleanly to v${status.latestVersion} (${status.assetSizeKb} KB bundle).`,
      };
    } finally {
      fs.rmSync(tmpZip, { force: true });
      fs.rmSync(stagingDir, { recursive: true, force: true });
    }
  }

  // Fast git pull + rebuild when running natively from a cloned GitHub repo
  if (gitRoot) {
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    await execFileAsync('git', ['pull', '--ff-only'], { cwd: gitRoot, timeout: 60000 });
    await execFileAsync(npmBin, ['run', 'build'], { cwd: gitRoot, timeout: 120000 });
    // Clear any stale userData web-bundle so the freshly built dist/ is served
    fs.rmSync(getUserBundleDir(), { recursive: true, force: true });
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.reloadIgnoringCache();
    }
    return {
      ok: true,
      applied: true,
      reloaded: true,
      version: status.latestVersion,
      message: 'Pulled latest commits from GitHub, rebuilt, and reloaded.',
    };
  }

  if (status.releaseUrl) {
    await shell.openExternal(status.releaseUrl);
    return {
      ok: true,
      applied: false,
      openedBrowser: true,
      message: 'Opened GitHub Releases page (publish corps-web-update.zip on releases for 1-click in-app updates).',
    };
  }

  return {
    ok: false,
    applied: false,
    error: 'No downloadable update bundle found.',
  };
}

function startLocalStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rootDir = getActiveWebDir();
      const rawUrl = (req.url || '/').split('?')[0];
      let relPath = decodeURIComponent(rawUrl);
      if (relPath === '/' || !relPath) relPath = '/index.html';

      const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(rootDir, safePath);

      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(rootDir, 'index.html');
      }

      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(404);
          res.end('Not found. Run "npm run build" before launching the desktop app.');
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
        });
        res.end(content);
      });
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE' && localServerPort === PREFERRED_PORT) {
        localServerPort = 0;
        server.listen(0, '127.0.0.1');
      } else {
        reject(err);
      }
    });

    server.listen(PREFERRED_PORT, '127.0.0.1', () => {
      const addr = server.address();
      localServerPort = typeof addr === 'object' && addr ? addr.port : PREFERRED_PORT;
      localServer = server;
      resolve(localServerPort);
    });
  });
}

function isAllowedAuthPopup(urlStr) {
  try {
    const u = new URL(urlStr);
    const host = u.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.google.com') ||
      host === 'google.com' ||
      host.endsWith('.firebaseapp.com') ||
      host.endsWith('.googleapis.com') ||
      host.endsWith('.gstatic.com')
    );
  } catch {
    return false;
  }
}

async function createWindow() {
  const savedBounds = readJsonSafe(getWindowStatePath(), {
    width: 1520,
    height: 940,
    maximized: false,
  });

  const iconCandidate = app.isPackaged
    ? path.join(process.resourcesPath, 'icon.png')
    : path.join(getRepoRoot(), 'public', 'pwa-512x512.png');

  mainWindow = new BrowserWindow({
    width: Math.max(960, savedBounds.width || 1520),
    height: Math.max(680, savedBounds.height || 940),
    minWidth: 820,
    minHeight: 600,
    title: '3G3 & CORPS Design Workbench',
    icon: fs.existsSync(iconCandidate) ? iconCandidate : undefined,
    backgroundColor: '#eef4fb',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (savedBounds.maximized) {
    mainWindow.maximize();
  }

  mainWindow.on('close', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const isMax = mainWindow.isMaximized();
    const bounds = mainWindow.getNormalBounds();
    writeJsonSafe(getWindowStatePath(), {
      width: bounds.width,
      height: bounds.height,
      maximized: isMax,
    });
  });

  // Allow Firebase Google Sign-In OAuth popups while opening external links in system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedAuthPopup(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
          },
        },
      };
    }
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.CORPS_DEV_URL;
  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    const port = await startLocalStaticServer();
    // Use localhost so Firebase Authentication recognizes an authorized local origin
    await mainWindow.loadURL(`http://localhost:${port}/`);
  }
}

ipcMain.handle('corps:get-info', async () => {
  const defaultRepo = await detectDefaultRepoSlug();
  const bundleMeta = readJsonSafe(getBundleMetaPath(), null);
  return {
    isDesktop: true,
    platform: process.platform,
    appVersion: app.getVersion() || '1.0.0',
    effectiveVersion: getCurrentEffectiveVersion(),
    bundleUpdatedAt: bundleMeta?.updatedAt || null,
    isGitClone: Boolean(detectGitRepoDir()),
    defaultRepo,
  };
});

ipcMain.handle('corps:save-repo', async (_evt, rawSlug) => {
  const clean = sanitizeRepoSlug(rawSlug);
  writeJsonSafe(getUpdaterConfigPath(), { repoSlug: clean });
  return { ok: true, repoSlug: clean };
});

ipcMain.handle('corps:check-updates', async (_evt, rawSlug) => {
  return checkForUpdates(rawSlug);
});

ipcMain.handle('corps:apply-update', async (_evt, rawSlug) => {
  try {
    return await applyUpdate(rawSlug);
  } catch (err) {
    return {
      ok: false,
      applied: false,
      error: err instanceof Error ? err.message : 'Update failed.',
    };
  }
});

ipcMain.handle('corps:open-external', async (_evt, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (localServer) {
    localServer.close();
    localServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
