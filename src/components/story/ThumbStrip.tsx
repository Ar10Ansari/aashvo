import React, { useState } from 'react';
import type { ChapterId } from './chapters';
import type { StoryData } from './useStoryData';
import { isSafeRenderableImageUrl, toOptimizedImageUrl } from '../../utils/mediaUrl';

/** Real photos for a chapter: flatmate avatars, or each listing's first safe image. */
function thumbsFor(chapter: ChapterId, data: StoryData): Array<{ key: string; src?: string }> {
  if (chapter === 'flatmates') {
    return data.flatmates.map((f) => ({ key: f.id, src: f.avatar || undefined }));
  }
  const list = chapter === 'family_stays' ? data.familyStays : data.entireFlats;
  return list.map((p) => {
    const src = p.images.find((url) => isSafeRenderableImageUrl(url));
    return { key: p.id, src: src && toOptimizedImageUrl(src, { width: 160, quality: 70 }) };
  });
}

const Thumb: React.FC<{ src?: string }> = ({ src }) => {
  const [failed, setFailed] = useState(false);
  return (
    <span className="-ml-3 block h-10 w-10 shrink-0 overflow-hidden rounded-xl border-2 border-forest-900 bg-forest-700 first:ml-0">
      {src && !failed && (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
};

/** A small overlapping row of real photos. Renders nothing while loading or when empty. */
export const ThumbStrip: React.FC<{ chapter: ChapterId; data: StoryData }> = ({
  chapter,
  data,
}) => {
  const thumbs = thumbsFor(chapter, data);
  if (thumbs.length === 0) return null;
  return (
    <span aria-hidden="true" className="flex shrink-0">
      {thumbs.map((thumb) => (
        <Thumb key={thumb.key} src={thumb.src} />
      ))}
    </span>
  );
};
