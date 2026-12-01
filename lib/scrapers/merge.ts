import type { Restaurant } from './types';

/**
 * The scrape runs more than once a day. A later run must not replace a menu
 * already scraped today with an error (e.g. a temporary block), so each
 * restaurant that failed now keeps its earlier result from the same day.
 */
export function keepEarlierSuccesses(
  fresh: Restaurant[],
  previous: { date: string; restaurants: Restaurant[] } | null,
  date: string,
): Restaurant[] {
  if (!previous || previous.date !== date) return fresh;
  const before = new Map(previous.restaurants.map((r) => [r.name, r]));
  return fresh.map((r) => {
    const old = before.get(r.name);
    return r.error && old && !old.error ? old : r;
  });
}

export async function fetchPreviousMenu(
  url: string,
): Promise<{ date: string; restaurants: Restaurant[] } | null> {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}
