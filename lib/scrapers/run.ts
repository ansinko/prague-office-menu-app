import { isPragueWeekend } from '../prague-time';
import { slugify } from '../slug';
import type { ParseResult, Restaurant } from './types';

export async function fetchText(url: string, init?: RequestInit): Promise<string> {
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20_000), ...init });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export async function runScraper<T = string>(opts: {
  name: string;
  url: string;
  fetch: () => Promise<T>;
  parse: (data: T) => ParseResult | Promise<ParseResult>;
}): Promise<Restaurant> {
  const base: Restaurant = {
    name: opts.name, slug: slugify(opts.name), url: opts.url,
    soup: null, extra: null, items: [], error: null,
  };

  if (isPragueWeekend()) {
    return { ...base, error: 'Víkend – polední menu nedostupné' };
  }

  try {
    const { soup, extra, items, photo } = await opts.parse(await opts.fetch());
    return { ...base, soup, extra: extra ?? null, items, ...(photo ? { photo } : {}) };
  } catch (e) {
    return { ...base, error: e instanceof Error ? e.message : 'Chyba scrapeingu' };
  }
}
