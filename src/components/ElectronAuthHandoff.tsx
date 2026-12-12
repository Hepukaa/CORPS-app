import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Cloud,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  Monitor,
  X,
} from 'lucide-react';
import {
  User,
  encodeDesktopLoginToken,
  openAuthRelayInBrowser,
  signInWithDesktopToken,
  signInWithGooglePopupRaw,
} from '../lib/firebase';

interface ElectronAuthHandoffProps {
  sessionId: string;
  electronPort: number;
  mode?: 'page' | 'modal';
  onClose?: () => void;
}

export const ElectronAuthHandoff: React.FC<ElectronAuthHandoffProps> = ({
  sessionId,
  electronPort,
  mode = 'page',
  onClose,
}) => {
  const [busy, setBusy] = useState(false);
  const [portInput, setPortInput] = useState<string>(String(electronPort || 41735));
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [handoffState, setHandoffState] = useState<'idle' | 'sent' | 'fallback'>('idle');
  const [desktopToken, setDesktopToken] = useState<string | null>(null);
  const [callbackUrl, setCallbackUrl] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const redirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const resolvePort = (): number => {
    const parsed = Number.parseInt(portInput.trim(), 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 65535) return parsed;
    return 41735;
  };

  const handleCopyToken = async () => {
    if (!desktopToken) return;
    if (redirectTimerRef.current !== null) {
      window.clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
    try {
      await navigator.clipboard.writeText(desktopToken);
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 2500);
    } catch {
      setErrorMsg('Could not access clipboard automatically — select and copy the token manually.');
    }
  };

  const handleBrowserSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    setCopiedToken(false);
    if (redirectTimerRef.current !== null) {
      window.clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }

    try {
      const { user, idToken, accessToken } = await signInWithGooglePopupRaw();
      if (!idToken && !accessToken) {
        throw new Error('Google sign-in succeeded, but no credential token was returned.');
      }

      const encoded = encodeDesktopLoginToken({ idToken, accessToken });
      setDesktopToken(encoded);
      setSignedInEmail(user?.email || 'your Google account');

      const port = resolvePort();
      const targetOrigin = `http://localhost:${port}`;
      const sid = sessionId || 'manual';

      const cbParams = new URLSearchParams({ sessionId: sid });
      if (idToken) cbParams.set('idToken', idToken);
      if (accessToken) cbParams.set('accessToken', accessToken);
      const nextCallbackUrl = `${targetOrigin}/__electron-auth-callback?${cbParams.toString()}`;
      setCallbackUrl(nextCallbackUrl);

      let posted = false;
      let explicitServerError: string | null = null;

      try {
        const resp = await fetch(`${targetOrigin}/__electron-auth`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: sid,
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
        // Blocked by browser CORS / mixed-content / PNA or firewall
      }

      if (explicitServerError) {
        setHandoffState('fallback');
        throw new Error(explicitServerError);
      }

      if (posted) {
        setHandoffState('sent');
        return;
      }

      // Fetch to localhost was blocked (CORS/PNA/mixed-content): expose fallback redirect + Copy Token
      setHandoffState('fallback');
      if (mode === 'page') {
        redirectTimerRef.current = window.setTimeout(() => {
          window.location.assign(nextCallbackUrl);
        }, 1200);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  };

  const card = (
    <div className="w-full max-w-md border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-xl">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-widest text-[var(--accent)] font-semibold flex items-center gap-1.5">
            <Monitor className="w-3.5 h-3.5" />
            <span>BTRC Field Suite · Desktop Auth</span>
          </div>
          <h1 className="text-xl font-bold text-[var(--ink-main)] mt-1">
            Connect Desktop App
          </h1>
        </div>
        {mode === 'modal' && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Connect Desktop modal"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {handoffState === 'sent' && signedInEmail ? (
        <div className="mt-4 space-y-3">
          <div className="border border-[var(--ok)] bg-[var(--bg-canvas)] p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--ok)]">
              <Check className="w-4 h-4 shrink-0" />
              <span>Signed in as {signedInEmail}</span>
            </div>
            <p className="text-xs text-[var(--ink-main)] leading-relaxed">
              Signed in! You can close this tab and return to 3G3 &amp; CORPS Workbench.
            </p>
          </div>
          {desktopToken && (
            <button
              type="button"
              onClick={() => void handleCopyToken()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
            >
              {copiedToken ? <Check className="w-3.5 h-3.5 text-[var(--ok)]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedToken ? 'Desktop Login Token Copied!' : 'Copy Desktop Login Token (Backup)'}</span>
            </button>
          )}
        </div>
      ) : handoffState === 'fallback' && desktopToken ? (
        <div className="mt-4 space-y-3">
          <div className="border border-[var(--accent)] bg-[var(--bg-canvas)] p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-main)]">
              <Check className="w-4 h-4 text-[var(--ok)] shrink-0" />
              <span>Google Sign-In succeeded ({signedInEmail})</span>
            </div>
            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
              {mode === 'page'
                ? 'Your browser blocked direct localhost transfer. Redirecting to the desktop app now — or copy the login token below and paste it into the desktop app.'
                : 'Your browser blocked direct transfer to localhost. Open the local handoff link below, or copy the Desktop Login Token and paste it into the desktop app.'}
            </p>
          </div>

          {callbackUrl && (
            <a
              href={callbackUrl}
              target={mode === 'modal' ? '_blank' : undefined}
              rel={mode === 'modal' ? 'noopener noreferrer' : undefined}
              onClick={() => {
                if (redirectTimerRef.current !== null) {
                  window.clearTimeout(redirectTimerRef.current);
                  redirectTimerRef.current = null;
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Complete Sign-In on Desktop App (localhost:{resolvePort()})</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => void handleCopyToken()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
          >
            {copiedToken ? <Check className="w-3.5 h-3.5 text-[var(--ok)]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedToken ? 'Copied! Paste into Desktop App' : 'Copy Desktop Login Token'}</span>
          </button>

          <textarea
            readOnly
            value={desktopToken}
            onFocus={(e) => e.currentTarget.select()}
            rows={2}
            aria-label="Desktop Login Token"
            className="w-full font-mono-num text-[10px] p-2 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] break-all"
          />
        </div>
      ) : (
        <>
          <p className="mt-3 text-xs text-[var(--ink-muted)] leading-relaxed">
            Sign in with Google here in your browser to securely connect your local PC Desktop App
            to your cloud characters, builds, and campaign shares.
          </p>

          {mode === 'modal' && (
            <div className="mt-3 flex items-center justify-between gap-2 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2.5 py-1.5">
              <label htmlFor="desktop-port-input" className="text-[11px] text-[var(--ink-muted)]">
                Desktop App Port (default 41735)
              </label>
              <input
                id="desktop-port-input"
                type="text"
                inputMode="numeric"
                value={portInput}
                onChange={(e) => setPortInput(e.target.value.replace(/[^\d]/g, '').slice(0, 5))}
                className="w-20 px-2 py-0.5 text-xs font-mono-num text-right border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
              />
            </div>
          )}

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
            <span>
              {busy ? 'Waiting for Google Sign-In...' : 'Sign in with Google for Desktop App'}
            </span>
          </button>
        </>
      )}
    </div>
  );

  if (mode === 'modal') {
    return (
      <div
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Connect Desktop App"
      >
        {card}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-main)] flex items-center justify-center p-4">
      {card}
    </div>
  );
};

interface ElectronAuthWaitModalProps {
  authUrl: string;
  onCancel: () => void;
  onSignedIn: (user: User | null) => void;
}

export const ElectronAuthWaitModal: React.FC<ElectronAuthWaitModalProps> = ({
  authUrl,
  onCancel,
  onSignedIn,
}) => {
  const [pastedToken, setPastedToken] = useState('');
  const [applying, setApplying] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleOpenAgain = async () => {
    setReopening(true);
    setErrorMsg(null);
    try {
      await openAuthRelayInBrowser(authUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not open your web browser.');
    } finally {
      setReopening(false);
    }
  };

  const handleApplyToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplying(true);
    setErrorMsg(null);
    try {
      const user = await signInWithDesktopToken(pastedToken);
      onSignedIn(user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not apply Desktop Login Token.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Waiting for Browser Sign-In"
    >
      <div className="w-full max-w-md border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Loader2 className="w-4 h-4 text-[var(--accent)] animate-spin shrink-0" />
            <h2 className="text-base font-bold text-[var(--ink-main)]">
              Waiting for Browser Sign-In…
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel sign-in"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
          Complete Google Sign-In in your browser tab. If the page opens without the prompt, click{' '}
          <strong className="text-[var(--ink-main)]">Connect Desktop</strong> in the top bar of the
          web app.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={reopening}
            onClick={() => void handleOpenAgain()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{reopening ? 'Opening…' : 'Open Browser Again'}</span>
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-2 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
          >
            Cancel
          </button>
        </div>

        <form
          onSubmit={(e) => void handleApplyToken(e)}
          className="pt-3 border-t border-[var(--border-line)] space-y-2"
        >
          <label
            htmlFor="desktop-token-paste"
            className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-main)]"
          >
            <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Paste Desktop Login Token (offline/firewall backup)</span>
          </label>
          <div className="flex items-stretch gap-1.5">
            <input
              id="desktop-token-paste"
              type="text"
              value={pastedToken}
              onChange={(e) => setPastedToken(e.target.value)}
              placeholder="Paste token copied from browser…"
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
            />
            <button
              type="submit"
              disabled={applying || !pastedToken.trim()}
              className="px-3 py-1.5 text-xs font-semibold bg-[var(--border-strong)] text-[var(--bg-canvas)] hover:opacity-90 cursor-pointer disabled:opacity-40"
            >
              {applying ? 'Applying…' : 'Apply'}
            </button>
          </div>
          {errorMsg && (
            <div className="border border-[var(--danger)] bg-[var(--bg-canvas)] p-2 flex items-start gap-1.5 text-[11px] text-[var(--danger)]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
