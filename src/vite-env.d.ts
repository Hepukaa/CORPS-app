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
  checkForUpdates: (repoSlug?: string) => Promise<UpdateCheckResult>;
  applyUpdate: (repoSlug?: string) => Promise<ApplyUpdateResult>;
  saveRepoConfig: (repoSlug: string) => Promise<{ ok: boolean; repoSlug: string }>;
  openExternal: (url: string) => Promise<boolean>;
}

declare global {
  const __APP_VERSION__: string;
  interface Window {
    corpsDesktop?: CorpsDesktopBridge;
  }
}
