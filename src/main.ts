import "./style.css";
import { type Content, type Format, loadContent } from "./content";
import { importFiles, listGroups, removeGroup } from "./files";
import {
  COMPLETION_WORDS,
  type Game,
  type Mode,
  TIMED_SECONDS,
  createGame,
  deleteChar,
  deleteWord,
  finish,
  getResult,
  typeChar,
} from "./game";
import { appendWords, paintWord, placeCaret, resetWords } from "./view";

type Settings = { format: Format; mode: Mode };

const SETTINGS_KEY = "type-type:settings";
const BEST_KEY = "type-type:best";
const SENTINEL = "-";
const TIMED_BATCH = 100;
const RESULTS_GRACE_MS = 600;
const WORD_DELETES = new Set(["deleteWordBackward", "deleteSoftLineBackward", "deleteHardLineBackward"]);
const CARET_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

const input = element<HTMLTextAreaElement>("#input");
const test = element("#test");
const results = element("#results");
const filesPanel = element("#files");
const filesStatus = element("#files-status");
const filesList = element("#files-list");
const filePicker = element<HTMLInputElement>("#file-picker");
const folderPicker = element<HTMLInputElement>("#folder-picker");
const settingButtons = document.querySelectorAll<HTMLButtonElement>("[data-format], [data-mode]");

const settings: Settings = {
  format: "words",
  mode: "timed",
  ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}"),
};
let game: Game | null = null;
let content: Content | null = null;
let seen = SENTINEL;
let timer = 0;
let run = 0;
let resultsShownAt = 0;

for (const button of settingButtons) {
  button.addEventListener("click", () => {
    Object.assign(settings, button.dataset);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    restart();
  });
}

input.addEventListener("input", onInput);
input.addEventListener("compositionend", () => setTimeout(resetInput));
input.addEventListener("paste", (event) => event.preventDefault());
input.addEventListener("focus", () => test.classList.remove("blurred"));
input.addEventListener("blur", () => test.classList.add("blurred"));
element("#viewport").addEventListener("click", () => input.focus());
element("#next").addEventListener("click", restart);
element("#add-files").addEventListener("click", () => filePicker.click());
element("#add-folder").addEventListener("click", () => folderPicker.click());
filePicker.addEventListener("change", () => addFiles(filePicker));
folderPicker.addEventListener("change", () => addFiles(folderPicker));
document.addEventListener("keydown", onKeyDown);
window.addEventListener("resize", () => {
  if (game && !test.hidden) placeCaret(game);
});

if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");

restart();

function element<T extends HTMLElement = HTMLElement>(selector: string): T {
  return document.querySelector<T>(selector)!;
}

async function restart() {
  const current = ++run;
  clearInterval(timer);
  timer = 0;
  game = null;
  for (const button of settingButtons) {
    const { format, mode } = button.dataset;
    button.setAttribute("aria-pressed", String(format === settings.format || mode === settings.mode));
  }
  document.body.dataset.format = settings.format;
  filesPanel.hidden = settings.format !== "files";
  if (!filesPanel.hidden) await renderFiles();
  const loaded = await loadContent(settings.format);
  if (current !== run) return;

  content = loaded;
  results.hidden = true;
  test.hidden = !content;
  resetWords();
  resetInput();
  if (!content) return;
  game = createGame(settings.mode, content.take(settings.mode === "timed" ? TIMED_BATCH : COMPLETION_WORDS));
  appendWords(game.words);
  element("#label").textContent = content.label;
  renderProgress();
  placeCaret(game);
  input.focus();
}

function onInput(event: Event) {
  const { inputType, isComposing } = event as InputEvent;
  const value = input.value;
  const previous = seen;
  if (isComposing) seen = value;
  else resetInput();
  if (!game || game.finishedAt !== null) return;

  const from = game.index;
  if (WORD_DELETES.has(inputType)) {
    deleteWord(game);
  } else {
    let shared = 0;
    while (shared < previous.length && previous[shared] === value[shared]) shared++;
    for (let i = previous.length; i > shared; i--) deleteChar(game);
    for (const char of value.slice(shared)) typeChar(game, char, performance.now());
  }
  update(game, from);
}

