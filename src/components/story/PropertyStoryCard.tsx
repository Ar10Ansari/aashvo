import React, { useState } from 'react';
import { ImageOff, MapPin } from 'lucide-react';
import type { Property } from '../../types';
import { formatRent, formatRoomType } from '../../utils/formatters';
import { isSafeRenderableImageUrl, toOptimizedImageUrl } from '../../utils/mediaUrl';

const MEALS: Record<NonNullable<Property['mealsOffered']>, string> = {
  included: 'Meals included',
  optional_extra: 'Meals optional',
  none: 'No meals',
};

const PILL = 'rounded-full px-2.5 py-1 text-caption font-semibold';

/** One badge row, from the listing's own fields only. */
function badges(property: Property, family: boolean): string[] {
  const list = [formatRoomType(property.roomType)];
  if (family && property.mealsOffered) list.push(MEALS[property.mealsOffered]);
  if (!family && property.brokerageFee === 0) list.push('Zero brokerage');
  return list;
}

export interface PropertyStoryCardProps {
  property: Property;
  /** Family-stay chapter: show the meals declaration in the badge row. */
  family?: boolean;
}

/** A compact, read-only listing card for the story stack: photo, one badge row, rent. */
export const PropertyStoryCard: React.FC<PropertyStoryCardProps> = ({ property, family }) => {
  const [failed, setFailed] = useState(false);
  const src = property.images.find((url) => isSafeRenderableImageUrl(url));
  const showImage = Boolean(src) && !failed;

  return (
    <article className="overflow-hidden rounded-3xl border border-charcoal-900/10 bg-surface shadow-card">
      <div className="relative aspect-[16/9] bg-ivory-300">
        {showImage ? (
          <img
            src={toOptimizedImageUrl(src as string, { width: 800, quality: 80 })}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-charcoal-400">
            <ImageOff className="h-7 w-7" aria-hidden="true" />
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-forest-950/35 to-transparent" />
      </div>
      <div className="p-5">
        <ul className="flex flex-wrap gap-1.5">
          {badges(property, Boolean(family)).map((badge, i) => (
            <li
              key={badge}
              className={`${PILL} ${i === 0 ? 'bg-forest-50 text-forest-800' : 'bg-sand-100 text-sand-950'}`}
            >
              {badge}
            </li>
          ))}
        </ul>
        <p className="mt-3 truncate font-serif text-lg font-semibold text-ink">{property.title}</p>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-charcoal-600">
          <MapPin className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
          <span className="truncate">
            {[property.locality, property.city].filter(Boolean).join(', ')}
          </span>
        </p>
        <p className="mt-4 flex items-baseline justify-between border-t border-charcoal-900/10 pt-3">
          <span className="text-caption font-semibold uppercase tracking-wider text-charcoal-500">
            Rent
          </span>
          <span className="font-serif text-lg font-semibold tabular-nums text-ink">
            {formatRent(property.rent)}
          </span>
        </p>
      </div>
    </article>
  );
};
