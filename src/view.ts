import type { Game, Word } from "./game";

const container = document.querySelector<HTMLElement>("#words")!;
const caret = document.querySelector<HTMLElement>("#caret")!;
const wordElements: HTMLElement[] = [];

export function resetWords() {
  wordElements.length = 0;
  container.replaceChildren(caret);
  container.style.transform = "";
}

export function appendWords(words: Word[]) {
  for (const word of words) {
    if (word.lineStart && wordElements.length > 0) {
      const lineBreak = document.createElement("div");
      lineBreak.className = "break";
      container.append(lineBreak);
    }
    const element = document.createElement("div");
    element.className = "word";
    element.style.marginLeft = `${word.indent}ch`;
    element.append(...charElements(word.text, ""));
    container.append(element);
    wordElements.push(element);
  }
}

export function paintWord(game: Game, index: number) {
  const { text } = game.words[index];
  const typed = game.typed[index] ?? "";
  wordElements[index].replaceChildren(...charElements(text, typed));
  wordElements[index].classList.toggle("error", index < game.index && typed !== text);
}

export function placeCaret(game: Game) {
  const element = wordElements[game.index];
  const next = element.children[game.typed[game.index].length] as HTMLElement | undefined;
  const last = element.lastElementChild as HTMLElement;
  const left = next ? next.offsetLeft : last.offsetLeft + last.offsetWidth;
  caret.style.transform = `translate(${left}px, ${element.offsetTop}px)`;
  container.style.transform = `translateY(${-Math.max(0, element.offsetTop - element.offsetHeight)}px)`;
}

function charElements(text: string, typed: string): HTMLElement[] {
  return Array.from({ length: Math.max(text.length, typed.length) }, (_, i) => {
    const element = document.createElement("span");
    element.textContent = text[i] ?? typed[i];
    if (i < typed.length) element.className = i >= text.length ? "extra" : typed[i] === text[i] ? "correct" : "incorrect";
    return element;
  });
}
