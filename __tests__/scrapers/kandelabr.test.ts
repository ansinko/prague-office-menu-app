import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parseKandelabr } from '@/lib/scrapers/kandelabr';

const fixture = readFileSync(join(__dirname, '../fixtures/kandelabr.html'), 'utf-8');

describe('parseKandelabr', () => {
  it("parses Monday's soup and mains", () => {
    const result = parseKandelabr(fixture, 1);
    expect(result.soup).toBe('Bramborová s houbami a zeleninou');
    expect(result.items[0]).toEqual({
      name: 'Pondělní speciál – quesadilla, křupavá tortilla s rozpuštěným sýrem a mletým masem',
      price: '185 Kč',
    });
    expect(result.items).toHaveLength(6);
  });

  it('picks the section for the given weekday only', () => {
    const tuesday = parseKandelabr(fixture, 2);
    expect(tuesday.soup).toBe('Tradiční kulajda s houbami, vejcem a bramborami');
    expect(tuesday.items.some((i) => i.name.includes('quesadilla'))).toBe(false);
  });

  it('drops the daily salad and dessert filler', () => {
    const result = parseKandelabr(fixture, 3);
    expect(result.items.some((i) => /salát s vinaigrettem|dezert/i.test(i.name))).toBe(false);
  });

  it('throws on Sunday', () => {
    expect(() => parseKandelabr(fixture, 0)).toThrow();
  });
});
