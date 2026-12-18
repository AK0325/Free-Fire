import { LogIn, ShieldCheck, X } from 'lucide-react';
import { motion } from 'motion/react';
import { type User } from 'firebase/auth';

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
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="organizer-login-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 28 }}
        className="w-full max-w-md bg-[#121418] border border-orange-500/25 shadow-[0_24px_80px_rgba(0,0,0,0.75)] rounded-xl p-6 space-y-5"
      >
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
        <div className="rounded-lg bg-[#0D0F13] border border-[#242832] p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500">Auth Method</span>
            <span className="font-medium text-zinc-200">Verified Google Sign-In</span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1D2029]">
            <span className="text-zinc-500">Access Level</span>
            <span className="font-medium text-orange-400">Authorized Organizers Only</span>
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
            className="btn-inferno w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-sm font-semibold text-white transition-all disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            {authBusy ? 'Signing In...' : 'Sign In with Google as Organizer'}
          </button>
        )}
      </motion.div>
    </motion.div>
  );
}
