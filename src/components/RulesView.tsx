import { ExternalLink, MessageCircle, Trophy } from 'lucide-react';
import { motion } from 'motion/react';
import { COMMUNITY_CONTACT, SHOWCASE_BANNERS } from '../types';
import { MediaImage } from './MediaImage';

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
    <section className="max-w-7xl mx-auto px-5 sm:px-8 py-12 space-y-10">
      {/* Visual Arsenal Header Banner */}
      <div className="relative rounded-md border border-[#23252C] overflow-hidden bg-[#111215]">
        <div className="absolute inset-0">
          <MediaImage
            src={SHOWCASE_BANNERS.gunsArsenal}
            alt="Competitive Free Fire loadout banner"
            fallbackLabel="Official Rules"
            className="w-full h-full object-cover object-center opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#09090B] via-[#09090B]/90 to-[#09090B]/65" />
        </div>
        <div className="relative z-10 p-6 sm:p-10 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#F5B800] mb-2">
              Tournament Regulations
            </p>
            <h1 className="font-display text-5xl sm:text-6xl font-bold uppercase tracking-tight text-white leading-[0.9]">
              Official Rules & Scoring Matrix
            </h1>
            <p className="text-sm sm:text-base text-zinc-400 mt-2 leading-relaxed">
              Standardized competitive Free Fire regulations governing slot confirmation, fair play,
              custom room check-in, and prize settlement.
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={onBrowseTournaments}
            className="clip-angled-sm px-5 py-2.5 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap"
          >
            View Open Tournaments
          </motion.button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left 7 cols: Editorial rulebook chapters */}
        <div className="lg:col-span-7 divide-y divide-[#20242D]">
          {RULE_CHAPTERS.map((chapter, idx) => (
            <motion.article
              key={chapter.index}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="py-6 first:pt-0"
            >
              <h2 className="font-display text-2xl font-bold text-white mb-2">
                <span className="text-orange-400 mr-2 font-mono text-lg">{chapter.index}</span>
                {chapter.title}
              </h2>
              <p className="text-sm text-zinc-300 leading-relaxed">{chapter.body}</p>
            </motion.article>
          ))}
        </div>

        {/* Right 5 cols: FFWS-style Battle Royale Points Table */}
        <motion.aside
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-5 bg-[#111215] border border-[#23252C] rounded-md p-6"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <h2 className="font-display text-2xl font-bold uppercase text-white">
              Battle Royale Scoring Table
            </h2>
            <Trophy className="w-4 h-4 text-[#FF461F] shrink-0" />
          </div>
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
              {PLACEMENT_POINTS.map((row, idx) => (
                <tr
                  key={row.rank}
                  className={idx === 0 ? 'bg-orange-500/10' : 'hover:bg-white/[0.02] transition-colors'}
                >
                  <td
                    className={`py-2.5 ${idx === 0 ? 'pl-2.5 font-semibold text-amber-300' : 'text-zinc-200'}`}
                  >
                    {row.rank}
                  </td>
                  <td
                    className={`py-2.5 text-right font-mono tabular-nums font-semibold ${
                      idx === 0 ? 'pr-2.5 text-amber-300' : 'text-orange-400'
                    }`}
                  >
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
        </motion.aside>
      </div>
    </section>
  );
}
