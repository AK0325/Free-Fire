import { ExternalLink, MessageCircle } from 'lucide-react';
import { COMMUNITY_CONTACT } from '../types';

interface RulesViewProps {
  onBrowseTournaments: () => void;
}

const PLACEMENT_POINTS = [
  { rank: '1st (Booyah)', points: 12 },
  { rank: '2nd Place', points: 9 },
  { rank: '3rd Place', points: 8 },
  { rank: '4th Place', points: 7 },
  { rank: '5th Place', points: 6 },
  { rank: '6th Place', points: 5 },
  { rank: '7th Place', points: 4 },
  { rank: '8th Place', points: 3 },
  { rank: '9th Place', points: 2 },
  { rank: '10th Place', points: 1 },
  { rank: '11th – 12th', points: 0 },
];

const RULE_CHAPTERS = [
  {
    index: '01.',
    title: 'Device & Account Eligibility',
    body: 'All participants must compete on Android or iOS smartphones or tablets running an official Free Fire or Free Fire MAX build. PC emulators, third-party macro triggers, modded APKs, and GFX/config injectors result in immediate disqualification without refund. Every registered Free Fire UID must match the exact account that enters the custom room.',
  },
  {
    index: '02.',
    title: 'Registration, Slots & UPI Verification',
    body: 'Each Google account may hold one active registration per tournament. Free-entry scrims confirm instantly; paid tournaments hold your slot in Pending status while the organizer verifies your 12-digit UTR / UPI reference. Duplicate or falsified UTR numbers lead to permanent account bans.',
  },
  {
    index: '03.',
    title: 'Custom Room Delivery & Check-In',
    body: 'Custom Room ID and Password are sent to registered participants on WhatsApp and unlocked inside My Entries 10 minutes before match start. Teams must sit in their assigned Slot # at least 5 minutes prior to launch. Sharing Room IDs with unregistered spectators forfeits the entire squad.',
  },
  {
    index: '04.',
    title: 'Scoring, Disputes & Prize Payouts',
    body: 'Battle Royale matches award 1 point per verified elimination plus placement points from the standard FFWS matrix. Capture your end-of-match scoreboard screenshot immediately after elimination or Booyah. Verified winnings are disbursed via UPI within 2 hours of official match results.',
  },
];

export function RulesView({ onBrowseTournaments }: RulesViewProps) {
  return (
    <section className="max-w-7xl mx-auto px-5 sm:px-8 py-12 space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#22252E] pb-6">
        <div className="max-w-2xl">
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
            Official Rules & Scoring Matrix
          </h1>
          <p className="text-sm sm:text-base text-zinc-400 mt-2 leading-relaxed">
            Standardized competitive Free Fire regulations governing slot confirmation, fair play,
            custom room check-in, and prize settlement.
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseTournaments}
          className="px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white transition-colors whitespace-nowrap"
        >
          View Open Tournaments
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left 7 cols: Editorial rulebook chapters */}
        <div className="lg:col-span-7 divide-y divide-[#20242D]">
          {RULE_CHAPTERS.map((chapter) => (
            <article key={chapter.index} className="py-6 first:pt-0">
              <h2 className="font-display text-2xl font-bold text-white mb-2">
                <span className="text-orange-400 mr-2 font-mono text-lg">{chapter.index}</span>
                {chapter.title}
              </h2>
              <p className="text-sm text-zinc-300 leading-relaxed">{chapter.body}</p>
            </article>
          ))}
        </div>

        {/* Right 5 cols: FFWS-style Battle Royale Points Table */}
        <aside className="lg:col-span-5 bg-[#121418] border border-[#242832] rounded-xl p-6">
          <h2 className="font-display text-2xl font-bold text-white mb-1">
            Battle Royale Scoring Table
          </h2>
          <p className="text-xs text-zinc-400 mb-5">
            1 Point per Elimination · Tie-breaker: Total Booyahs, then Total Kills
          </p>

          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#242832] text-xs text-zinc-400">
                <th className="py-2.5 font-medium">Match Placement</th>
                <th className="py-2.5 text-right font-medium">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1D2029]">
              {PLACEMENT_POINTS.map((row) => (
                <tr key={row.rank}>
                  <td className="py-2.5 text-zinc-200">{row.rank}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-orange-400">
                    +{row.points}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-6 pt-5 border-t border-[#22252E] space-y-3">
            <h3 className="font-display text-lg font-bold text-white">
              Official WhatsApp Group & Queries
            </h3>
            <a
              href={COMMUNITY_CONTACT.whatsappGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Join Official WhatsApp Group
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>
            <div className="text-xs text-zinc-400 space-y-1">
              <p className="text-zinc-300 font-medium">For any queries DM us:</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
                {COMMUNITY_CONTACT.supportContacts.map((contact) => (
                  <a
                    key={contact.display}
                    href={contact.waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-orange-400 hover:text-orange-300 transition-colors"
                  >
                    {contact.display}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
