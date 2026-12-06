export type Word = { text: string; lineStart: boolean; indent: number };

export type Mode = "timed" | "completion";

export type Game = {
  mode: Mode;
  words: Word[];
  typed: string[];
  index: number;
  startedAt: number | null;
  finishedAt: number | null;
  keystrokes: number;
  correctKeystrokes: number;
};

export type Result = { wpm: number; raw: number; accuracy: number; seconds: number };

export const TIMED_SECONDS = 30;
export const COMPLETION_WORDS = 50;

const MAX_EXTRA_CHARS = 8;

export function createGame(mode: Mode, words: Word[]): Game {
  return {
    mode,
    words,
    typed: [""],
    index: 0,
    startedAt: null,
    finishedAt: null,
    keystrokes: 0,
    correctKeystrokes: 0,
  };
}

export function typeChar(game: Game, char: string, now: number) {
  if (game.finishedAt !== null) return;
  const { text } = game.words[game.index];
  const typed = game.typed[game.index];
  const isLast = game.mode === "completion" && game.index === game.words.length - 1;

  if (char === " " || char === "\n") {
    if (typed === "") return;
    game.keystrokes++;
    if (typed === text) game.correctKeystrokes++;
    game.index++;
    if (isLast) finish(game, now);
    else game.typed.push("");
    return;
  }

  if (typed.length >= text.length + MAX_EXTRA_CHARS) return;
  game.startedAt ??= now;
  game.keystrokes++;
  if (text[typed.length] === char) game.correctKeystrokes++;
  game.typed[game.index] = typed + char;
  if (isLast && typed + char === text) finish(game, now);
}

export function deleteChar(game: Game) {
  if (game.finishedAt !== null) return;
  if (game.typed[game.index] === "") stepBack(game);
  else game.typed[game.index] = game.typed[game.index].slice(0, -1);
}

export function deleteWord(game: Game) {
  if (game.finishedAt !== null) return;
  if (game.typed[game.index] === "") stepBack(game);
  game.typed[game.index] = "";
}

export function finish(game: Game, now: number) {
  game.finishedAt = now;
}

export function getResult(game: Game): Result {
  const seconds = ((game.finishedAt ?? 0) - (game.startedAt ?? 0)) / 1000;
  let correctChars = 0;
  let rawChars = 0;
  game.typed.forEach((typed, i) => {
    const { text } = game.words[i];
    const done = i < game.index;
    const length = typed.length + (done ? 1 : 0);
    rawChars += length;
    if (done ? typed === text : text.startsWith(typed)) correctChars += length;
  });
  const toWpm = (chars: number) => Math.round((chars / 5) * (60 / seconds));
  return {
    wpm: toWpm(correctChars),
    raw: toWpm(rawChars),
    accuracy: Math.round((game.correctKeystrokes / game.keystrokes) * 100),
    seconds: Math.round(seconds * 10) / 10,
  };
}

function stepBack(game: Game) {
  if (game.index === 0) return;
  game.typed.pop();
  game.index--;
}
