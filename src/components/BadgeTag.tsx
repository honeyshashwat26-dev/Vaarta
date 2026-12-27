import type { BadgeColor, UserBadge } from '../types/chat';

export const BADGE_COLOR_CLASSES: Record<BadgeColor, string> = {
  teal: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/80',
  indigo: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/80',
  amber: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80',
  rose: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/80',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80',
  slate: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export const BADGE_COLOR_OPTIONS: BadgeColor[] = ['teal', 'indigo', 'amber', 'rose', 'emerald', 'slate'];

export const BADGE_PRESETS: { label: string; color: BadgeColor }[] = [
  { label: 'Founder', color: 'amber' },
  { label: 'Beta Tester', color: 'indigo' },
  { label: 'VIP', color: 'rose' },
  { label: 'Community Hero', color: 'emerald' },
  { label: 'Support', color: 'teal' },
];

export function BadgeTag({ badge, className = '' }: { badge?: UserBadge; className?: string }) {
  if (!badge?.label) return null;
  const style = BADGE_COLOR_CLASSES[badge.color] || BADGE_COLOR_CLASSES.slate;
  return (
    <span
      className={`inline-flex items-center px-1.5 py-[1px] rounded border text-[9px] font-semibold tracking-wide leading-tight shrink-0 ${style} ${className}`}
    >
      {badge.label}
    </span>
  );
}
