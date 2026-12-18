/**
 * Lesson video (CNT-02). The source is built only by `embedUrl` from the server's parsed `VideoRef`:
 * YouTube (privacy-enhanced host) and Vimeo in an iframe, Wix Media / https .mp4/.webm files in `<video>`.
 * An invalid ref renders a short message, never a raw URL.
 */
import type { FC } from 'react';
import type { VideoRef } from '../../../../lib/types.ts';
import { embedUrl, playerKind } from '../../../../lib/video.ts';
import { PLAYER } from './lms-player.strings.ts';
import styles from './lms-player.module.css';

const IFRAME_ALLOW = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';

export const VideoPlayer: FC<{ video: VideoRef | null; title: string }> = ({ video, title }) => {
  if (!video) return null;
  const src = embedUrl(video);
  if (!src) return <p className={styles.videoError}>{PLAYER.videoUnavailable}</p>;
  const label = PLAYER.videoTitle(video.title || title);
  return (
    <div className={styles.video}>
      {playerKind(video) === 'iframe' ? (
        <iframe
          src={src}
          title={label}
          allow={IFRAME_ALLOW}
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          loading="lazy"
        />
      ) : (
        <video src={src} controls preload="metadata" playsInline aria-label={label} />
      )}
    </div>
  );
};
