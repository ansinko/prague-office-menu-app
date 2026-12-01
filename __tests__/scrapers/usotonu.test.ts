import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { extractPhotoPosts, pickTodaysPost, toParseResult } from '@/lib/scrapers/usotonu';
import { keepEarlierSuccesses } from '@/lib/scrapers/merge';
import type { Restaurant } from '@/lib/scrapers/types';

// Trimmed from the Relay JSON Facebook renders for crawlers on facebook.com/USotonu.
const html = readFileSync(join(__dirname, '../fixtures/usotonu-facebook.html'), 'utf-8');

describe('extractPhotoPosts', () => {
  it('reads photo posts newest first with unescaped photo URLs', () => {
    const posts = extractPhotoPosts(html);
    expect(posts.map((p) => p.postId)).toEqual([
      '1811006303862379',
      '1805042007792142',
      '1801356014827408',
    ]);
    expect(posts[0].createdAt.toISOString()).toBe('2026-12-01T06:41:42.000Z');
    expect(posts[0].photoUrl).toBe(
      'https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=1811006260529050',
    );
  });

  it('returns nothing for the logged-out shell without posts', () => {
    expect(extractPhotoPosts('<html><body>Přihlásit se</body></html>')).toEqual([]);
  });
});

describe('pickTodaysPost', () => {
  const posts = extractPhotoPosts(html);

  it("picks the post from today's Prague date", () => {
    expect(pickTodaysPost(posts, new Date('2026-12-01T09:00:00Z'))?.postId).toBe('1811006303862379');
  });

  it('returns null before today’s menu is posted', () => {
    expect(pickTodaysPost(posts, new Date('2026-12-02T05:00:00Z'))).toBeNull();
  });
});

describe('toParseResult', () => {
  it('joins soups and normalises prices', () => {
    expect(
      toParseResult({
        isLunchMenu: true,
        soups: [{ name: 'Kuřecí vývar', price: '48' }, { name: 'Frankfurtská', price: '50' }],
        items: [{ name: 'Hovězí chilli con carne, jasmínová rýže', price: '148.' }],
      }),
    ).toEqual({
      soup: 'Kuřecí vývar / Frankfurtská',
      items: [{ name: 'Hovězí chilli con carne, jasmínová rýže', price: '148 Kč' }],
    });
  });

  it('rejects a photo that is not a lunch menu', () => {
    expect(() => toParseResult({ isLunchMenu: false, soups: [], items: [] })).toThrow();
  });
});

describe('keepEarlierSuccesses', () => {
  const r = (name: string, error: string | null): Restaurant => ({
    name, slug: name, url: '', soup: null, extra: null,
    items: error ? [] : [{ name: 'x', price: '1 Kč' }], error,
  });

  it('keeps a same-day success when the rerun fails', () => {
    const merged = keepEarlierSuccesses(
      [r('A', 'HTTP 403'), r('B', null)],
      { date: '2026-12-01', restaurants: [r('A', null), r('B', 'old')] },
      '2026-12-01',
    );
    expect(merged.map((x) => x.error)).toEqual([null, null]);
  });

  it('ignores results from another day', () => {
    const merged = keepEarlierSuccesses(
      [r('A', 'HTTP 403')],
      { date: '2026-11-30', restaurants: [r('A', null)] },
      '2026-12-01',
    );
    expect(merged[0].error).toBe('HTTP 403');
  });
});
