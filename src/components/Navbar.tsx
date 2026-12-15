import { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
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
    <header className="sticky top-0 z-40 h-16 bg-[#0B0C0E]/92 backdrop-blur-md border-b border-[#22252E]">
      <div className="max-w-7xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('tournaments')}
          className="font-display text-2xl font-bold tracking-tight text-white hover:text-orange-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded"
        >
          INFERNO ARENA TOURNAMENTS
        </button>

        {/* Zone 2: Concise single-line navigation links */}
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
                  <span className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-orange-500" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authBusy}
              title={`Signed in as ${user.email ?? user.displayName ?? 'Player'}`}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#181B21] hover:bg-[#22262F] border border-[#2B303B] text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:opacity-60"
            >
              <span className="max-w-[130px] truncate">{user.displayName || 'Account'}</span>
              <LogOut className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 disabled:opacity-60"
            >
              {authBusy ? 'Signing in...' : 'Sign In'}
            </button>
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

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#111317] border-b border-[#22252E] px-5 py-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === item.id
                  ? 'bg-[#1B1F27] text-white'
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
        </div>
      )}
    </header>
  );
}
