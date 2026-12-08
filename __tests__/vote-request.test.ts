import { afterEach, describe, it, expect, vi } from 'vitest';
import { postVotes } from '@/lib/vote-request';

function stubFetch(impl: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(impl));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('postVotes', () => {
  it('returns the server votes when the write succeeds', async () => {
    stubFetch(async () => Response.json({ votes: { Andrej: 'u_smrtaka' } }));
    await expect(
      postVotes({ officeId: 'mocha', name: 'Andrej', restaurant: 'u_smrtaka' }),
    ).resolves.toEqual({ ok: true, votes: { Andrej: 'u_smrtaka' } });
  });

  it('reports a save error when the server fails', async () => {
    stubFetch(async () => new Response('Internal Server Error', { status: 500 }));
    await expect(
      postVotes({ officeId: 'mocha', name: 'Andrej', restaurant: 'u_smrtaka' }),
    ).resolves.toEqual({ ok: false, error: 'Hlas se nepodařilo uložit. Zkus to znovu.' });
  });

  it('reports a rate-limit error on HTTP 429', async () => {
    stubFetch(async () => Response.json({ error: 'Rate limit' }, { status: 429 }));
    await expect(
      postVotes({ officeId: 'mocha', name: 'Andrej', restaurant: 'u_smrtaka' }),
    ).resolves.toEqual({ ok: false, error: 'Příliš mnoho hlasů za minutu. Zkus to za chvíli.' });
  });

  it('reports a save error when the network request throws', async () => {
    stubFetch(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(
      postVotes({ officeId: 'mocha', name: 'Andrej', restaurant: 'u_smrtaka' }),
    ).resolves.toEqual({ ok: false, error: 'Hlas se nepodařilo uložit. Zkus to znovu.' });
  });
});
