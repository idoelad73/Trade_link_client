/**
 * The one-sentence explanation under a page / modal / form title: what this
 * screen is and what the user is expected to do here.
 *
 *   <h2>Edit project</h2>
 *   <Intro>Change the project's details or trades, or delete it.</Intro>
 *
 * Keep it to ONE short sentence. `tone` matches the screen's accent colour.
 */
const TONES = {
  slate:   'text-slate-500',
  sky:     'text-sky-700/80',
  amber:   'text-amber-700/80',
  emerald: 'text-emerald-700/80',
  white:   'text-white/85',
};

export default function Intro({ children, tone = 'slate', className = '' }) {
  if (!children) return null;
  return (
    <p className={`text-xs sm:text-[13px] leading-relaxed mt-1 ${TONES[tone] ?? TONES.slate} ${className}`} data-intro>
      {children}
    </p>
  );
}
