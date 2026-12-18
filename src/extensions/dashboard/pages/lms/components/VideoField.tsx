/**
 * Video link field (CNT-02): YouTube, Vimeo, a Wix Media video (Media Manager) or an https .mp4/.webm link.
 * The link is checked here with the same `parseVideoUrl` the server uses; the server parses it again on save.
 *
 * Two layouts:
 * - default (course intro video, chunk 013): one link box plus "Choose from media".
 * - `sources` (lesson editor, chunk 015, LSN-01): a source picker YouTube / Vimeo / Wix Media / Other URL,
 *   a link box for that source, the public-video note (CNT-02) and a small preview.
 *
 * Media Manager (SP-7, Developer Preview):
 *   https://dev.wix.com/docs/sdk/host-modules/dashboard/open-media-manager
 *   (`openMediaManager({ category: 'VIDEO' })` → `{ items: FileDescriptor[] }`; installed typing also allows `undefined`)
 *   File descriptor fields `url`, `private`, `operationStatus`:
 *   https://dev.wix.com/docs/api-reference/assets/media/media-manager/files/get-file-descriptors
 *   (its example video descriptor has `"url": "https://video.wixstatic.com/video/<id>/file"`, the host `video.ts` accepts)
 *   Private files need signed links, so they are refused here:
 *   https://dev.wix.com/docs/api-reference/assets/media/media-manager/files/private-files
 * If SP-7 fails on the dev site, set `WIX_MEDIA_PICKER` to false: the Wix Media option becomes a pasted link.
 */
import { useId, useState, type FC } from 'react';
import { dashboard } from '@wix/dashboard';
import type { VideoProvider, VideoRef } from '../../../../../lib/types.ts';
import { embedUrl, parseVideoUrl, playerKind } from '../../../../../lib/video.ts';
import { isHttpsUrl, pickMediaUrl } from './ImageField.tsx';
import { Field } from './ui.tsx';

/** SP-7 switch: false = no Media Manager button, Wix Media videos are pasted as links. */
export const WIX_MEDIA_PICKER = true;

const PROVIDER_NAMES: Record<VideoRef['provider'], string> = {
  youtube: 'YouTube video',
  vimeo: 'Vimeo video',
  wix: 'Wix Media video',
  url: 'Video file',
};

export const VIDEO_PRIVACY_NOTE =
  'YouTube, Vimeo and Wix Media videos can be opened by anyone with the link. Use unlisted or domain-restricted videos for paid courses';

const SOURCES: ReadonlyArray<{ id: VideoProvider; label: string; placeholder: string }> = [
  { id: 'youtube', label: 'YouTube', placeholder: 'https://www.youtube.com/watch?v=...' },
  { id: 'vimeo', label: 'Vimeo', placeholder: 'https://vimeo.com/...' },
  { id: 'wix', label: 'Wix Media', placeholder: 'https://video.wixstatic.com/video/...' },
  { id: 'url', label: 'Other URL', placeholder: 'https://example.com/lesson.mp4' },
];

/** A stored ref back to a link the owner can read and edit. */
export function videoUrlOf(ref: VideoRef | null | undefined): string {
  if (!ref) return '';
  switch (ref.provider) {
    case 'youtube':
      return ref.id ? `https://www.youtube.com/watch?v=${ref.id}` : '';
    case 'vimeo':
      return ref.id ? `https://vimeo.com/${ref.id}${ref.hash ? '/' + ref.hash : ''}` : '';
    default:
      return ref.url ?? '';
  }
}

type PickFailure = 'NO_URL' | 'PRIVATE' | 'PROCESSING' | 'UNAVAILABLE';

/** Opens the Media Manager for one video; '' when closed. Throws `Error(PickFailure)`. */
async function pickVideoUrl(): Promise<string> {
  let result: Awaited<ReturnType<typeof dashboard.openMediaManager>>;
  try {
    result = await dashboard.openMediaManager({ category: 'VIDEO', multiSelect: false });
  } catch (error) {
    console.error('[lms] media manager failed', error);
    throw new Error('UNAVAILABLE');
  }
  const file = result?.items?.[0];
  if (!file) return '';
  if (file.private) throw new Error('PRIVATE');
  const url = typeof file.url === 'string' ? file.url : '';
  if (!isHttpsUrl(url)) throw new Error(file.operationStatus === 'PENDING' ? 'PROCESSING' : 'NO_URL');
  if (file.operationStatus === 'PENDING') throw new Error('PROCESSING');
  return url;
}

const PICK_MESSAGES: Record<PickFailure, string> = {
  NO_URL: 'This video has no public link. Choose another video',
  PRIVATE: 'This video is private. Choose a public video',
  PROCESSING: 'This video is still being processed. Try again in a few minutes',
  UNAVAILABLE: 'Media Manager is not available here. Paste a video link instead',
};

function pickMessage(failure: unknown): string {
  const code = failure instanceof Error ? (failure.message as PickFailure) : 'UNAVAILABLE';
  return PICK_MESSAGES[code] ?? PICK_MESSAGES.UNAVAILABLE;
}

