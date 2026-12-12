'use strict';

const { app, BrowserWindow, ipcMain, shell, Menu, session } = require('electron');
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

const REPO_SLUG_REGEX = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;
const SESSION_ID_REGEX = /^[a-zA-Z0-9_-]{12,128}$/;
const PREFERRED_PORT = 41735;
const BUNDLE_ASSET_NAME = 'corps-web-update.zip';
const AUTH_SESSION_TTL_MS = 2 * 60 * 1000;
const MAX_AUTH_BODY_BYTES = 32 * 1024;

function isValidAuthSessionId(raw) {
  return raw === 'manual' || SESSION_ID_REGEX.test(raw);
}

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
let cleanChromeUserAgent = '';

/** In-memory single-use auth handoff store: sessionId -> { idToken, accessToken, expiresAt } */
const authSessions = new Map();

function pruneExpiredAuthSessions() {
  const now = Date.now();
  for (const [sid, entry] of authSessions.entries()) {
    if (!entry || entry.expiresAt <= now) {
      authSessions.delete(sid);
    }
  }
}

function readJsonRequestBody(req, maxBytes = MAX_AUTH_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

const AUTH_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Private-Network': 'true',
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sendAuthCallbackHtml(res, statusCode, title, message, ok) {
  const accent = ok ? '#15803d' : '#b91c1c';
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="referrer" content="no-referrer" />
  <title>${escapeHtml(title)} — 3G3 &amp; CORPS Workbench</title>
  <style>
    :root { color-scheme: light dark; }
    body {
      margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: #eef4fb; color: #0f172a; padding: 16px;
    }
    @media (prefers-color-scheme: dark) {
      body { background: #0f172a; color: #f1f5f9; }
      .card { background: #1e293b; border-color: #475569; }
    }
    .card {
      max-width: 440px; width: 100%; background: #ffffff; border: 2px solid #334155; padding: 24px;
    }
    .eyebrow {
      font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; font-weight: 700; color: #2563eb;
    }
    h1 { margin: 6px 0 12px; font-size: 20px; }
    .status {
      border: 1px solid ${accent}; padding: 12px 14px; font-size: 14px; line-height: 1.5;
    }
    .status strong { color: ${accent}; display: block; margin-bottom: 4px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="eyebrow">BTRC Field Suite · Desktop Auth</div>
    <h1>3G3 &amp; CORPS Workbench</h1>
    <div class="status">
      <strong>${escapeHtml(title)}</strong>
      <span>${escapeHtml(message)}</span>
    </div>
  </div>
  <script>
    try { history.replaceState(null, '', '/__electron-auth-callback'); } catch (_) {}
  </script>
</body>
</html>`;
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(html);
}

function focusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  return true;
}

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
  const match = s.match(/github\.com[:/]([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+?)(?:\.git)?(?:\/.*)?$/i);
  if (match && REPO_SLUG_REGEX.test(match[1])) return match[1];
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

function getSavedGithubToken() {
  const cfg = readJsonSafe(getUpdaterConfigPath(), {});
  return typeof cfg.githubToken === 'string' ? cfg.githubToken.trim() : '';
}

function sanitizeRepoSlug(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const fromUrl = parseGithubSlugFromRemoteUrl(trimmed);
  const candidate = (fromUrl || trimmed).replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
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

function buildGithubHeaders(token, accept) {
  const headers = {
    'User-Agent': '3G3-CORPS-Workbench-Desktop',
    Accept: accept || 'application/vnd.github+json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function httpsGetJson(url, token = '', maxRedirects = 4) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: buildGithubHeaders(token, 'application/vnd.github+json'),
        timeout: 15000,
      },
      (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && maxRedirects > 0) {
          res.resume();
          resolve(httpsGetJson(res.headers.location, token, maxRedirects - 1));
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            const err = new Error(`GitHub API HTTP ${res.statusCode}`);
            err.statusCode = res.statusCode;
            reject(err);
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

function downloadFile(url, destPath, token = '', maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    const isGithubApiUrl = url.includes('api.github.com');
    const headers = buildGithubHeaders(isGithubApiUrl ? token : '', 'application/octet-stream');
    const req = https.get(
      url,
      {
        headers,
        timeout: 60000,
      },
      (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && maxRedirects > 0) {
          res.resume();
          resolve(downloadFile(res.headers.location, destPath, token, maxRedirects - 1));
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

async function resolveGitUpstreamRef(gitRoot) {
  const candidates = [];
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], {
      cwd: gitRoot,
    });
    const upstream = stdout.trim();
    if (upstream) candidates.push(upstream);
  } catch {
    // no explicit upstream configured
  }
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: gitRoot });
    const branch = stdout.trim();
    if (branch && branch !== 'HEAD') {
      candidates.push(`origin/${branch}`);
    }
  } catch {
    // ignore
  }
  candidates.push('origin/main', 'origin/master');

  for (const ref of candidates) {
    try {
      await execFileAsync('git', ['rev-parse', '--verify', ref], { cwd: gitRoot });
      return ref;
    } catch {
      // try next ref
    }
  }
  return null;
}

async function checkForUpdates(rawSlug, rawToken) {
  const repoSlug = sanitizeRepoSlug(rawSlug) || (await detectDefaultRepoSlug());
  const token = (typeof rawToken === 'string' && rawToken.trim()) || getSavedGithubToken();
  const currentVersion = getCurrentEffectiveVersion();
  const gitRoot = detectGitRepoDir();

  // 1. When running from a cloned git repo, use local git directly (works for both private & public repos!)
  if (gitRoot) {
    try {
      await execFileAsync('git', ['fetch', '--quiet', 'origin'], { cwd: gitRoot, timeout: 25000 });
      const { stdout: localShaOut } = await execFileAsync('git', ['rev-parse', '--short', 'HEAD'], { cwd: gitRoot });
      const localSha = localShaOut.trim();
      const upstreamRef = await resolveGitUpstreamRef(gitRoot);
      if (upstreamRef) {
        const { stdout: countOut } = await execFileAsync('git', ['rev-list', '--count', `HEAD..${upstreamRef}`], {
          cwd: gitRoot,
        });
        const behindCount = parseInt(countOut.trim(), 10) || 0;
        const { stdout: remShaOut } = await execFileAsync('git', ['rev-parse', '--short', upstreamRef], {
          cwd: gitRoot,
        });
        const remoteSha = remShaOut.trim();
        let latestCommitMsg = '';
        if (behindCount > 0) {
          try {
            const { stdout: msgOut } = await execFileAsync('git', ['log', '-1', '--pretty=%s', upstreamRef], {
              cwd: gitRoot,
            });
            latestCommitMsg = msgOut.trim();
          } catch {
            // ignore
          }
        }
        return {
          ok: true,
          mode: 'git',
          hasUpdate: behindCount > 0,
          currentVersion: `${currentVersion} (${localSha})`,
          latestVersion:
            behindCount > 0
              ? `${remoteSha} (+${behindCount} commit${behindCount > 1 ? 's' : ''})`
              : `${currentVersion} (${remoteSha})`,
          repoSlug,
          releaseNotes:
            behindCount > 0
              ? latestCommitMsg || `${behindCount} new commit${behindCount > 1 ? 's' : ''} ready to pull from ${upstreamRef}.`
              : `Up to date with ${upstreamRef}.`,
          releaseUrl: repoSlug ? `https://github.com/${repoSlug}` : '',
        };
      }
    } catch {
      // Fall through to GitHub API check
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
      error: 'Click Repo and enter your GitHub repository (owner/repo) to check for updates.',
    };
  }

  // 2. Check GitHub Releases API for lightweight web bundle or newer release
  try {
    const release = await httpsGetJson(`https://api.github.com/repos/${repoSlug}/releases/latest`, token);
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

    const downloadUrl = bundleAsset
      ? token && bundleAsset.url
        ? String(bundleAsset.url)
        : String(bundleAsset.browser_download_url || '')
      : '';

    return {
      ok: true,
      mode: bundleAsset ? 'release-bundle' : 'release-installer',
      hasUpdate: hasNewer,
      currentVersion,
      latestVersion: latestClean,
      repoSlug,
      releaseNotes: String(release.body || '').slice(0, 600),
      releaseUrl: String(release.html_url || `https://github.com/${repoSlug}/releases/latest`),
      assetUrl: downloadUrl,
      assetSizeKb: bundleAsset ? Math.round((Number(bundleAsset.size) || 0) / 1024) : 0,
    };
  } catch (relErr) {
    // 3. Fallback when no GitHub Releases have been published yet: check default branch latest commit
    try {
      const repoInfo = await httpsGetJson(`https://api.github.com/repos/${repoSlug}`, token);
      const branch = repoInfo.default_branch || 'main';
      const commit = await httpsGetJson(
        `https://api.github.com/repos/${repoSlug}/commits/${encodeURIComponent(branch)}`,
        token
      );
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
        releaseNotes:
          String(commit.commit?.message || '').split('\n')[0] ||
          'Connected to GitHub repo (no Releases published yet — push a v1.0.1 tag to enable 1-click bundle updates).',
        releaseUrl: `https://github.com/${repoSlug}`,
      };
    } catch (repoErr) {
      const code = repoErr && repoErr.statusCode ? repoErr.statusCode : relErr && relErr.statusCode;
      const hint =
        code === 404
          ? `Repo "${repoSlug}" returned HTTP 404. Check spelling or, if the repo is private, add a read-only GitHub token in Repo settings (or clone with git).`
          : repoErr instanceof Error
            ? repoErr.message
            : 'Could not reach GitHub.';
      return {
        ok: false,
        mode: 'error',
        hasUpdate: false,
        currentVersion,
        latestVersion: currentVersion,
        repoSlug,
        error: hint,
      };
    }
  }
}

