import { useState } from 'react';
import type { Story } from '../../shared/types';
import { imageTypeLabel } from '../lib/format';

interface ArticleImageProps {
  story: Story;
  className?: string;
  priority?: boolean;
  showBadge?: boolean;
  sizes?: string;
}

export default function ArticleImage({ story, className = '', priority = false, showBadge = true, sizes }: ArticleImageProps) {
  const [failed, setFailed] = useState(false);
  const badge = imageTypeLabel(story);
  const src = story.image.url;

  return (
    <span className={`figure-media ${className}`}>
      {!failed && src ? (
        <img
          src={src}
          alt={story.image.alt || story.headline}
          loading={priority ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : 'auto'}
          sizes={sizes}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="figure-fallback" role="img" aria-label={story.image.alt || story.headline}>
          <span className="figure-fallback__masthead">The Daily Chronicle</span>
          <span className="figure-fallback__label">{badge ?? 'Illustration'}</span>
          <span className="figure-fallback__headline">{story.headline}</span>
        </span>
      )}
      {showBadge && badge ? (
        <span className={`ai-badge ${story.image.imageType === 'ai_illustration' ? 'ai-badge--ai' : ''}`}>{badge}</span>
      ) : null}
    </span>
  );
}
