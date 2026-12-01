import { put } from '@vercel/blob';
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { scrapeKrusovicka } from '@/lib/scrapers/krusovicka';
import { scrapeKandelabr } from '@/lib/scrapers/kandelabr';
import { scrapeUsmrtaka } from '@/lib/scrapers/usmrtaka';
import { scrapeUsotonu } from '@/lib/scrapers/usotonu';
import { pragueIsoDate } from '@/lib/prague-time';
import { LATEST_MENU_URL, MENU_CACHE_TAG } from '@/lib/menu';
import { fetchPreviousMenu, keepEarlierSuccesses } from '@/lib/scrapers/merge';
import { timingSafeEqual } from '@/lib/timing-safe-equal';

export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const expected = `Bearer ${process.env.CRON_SECRET}`;
  const authHeader = req.headers.get('authorization') ?? '';
  if (!timingSafeEqual(authHeader, expected)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const date = pragueIsoDate();
  const fresh = await Promise.all([
    scrapeKrusovicka(),
    scrapeKandelabr(),
    scrapeUsmrtaka(),
    scrapeUsotonu(),
  ]);
  const previous = await fetchPreviousMenu(`${LATEST_MENU_URL}?t=${Date.now()}`);
  const restaurants = keepEarlierSuccesses(fresh, previous, date);
  const payload = JSON.stringify({ date, restaurants }, null, 2);

  await Promise.all(
    [`menu/${date}.json`, 'menu/latest.json'].map((pathname) =>
      put(pathname, payload, {
        access: 'public',
        contentType: 'application/json',
        addRandomSuffix: false,
        allowOverwrite: true,
        cacheControlMaxAge: 300,
      }),
    ),
  );

  revalidateTag(MENU_CACHE_TAG, 'max');

  return NextResponse.json({
    ok: true,
    date,
    restaurants: restaurants.map((r) => ({ name: r.name, items: r.items.length, error: r.error })),
  });
}