async function applyUpdate(rawSlug, rawToken) {
  const status = await checkForUpdates(rawSlug, rawToken);
  if (!status.ok) return status;

  const token = (typeof rawToken === 'string' && rawToken.trim()) || getSavedGithubToken();
  const gitRoot = detectGitRepoDir();

  if (gitRoot && status.mode === 'git') {
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const prevPkg = fs.existsSync(path.join(gitRoot, 'package.json'))
      ? fs.readFileSync(path.join(gitRoot, 'package.json'), 'utf8')
      : '';
    const upstreamRef = await resolveGitUpstreamRef(gitRoot);
    if (upstreamRef && upstreamRef.startsWith('origin/')) {
      const branch = upstreamRef.slice('origin/'.length);
      await execFileAsync('git', ['pull', '--ff-only', 'origin', branch], { cwd: gitRoot, timeout: 60000 });
    } else {
      await execFileAsync('git', ['pull', '--ff-only'], { cwd: gitRoot, timeout: 60000 });
    }
    const nextPkg = fs.existsSync(path.join(gitRoot, 'package.json'))
      ? fs.readFileSync(path.join(gitRoot, 'package.json'), 'utf8')
      : '';
    if (nextPkg !== prevPkg) {
      await execFileAsync(npmBin, ['install'], { cwd: gitRoot, timeout: 180000 });
    }
    await execFileAsync(npmBin, ['run', 'build'], { cwd: gitRoot, timeout: 180000 });
    fs.rmSync(getUserBundleDir(), { recursive: true, force: true });
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.reloadIgnoringCache();
    }
    return {
      ok: true,
      applied: true,
      reloaded: true,
      version: status.latestVersion,
      message: 'Pulled latest changes from GitHub, rebuilt, and reloaded.',
    };
  }

  if (status.mode === 'release-bundle' && status.assetUrl) {
    const tmpZip = path.join(app.getPath('temp'), `corps-update-${Date.now()}.zip`);
    const stagingDir = path.join(app.getPath('userData'), `web-bundle-staging-${Date.now()}`);
    try {
      await downloadFile(status.assetUrl, tmpZip, token);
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

function isSafeExternalOpenUrl(raw) {
  try {
    const u = new URL(String(raw || ''));
    if (u.protocol === 'https:') return true;
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return true;
    return false;
  } catch {
    return false;
  }
}

function startLocalStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const parsedUrl = new URL(req.url || '/', `http://localhost:${localServerPort}`);
      const pathname = parsedUrl.pathname;

      // Local-only Google Sign-In handoff route (HTTPS relay or system browser -> Electron app)
      if (pathname === '/__electron-auth') {
        pruneExpiredAuthSessions();

        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            ...AUTH_CORS_HEADERS,
            'Cache-Control': 'no-store',
          });
          res.end();
          return;
        }

        if (req.method === 'POST') {
          try {
            const body = await readJsonRequestBody(req);
            const rawSid = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
            const sessionId = rawSid || 'manual';
            const idToken = typeof body.idToken === 'string' && body.idToken.trim() ? body.idToken.trim() : null;
            const accessToken =
              typeof body.accessToken === 'string' && body.accessToken.trim() ? body.accessToken.trim() : null;

            if (!isValidAuthSessionId(sessionId)) {
              sendJson(res, 400, { ok: false, error: 'Invalid auth sessionId.' }, AUTH_CORS_HEADERS);
              return;
            }
            if (!idToken && !accessToken) {
              sendJson(res, 400, { ok: false, error: 'Missing Google credential token.' }, AUTH_CORS_HEADERS);
              return;
            }

            authSessions.set(sessionId, {
              idToken,
              accessToken,
              expiresAt: Date.now() + AUTH_SESSION_TTL_MS,
            });
            focusMainWindow();
            sendJson(res, 200, { ok: true }, AUTH_CORS_HEADERS);
          } catch (err) {
            sendJson(
              res,
              400,
              {
                ok: false,
                error: err instanceof Error ? err.message : 'Could not store auth credential.',
              },
              AUTH_CORS_HEADERS
            );
          }
          return;
        }

        if (req.method === 'GET') {
          const sessionId = (parsedUrl.searchParams.get('sessionId') || '').trim();
          if (!isValidAuthSessionId(sessionId)) {
            sendJson(res, 400, { ready: false, error: 'Invalid sessionId.' }, AUTH_CORS_HEADERS);
            return;
          }
          const now = Date.now();
          let matchedKey = null;
          let entry = authSessions.get(sessionId);
          if (entry && entry.expiresAt > now) {
            matchedKey = sessionId;
          } else {
            const manualEntry = authSessions.get('manual');
            if (manualEntry && manualEntry.expiresAt > now) {
              matchedKey = 'manual';
              entry = manualEntry;
            }
          }

          if (matchedKey && entry) {
            authSessions.delete(matchedKey); // Single-use consumption
            sendJson(
              res,
              200,
              {
                ready: true,
                idToken: entry.idToken,
                accessToken: entry.accessToken,
              },
              AUTH_CORS_HEADERS
            );
          } else {
            sendJson(res, 200, { ready: false }, AUTH_CORS_HEADERS);
          }
          return;
        }

        sendJson(res, 405, { ok: false, error: 'Method not allowed' }, AUTH_CORS_HEADERS);
        return;
      }

      // Top-level GET fallback when HTTPS relay cannot fetch http://localhost due to mixed-content/PNA
      if (pathname === '/__electron-auth-callback' && req.method === 'GET') {
        pruneExpiredAuthSessions();
        const rawSid = (parsedUrl.searchParams.get('sessionId') || '').trim();
        const sessionId = rawSid || 'manual';
        const idToken = (parsedUrl.searchParams.get('idToken') || '').trim() || null;
        const accessToken = (parsedUrl.searchParams.get('accessToken') || '').trim() || null;

        if (!isValidAuthSessionId(sessionId)) {
          sendAuthCallbackHtml(
            res,
            400,
            'Desktop Sign-In Failed',
            'Invalid desktop sign-in session ID. Return to the desktop app and try signing in again.',
            false
          );
          return;
        }
        if (!idToken && !accessToken) {
          sendAuthCallbackHtml(
            res,
            400,
            'Desktop Sign-In Failed',
            'No Google credential token was received. Return to the desktop app and try signing in again.',
            false
          );
          return;
        }

        authSessions.set(sessionId, {
          idToken,
          accessToken,
          expiresAt: Date.now() + AUTH_SESSION_TTL_MS,
        });
        focusMainWindow();
        sendAuthCallbackHtml(
          res,
          200,
          'Signed in!',
          'Signed in! You can close this tab and return to 3G3 & CORPS Workbench.',
          true
        );
        return;
      }

      // Local-only helper to open the user's real default browser
      if (pathname === '/__electron-open-external' && req.method === 'GET') {
        const target = parsedUrl.searchParams.get('url') || '';
        if (!isSafeExternalOpenUrl(target)) {
          sendJson(res, 400, { ok: false, error: 'Unsupported URL.' });
          return;
        }
        try {
          await shell.openExternal(target);
          sendJson(res, 200, { ok: true });
        } catch (err) {
          sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : 'Failed to open browser.' });
        }
        return;
      }

      const rootDir = getActiveWebDir();
      let relPath = decodeURIComponent(pathname);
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
        server.listen(0, 'localhost');
      } else {
        reject(err);
      }
    });

    server.listen(PREFERRED_PORT, 'localhost', () => {
      const addr = server.address();
      localServerPort = typeof addr === 'object' && addr ? addr.port : PREFERRED_PORT;
      localServer = server;
      resolve(localServerPort);
    });
  });
}

