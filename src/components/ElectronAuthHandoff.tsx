import React, { useState } from 'react';
import { Check, Cloud, AlertCircle } from 'lucide-react';
import { signInWithGooglePopupRaw } from '../lib/firebase';

interface ElectronAuthHandoffProps {
  sessionId: string;
  electronPort: number | null;
}

export const ElectronAuthHandoff: React.FC<ElectronAuthHandoffProps> = ({
  sessionId,
  electronPort,
}) => {
  const [busy, setBusy] = useState(false);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleBrowserSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const { user, idToken, accessToken } = await signInWithGooglePopupRaw();
      if (!idToken && !accessToken) {
        throw new Error('Google sign-in succeeded, but no credential token was returned.');
      }

      const targetOrigin = electronPort
        ? `http://localhost:${electronPort}`
        : window.location.origin;

      let posted = false;
      let explicitServerError: string | null = null;

      try {
        const resp = await fetch(`${targetOrigin}/__electron-auth`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId,
            idToken: idToken ?? null,
            accessToken: accessToken ?? null,
          }),
        });
        if (resp.ok) {
          posted = true;
        } else if (resp.status >= 400 && resp.status < 500) {
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          explicitServerError = data.error || `Desktop handoff failed (HTTP ${resp.status}).`;
        }
      } catch {
        // Blocked by browser CORS / mixed-content / Private Network Access:
        // fall through to top-level GET callback redirect below.
      }

      if (explicitServerError) {
        throw new Error(explicitServerError);
      }

      if (!posted) {
        const cbParams = new URLSearchParams({ sessionId });
        if (idToken) cbParams.set('idToken', idToken);
        if (accessToken) cbParams.set('accessToken', accessToken);
        window.location.assign(`${targetOrigin}/__electron-auth-callback?${cbParams.toString()}`);
        return;
      }

      setSignedInEmail(user?.email || 'your Google account');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-main)] flex items-center justify-center p-4">
      <div className="w-full max-w-md border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
        <div className="text-[11px] font-mono-num uppercase tracking-widest text-[var(--accent)] font-semibold">
          BTRC Field Suite · Desktop Auth
        </div>
        <h1 className="text-xl font-bold text-[var(--ink-main)] mt-1">
          3G3 &amp; CORPS Workbench
        </h1>

        {signedInEmail ? (
          <div className="mt-4 border border-[var(--ok)] bg-[var(--bg-canvas)] p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--ok)]">
              <Check className="w-4 h-4 shrink-0" />
              <span>Signed in as {signedInEmail}</span>
            </div>
            <p className="text-xs text-[var(--ink-main)] leading-relaxed">
              Signed in! You can close this tab and return to 3G3 &amp; CORPS Workbench.
            </p>
          </div>
        ) : (
          <>
            <p className="mt-3 text-xs text-[var(--ink-muted)] leading-relaxed">
              Click the button below to sign in with Google in your regular browser and securely
              connect your Desktop App to your saved cloud characters and builds.
            </p>

            {errorMsg && (
              <div className="mt-3 border border-[var(--danger)] bg-[var(--bg-canvas)] p-2.5 flex items-start gap-2 text-xs text-[var(--danger)]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleBrowserSignIn()}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              <Cloud className="w-4 h-4" />
              <span>{busy ? 'Waiting for Google Sign-In...' : 'Sign in with Google for Desktop App'}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
