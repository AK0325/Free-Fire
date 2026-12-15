import { useState } from 'react';
import { Check, Copy, LogIn, ShieldCheck, X } from 'lucide-react';
import { type User } from 'firebase/auth';
import { BOOTSTRAP_ADMIN_EMAIL } from '../services/tournamentService';

interface OrganizerLoginModalProps {
  user: User | null;
  isAdmin: boolean;
  authBusy: boolean;
  onClose: () => void;
  onSignInOrganizer: () => Promise<void>;
  onSwitchAccount: () => Promise<void>;
  onOpenConsole: () => void;
}

export function OrganizerLoginModal({
  user,
  isAdmin,
  authBusy,
  onClose,
  onSignInOrganizer,
  onSwitchAccount,
  onOpenConsole,
}: OrganizerLoginModalProps) {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(BOOTSTRAP_ADMIN_EMAIL).catch(() => {});
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="organizer-login-title"
    >
      <div className="w-full max-w-md bg-[#121418] border border-[#262A33] rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-orange-400 mb-1">Admin Portal Access</p>
            <h2
              id="organizer-login-title"
              className="font-display text-3xl font-bold text-white leading-tight"
            >
              Organizer Login
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close organizer login"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1D2028] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-zinc-400 leading-relaxed">
          Organizer access is secured through verified Google Sign-In (no shared passwords). Sign in
          with the authorized organizer Google account to create tournaments, verify UPI entries,
          generate brackets, and publish Room IDs.
        </p>

        {/* Authorized Organizer Account Info */}
        <div className="rounded-lg bg-[#0D0F13] border border-[#242832] p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500">Auth Method</span>
            <span className="font-medium text-zinc-200">Google Sign-In</span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1D2029]">
            <div className="min-w-0">
              <p className="text-zinc-500 mb-0.5">Authorized Organizer Email</p>
              <p className="font-mono text-zinc-100 truncate">{BOOTSTRAP_ADMIN_EMAIL}</p>
            </div>
            <button
              type="button"
              onClick={handleCopyEmail}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#1B1F28] hover:bg-[#252A36] text-zinc-200 transition-colors shrink-0"
            >
              {copiedEmail ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        {/* Dynamic Status & Action */}
        {user && isAdmin ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Signed in with Organizer privileges ({user.email})</span>
            </div>
            <button
              type="button"
              onClick={onOpenConsole}
              className="w-full py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white transition-colors"
            >
              Open Organizer Console
            </button>
          </div>
        ) : user && !isAdmin ? (
          <div className="space-y-3">
            <p className="text-xs text-amber-300 leading-relaxed">
              Currently signed in as <strong className="font-mono">{user.email}</strong>, which is a
              player account. Switch to the authorized organizer Google account to unlock the admin
              console.
            </p>
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSwitchAccount()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white transition-colors disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              {authBusy ? 'Switching Account...' : 'Switch to Organizer Google Account'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void onSignInOrganizer()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white transition-colors disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            {authBusy ? 'Signing In...' : 'Sign In with Google as Organizer'}
          </button>
        )}
      </div>
    </div>
  );
}
