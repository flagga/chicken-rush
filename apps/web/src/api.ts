/** JSON client for the Laravel API. Cookies carry the session; the JSON content type is our CSRF guard. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init.method ?? 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const fieldErrors = data?.errors ? Object.values(data.errors as Record<string, string[]>).flat().join(' ') : '';
    throw new ApiError(res.status, data?.message && !fieldErrors ? data.message : fieldErrors || data?.message || `Fehler ${res.status}`);
  }
  return data as T;
}

export interface EventInfo {
  name: string;
  state: 'setup' | 'questionnaire' | 'quiz' | 'lobby' | 'racing' | 'finished' | 'published';
  paused: boolean;
  timezone: string;
  eventDate: string | null;
  racePlannedAt: string | null;
  serverTime: string;
  rounds: Array<{ index: number; opensAt: string | null; open: boolean }>;
  /** Open fun race (public part), see FunRaceBanner. */
  funRace: { status: string; levelId: string; count: number } | null;
}

export interface Me {
  id: number;
  name: string;
  coins: number;
  questionnaireSubmitted: boolean;
  eligible: boolean;
  ready: boolean;
  quizRank: number | null;
  correct: number;
  /** Story moments and Oma lines already shown (docs/STORY.md). */
  seen: string[];
  chicken: ChickenLook & { equipment: string[] };
}

/** How a chicken looks to everyone: its name, feather colour and hairstyle. */
export interface ChickenLook {
  chickenName: string;
  color: string;
  hair: string;
}

/** A hatched chicken in the stall (GET /coop): look, start line, pecking order. Nothing private. */
export interface CoopChicken extends ChickenLook {
  id: number;
  name: string;
  ready: boolean;
  rank: number | null;
  correct: number;
  me: boolean;
}

export function formatTime(iso: string | null, timezone: string): string {
  if (!iso) return '–';
  return new Intl.DateTimeFormat('de-AT', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}
