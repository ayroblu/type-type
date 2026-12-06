import { passages } from "./data/passages";
import { phrases } from "./data/phrases";
import { words } from "./data/words";
import { listPaths, readFile } from "./files";
import type { Word } from "./game";
import { parseText } from "./text";

export type Format = "words" | "phrases" | "text" | "files";

export type Content = {
  label: string;
  take: (count: number) => Word[];
};

const BOUNDARY_SLACK = 10;
const SENTENCE_END = /[.!?]["')\]]?$/;
const ABBREVIATION = /^(Mr|Mrs|Ms|Dr|St|vs|etc)\.$/;

export async function loadContent(format: Format): Promise<Content | null> {
  switch (format) {
    case "words":
      return { label: "", take: takeWords };
    case "phrases":
      return phraseContent();
    case "text": {
      const passage = pick(passages);
      return excerptContent(passage.title, passage.text);
    }
    case "files": {
      const paths = await listPaths();
      if (paths.length === 0) return null;
      const path = pick(paths);
      return excerptContent(path, await readFile(path));
    }
  }
}

function takeWords(count: number): Word[] {
  const taken: string[] = [];
  while (taken.length < count) {
    const word = pick(words);
    if (word !== taken.at(-1)) taken.push(word);
  }
  return taken.map((text) => ({ text, lineStart: false, indent: 0 }));
}

function phraseContent(): Content {
  let remaining: string[] = [];
  return {
    label: "",
    take(count) {
      const taken: Word[] = [];
      while (true) {
        if (remaining.length === 0) remaining = [...phrases];
        const i = Math.floor(Math.random() * remaining.length);
        const phrase = parseText(remaining[i]);
        if (taken.length + phrase.length - count > count - taken.length) return taken;
        remaining.splice(i, 1);
        taken.push(...phrase);
      }
    },
  };
}

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function excerptContent(label: string, text: string): Content {
  const all = parseText(text);
  const starts = all.flatMap((word, i) => (word.lineStart || endsSentence(all[i - 1]) ? [i] : []));
  const at = (i: number) => all[i % all.length];
  let position = pick(starts);
  return {
    label,
    take(count) {
      const lengths = Array.from({ length: BOUNDARY_SLACK * 2 + 1 }, (_, i) => count - BOUNDARY_SLACK + i)
        .filter((length) => at(position + length).lineStart || endsSentence(at(position + length - 1)))
        .sort((a, b) => Math.abs(a - count) - Math.abs(b - count));
      const taken = Array.from({ length: lengths[0] ?? count }, (_, i) => at(position + i));
      position = (position + taken.length) % all.length;
      return taken;
    },
  };
}

function endsSentence(word: Word): boolean {
  return SENTENCE_END.test(word.text) && !ABBREVIATION.test(word.text);
}
