import type { OnPremMediaItem } from '@/types/onprem';

export type MediaEmbed =
  | { kind: 'youtube'; src: string; thumbnail: string }
  | { kind: 'video'; src: string; thumbnail: '' }
  | { kind: 'none'; src: ''; thumbnail: '' };

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/** The 11-character video id of a youtube.com or youtu.be link, or ''. */
export function youtubeId(url: string): string {
  let parsed: URL;
  try { parsed = new URL(url.trim()); } catch { return ''; }
  const host = parsed.hostname.replace(/^www\.|^m\./, '');
  let id = '';
  if (host === 'youtu.be') id = parsed.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = parsed.searchParams.get('v') ?? '';
    const [, section, value] = parsed.pathname.split('/');
    if (!id && ['embed', 'shorts', 'live', 'v'].includes(section)) id = value ?? '';
  }
  return YOUTUBE_ID.test(id) ? id : '';
}

/** How to play one playlist entry: an uploaded file, a YouTube embed, or a direct video URL. */
export function mediaEmbed(item: OnPremMediaItem, fileUrls: Record<string, string>): MediaEmbed {
  if (item.fileName && fileUrls[item.fileName]) return { kind: 'video', src: fileUrls[item.fileName], thumbnail: '' };
  const id = youtubeId(item.url);
  if (id) return { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}?rel=0`, thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` };
  if (/^https?:\/\//i.test(item.url) || item.url.startsWith('/')) return { kind: 'video', src: item.url, thumbnail: '' };
  return { kind: 'none', src: '', thumbnail: '' };
}
