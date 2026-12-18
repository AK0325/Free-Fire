import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, LogIn, ShieldCheck, X } from 'lucide-react';
import { motion } from 'motion/react';
import { type User } from 'firebase/auth';

interface OrganizerLoginModalProps {
  user: User | null;
  isAdmin: boolean;
  authBusy: boolean;
  onClose: () => void;
  onCredentialLogin: (
    organizerId: string,
    password: string
  ) => Promise<'signed_in' | 'verified_needs_google' | 'invalid'>;
  onSignInOrganizer: () => Promise<void>;
  onSwitchAccount: () => Promise<void>;
  onOpenConsole: () => void;
}

export function OrganizerLoginModal({
  user,
  isAdmin,
  authBusy,
  onClose,
  onCredentialLogin,
  onSignInOrganizer,
  onSwitchAccount,
  onOpenConsole,
}: OrganizerLoginModalProps) {
  const [organizerId, setOrganizerId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [credVerified, setCredVerified] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmitCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!organizerId.trim() || !password) {
      setErrorMsg('Enter both Organizer ID and Password.');
      return;
    }

    setVerifying(true);
    try {
      const outcome = await onCredentialLogin(organizerId, password);
      if (outcome === 'invalid') {
        setErrorMsg('Invalid Organizer ID or Password. Please check and try again.');
        return;
      }
      if (outcome === 'verified_needs_google') {
        setCredVerified(true);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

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
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md bg-[#111215] border border-[#262932] shadow-2xl rounded-md p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#F5B800] mb-1">
              Inferno Arena · Admin Portal
            </p>
            <h2
              id="organizer-login-title"
              className="font-display text-3xl font-bold uppercase text-white leading-tight"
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

        {/* Already authenticated with Organizer access */}
        {user && isAdmin ? (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2.5 text-xs font-semibold text-emerald-400">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Authenticated as Organizer ({user.email})</span>
            </div>
            <button
              type="button"
              onClick={onOpenConsole}
              className="clip-angled-sm w-full py-2.5 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors"
            >
              Open Organizer Console
            </button>
          </div>
        ) : credVerified ? (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2.5 text-xs font-semibold text-emerald-400">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Organizer ID & Password verified!</span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Complete database authorization with your Admin Google account below (or enable
              Email/Password for <span className="font-mono text-zinc-200">admin0018@infernoarena.app</span>{' '}
              in Firebase Console for 1-step ID/Password login on any device).
            </p>
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void (user ? onSwitchAccount() : onSignInOrganizer())}
              className="clip-angled-sm w-full inline-flex items-center justify-center gap-2 py-2.5 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              {authBusy
                ? 'Connecting...'
                : user
                  ? 'Switch to Admin Google Account'
                  : 'Complete Sign-In with Admin Google'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitCredentials} className="space-y-4">
            <p className="text-xs text-zinc-400 leading-relaxed">
              Enter your Organizer ID and Password to manage tournaments, verify UPI screenshots &
              UTRs, and publish custom Room IDs.
            </p>

            {errorMsg && (
              <div className="px-3.5 py-2.5 rounded-lg bg-rose-500/10 border border-rose-500/35 text-xs text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Organizer ID
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={organizerId}
                    onChange={(e) => setOrganizerId(e.target.value)}
                    placeholder="Enter Organizer ID"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-[#E11D1D] focus:outline-none font-mono text-sm text-white placeholder:text-zinc-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter Organizer Password"
                    className="w-full pl-9 pr-10 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-[#E11D1D] focus:outline-none font-mono text-sm text-white placeholder:text-zinc-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={verifying || authBusy}
              className="clip-angled-sm w-full inline-flex items-center justify-center gap-2 py-2.5 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              {verifying ? 'Verifying Credentials...' : 'Sign In as Organizer'}
            </button>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}
