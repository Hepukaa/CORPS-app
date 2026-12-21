import { useCallback, useEffect, useState } from 'react';
import type { ApplyUpdateResult, DesktopAppInfo, UpdateCheckResult } from '../vite-env';

const REPO_STORAGE_KEY = 'corps_github_repo_v1';
const TOKEN_STORAGE_KEY = 'corps_github_token_v1';
const REPO_SLUG_REGEX = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;

function sanitizeRepoSlug(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  const ghMatch = s.match(/github\.com[:/]([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+?)(?:\.git)?(?:\/.*)?$/i);
  const candidate = (ghMatch ? ghMatch[1] : s).replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  return REPO_SLUG_REGEX.test(candidate) ? candidate : '';
}

function normalizeVer(v: string): string {
  return String(v || '0.0.0').trim().replace(/^v/i, '').split('-')[0];
}

function compareSemver(a: string, b: string): number {
  const pa = normalizeVer(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVer(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

let swGuardInstalled = false;
let swUpdateReady = false;
let reloadedForSwUpdate = false;
let lastSwCheckMs = 0;
const swUpdateListeners = new Set<() => void>();

function notifySwUpdateReady() {
  swUpdateReady = true;
  swUpdateListeners.forEach((fn) => fn());
}

export function installPwaAutoUpdate(onUpdateWaiting?: () => void): () => void {
  if (typeof window === 'undefined' || Boolean(window.corpsDesktop?.isDesktop)) {
    return () => {};
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  if (onUpdateWaiting) {
    swUpdateListeners.add(onUpdateWaiting);
    if (swUpdateReady) onUpdateWaiting();
  }

  if (!swGuardInstalled) {
    swGuardInstalled = true;
    const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);

    const handleControllerChange = () => {
      if (!hadControllerAtBoot || reloadedForSwUpdate) return;
      reloadedForSwUpdate = true;
      // On cold app launch, reload immediately so stale cached UI/CSS is replaced before editing;
      // otherwise notify listeners so mid-session edits are never wiped unexpectedly.
      if (typeof performance !== 'undefined' && performance.now() < 10_000) {
        window.location.reload();
      } else {
        notifySwUpdateReady();
      }
    };

    const checkSwUpdate = (force = false) => {
      const now = Date.now();
      if (!force && now - lastSwCheckMs < 60_000) return;
      lastSwCheckMs = now;
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!reg) return;
          if (reg.waiting) notifySwUpdateReady();
          void reg.update().catch(() => {});
        })
        .catch(() => {
          // ignore
        });
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (!reg) return;
        if (reg.waiting) notifySwUpdateReady();
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              notifySwUpdateReady();
            }
          });
        });
        checkSwUpdate(true);
      })
      .catch(() => {
        // ignore
      });

    window.addEventListener('focus', () => checkSwUpdate(false));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkSwUpdate(false);
    });
  }

  return () => {
    if (onUpdateWaiting) swUpdateListeners.delete(onUpdateWaiting);
  };
}

