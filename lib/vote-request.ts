export type VoteRequestBody =
  | { officeId: string; name: string; restaurant: string | null }
  | { officeId: string; rename: { from: string; to: string } };

export type VoteRequestResult =
  | { ok: true; votes: Record<string, string> }
  | { ok: false; error: string };

const SAVE_ERROR = 'Hlas se nepodařilo uložit. Zkus to znovu.';
const RATE_LIMIT_ERROR = 'Příliš mnoho hlasů za minutu. Zkus to za chvíli.';

export async function postVotes(body: VoteRequestBody): Promise<VoteRequestResult> {
  try {
    const res = await fetch('/api/votes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status === 429) return { ok: false, error: RATE_LIMIT_ERROR };
    if (!res.ok) return { ok: false, error: SAVE_ERROR };
    const { votes } = (await res.json()) as { votes: Record<string, string> };
    return { ok: true, votes };
  } catch {
    return { ok: false, error: SAVE_ERROR };
  }
}
