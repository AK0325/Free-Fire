import { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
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
    <header className="sticky top-0 z-40 h-16 bg-[#09090B]/95 backdrop-blur-md border-b border-[#23252C]">
      <div className="max-w-7xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-6">
        {/* Brand Monogram + Wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('tournaments')}
          className="group inline-flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF461F] rounded"
        >
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded bg-[#FF461F] flex items-center justify-center shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-white" fill="none">
              <path
                d="M12 3L4 19h3.4l1.7-3.6h5.8L16.6 19H20L12 3zm0 5.4l1.9 4.2h-3.8L12 8.4z"
                fill="currentColor"
              />
            </svg>
          </span>
          <span className="flex items-baseline gap-1.5">
            <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              INFERNO ARENA
            </span>
            <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 border-l border-[#272A33] pl-2">
              Esports
            </span>
          </span>
        </button>

        {/* Primary Navigation */}
        <nav className="hidden md:flex items-center gap-7 h-full" aria-label="Primary navigation">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative h-full inline-flex items-center text-[13px] font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF461F] ${
                  isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <motion.span
                    layoutId="navbar-active-rule"
                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#FF461F]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Auth Control */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authBusy}
              title={`Signed in as ${user.email ?? user.displayName ?? 'Player'}`}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded bg-[#14161B] hover:bg-[#1C1F26] border border-[#272A33] text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF461F] disabled:opacity-60"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="max-w-[130px] truncate">{user.displayName || 'Account'}</span>
              <LogOut className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            </button>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={onSignIn}
              disabled={authBusy}
              className="px-4 py-2 rounded bg-[#FF461F] hover:bg-[#E53A16] text-xs sm:text-[13px] font-semibold text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF461F] disabled:opacity-60"
            >
              {authBusy ? 'Signing in...' : 'Sign In'}
            </motion.button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded text-zinc-300 hover:text-white hover:bg-[#17191E] transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="md:hidden bg-[#0E0F12] border-b border-[#23252C] px-5 py-3 space-y-1"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full text-left px-3 py-2.5 rounded text-sm font-medium transition-colors ${
                  activeTab === item.id
                    ? 'bg-[#17191E] text-white border-l-2 border-[#FF461F]'
                    : 'text-zinc-400 hover:text-white hover:bg-[#14161B]'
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
                className="w-full flex items-center justify-between px-3 py-2.5 rounded text-sm font-medium text-zinc-400 hover:text-white hover:bg-[#14161B] border-t border-[#23252C] mt-2 pt-3"
              >
                <span className="truncate">{user.displayName || user.email}</span>
                <span className="text-xs text-[#FF461F] shrink-0 ml-2">Sign Out</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
