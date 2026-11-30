import { chirp } from '../audio';

/**
 * Text read out the way Oma Gertrude talks (docs/STORY.md): letter by letter, one high cluck per syllable, little
 * pauses at punctuation, a higher voice in questions. `skip()` shows everything at once.
 */
export interface Typing {
  skip(): void;
  stop(): void;
  readonly done: boolean;
}

const VOWELS = /[aeiouäöüyAEIOUÄÖÜY]/;
const PAUSE: Record<string, number> = { '.': 260, '!': 260, '?': 260, ',': 140, ':': 160, '…': 320, '–': 140 };

export function typewriter(text: string, onText: (shown: string) => void, opts: { speed?: number; voice?: boolean; pitch?: number; onDone?: () => void } = {}): Typing {
  const speed = opts.speed ?? 32;
  let i = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let done = false;
  let lastChirp = 0;
  const question = (at: number) => {
    const end = text.slice(at).search(/[.!?]/);
    return end >= 0 && text[at + end] === '?';
  };
  const finish = () => {
    done = true;
    clearTimeout(timer);
    onText(text);
    opts.onDone?.();
  };
  const step = () => {
    if (i >= text.length) return finish();
    const ch = text[i]!;
    i++;
    onText(text.slice(0, i));
    // A new syllable starts at a vowel that follows a non-vowel.
    if (opts.voice !== false && VOWELS.test(ch) && !VOWELS.test(text[i - 2] ?? ' ')) {
      const now = performance.now();
      if (now - lastChirp > 85) {
        lastChirp = now;
        // In a question the last words go up, like a real "hm?".
        const toEnd = text.slice(i).search(/[.!?]/);
        chirp(opts.pitch ?? 1, 0.75, question(i) && toEnd >= 0 && toEnd < 12 ? 0.22 : 0);
      }
    }
    timer = setTimeout(step, PAUSE[ch] ?? speed);
  };
  timer = setTimeout(step, 120);
  return {
    skip: () => !done && finish(),
    stop: () => {
      done = true;
      clearTimeout(timer);
    },
    get done() {
      return done;
    },
  };
}
