import * as cheerio from 'cheerio';
import { pragueDayIndex } from '../prague-time';
import { fetchText, runScraper } from './run';
import type { MenuItem, ParseResult, Restaurant } from './types';

const NAME = 'Restaurant Kandelábr';
const URL = 'https://www.restaurantkandelabr.cz/poledni-menu/';
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/** Section ids on the page, indexed by JS weekday (0 = Sunday). */
const DAY_SECTION_IDS = [null, 'pondeli', 'utery', 'streda', 'ctvrtek', 'patek', 'sobota'];

/** Fixed sides offered every day; they would only clutter the card. */
const FILLER_RE = /^(Malý zeleninový salát|Obědový dezert)/i;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export function parseKandelabr(html: string, dayIndex: number): ParseResult {
  const id = DAY_SECTION_IDS[dayIndex];
  if (!id) throw new Error('Dnes polední menu není');

  const $ = cheerio.load(html);
  const section = $(`#kdl-lunch-${id}`);
  if (!section.length) throw new Error(`Sekce "${id}" nenalezena`);

  let soup: string | null = null;
  const items: MenuItem[] = [];

  section.find('ul.kdl-list > li').each((_, li) => {
    const name = clean($(li).find('.kdl-name').text());
    const meta = clean($(li).find('.kdl-meta').text());
    const price = clean($(li).find('.kdl-price').text());
    if (!name) return;

    if (/Polévka dne/i.test(meta)) {
      soup ??= name;
      return;
    }
    if (FILLER_RE.test(name) || !/\d+\s*Kč/i.test(price)) return;
    items.push({ name, price });
  });

  if (!soup && items.length === 0) throw new Error('Menu je prázdné');
  return { soup, items };
}

export function scrapeKandelabr(): Promise<Restaurant> {
  return runScraper({
    name: NAME,
    url: URL,
    fetch: () =>
      fetchText(URL, {
        headers: { 'User-Agent': UA, 'Accept-Language': 'cs-CZ,cs;q=0.9' },
      }),
    parse: (html) => parseKandelabr(html, pragueDayIndex()),
  });
}
