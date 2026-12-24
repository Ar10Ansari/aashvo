import React, { useState, useEffect } from 'react';
import { Property } from '../../types';
import {
  formatINR,
  getFreshnessInfo,
  getProviderBadge,
  formatRoomType,
} from '../../utils/formatters';
import { toOptimizedImageUrl, toOptimizedSrcSet } from '../../utils/mediaUrl';
import { Bookmark, Scale, Check, ImageOff, MapPin } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useSavedItem } from '../../hooks/useSavedItem';

interface PropertyCardProps {
  property: Property;
  onSelect: (property: Property) => void;
}

const BADGE =
  'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-caption font-semibold';

export const PropertyCard: React.FC<PropertyCardProps> = ({ property, onSelect }) => {
  const { currentUser, showToast, comparedPropertyIds, toggleCompareProperty } = useApp();
  const savedItemType = property.category === 'family_stays' ? 'family_stay' : 'property';
  const { saved, toggle: toggleSaved } = useSavedItem(savedItemType, property.id);
  const imageSrc = property.images[0];
  // A failed photo is swapped once for a local placeholder: reassigning `src` in the
  // error handler loses to `srcSet` and retries forever.
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [imageSrc]);
  const isCompared = (comparedPropertyIds || []).includes(property.id);
  const freshness = getFreshnessInfo(property.lastVerifiedDate);
  const provider = getProviderBadge(property.providerType, property.brokerageFee);
  const isFamilyStay = property.category === 'family_stays';
  const mealsLabel =
    !isFamilyStay || !property.mealsOffered
      ? null
      : property.mealsOffered === 'included'
        ? 'Meals Included'
        : property.mealsOffered === 'optional_extra'
          ? `Meals (+${formatINR(property.optionalMealCost || 3000)})`
          : 'Self-Catering';

  const handleToggleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) {
      if (showToast) showToast('Please sign in to save listings.', 'info');
      return;
    }
    try {
      const nowSaved = await toggleSaved();
      if (showToast) showToast(nowSaved ? 'Saved to shortlist!' : 'Removed from saved.');
    } catch (err: unknown) {
      // The saved state stays as it was: a failed request must not look like a success.
      if (showToast) {
        showToast(err instanceof Error ? err.message : 'Failed to update saved status.', 'error');
      }
    }
  };

  return (
    <article
      onClick={() => onSelect(property)}
      className="editorial-card relative rounded-2xl overflow-hidden cursor-pointer flex flex-col h-full group"
      // Not a tab stop: the title button below is the control. Its click (mouse, Enter or
      // Space) bubbles to onClick here, so this handler only sees keys sent to the card itself.
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(property);
        }
      }}
    >
      {/* Property Image Container */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-ivory-200">
        {imageSrc && !imgFailed ? (
          <img
            src={toOptimizedImageUrl(imageSrc, { width: 800, quality: 80 })}
            srcSet={toOptimizedSrcSet(imageSrc, [480, 800, 1200])}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            alt={property.title}
            loading="lazy"
            decoding="async"
            width={800}
            height={600}
            className="w-full h-full object-cover motion-safe:transition-transform motion-safe:duration-[400ms] ease-apple motion-safe:group-hover:scale-[1.04]"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-charcoal-500">
            <ImageOff aria-hidden="true" className="w-6 h-6" strokeWidth={1.6} />
            <span className="text-caption font-medium">Photo unavailable</span>
          </div>
        )}

        {/* Soft gradient that seats the photo on the card; decorative, never over text */}
        {imageSrc && !imgFailed && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-forest-950/35 to-transparent"
          />
        )}

        {/* The only control on the photo: save (44x44px target) */}
        <button
          type="button"
          onClick={handleToggleSave}
          className={`absolute top-3 right-3 z-10 w-11 h-11 flex items-center justify-center rounded-full shadow-soft press-scale ${
            saved ? 'bg-forest-800 text-ivory-50' : 'bg-surface/95 text-ink hover:bg-surface'
          }`}
          aria-label={saved ? 'Remove from saved' : 'Save listing'}
        >
          <Bookmark
            aria-hidden="true"
            className={`w-4 h-4 ${saved ? 'fill-current' : ''}`}
            strokeWidth={1.8}
          />
        </button>
      </div>

      {/* Card Content */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-5">
        <div>
          <h3 className="font-serif text-headline font-semibold text-ink">
            {/* The card's one "open" control. Its ::after covers the whole card, so the focus
                ring frames the card and a click anywhere outside Save and Compare lands here. */}
            <button
              type="button"
              aria-label={`View details for ${property.title}`}
              className="block w-full text-left focus-visible:outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-forest-700"
            >
              <span className="line-clamp-2">{property.title}</span>
            </button>
          </h3>

          <p className="mt-2 flex items-center gap-1.5 text-footnote text-charcoal-500">
            <MapPin aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {property.locality}, {property.city} · {formatRoomType(property.roomType)}
            </span>
          </p>

          {/* The one badge row, after title and location: freshness, provider, meals */}
          <ul className="mt-3 flex flex-wrap gap-1.5">
            <li
              className={`${BADGE} ${
                freshness.isFresh
                  ? 'border-success/20 bg-success/5 text-success'
                  : 'border-charcoal-900/10 bg-ivory-100 text-charcoal-800'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${freshness.isFresh ? 'bg-success' : 'bg-charcoal-300'}`}
              />
              {freshness.label}
            </li>
            <li className={`${BADGE} border-forest-700/20 bg-forest-50 text-forest-800`}>
              {isFamilyStay ? 'Resident Family' : provider.label}
            </li>
            {mealsLabel && (
              <li className={`${BADGE} border-sand-500/30 bg-sand-100 text-charcoal-900`}>
                {mealsLabel}
              </li>
            )}
          </ul>

          <p className="mt-3 text-sm text-charcoal-500 line-clamp-2 leading-relaxed">
            {property.description}
          </p>
        </div>

        {/* Pricing & Financial Transparency Section */}
        <div className="pt-4 border-t border-charcoal-900/10 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1">
              <span className="font-serif text-2xl font-semibold text-ink tabular-nums">
                {formatINR(property.rent)}
              </span>
              <span className="text-footnote text-charcoal-500">/ month</span>
            </div>

            {/* Clear Deposit & Maintenance. Always two lines: side by side they wrapped on some
                cards and not on others, which left the footers of one row at different heights. */}
            <div className="flex flex-col text-caption text-charcoal-500 mt-0.5 tabular-nums">
              <span>
                Deposit:{' '}
                <strong className="text-charcoal-800 font-semibold">
                  {formatINR(property.deposit)}
                </strong>
              </span>
              <span>
                Maintenance:{' '}
                <strong className="text-charcoal-800 font-semibold">
                  {formatINR(property.maintenance)}
                </strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleCompareProperty?.(property.id);
            }}
            className={`relative z-10 min-h-[44px] px-3.5 rounded-full text-footnote font-semibold border inline-flex items-center gap-1.5 press-scale shrink-0 ${
              isCompared
                ? 'bg-forest-800 text-ivory-50 border-forest-800'
                : 'bg-surface text-charcoal-800 border-charcoal-900/10 hover:border-forest-700 hover:bg-forest-50 hover:text-forest-900 transition-colors duration-200'
            }`}
            aria-pressed={isCompared}
          >
            {isCompared ? (
              <Check aria-hidden="true" className="w-3.5 h-3.5" />
            ) : (
              <Scale aria-hidden="true" className="w-3.5 h-3.5" />
            )}
            <span>
              Compare<span className="sr-only"> listing</span>
            </span>
          </button>
        </div>
      </div>
    </article>
  );
};
