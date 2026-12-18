import { GitBranch, LogOut, Shield, Sliders, Ticket, Trophy } from 'lucide-react';
import { motion } from 'motion/react';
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
  const navItems: Array<{ id: ActiveTab; label: string; shortLabel: string; icon: typeof Trophy }> = [
    { id: 'tournaments', label: 'Tournaments', shortLabel: 'Lobbies', icon: Trophy },
    { id: 'brackets', label: 'Brackets', shortLabel: 'Brackets', icon: GitBranch },
    { id: 'entries', label: 'My Entries', shortLabel: 'Entries', icon: Ticket },
    { id: 'rules', label: 'Rules', shortLabel: 'Rules', icon: Shield },
    ...(isAdmin
      ? [{ id: 'organizer' as ActiveTab, label: 'Organizer', shortLabel: 'Admin', icon: Sliders }]
      : []),
  ];

  return (
    <>
      <header className="sticky top-0 z-40 h-14 sm:h-16 bg-[#09090B]/95 backdrop-blur-md border-b border-[#23252C]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-4">
          {/* Brand Monogram + Wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('tournaments')}
            className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF461F] rounded"
          >
            <span
              aria-hidden="true"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded bg-[#FF461F] flex items-center justify-center shrink-0"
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

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-7 h-full" aria-label="Primary navigation">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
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
          <div className="flex items-center gap-2.5 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                disabled={authBusy}
                title={`Signed in as ${user.email ?? user.displayName ?? 'Player'}`}
                className="inline-flex items-center gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded bg-[#14161B] hover:bg-[#1C1F26] border border-[#272A33] text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF461F] disabled:opacity-60"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span className="max-w-[96px] sm:max-w-[130px] truncate">
                  {user.displayName || 'Account'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              </button>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={onSignIn}
                disabled={authBusy}
                className="px-3.5 py-1.5 sm:px-4 sm:py-2 rounded bg-[#FF461F] hover:bg-[#E53A16] text-xs sm:text-[13px] font-semibold text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF461F] disabled:opacity-60"
              >
                {authBusy ? 'Signing in...' : 'Sign In'}
              </motion.button>
            )}
          </div>
        </div>
      </header>

      {/* Native-Style Mobile Bottom Tab Bar (< md) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#09090B]/95 backdrop-blur-md border-t border-[#23252C]"
      >
        <div
          className="grid h-14 max-w-lg mx-auto"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  isActive ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 inset-x-3 h-[2px] bg-[#FF461F]" />
                )}
                <Icon className={`w-4 h-4 ${isActive ? 'text-[#FF461F]' : ''}`} />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