function isAllowedAuthPopup(urlStr) {
  if (!urlStr || urlStr === 'about:blank') return true;
  try {
    const u = new URL(urlStr);
    if (u.protocol === 'about:') return true;
    const host = u.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host.endsWith('.google.com') ||
      host === 'google.com' ||
      host.endsWith('.firebaseapp.com') ||
      host.endsWith('.web.app') ||
      host.endsWith('.googleapis.com') ||
      host.endsWith('.gstatic.com') ||
      host.endsWith('.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function configureCleanChromeHeaders() {
  const rawUa = session.defaultSession.getUserAgent();
  cleanChromeUserAgent = rawUa
    .replace(/\s*Electron\/[\d.]+/gi, '')
    .replace(/\s*3g3-corps-workbench-desktop\/[\d.]+/gi, '')
    .trim();
  app.userAgentFallback = cleanChromeUserAgent;
  session.defaultSession.setUserAgent(cleanChromeUserAgent);

  session.defaultSession.webRequest.onBeforeSendHeaders(
    {
      urls: [
        'https://accounts.google.com/*',
        'https://*.google.com/*',
        'https://*.firebaseapp.com/*',
        'https://*.googleapis.com/*',
      ],
    },
    (details, callback) => {
      const headers = { ...details.requestHeaders };
      headers['User-Agent'] = cleanChromeUserAgent;
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === 'sec-ch-ua' && typeof headers[key] === 'string') {
          headers[key] = headers[key]
            .split(',')
            .filter((part) => !/electron/i.test(part))
            .join(',');
        }
      }
      callback({ requestHeaders: headers });
    }
  );
}