export function useAppUpdater() {
  const isDesktop = typeof window !== 'undefined' && Boolean(window.corpsDesktop?.isDesktop);
  const buildVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

  const [desktopInfo, setDesktopInfo] = useState<DesktopAppInfo | null>(null);
  const [repoSlug, setRepoSlugState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(REPO_STORAGE_KEY);
      if (saved) return saved;
    } catch {
      // ignore storage errors
    }
    const envRepo = (import.meta.env.VITE_GITHUB_REPO as string | undefined) || '';
    return sanitizeRepoSlug(envRepo);
  });
  const [githubToken, setGithubTokenState] = useState<string>(() => {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [status, setStatus] = useState<UpdateCheckResult | null>(null);
  const [feedback, setFeedback] = useState<string>('');
  const [swUpdateWaiting, setSwUpdateWaiting] = useState(swUpdateReady);

  useEffect(() => {
    if (isDesktop && window.corpsDesktop) {
      window.corpsDesktop
        .getInfo()
        .then((info) => {
          setDesktopInfo(info);
          if (info.defaultRepo && !repoSlug) {
            setRepoSlugState(info.defaultRepo);
          }
        })
        .catch(() => {
          // ignore
        });
    }
  }, [isDesktop, repoSlug]);

  // Listen for waiting PWA Service Worker updates on web / installed PWA and check on focus/launch
  useEffect(() => {
    if (isDesktop) return;
    return installPwaAutoUpdate(() => setSwUpdateWaiting(true));
  }, [isDesktop]);

  const setRepoConfig = useCallback(
    async (rawRepo: string, rawToken?: string) => {
      const clean = sanitizeRepoSlug(rawRepo);
      setRepoSlugState(clean);
      try {
        if (clean) localStorage.setItem(REPO_STORAGE_KEY, clean);
        else localStorage.removeItem(REPO_STORAGE_KEY);
      } catch {
        // ignore
      }
      let nextToken = githubToken;
      if (rawToken !== undefined) {
        nextToken = rawToken.trim();
        setGithubTokenState(nextToken);
        try {
          if (nextToken) localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
          else localStorage.removeItem(TOKEN_STORAGE_KEY);
        } catch {
          // ignore
        }
      }
      if (isDesktop && window.corpsDesktop) {
        await window.corpsDesktop.saveRepoConfig(clean, rawToken !== undefined ? nextToken : undefined);
      }
      return { repoSlug: clean, githubToken: nextToken };
    },
    [githubToken, isDesktop]
  );

  const currentVersion = desktopInfo?.effectiveVersion || buildVersion;

  const checkForUpdates = useCallback(
    async (overrideRepo?: string, overrideToken?: string): Promise<UpdateCheckResult> => {
      setChecking(true);
      setFeedback('');
      const targetRepo = overrideRepo !== undefined ? sanitizeRepoSlug(overrideRepo) : repoSlug;
      const targetToken = overrideToken !== undefined ? overrideToken.trim() : githubToken;

      try {
        // Path 1: Native PC Desktop App (Electron IPC — uses git directly on clones, or GitHub Releases API)
        if (isDesktop && window.corpsDesktop) {
          const res = await window.corpsDesktop.checkForUpdates(
            targetRepo || undefined,
            targetToken || undefined
          );
          setStatus(res);
          if (res.repoSlug && res.repoSlug !== repoSlug) {
            setRepoSlugState(res.repoSlug);
          }
          if (!res.ok) {
            setFeedback(res.error || 'Could not check GitHub for updates.');
          } else if (res.hasUpdate) {
            const sizeNote = res.assetSizeKb ? ` (${res.assetSizeKb} KB)` : '';
            setFeedback(`Update available: ${res.latestVersion}${sizeNote}`);
          } else {
            setFeedback(res.releaseNotes || `Up to date (${res.currentVersion}).`);
          }
          return res;
        }

        // Path 2: Browser / Installed PC PWA
        let swHasNew = swUpdateWaiting;
        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          try {
            const reg = await navigator.serviceWorker.getRegistration();
            if (reg) {
              await reg.update();
              if (reg.waiting || reg.installing) {
                swHasNew = true;
                setSwUpdateWaiting(true);
              }
            }
          } catch {
            // ignore SW update check errors in dev/iframe
          }
        }

        if (targetRepo) {
          const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
          if (targetToken) headers.Authorization = `Bearer ${targetToken}`;

          try {
            const resp = await fetch(`https://api.github.com/repos/${targetRepo}/releases/latest`, {
              headers,
            });
            if (resp.ok) {
              const rel = (await resp.json()) as {
                tag_name?: string;
                name?: string;
                body?: string;
                html_url?: string;
              };
              const latestVer = normalizeVer(rel.tag_name || rel.name || buildVersion);
              const hasNewer = swHasNew || compareSemver(latestVer, buildVersion) > 0;
              const result: UpdateCheckResult = {
                ok: true,
                mode: 'pwa',
                hasUpdate: hasNewer,
                currentVersion: buildVersion,
                latestVersion: latestVer,
                repoSlug: targetRepo,
                releaseNotes: (rel.body || '').slice(0, 400),
                releaseUrl: rel.html_url || `https://github.com/${targetRepo}/releases/latest`,
              };
              setStatus(result);
              setFeedback(
                hasNewer
                  ? `Update ready: GitHub v${latestVer} (installed v${buildVersion}). Click Update Now to refresh.`
                  : `Up to date with GitHub v${latestVer}.`
              );
              return result;
            }

            // Fallback when repo exists but has no published Releases yet: check default branch commit
            const repoResp = await fetch(`https://api.github.com/repos/${targetRepo}`, { headers });
            if (repoResp.ok) {
              const repoData = (await repoResp.json()) as { default_branch?: string };
              const branch = repoData.default_branch || 'main';
              const commitResp = await fetch(
                `https://api.github.com/repos/${targetRepo}/commits/${encodeURIComponent(branch)}`,
                { headers }
              );
              const commitData = commitResp.ok
                ? ((await commitResp.json()) as { sha?: string; commit?: { message?: string } })
                : null;
              const sha = (commitData?.sha || '').slice(0, 7);
              const result: UpdateCheckResult = {
                ok: true,
                mode: 'github-commit',
                hasUpdate: swHasNew,
                currentVersion: buildVersion,
                latestVersion: sha ? `${branch}@${sha}` : buildVersion,
                repoSlug: targetRepo,
                releaseNotes: commitData?.commit?.message?.split('\n')[0] || 'Connected to GitHub repo.',
                releaseUrl: `https://github.com/${targetRepo}`,
              };
              setStatus(result);
              setFeedback(
                swHasNew
                  ? `New app update ready (${branch}@${sha}) — click Update Now.`
                  : `Connected to ${targetRepo} (${branch}@${sha || 'latest'}). No releases published yet.`
              );
              return result;
            }

            if (repoResp.status === 404) {
              const errRes: UpdateCheckResult = {
                ok: false,
                mode: 'error',
                hasUpdate: swHasNew,
                currentVersion: buildVersion,
                latestVersion: buildVersion,
                repoSlug: targetRepo,
                error: `Repo "${targetRepo}" returned HTTP 404. Check spelling or add a read-only GitHub token in Repo settings if the repo is private.`,
              };
              setStatus(errRes);
              setFeedback(errRes.error || 'GitHub API HTTP 404.');
              return errRes;
            }
          } catch {
            // fall through to SW-only status
          }
        }

        const pwaResult: UpdateCheckResult = {
          ok: true,
          mode: 'pwa',
          hasUpdate: swHasNew,
          currentVersion: buildVersion,
          latestVersion: swHasNew ? 'New version ready' : buildVersion,
          repoSlug: targetRepo,
          releaseNotes: swHasNew
            ? 'A refreshed version of the app is ready to load.'
            : 'Checked app cache — no pending update found.',
        };
        setStatus(pwaResult);
        setFeedback(
          swHasNew
            ? 'New app update is ready — click Update Now to reload.'
            : targetRepo
              ? `Checked ${targetRepo} & app cache (v${buildVersion}).`
              : `App cache checked (v${buildVersion}). Set a GitHub repo (owner/repo) to track releases.`
        );
        return pwaResult;
      } finally {
        setChecking(false);
      }
    },
    [buildVersion, githubToken, isDesktop, repoSlug, swUpdateWaiting]
  );

  const applyUpdate = useCallback(
    async (overrideRepo?: string, overrideToken?: string): Promise<ApplyUpdateResult> => {
      setUpdating(true);
      setFeedback('Updating app...');
      const targetRepo = overrideRepo !== undefined ? sanitizeRepoSlug(overrideRepo) : repoSlug;
      const targetToken = overrideToken !== undefined ? overrideToken.trim() : githubToken;

      try {
        // Path 1: Native PC Desktop App (git pull + build OR hot-swap lightweight web bundle)
        if (isDesktop && window.corpsDesktop) {
          const res = await window.corpsDesktop.applyUpdate(
            targetRepo || undefined,
            targetToken || undefined
          );
          if (res.ok) {
            setFeedback(res.message || 'Updated successfully!');
          } else {
            setFeedback(res.error || 'Update failed.');
          }
          return res;
        }

        // Path 2: Browser / Installed PC PWA — activate waiting worker, flush stale caches, hard reload
        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          try {
            const reg = await navigator.serviceWorker.getRegistration();
            if (reg) {
              await reg.update();
              if (reg.waiting) {
                reg.waiting.postMessage({ type: 'SKIP_WAITING' });
              }
            }
          } catch {
            // ignore
          }
        }

        if (typeof caches !== 'undefined') {
          try {
            const names = await caches.keys();
            await Promise.all(names.map((n) => caches.delete(n)));
          } catch {
            // ignore
          }
        }

        setFeedback('Caches refreshed — reloading latest version...');
        window.location.reload();
        return { ok: true, applied: true, reloaded: true, message: 'Reloading latest version...' };
      } finally {
        setUpdating(false);
      }
    },
    [githubToken, isDesktop, repoSlug]
  );

  return {
    isDesktop,
    desktopInfo,
    currentVersion,
    repoSlug,
    githubToken,
    setRepoConfig,
    checking,
    updating,
    status,
    feedback,
    swUpdateWaiting,
    checkForUpdates,
    applyUpdate,
  };
}
