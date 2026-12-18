import { useState } from 'react';
import { Flame, LogOut, Menu, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { type User } from 'firebase/auth';

export type ActiveTab = 'tournaments' | 'brackets' | 'entries' | 'rules' | 'organizer';

interface NavbarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  authBusy: boolean;
}

export function Navbar({
  activeTab,
  onSelectTab,
  user,
  isAdmin,
  onSignIn,
  onSignOut,
  authBusy,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'tournaments', label: 'Tournaments' },
    { id: 'brackets', label: 'Brackets' },
    { id: 'entries', label: 'My Entries' },
    { id: 'rules', label: 'Rules' },
    ...(isAdmin ? [{ id: 'organizer' as ActiveTab, label: 'Organizer' }] : []),
  ];

  const handleNavClick = (id: ActiveTab) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 h-16 bg-[#0B0C0E]/88 backdrop-blur-xl border-b border-[#22252E]/90 shadow-[0_6px_30px_rgba(0,0,0,0.45)]">
      <div className="max-w-7xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Emblem + Wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('tournaments')}
          className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded"
        >
          <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center shadow-[0_0_18px_rgba(249,115,22,0.45)] group-hover:scale-105 transition-transform">
            <Flame className="w-4 h-4 text-white fill-white/25" />
          </span>
          <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white group-hover:text-orange-300 transition-colors">
            INFERNO ARENA <span className="text-orange-400">TOURNAMENTS</span>
          </span>
        </button>

        {/* Zone 2: Animated Spring-Indicator Navigation */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded ${
                  isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <motion.span
                    layoutId="navbar-active-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-gradient-to-r from-orange-500 via-amber-400 to-orange-500 shadow-[0_0_12px_rgba(249,115,22,0.9)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Auth Action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              onClick={onSignOut}
              disabled={authBusy}
              title={`Signed in as ${user.email ?? user.displayName ?? 'Player'}`}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#181B21] hover:bg-[#22262F] border border-[#2B303B] hover:border-orange-500/40 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:opacity-60"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span className="max-w-[130px] truncate">{user.displayName || 'Account'}</span>
              <LogOut className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              onClick={onSignIn}
              disabled={authBusy}
              className="btn-inferno px-4 py-2 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-xs sm:text-sm font-semibold text-white shadow-[0_0_20px_rgba(249,115,22,0.35)] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 disabled:opacity-60"
            >
              {authBusy ? 'Signing in...' : 'Sign In'}
            </motion.button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-zinc-300 hover:text-white hover:bg-[#181B21] transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Animated Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="md:hidden bg-[#111317]/98 backdrop-blur-xl border-b border-[#22252E] px-5 py-4 space-y-1 shadow-2xl"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === item.id
                    ? 'bg-orange-500/15 border border-orange-500/30 text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-[#171A20]'
                }`}
              >
                {item.label}
              </button>
            ))}
            {user && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignOut();
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-400 hover:text-white hover:bg-[#171A20] border-t border-[#22252E] mt-2 pt-3"
              >
                <span className="truncate">{user.displayName || user.email}</span>
                <span className="text-xs text-orange-400 shrink-0 ml-2">Sign Out</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
