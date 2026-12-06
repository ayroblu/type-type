import type { Word } from "./game";

const MAX_WORD_LENGTH = 30;
const MAX_INDENT = 16;

const REPLACEMENTS: [RegExp, string][] = [
  [/\r\n?/g, "\n"],
  [/\t/g, "  "],
  [/[\u2018\u2019\u201A\u2032]/g, "'"],
  [/[\u201C\u201D\u201E\u2033]/g, '"'],
  [/\u2014/g, " - "],
  [/[\u2010-\u2013\u2212]/g, "-"],
  [/\u2026/g, "..."],
  [/[\u00A0\u2000-\u200A\u202F\u3000]/g, " "],
  [/[\u200B-\u200D\u2060\uFEFF]/g, ""],
];

export function parseText(text: string): Word[] {
  const normalized = REPLACEMENTS.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), text);
  return normalized.split("\n").flatMap((line) => {
    const indent = Math.min(line.length - line.trimStart().length, MAX_INDENT);
    return line
      .split(/\s+/)
      .filter((token) => token !== "" && token.length <= MAX_WORD_LENGTH)
      .map((token, i) => ({ text: token, lineStart: i === 0, indent: i === 0 ? indent : 0 }));
  });
}
