import React, { useState } from 'react';
import { MapPin } from 'lucide-react';
import type { Flatmate } from '../../types';
import { formatINR } from '../../utils/formatters';

const CHIP =
  'inline-flex items-center rounded-full bg-ivory-200 px-2.5 py-1 text-caption font-medium text-charcoal-700';

/** A compact, read-only flatmate card for the story stack. Every value comes from the profile. */
export const FlatmateStoryCard: React.FC<{ flatmate: Flatmate }> = ({ flatmate }) => {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const where = flatmate.targetLocalities.slice(0, 2).join(', ') || flatmate.city || '';
  const chips = [flatmate.foodHabit, flatmate.sleepRoutine, flatmate.cleanliness];

  return (
    <article className="rounded-3xl border border-charcoal-900/10 bg-surface p-5 shadow-card">
      <div className="flex items-center gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-sand-200 font-serif text-xl text-forest-900">
          {flatmate.avatar && !avatarFailed ? (
            <img
              src={flatmate.avatar}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <span aria-hidden="true">{flatmate.name.charAt(0)}</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-serif text-lg font-semibold text-ink">{flatmate.name}</p>
          <p className="truncate text-sm text-charcoal-500">{flatmate.occupation}</p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-caption font-semibold ${
            flatmate.hasRoom ? 'bg-forest-50 text-forest-800' : 'bg-sand-100 text-sand-950'
          }`}
        >
          {flatmate.hasRoom ? 'Has Room' : 'Team Up'}
        </span>
      </div>
      {where && (
        <p className="mt-4 flex items-center gap-1.5 text-sm text-charcoal-600">
          <MapPin className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
          <span className="truncate">{where}</span>
        </p>
      )}
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <li key={chip} className={CHIP}>
            {chip}
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-baseline justify-between border-t border-charcoal-900/10 pt-3">
        <span className="text-caption font-semibold uppercase tracking-wider text-charcoal-500">
          Target budget
        </span>
        <span className="font-serif text-lg font-semibold tabular-nums text-ink">
          Up to {formatINR(flatmate.budgetMax)}
        </span>
      </p>
    </article>
  );
};
