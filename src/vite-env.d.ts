/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

export interface DesktopAppInfo {
  isDesktop: boolean;
  platform: string;
  appVersion: string;
  effectiveVersion: string;
  bundleUpdatedAt: string | null;
  isGitClone: boolean;
  defaultRepo: string;
  hasToken?: boolean;
}

export interface UpdateCheckResult {
  ok: boolean;
  mode: 'git' | 'release-bundle' | 'release-installer' | 'github-commit' | 'pwa' | 'unconfigured' | 'error';
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  repoSlug: string;
  releaseNotes?: string;
  releaseUrl?: string;
  assetUrl?: string;
  assetSizeKb?: number;
  error?: string;
}

export interface ApplyUpdateResult {
  ok: boolean;
  applied: boolean;
  reloaded?: boolean;
  openedBrowser?: boolean;
  version?: string;
  message?: string;
  error?: string;
}

export interface CorpsDesktopBridge {
  isDesktop: boolean;
  platform: string;
  getInfo: () => Promise<DesktopAppInfo>;
  checkForUpdates: (repoSlug?: string, githubToken?: string) => Promise<UpdateCheckResult>;
  applyUpdate: (repoSlug?: string, githubToken?: string) => Promise<ApplyUpdateResult>;
  saveRepoConfig: (repoSlug: string, githubToken?: string) => Promise<{ ok: boolean; repoSlug: string; hasToken?: boolean }>;
  openExternal: (url: string) => Promise<boolean>;
  focusWindow: () => Promise<boolean>;
}

interface ImportMetaEnv {
  readonly VITE_AUTH_RELAY_URL?: string;
  readonly VITE_GITHUB_REPO?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare global {
  const __APP_VERSION__: string;
  interface Window {
    corpsDesktop?: CorpsDesktopBridge;
    electronAPI?: CorpsDesktopBridge;
  }
}