function attachAuthPopupHandlers(webContents) {
  webContents.setWindowOpenHandler(({ url }) => {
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
            sandbox: false,
          },
        },
      };
    }
    if (isSafeExternalOpenUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  webContents.on('did-create-window', (childWin) => {
    if (cleanChromeUserAgent) {
      childWin.webContents.setUserAgent(cleanChromeUserAgent);
    }
    attachAuthPopupHandlers(childWin.webContents);
  });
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

  if (cleanChromeUserAgent) {
    mainWindow.webContents.setUserAgent(cleanChromeUserAgent);
  }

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

  attachAuthPopupHandlers(mainWindow.webContents);

  const devUrl = process.env.CORPS_DEV_URL;
  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    const port = await startLocalStaticServer();
    // Always serve over http://localhost:<port> (authorized by default in Firebase Auth)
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
    hasToken: Boolean(getSavedGithubToken()),
  };
});

ipcMain.handle('corps:save-repo', async (_evt, rawSlug, rawToken) => {
  const clean = sanitizeRepoSlug(rawSlug);
  const existing = readJsonSafe(getUpdaterConfigPath(), {});
  const next = {
    ...existing,
    repoSlug: clean,
  };
  if (typeof rawToken === 'string') {
    next.githubToken = rawToken.trim();
  }
  writeJsonSafe(getUpdaterConfigPath(), next);
  return { ok: true, repoSlug: clean, hasToken: Boolean(next.githubToken) };
});

ipcMain.handle('corps:check-updates', async (_evt, rawSlug, rawToken) => {
  return checkForUpdates(rawSlug, rawToken);
});

ipcMain.handle('corps:apply-update', async (_evt, rawSlug, rawToken) => {
  try {
    return await applyUpdate(rawSlug, rawToken);
  } catch (err) {
    return {
      ok: false,
      applied: false,
      error: err instanceof Error ? err.message : 'Update failed.',
    };
  }
});

ipcMain.handle('corps:open-external', async (_evt, url) => {
  if (isSafeExternalOpenUrl(url)) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

ipcMain.handle('corps:focus-window', async () => {
  return focusMainWindow();
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  configureCleanChromeHeaders();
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
