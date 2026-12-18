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
      <header className="sticky top-0 z-40 h-15 sm:h-16 bg-[#08080A]/96 backdrop-blur-md border-b border-[#202128]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-4">
          {/* Official Crown Crest + Brand Wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('tournaments')}
            className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D1D] rounded"
          >
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-sm bg-[#14151A] border border-[#2C2D36] flex items-center justify-center shrink-0"
            >
              <svg viewBox="0 0 32 32" className="w-5 h-5" fill="none">
                <path
                  d="M6 12l5 5 5-9 5 9 5-5-2.5 11H8.5L6 12z"
                  fill="#F5B800"
                />
                <rect x="8.5" y="24.5" width="15" height="2.8" fill="#E11D1D" />
              </svg>
            </span>
            <span className="flex flex-col text-left leading-none">
              <span className="font-display text-2xl sm:text-[26px] font-bold tracking-wide uppercase text-white leading-[0.88]">
                INFERNO <span className="text-[#E11D1D]">ARENA</span>
              </span>
              <span className="hidden sm:block font-mono text-[9px] uppercase tracking-[0.26em] text-zinc-400 mt-0.5">
                PLAY <span className="text-[#E11D1D]">◆</span> FIGHT{' '}
                <span className="text-[#E11D1D]">◆</span> WIN
              </span>
            </span>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-8 h-full" aria-label="Primary navigation">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative h-full inline-flex items-center font-display text-lg uppercase tracking-wider font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D1D] ${
                    isActive ? 'text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="navbar-active-rule"
                      transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                      className="absolute inset-x-0 bottom-0 h-[3px] bg-[#E11D1D]"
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
                className="inline-flex items-center gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 bg-[#14151B] hover:bg-[#1E2028] border border-[#2B2D36] text-xs font-semibold text-zinc-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D1D] disabled:opacity-60"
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
                className="clip-angled-sm px-5 py-2 bg-[#E11D1D] hover:bg-[#C81818] text-xs sm:text-[13px] font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B800] disabled:opacity-60"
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
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#08080A]/96 backdrop-blur-md border-t border-[#202128]"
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
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold uppercase tracking-wider transition-colors ${
                  isActive ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 inset-x-3 h-[2px] bg-[#E11D1D]" />
                )}
                <Icon className={`w-4 h-4 ${isActive ? 'text-[#F5B800]' : ''}`} />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
