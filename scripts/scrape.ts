import { put } from '@vercel/blob';
import { pragueIsoDate } from '../lib/prague-time';
import { scrapeKrusovicka } from '../lib/scrapers/krusovicka';
import { scrapeKandelabr } from '../lib/scrapers/kandelabr';
import { scrapeUsmrtaka } from '../lib/scrapers/usmrtaka';
import { scrapeUsotonu } from '../lib/scrapers/usotonu';
import { fetchPreviousMenu, keepEarlierSuccesses } from '../lib/scrapers/merge';
import { LATEST_MENU_URL } from '../lib/menu';

async function main() {
  const date = pragueIsoDate();
  const fresh = await Promise.all([
    scrapeKrusovicka(),
    scrapeKandelabr(),
    scrapeUsmrtaka(),
    scrapeUsotonu(),
  ]);
  const previous = await fetchPreviousMenu(`${LATEST_MENU_URL}?t=${Date.now()}`);
  const restaurants = keepEarlierSuccesses(fresh, previous, date);
  for (const r of restaurants) {
    console.log(`${r.error ? '!' : '✓'} ${r.name}: ${r.error ?? `${r.items.length} items`}`);
  }
  const payload = JSON.stringify({ date, restaurants }, null, 2);

  for (const pathname of [`menu/${date}.json`, 'menu/latest.json']) {
    const blob = await put(pathname, payload, {
      access: 'public',
      contentType: 'application/json',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 300,
    });
    console.log(`✓ ${pathname} → ${blob.url}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
