import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Dumbbell, KeyRound, Plus, Users } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthOnboardingScreenProps {
  isSignedIn: boolean;
  userName: string;
  initialInviteCode?: string;
  authLoading: boolean;
  actionLoading: boolean;
  errorMessage: string | null;
  onGoogleSignIn: () => void;
  onEnterDemoMode: () => void;
  onCreateSquad: (squadName: string) => void;
  onJoinSquad: (code: string) => void;
  onSignOut: () => void;
}

export const AuthOnboardingScreen: React.FC<AuthOnboardingScreenProps> = ({
  isSignedIn,
  userName,
  initialInviteCode = '',
  authLoading,
  actionLoading,
  errorMessage,
  onGoogleSignIn,
  onEnterDemoMode,
  onCreateSquad,
  onJoinSquad,
  onSignOut,
}) => {
  const [mode, setMode] = useState<'create' | 'join'>(initialInviteCode ? 'join' : 'create');
  const [squadName, setSquadName] = useState('');
  const [inviteCode, setInviteCode] = useState(initialInviteCode);
  const [copiedHost, setCopiedHost] = useState(false);

  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const showCopyableHostname =
    Boolean(errorMessage && currentHostname) &&
    errorMessage!.includes('auth/unauthorized-domain');

  const handleCopyHostname = async () => {
    if (!currentHostname) return;
    try {
      await navigator.clipboard?.writeText(currentHostname);
      setCopiedHost(true);
      window.setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      // Fallback: hostname text remains select-all in the banner
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!squadName.trim()) return;
    onCreateSquad(squadName.trim());
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inviteCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length !== 6) return;
    onJoinSquad(cleaned);
  };

  return (
    <div className="min-h-dvh bg-[#0D100F] text-white flex flex-col justify-between px-4 py-8 pt-safe pb-safe">
      <div className="mx-auto w-full max-w-5xl flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00E676]">
            <Dumbbell className="h-4.5 w-4.5 text-[#0D100F]" aria-hidden="true" />
          </div>
          <span className="text-lg font-extrabold tracking-tight text-white">LOCKIN</span>
        </div>
        <PWAInstallButton variant="compact" />
      </div>

      <main className="mx-auto my-auto w-full max-w-md py-8">
        {!isSignedIn ? (
          <div className="rounded-3xl border border-[#29312C] bg-[#151917] p-6 sm:p-8 shadow-2xl">
            <h1 className="text-4xl font-bold tracking-[-0.06em] text-white [text-wrap:balance]">
              Train together.
            </h1>
            <p className="mt-3 text-sm text-[#8E8E93] leading-relaxed">
              Plan your workouts, track your progress and stay connected with your gym squad.
            </p>

            <ul className="mt-6 space-y-2.5 text-xs font-medium text-[#D1D1D6]">
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-[#00E676]" aria-hidden="true" />
                <span>Share a weekly plan with up to 4 members</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-[#00E676]" aria-hidden="true" />
                <span>Agree on workout times together</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-[#00E676]" aria-hidden="true" />
                <span>Track muscle groups and export calendar sessions</span>
              </li>
            </ul>

            {errorMessage && (
              <div
                role="alert"
                data-testid="auth-error-banner"
                className="mt-5 rounded-xl border border-[#FF3B30]/50 bg-[#FF3B30]/12 px-3.5 py-2.5 text-xs font-medium text-[#FF6961] select-text space-y-2"
              >
                <p className="break-words">{errorMessage}</p>
                {showCopyableHostname && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#FF3B30]/35 bg-[#0B0B0E]/70 px-2.5 py-1.5">
                    <code
                      data-testid="auth-unauthorized-hostname"
                      className="select-all font-mono text-[11px] font-semibold text-white break-all"
                    >
                      {currentHostname}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyHostname()}
                      data-testid="auth-copy-hostname-btn"
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#FF3B30]/40 bg-[#FF3B30]/20 px-2 py-1 text-[11px] font-bold text-white hover:bg-[#FF3B30]/30 transition-colors"
                    >
                      {copiedHost ? (
                        <>
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="mt-7 space-y-3">
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={authLoading}
                className="flex w-full min-h-[48px] items-center justify-center gap-2.5 rounded-2xl bg-white px-4 py-3 text-sm font-bold text-[#0B0B0E] hover:bg-[#F2F2F7] disabled:opacity-60 transition-all active:scale-[0.98]"
              >
                <span>{authLoading ? 'Connecting...' : 'Continue with Google'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onEnterDemoMode}
                className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#242430] bg-[#1C1C24] px-4 py-3 text-sm font-semibold text-white hover:border-[#383848] transition-colors"
              >
                <span>Explore demo</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-[#29312C] bg-[#151917] p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#00E676]">Signed in as {userName}</p>
              <button
                type="button"
                onClick={onSignOut}
                className="text-xs font-semibold text-[#8E8E93] hover:text-white"
              >
                Sign out
              </button>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white">
              Pair with your gym partner
            </h1>
            <p className="mt-1.5 text-xs text-[#8E8E93]">
              Create a new squad for a 6-character invite code, or enter your partner&apos;s code.
            </p>

            {/* Segmented Mode Toggle */}
            <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-[#0B0B0E] p-1 border border-[#1E1E26]">
              <button
                type="button"
                onClick={() => setMode('create')}
                className={`min-h-[44px] rounded-lg text-xs font-bold transition-colors ${
                  mode === 'create'
                    ? 'bg-[#1C1C24] text-white'
                    : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                Create Squad
              </button>
              <button
                type="button"
                onClick={() => setMode('join')}
                className={`min-h-[44px] rounded-lg text-xs font-bold transition-colors ${
                  mode === 'join'
                    ? 'bg-[#1C1C24] text-white'
                    : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                Join Squad
              </button>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-[#FF3B30]/50 bg-[#FF3B30]/12 px-3.5 py-2.5 text-xs font-medium text-[#FF6961]"
              >
                {errorMessage}
              </div>
            )}

            {mode === 'create' ? (
              <form onSubmit={handleCreateSubmit} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="squad-name-input" className="block text-xs font-semibold text-[#8E8E93]">
                    Squad Name
                  </label>
                  <input
                    id="squad-name-input"
                    type="text"
                    required
                    maxLength={50}
                    value={squadName}
                    onChange={(e) => setSquadName(e.target.value)}
                    placeholder="e.g. Iron Duo"
                    className="mt-2 h-[48px] w-full rounded-xl border border-[#252530] bg-[#0B0B0E] px-4 text-sm font-medium text-white placeholder-[#8E8E93] focus:border-[#00E676] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={actionLoading || !squadName.trim()}
                  className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#00E676] px-4 text-sm font-bold text-[#0B0B0E] hover:brightness-105 disabled:opacity-45 transition-all"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{actionLoading ? 'Creating Squad...' : 'Create Squad & Generate Code'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleJoinSubmit} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="invite-code-input" className="block text-xs font-semibold text-[#8E8E93]">
                    6-Character Invite Code
                  </label>
                  <div className="relative mt-2">
                    <KeyRound
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8E93]"
                      aria-hidden="true"
                    />
                    <input
                      id="invite-code-input"
                      type="text"
                      required
                      maxLength={6}
                      value={inviteCode}
                      onChange={(e) =>
                        setInviteCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                      }
                      placeholder="LCK742"
                      className="h-[48px] w-full rounded-xl border border-[#252530] bg-[#0B0B0E] pl-10 pr-4 font-mono text-base font-bold tracking-[0.2em] text-white placeholder-[#8E8E93] focus:border-[#0A84FF] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={actionLoading || inviteCode.trim().length !== 6}
                  className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#0A84FF] px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-45 transition-all"
                >
                  <Users className="h-4 w-4" aria-hidden="true" />
                  <span>{actionLoading ? 'Joining Squad...' : 'Join Partner Squad'}</span>
                </button>
              </form>
            )}
          </div>
        )}
      </main>

      <footer className="mx-auto w-full max-w-5xl text-center text-xs text-[#8E8E93]">
        LOCKIN · Partner Strength &amp; Schedule Sync
      </footer>
    </div>
  );
};
