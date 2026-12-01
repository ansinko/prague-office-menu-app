import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { put } from '@vercel/blob';
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { pragueIsoDate } from '../prague-time';
import { fetchText, runScraper } from './run';
import type { ParseResult, Restaurant } from './types';

/**
 * U Sotonů posts its lunch menu only as a photo of a chalkboard on Facebook,
 * every weekday around 7:30. Logged-out visitors no longer see page posts, but
 * Facebook still server-renders the timeline (as Relay JSON) for search engine
 * crawlers, and serves the full-size photo through its crawler media proxy.
 * We read today's post from that JSON and OCR the photo with Gemini (Google AI
 * Studio free tier, `GEMINI_API_KEY`).
 */

const NAME = 'U Sotonů';
const URL = 'https://www.facebook.com/USotonu/';
const CRAWLER_UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
/** Tried in order; the free tier answers 503 when a model is overloaded. */
const OCR_MODELS = (process.env.USOTONU_OCR_MODEL?.trim() || 'gemini-flash-latest,gemini-2.5-flash')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean);
const OCR_ATTEMPT_TIMEOUT_MS = 40_000;

export interface FacebookPhotoPost {
  postId: string;
  createdAt: Date;
  photoUrl: string;
  postUrl: string;
}

function unescapeJsonString(value: string): string {
  return JSON.parse(`"${value}"`) as string;
}

/** Photo posts embedded in the crawler-rendered page, newest first. */
export function extractPhotoPosts(html: string): FacebookPhotoPost[] {
  const posts = new Map<string, FacebookPhotoPost>();
  const storyRe = /"post_id":"(\d+)","creation_time":(\d+)/g;
  let m: RegExpExecArray | null;

  while ((m = storyRe.exec(html)) !== null) {
    const [, postId, ts] = m;
    if (posts.has(postId)) continue;
    // The story's attachments follow its creation_time; stop at the next story.
    const rest = html.slice(storyRe.lastIndex, storyRe.lastIndex + 20_000);
    const nextStory = rest.search(/"post_id":"\d+","creation_time"/);
    const story = nextStory === -1 ? rest : rest.slice(0, nextStory);
    const photo = story.match(/"photo_image":\{"uri":"((?:[^"\\]|\\.)+)"/);
    if (!photo) continue;
    const permalink = story.match(/"permalink_url":"((?:[^"\\]|\\.)+)"/);
    posts.set(postId, {
      postId,
      createdAt: new Date(Number(ts) * 1000),
      photoUrl: unescapeJsonString(photo[1]),
      postUrl: permalink ? unescapeJsonString(permalink[1]) : URL,
    });
  }

  return [...posts.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

/** The newest photo post published on the given Prague calendar day. */
export function pickTodaysPost(posts: FacebookPhotoPost[], now: Date = new Date()): FacebookPhotoPost | null {
  const today = pragueIsoDate(now);
  return posts.find((p) => pragueIsoDate(p.createdAt) === today) ?? null;
}

const menuSchema = z.object({
  soups: z.array(z.object({ name: z.string(), price: z.string() })),
  items: z.array(z.object({ name: z.string(), price: z.string() })),
  isLunchMenu: z.boolean(),
});

export type OcrMenu = z.infer<typeof menuSchema>;

const formatPrice = (price: string) => {
  const n = price.match(/\d+/)?.[0];
  return n ? `${n} Kč` : price.trim();
};

export function toParseResult(menu: OcrMenu): ParseResult {
  if (!menu.isLunchMenu) throw new Error('Dnešní příspěvek není polední menu');
  const items = menu.items
    .filter((i) => i.name.trim())
    .map((i) => ({ name: i.name.trim(), price: formatPrice(i.price) }));
  const soups = menu.soups.map((s) => s.name.trim()).filter(Boolean);
  if (items.length === 0 && soups.length === 0) throw new Error('Na fotce menu nic nenalezeno');
  return { soup: soups.length ? soups.join(' / ') : null, items };
}

async function downloadPhoto(url: string): Promise<{ bytes: Uint8Array; contentType: string }> {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { 'User-Agent': CRAWLER_UA },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Stažení fotky selhalo: HTTP ${res.status}`);
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.startsWith('image/')) throw new Error('Facebook nevrátil obrázek');
  return { bytes: new Uint8Array(await res.arrayBuffer()), contentType };
}

/** Facebook's crawler proxy refuses browsers, so the app shows its own copy. */
async function storePhoto(photo: { bytes: Uint8Array; contentType: string }, date: string): Promise<string> {
  const ext = photo.contentType.includes('png') ? 'png' : 'jpg';
  const blob = await put(`menu/photos/usotonu-${date}.${ext}`, Buffer.from(photo.bytes), {
    access: 'public',
    contentType: photo.contentType,
    addRandomSuffix: false,
    allowOverwrite: true,
  });
  return blob.url;
}

async function ocrMenu(photo: Uint8Array): Promise<OcrMenu> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error('GEMINI_API_KEY není nastaven');
  const google = createGoogleGenerativeAI({ apiKey });
  const errors: string[] = [];
  for (const model of OCR_MODELS) {
    try {
      return await ocrWithModel(google(model), photo);
    } catch (e) {
      errors.push(`${model}: ${e instanceof Error ? e.message : 'OCR selhalo'}`);
    }
  }
  throw new Error(`OCR selhalo (${errors.join('; ')})`);
}

async function ocrWithModel(
  model: ReturnType<ReturnType<typeof createGoogleGenerativeAI>>,
  photo: Uint8Array,
): Promise<OcrMenu> {
  const { output } = await generateText({
    model,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(OCR_ATTEMPT_TIMEOUT_MS),
    output: Output.object({ schema: menuSchema }),
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text:
              'Fotka křídové tabule s poledním menu české restaurace, psáno ručně velkými písmeny. ' +
              'Přepiš polévky (soups) a hlavní jídla (items). ' +
              'Názvy piš normální češtinou s diakritikou a velkým písmenem jen na začátku, ne VERZÁLKAMI; ' +
              'rozepiš zkratky (např. "tat." = tatarská omáčka). ' +
              'Cena je číslo za jídlem, vrať ho jako "148 Kč". ' +
              'isLunchMenu nastav na false, pokud fotka není polední menu.',
          },
          { type: 'file', mediaType: 'image', data: photo },
        ],
      },
    ],
  });
  return output;
}

export function scrapeUsotonu(now: Date = new Date()): Promise<Restaurant> {
  return runScraper({
    name: NAME,
    url: URL,
    fetch: () =>
      fetchText(URL, {
        headers: { 'User-Agent': CRAWLER_UA, 'Accept-Language': 'cs-CZ,cs;q=0.9' },
      }),
    parse: async (html) => {
      const posts = extractPhotoPosts(html);
      if (posts.length === 0) throw new Error('Facebook nevrátil žádné příspěvky');
      const post = pickTodaysPost(posts, now);
      if (!post) throw new Error('Dnešní menu ještě není na Facebooku');
      const photo = await downloadPhoto(post.photoUrl);
      const menu = toParseResult(await ocrMenu(photo.bytes));
      const src = await storePhoto(photo, pragueIsoDate(now)).catch(() => null);
      return { ...menu, photo: src ? { src, postUrl: post.postUrl } : null };
    },
  });
}