function resetInput() {
  input.value = SENTINEL;
  seen = SENTINEL;
}

async function addFiles(picker: HTMLInputElement) {
  const files = [...(picker.files ?? [])];
  picker.value = "";
  const added = await importFiles(files).catch(() => null);
  await restart();
  const skipped = files.length - (added ?? 0);
  filesStatus.textContent +=
    added === null
      ? " (could not store those files, browser storage may be full)"
      : ` (added ${added}${skipped > 0 ? `, skipped ${skipped} that are not usable text` : ""})`;
}

function onKeyDown(event: KeyboardEvent) {
  const isTyping = event.target === input || event.target === document.body;
  const isNext = event.key === "Enter" && !results.hidden && performance.now() - resultsShownAt > RESULTS_GRACE_MS;
  if (event.key === "Escape" || (isTyping && (event.key === "Tab" || isNext))) {
    event.preventDefault();
    restart();
  } else if (event.target === input) {
    if (CARET_KEYS.has(event.key) || ((event.metaKey || event.ctrlKey) && event.key === "a")) event.preventDefault();
  } else if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
    input.focus();
  }
}

async function renderFiles() {
  const groups = await listGroups();
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  filesStatus.textContent =
    total === 0
      ? "nothing stored yet. files stay in this browser and each test starts at a random spot in one of them."
      : `${total} ${total === 1 ? "file" : "files"} stored in this browser`;
  filesList.replaceChildren(
    ...groups.map(({ name, count }) => {
      const item = document.createElement("li");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `Remove ${name}`);
      remove.addEventListener("click", async () => {
        await removeGroup(name);
        restart();
      });
      item.append(count === 1 ? name : `${name}/ (${count})`, remove);
      return item;
    }),
  );
}

function renderProgress() {
  if (!game) return;
  const elapsed = game.startedAt === null ? 0 : (performance.now() - game.startedAt) / 1000;
  element("#progress").textContent =
    game.mode === "timed"
      ? String(Math.max(0, Math.ceil(TIMED_SECONDS - elapsed)))
      : `${Math.min(game.index, game.words.length)}/${game.words.length}`;
}

function update(game: Game, from: number) {
  if (content && game.mode === "timed" && game.words.length - game.index < TIMED_BATCH / 2) {
    const more = content.take(TIMED_BATCH / 2);
    game.words.push(...more);
    appendWords(more);
  }
  const last = Math.min(Math.max(from, game.index), game.words.length - 1);
  for (let i = Math.min(from, game.index); i <= last; i++) paintWord(game, i);
  if (game.finishedAt !== null) {
    showResults(game);
    return;
  }
  placeCaret(game);
  renderProgress();
  if (game.mode === "timed" && game.startedAt !== null && timer === 0) timer = window.setInterval(tick, 100);
}

function showResults(game: Game) {
  clearInterval(timer);
  timer = 0;
  const result = getResult(game);
  const key = `${settings.format}:${settings.mode}`;
  const best: Record<string, number> = JSON.parse(localStorage.getItem(BEST_KEY) ?? "{}");
  const isBest = result.wpm > (best[key] ?? 0);
  if (isBest) {
    best[key] = result.wpm;
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  }
  element("#result-wpm").textContent = String(result.wpm);
  element("#result-accuracy").textContent = `${result.accuracy}%`;
  element("#result-raw").textContent = String(result.raw);
  element("#result-time").textContent = `${result.seconds}s`;
  element("#result-best").textContent = isBest ? "new best" : String(best[key] ?? 0);
  test.hidden = true;
  results.hidden = false;
  resultsShownAt = performance.now();
}

function tick() {
  if (!game || game.startedAt === null) return;
  const end = game.startedAt + TIMED_SECONDS * 1000;
  if (performance.now() >= end) {
    finish(game, end);
    showResults(game);
    return;
  }
  renderProgress();
}
