import type { Restaurant } from './scrapers/types';
import { getOffice } from './offices';
import { slugify } from './slug';

export const MENU_CACHE_TAG = 'menu';

const BLOB_BASE =
  'https://k4iu9zkxljm5kpot.public.blob.vercel-storage.com';
export const LATEST_MENU_URL = `${BLOB_BASE}/menu/latest.json`;

/** Dev override: set MENU_DATE_OVERRIDE=YYYY-MM-DD in .env.local to fetch that
 *  day's archived menu file instead of `latest.json`. Handy for previewing the
 *  UI against real data outside scraping hours. */
function mainMenuUrl(): string {
  const override = process.env.MENU_DATE_OVERRIDE?.trim();
  return override
    ? `${BLOB_BASE}/menu/${override}.json`
    : LATEST_MENU_URL;
}

function emptyRestaurant(name: string, url: string, error: string | null): Restaurant {
  return { name, slug: slugify(name), url, soup: null, extra: null, items: [], error };
}

const FALLBACK_RESTAURANTS: Array<[string, string]> = [
  ['Krušovická Chalupa', 'https://krusovickachalupa.cz/menu/'],
  ['Restaurant Kandelábr', 'https://www.restaurantkandelabr.cz/poledni-menu/'],
  ['U Smrtáka', 'https://usmrtaka.cz/jidelni-listek/'],
  ['U Sotonů', 'https://www.facebook.com/USotonu/'],
];

async function getAllMenus(): Promise<Restaurant[]> {
  try {
    const r = await fetch(mainMenuUrl(), { next: { revalidate: 300, tags: [MENU_CACHE_TAG] } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const { restaurants } = (await r.json()) as { restaurants: Restaurant[] };
    return restaurants.map((x) => ({ ...x, slug: x.slug ?? slugify(x.name) }));
  } catch {
    return FALLBACK_RESTAURANTS.map(([name, url]) =>
      emptyRestaurant(name, url, 'Menu se nepodařilo načíst'),
    );
  }
}

/**
 * Restaurants for a given office, ordered and filtered by its config.
 * Currently all real menu data belongs to Mo-cha; the office config maps
 * which restaurants belong where, so adding an office is config-only.
 */
export async function getMenus(officeId: string): Promise<Restaurant[]> {
  const office = getOffice(officeId);
  if (!office) return [];
  const all = await getAllMenus();
  const byName = new Map(all.map((r) => [r.name, r]));
  const urls = new Map(FALLBACK_RESTAURANTS);
  return office.restaurants.map(
    (or) => byName.get(or.name) ?? emptyRestaurant(or.name, urls.get(or.name) ?? '', 'Menu zatím nebylo staženo'),
  );
}
