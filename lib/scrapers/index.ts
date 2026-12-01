import { scrapeKandelabr } from './kandelabr';
import { scrapeKrusovicka } from './krusovicka';
import { scrapeUsmrtaka } from './usmrtaka';
import { scrapeUsotonu } from './usotonu';
import type { Restaurant } from './types';

export interface MenuFile {
  date: string;
  restaurants: Restaurant[];
}

export const SCRAPERS: Array<{ name: string; scrape: () => Promise<Restaurant> }> = [
  { name: 'Krušovická Chalupa', scrape: scrapeKrusovicka },
  { name: 'Restaurant Kandelábr', scrape: scrapeKandelabr },
  { name: 'U Smrtáka', scrape: scrapeUsmrtaka },
  { name: 'U Sotonů', scrape: scrapeUsotonu },
];

/**
 * The scrape runs several times a morning so a late post is still caught, but
 * each restaurant is fetched only until it succeeds once that day: a restaurant
 * already in today's menu file is reused without touching its site.
 */
export async function scrapeAll(
  previous: MenuFile | null,
  date: string,
  scrapers = SCRAPERS,
): Promise<Restaurant[]> {
  const done = new Map(
    previous?.date === date
      ? previous.restaurants.filter((r) => !r.error).map((r) => [r.name, r])
      : [],
  );
  return Promise.all(scrapers.map((s) => done.get(s.name) ?? s.scrape()));
}

export async function fetchMenuFile(url: string): Promise<MenuFile | null> {
  try {
    const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
    return res.ok ? ((await res.json()) as MenuFile) : null;
  } catch {
    return null;
  }
}