/** Small player so the owner sees the link works (iframe for YouTube/Vimeo, `<video>` for files). */
const VideoPreview: FC<{ refValue: VideoRef }> = ({ refValue }) => {
  const src = embedUrl(refValue);
  if (!src) return null;
  const style = {
    width: 320,
    maxWidth: '100%',
    aspectRatio: '16 / 9',
    border: 0,
    borderRadius: 'var(--wx-radius-control)',
    background: 'var(--wx-color-fill)',
  } as const;
  return playerKind(refValue) === 'iframe' ? (
    <iframe
      src={src}
      title="Video preview"
      style={style}
      allow="encrypted-media; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
    />
  ) : (
    <video src={src} controls preload="metadata" style={style} aria-label="Video preview" />
  );
};

export const VideoField: FC<{
  label: string;
  error?: string;
  value: string;
  onChange: (url: string) => void;
  /** Show the source picker, the public-video note and a preview (lesson editor). */
  sources?: boolean;
}> = ({ label, error, value, onChange, sources = false }) => {
  const id = useId();
  const [checked, setChecked] = useState('');
  const [mediaError, setMediaError] = useState('');
  const [picking, setPicking] = useState(false);
  const parsed = value.trim() ? parseVideoUrl(value) : null;
  const localError = checked && checked === value && parsed && !parsed.ok ? parsed.message : '';
  // The source follows a valid link; while the box is empty or invalid it is the owner's choice.
  const [chosen, setChosen] = useState<VideoProvider>('youtube');
  const source: VideoProvider = parsed?.ok ? parsed.ref.provider : chosen;

  const pick = async () => {
    setMediaError('');
    setPicking(true);
    try {
      const url = sources ? await pickVideoUrl() : await pickMediaUrl('VIDEO');
      if (url) {
        onChange(url);
        setChecked(url);
      }
    } catch (failure) {
      // pickMediaUrl (default layout) throws only 'NO_URL' itself; anything else means no Media Manager.
      setMediaError(pickMessage(sources || (failure instanceof Error && failure.message === 'NO_URL') ? failure : new Error('UNAVAILABLE')));
    } finally {
      setPicking(false);
    }
  };

  const change = (next: string) => {
    setMediaError('');
    onChange(next);
  };

  if (!sources) {
    const hint = parsed?.ok ? `${PROVIDER_NAMES[parsed.ref.provider]}. ${VIDEO_PRIVACY_NOTE}` : VIDEO_PRIVACY_NOTE;
    return (
      <Field label={label} hint={hint} error={error || localError || mediaError} htmlFor={id}>
        <div style={{ display: 'flex', gap: 'var(--wx-space-8)' }}>
          <input
            id={id}
            className="wx-input"
            style={{ flex: 1, minWidth: 0 }}
            type="url"
            autoComplete="off"
            placeholder="https://www.youtube.com/watch?v=..."
            value={value}
            aria-invalid={error || localError ? true : undefined}
            onChange={(e) => change(e.target.value)}
            onBlur={() => setChecked(value)}
          />
          <button type="button" className="wx-btn wx-btn--outline" disabled={picking} onClick={() => void pick()}>
            {picking ? 'Opening media' : 'Choose from media'}
          </button>
          {value && (
            <button type="button" className="wx-btn wx-btn--ghost" onClick={() => change('')}>
              Remove
            </button>
          )}
        </div>
      </Field>
    );
  }

  const choose = (next: VideoProvider) => {
    if (next === source) return;
    setChosen(next);
    setChecked('');
    setMediaError('');
    // A valid link of another source would switch the picker straight back, so it is cleared.
    if (parsed?.ok) onChange('');
  };

  const current = SOURCES.find((s) => s.id === source) ?? SOURCES[0];
  const showPicker = source === 'wix' && WIX_MEDIA_PICKER;
  const hint =
    source === 'wix'
      ? WIX_MEDIA_PICKER
        ? 'Choose a video from your site media, or paste its link'
        : 'Paste the link of a video from your site media'
      : source === 'url'
        ? 'A secure link to an .mp4 or .webm file'
        : parsed?.ok
          ? PROVIDER_NAMES[parsed.ref.provider]
          : undefined;

  return (
    <div className="wx-stack">
      <Field label={label} error={error || localError || mediaError} hint={hint} htmlFor={id}>
        <div role="radiogroup" aria-label="Video source" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--wx-space-8)' }}>
          {SOURCES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={source === s.id}
              className={'wx-chip' + (source === s.id ? ' is-active' : '')}
              onClick={() => choose(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 'var(--wx-space-8)' }}>
          <input
            id={id}
            className="wx-input"
            style={{ flex: 1, minWidth: 0 }}
            type="url"
            autoComplete="off"
            placeholder={current.placeholder}
            value={value}
            aria-invalid={error || localError ? true : undefined}
            onChange={(e) => change(e.target.value)}
            onBlur={() => setChecked(value)}
          />
          {showPicker && (
            <button type="button" className="wx-btn wx-btn--outline" disabled={picking} onClick={() => void pick()}>
              {picking ? 'Opening media' : value ? 'Change video' : 'Choose video'}
            </button>
          )}
          {value && (
            <button type="button" className="wx-btn wx-btn--ghost" onClick={() => change('')}>
              Remove
            </button>
          )}
        </div>
      </Field>
      {parsed?.ok && <VideoPreview refValue={parsed.ref} />}
      <div className="wx-notice">{VIDEO_PRIVACY_NOTE}</div>
    </div>
  );
};
