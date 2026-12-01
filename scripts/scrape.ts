import { put } from '@vercel/blob';
import { pragueIsoDate } from '../lib/prague-time';
import { fetchMenuFile, scrapeAll } from '../lib/scrapers';
import { LATEST_MENU_URL } from '../lib/menu';

async function main() {
  const date = pragueIsoDate();
  const restaurants = await scrapeAll(await fetchMenuFile(LATEST_MENU_URL), date);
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
