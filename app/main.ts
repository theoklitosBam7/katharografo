import '@fontsource-variable/commissioner/full.css';
import './style.css';
import { rewrite, type Convert } from '../src/conversion.ts';
import { emptyDraft, openRun, pickSpelling, replace, type Draft } from './draft.ts';
import { loadConverter } from './load.ts';
import { keepOffline, offerInstall, takeSharedText } from './offline.ts';
import { startSettings } from './settings.ts';
import licencesUrl from './packed/licences.txt?url';
import {
  applyChoices,
  findSpellings,
  guessSpellings,
  readSpellings,
  remember,
  toRemember,
  writeSpellings,
  type ShownWord,
  type Spellings,
} from './spellings.ts';
import {
  keepsDraft,
  loadDraft,
  loadShowTyped,
  loadSpellings,
  saveDraft,
  saveShowTyped,
  saveSpellings,
} from './storage.ts';
import { strings, type Language } from './strings.ts';

/** A stretch of text on the page, with its position in the draft. */
interface Piece {
  element: HTMLElement;
  start: number;
  end: number;
}

/** The state before a change. It holds the spellings only when the change touched them. */
interface UndoStep {
  draft: Draft;
  spellings?: Spellings;
}

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const sheet = find('sheet');
const page = find('page');
const textBox = find('text');
const typing = find('typing');
const input = find<HTMLInputElement>('input');
const picker = find('picker');
const examples = find('examples');
const marks = find('marks');
const status = find('status');
const retryButton = find<HTMLButtonElement>('retry');
const showTyped = find<HTMLInputElement>('show-typed');
const undoButton = find<HTMLButtonElement>('undo');
const clearButton = find<HTMLButtonElement>('clear');
const checkButton = find<HTMLButtonElement>('check');
const spellingsSearch = find<HTMLInputElement>('spellings-search');
const moreButton = find<HTMLButtonElement>('spellings-more');
const exportButton = find<HTMLButtonElement>('export');
const importFile = find<HTMLInputElement>('import-file');
const filesStatus = find('files-status');
const shareButton = find<HTMLButtonElement>('share');
const copyButton = find<HTMLButtonElement>('copy');

const MOST_UNDO_STEPS = 200;
/** A longer list would push the rest of the page far down. */
const NEWEST_SPELLINGS = 5;
const MORE_SPELLINGS = 20;

const EXAMPLES = [
  { typed: 'thelo na pao sti thalassa', note: 'greeklish' },
  { typed: 'που εισαι τωρα; σε περιμενω', note: 'accents' },
  { typed: 'avrio pame sinema me ton Spanoulh', note: 'name' },
] as const;

/** On a phone, a focus in the text opens the keyboard, so there we wait until the person asks for it. */
const opensNoKeyboard = matchMedia('(pointer: fine)').matches;

let convert: Convert = text => ({ text, words: [], questionMarks: [] });
let loading: 'loading' | 'ready' | 'failed' = 'loading';
let language: Language = 'el';
let spellings = loadSpellings();
let mostShownSpellings = NEWEST_SPELLINGS;
let areSpellingsSaved = true;
let draft = loadDraft();
const undoSteps: UndoStep[] = [];
/** Whether the word in the input has changed since we opened it. One word is one undo step. */
let changed = false;

let words: ShownWord[] = [];
let questionMarks: number[] = [];
let pieces: Piece[] = [];
let openWord: ShownWord | null = null;
/** Whether the picker goes on to the next doubtful word after a choice. */
let checking = false;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text: string) {
  const created = document.createElement(tag);
  created.className = className;
  created.textContent = text;
  return created;
}

const pieceOf = (word: ShownWord) => pieces.find(({ start, end }) => start === word.start && end === word.end);
const isTyping = () => document.activeElement === input;
/** While the person types, their word is in the input. Otherwise the page shows it in Greek like the others. */
const hiddenRun = () => (isTyping() ? { from: draft.from, to: draft.to } : { from: draft.to, to: draft.to });
const doubtfulWords = () => {
  const run = hiddenRun();
  return words.filter(word => word.doubtful && (word.end <= run.from || word.start >= run.to));
};

// Showing the draft

function showWord(word: ShownWord): HTMLElement {
  const t = strings[language];
  const button = element('button', 'word', word.output);
  button.type = 'button';
  button.dataset.typed = word.typed;
  if (word.doubtful) button.classList.add('doubtful');
  if (word.output === word.typed) button.classList.add('kept');
  if (/[a-z]/i.test(word.output)) button.classList.add('latin');
  button.setAttribute('aria-label', word.doubtful ? `${word.output}, ${t.wordToCheck}` : word.output);
  return button;
}

/** Shows the text between two positions. Each line break is a piece, so that a click can find an empty line. */
function showBetween(from: number, to: number): Piece[] {
  const shown: Piece[] = [];
  const addGap = (start: number, end: number): void => {
    let at = start;
    for (const part of draft.text.slice(start, end).split(/(\n)/)) {
      if (!part) continue;
      const marks = questionMarks.filter(mark => mark >= at && mark < at + part.length);
      const text = rewrite(
        part,
        [],
        marks.map(mark => mark - at),
      );
      shown.push({ element: element('span', 'gap', text), start: at, end: at + part.length });
      at += part.length;
    }
  };
  let at = from;
  for (const word of words) {
    if (word.start < from || word.end > to) continue;
    addGap(at, word.start);
    shown.push({ element: showWord(word), start: word.start, end: word.end });
    at = word.end;
  }
  addGap(at, to);
  return shown;
}

/** Keeps two words with only an apostrophe between them, as in σ'αγαπώ, on the same line. */
function joinAtApostrophes(shown: Piece[]): HTMLElement[] {
  const joined: HTMLElement[] = [];
  for (const { element: part } of shown) {
    const last = joined.at(-1);
    if (/^['’]$/.test(part.textContent) && last?.matches('.word, .joined')) {
      const pair = element('span', 'joined', '');
      pair.append(last, part);
      joined[joined.length - 1] = pair;
    } else if (last?.matches('.joined') && /^['’]$/.test(last.lastElementChild!.textContent)) {
      last.append(part);
    } else {
      joined.push(part);
    }
  }
  return joined;
}

function render(): void {
  closePicker();
  const conversion = convert(draft.text);
  words = applyChoices(draft.text, conversion.words, draft.picks, spellings);
  questionMarks = conversion.questionMarks;
  const run = hiddenRun();
  const before = showBetween(0, run.from);
  const after = showBetween(run.to, draft.text.length);
  while (typing.previousSibling) typing.previousSibling.remove();
  while (typing.nextSibling) typing.nextSibling.remove();
  typing.before(...joinAtApostrophes(before));
  typing.after(...joinAtApostrophes(after));
  pieces = [...before, ...after];
  textBox.classList.toggle('empty', draft.text === '');
  textBox.classList.toggle('resting', !isTyping());
  showInput(isTyping() ? draft.text.slice(draft.from, draft.to) : '');
  showStatus();
  showMarks();
  saveDraft(draft);
}

/** Puts a red mark in the margin next to each line that has a word to check, as a teacher does. */
function showMarks(): void {
  const t = strings[language];
  const top = page.getBoundingClientRect().top;
  const lines = new Map<number, ShownWord>();
  for (const word of doubtfulWords()) {
    const box = pieceOf(word)?.element.getBoundingClientRect();
    if (!box) continue;
    const line = Math.round(box.top - top);
    if (!lines.has(line)) lines.set(line, word);
  }
  marks.replaceChildren(
    ...[...lines].map(([line, word]) => {
      // The words themselves and the check button do the same for a keyboard or a screen reader.
      const mark = element('button', 'mark', t.mark);
      mark.type = 'button';
      mark.tabIndex = -1;
      mark.title = t.markHelp;
      mark.setAttribute('aria-hidden', 'true');
      mark.style.top = `${line}px`;
      mark.onclick = event => {
        // For the page, a click outside the words means that the person wants to type there.
        event.stopPropagation();
        startChecking(word);
      };
      return mark;
    }),
  );
}

/** Shows how the typed words between two positions turn into Greek, one after the other. */
function showWriting(from: number, to: number): void {
  const written = pieces.filter(
    ({ element, start, end }) => element.matches('.word:not(.kept)') && start >= from && end <= to,
  );
  for (const [order, { element }] of written.entries()) {
    element.style.setProperty('--order', String(Math.min(order, 12)));
    element.classList.add('written');
  }
}

function showExamples(): void {
  const t = strings[language];
  find('examples-title').textContent = t.examples;
  find('examples-list').replaceChildren(
    ...EXAMPLES.map(({ typed, note }) => {
      const item = element('li', '', '');
      const button = element('button', '', typed);
      button.type = 'button';
      button.append(element('small', '', t.exampleNotes[note]));
      button.onclick = event => {
        event.stopPropagation();
        keepForUndo();
        // The space ends the last word, so that it also turns into Greek.
        const text = `${typed} `;
        draft = replace(emptyDraft, 0, 0, text);
        if (opensNoKeyboard) typeAt(text.length);
        else render();
        showWriting(0, text.length);
      };
      item.append(button);
      return item;
    }),
  );
}

function showInput(value: string): void {
  if (input.value !== value) input.value = value;
  input.placeholder = draft.text === '' ? strings[language].placeholder : '';
  // The wrapper holds a hidden copy of the value, which gives the input its width.
  typing.dataset.value = value || input.placeholder;
}

/** Safari drops a click when the label is written again between mouse down and mouse up, as happens on blur. */
function showLabel(button: HTMLElement, label: string): void {
  if (button.textContent !== label) button.textContent = label;
}

function showStatus(message?: string): void {
  const t = strings[language];
  const count = doubtfulWords().length;
  const usual = draft.text.trim() === '' ? t.empty : count ? t.toCheck(count) : t.nothingToCheck;
  const ready = message ?? usual;
  status.textContent = { loading: t.loading, failed: t.loadFailed, ready }[loading];
  retryButton.hidden = loading !== 'failed';
  checkButton.hidden = count === 0 || loading !== 'ready';
  examples.hidden = draft.text !== '';
  copyButton.disabled = shareButton.disabled = draft.text.trim() === '' || loading !== 'ready';
  showLabel(copyButton, t.copy);
  const canRestore = draft.text === '' && Boolean(undoSteps.at(-1)?.draft.text);
  showLabel(find('undo-label'), canRestore ? t.restore : t.undo);
  undoButton.classList.toggle('restores', canRestore);
  undoButton.disabled = undoSteps.length === 0;
  clearButton.disabled = draft.text === '';
}

function showSpellings(): void {
  const t = strings[language];
  filesStatus.textContent = '';
  exportButton.disabled = spellings.size === 0;
  const isLong = spellings.size > NEWEST_SPELLINGS;
  if (!isLong) spellingsSearch.value = '';
  spellingsSearch.hidden = !isLong;
  const isSearch = spellingsSearch.value.trim() !== '';
  const found = findSpellings(spellings, spellingsSearch.value);
  const shown = found.slice(0, mostShownSpellings);
  const left = found.length - shown.length;
  find('spellings-count').textContent = spellings.size ? String(spellings.size) : '';
  find('spellings-none').textContent = isSearch && !found.length ? t.notFound : '';
  find('spellings-unsaved').textContent = areSpellingsSaved || !spellings.size ? '' : t.unsaved;
  moreButton.hidden = left === 0 && (isSearch || !isLong);
  moreButton.textContent = left ? t.showMore(Math.min(left, MORE_SPELLINGS)) : t.showNewest;
  find('spellings').replaceChildren(
    ...shown.map(([typed, spelling], index) => {
      const item = element('li', '', '');
      item.append(element('span', '', typed), element('span', '', spelling));
      const forget = element('button', 'forget', '×');
      forget.setAttribute('aria-label', t.forget(typed, spelling));
      forget.onclick = () => {
        keepForUndo({ draft, spellings: new Map(spellings) });
        spellings.delete(typed);
        areSpellingsSaved = saveSpellings(spellings);
        showSpellings();
        render();
        // The button is gone, so the focus goes to the one that took its place. The page must not move.
        const buttons = document.querySelectorAll<HTMLButtonElement>('.forget');
        const next = buttons[Math.min(index, buttons.length - 1)] ?? find('spellings-title');
        next.focus({ preventScroll: true });
      };
      item.append(forget);
      return item;
    }),
  );
}

function showLanguage(): void {
  const t = strings[language];
  const texts = {
    tagline: t.tagline,
    'show-typed-label': t.showTyped,
    retry: t.retry,
    check: t.check,
    'clear-label': t.clear,
    'share-label': t.share,
    'spellings-name': t.spellings,
    'spellings-help': t.spellingsHelp,
    'files-title': t.files,
    export: t.export,
    import: t.import,
    private: keepsDraft() ? t.private : `${t.private} ${t.textGoesAway}`,
    offline: t.offline,
    install: t.install,
    accuracy: t.accuracy,
    credits: t.credits,
    'credit-dictionary': t.creditDictionary,
    'credit-changed': t.creditChanged,
    'credit-counts': t.creditCounts,
    'credit-font': t.creditFont,
    licences: t.licences,
    source: t.source,
  };
  for (const [id, text] of Object.entries(texts)) find(id).textContent = text;
  // A narrow page shows these controls without their names.
  find('show-typed-tool').title = t.showTyped;
  undoButton.title = t.undo;
  clearButton.title = t.clear;
  shareButton.title = t.share;
  sheet.setAttribute('aria-label', t.sheet);
  picker.setAttribute('aria-label', t.picker);
  input.setAttribute('aria-label', t.input);
  spellingsSearch.placeholder = t.search;
  spellingsSearch.setAttribute('aria-label', t.search);
  showSpellings();
  showExamples();
  render();
}

// Changing the draft

function keepForUndo(step: UndoStep = { draft }): void {
  undoSteps.push(step);
  if (undoSteps.length > MOST_UNDO_STEPS) undoSteps.shift();
}

/** Opens the word at a position for typing and puts the caret there. */
function typeAt(position: number): void {
  draft = openRun(draft, position);
  changed = false;
  input.focus({ preventScroll: true });
  render();
  const caret = Math.max(0, Math.min(position - draft.from, input.value.length));
  input.setSelectionRange(caret, caret);
  typing.scrollIntoView({ block: 'nearest' });
}

function insert(from: number, to: number, text: string): void {
  if (!changed) keepForUndo();
  const openFrom = Math.min(draft.from, from);
  draft = replace(draft, from, to, text);
  typeAt(from + text.length);
  if (text) showWriting(openFrom, from + text.length);
}

function undo(): void {
  const previous = undoSteps.pop();
  if (!previous) return;
  draft = previous.draft;
  if (previous.spellings) {
    spellings = previous.spellings;
    areSpellingsSaved = saveSpellings(spellings);
    showSpellings();
  }
  if (opensNoKeyboard || isTyping()) typeAt(draft.to);
  else render();
}

function readInput(): void {
  const { from, to } = draft;
  const { value } = input;
  if (value === draft.text.slice(from, to)) return;
  const previous = draft;
  draft = replace(draft, from, to, value);
  if (!changed) keepForUndo({ draft: previous });
  changed = true;
  if (/\s/.test(value)) {
    typeAt(from + (input.selectionStart ?? value.length));
    showWriting(from, from + value.length);
    return;
  }
  // The other words stay as they are until this one is complete. Only their positions change.
  const moved = value.length - (to - from);
  for (const place of [...pieces, ...words]) {
    if (place.start < to || place.end === from) continue;
    place.start += moved;
    place.end += moved;
  }
  showInput(value);
  showMarks();
  saveDraft(draft);
}

/** Goes to the text nearest to a point on the page. */
function typeNear(x: number, y: number): void {
  const places = pieces.flatMap(({ element, start, end }) =>
    [...element.getClientRects()].map(box => ({ box, start, end })),
  );
  if (isTyping()) places.push({ box: input.getBoundingClientRect(), start: draft.from, end: draft.to });
  const outside = (low: number, high: number, value: number) => Math.max(low - value, value - high, 0);
  const distance = ({ box }: (typeof places)[number]) =>
    outside(box.top, box.bottom, y) * 1000 + outside(box.left, box.right, x);
  places.sort((a, b) => distance(a) - distance(b));
  const nearest = places[0];
  if (!nearest) return typeAt(draft.text.length);
  const isLineBreak = draft.text[nearest.start] === '\n';
  const atEnd = !isLineBreak && x > (nearest.box.left + nearest.box.right) / 2;
  typeAt(atEnd ? nearest.end : nearest.start);
}

// The picker

function closePicker(): void {
  picker.hidden = true;
  textBox.querySelector('.open')?.classList.remove('open');
  openWord = null;
}

function choose(word: ShownWord, spelling: string): void {
  const t = strings[language];
  const entry = toRemember(word, spelling, convert);
  keepForUndo(entry ? { draft, spellings: new Map(spellings) } : { draft });
  draft = pickSpelling(draft, { start: word.start, typed: word.typed, spelling });
  if (entry) {
    remember(spellings, entry);
    areSpellingsSaved = saveSpellings(spellings);
    showSpellings();
  }
  render();
  const next = checking ? nextDoubtful(word.start) : undefined;
  if (next) openPicker(next);
  else typeAt(draft.to);
  if (entry) showStatus((areSpellingsSaved ? t.remembered : t.rememberedForNow)(...entry));
}

function openPicker(word: ShownWord): void {
  // When the input loses the focus, the page renders again. That must happen before the picker opens.
  if (isTyping()) input.blur();
  closePicker();
  const t = strings[language];
  const anchor = pieceOf(word)?.element;
  if (!anchor) return;
  openWord = word;
  anchor.classList.add('open');

  const unknown = word.certainty === 0 && word.output === word.typed;
  const suggestions = unknown ? guessSpellings(word.typed) : word.alternatives;
  const option = (spelling: string, note = ''): HTMLElement => {
    const button = element('button', 'option', '');
    button.type = 'button';
    button.append(element('kbd', '', String(picker.querySelectorAll('.option').length + 1)), spelling);
    if (note) button.append(element('small', '', note));
    button.onclick = () => choose(word, spelling);
    return button;
  };
  const header = element('header', '', '');
  header.append(element('p', '', t.youTyped(word.typed)));
  const next = nextDoubtful(word.start);
  if (next && next.start !== word.start) {
    const skip = element('button', 'quiet', t.skip);
    skip.type = 'button';
    skip.onclick = () => startChecking(next);
    header.append(skip);
  }
  picker.replaceChildren(header);
  for (const spelling of suggestions) picker.append(option(spelling));
  picker.append(option(word.typed, t.keepTyped));

  const other = document.createElement('form');
  const field = document.createElement('input');
  field.placeholder = t.other;
  field.setAttribute('aria-label', t.other);
  field.autocomplete = 'off';
  field.autocapitalize = 'off';
  field.spellcheck = false;
  other.append(field, element('button', '', t.use));
  other.onsubmit = event => {
    event.preventDefault();
    const spelling = field.value.trim();
    if (spelling) choose(word, spelling);
  };
  const edit = element('button', 'quiet', t.edit);
  edit.type = 'button';
  edit.onclick = () => typeAt(word.end);
  picker.append(other, edit);

  picker.hidden = false;
  const around = sheet.getBoundingClientRect();
  const box = anchor.getBoundingClientRect();
  const left = Math.min(box.left - around.left, around.width - picker.offsetWidth - 8);
  picker.style.left = `${Math.max(8, left)}px`;
  picker.style.top = `${box.bottom - around.top + 6}px`;
  picker.querySelector<HTMLElement>('.option')!.focus({ preventScroll: true });
  picker.scrollIntoView({ block: 'nearest' });
}

/** Opens a word, and goes on to the next doubtful one after each choice. */
function startChecking(word: ShownWord): void {
  checking = true;
  openPicker(word);
}

function nextDoubtful(after: number): ShownWord | undefined {
  const doubtful = doubtfulWords();
  return doubtful.find(word => word.start > after) ?? doubtful[0];
}

// Events

input.addEventListener('focus', render);
input.addEventListener('blur', event => {
  // A new page content would take the focus away from the word that is about to get it.
  if (!textBox.contains(event.relatedTarget as Node | null)) render();
});
input.addEventListener('input', event => {
  // An on-screen keyboard is still working on the word. It sends compositionend when it is ready.
  if ((event as InputEvent).isComposing && /\s/.test(input.value)) return;
  readInput();
});
input.addEventListener('compositionend', readInput);
input.addEventListener('paste', event => {
  const pasted = event.clipboardData?.getData('text/plain').replace(/\r\n?/g, '\n');
  if (!pasted) return;
  event.preventDefault();
  insert(draft.from + input.selectionStart!, draft.from + input.selectionEnd!, pasted);
});
input.addEventListener('keydown', event => {
  if (event.isComposing) return;
  const { from, to, text } = draft;
  const caret = input.selectionStart!;
  const nothingSelected = caret === input.selectionEnd;
  const atStart = nothingSelected && caret === 0;
  const atEnd = nothingSelected && caret === input.value.length;
  const plainKey = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
  const actions: Record<string, (() => void) | false> = {
    Enter: () => insert(from + caret, from + input.selectionEnd!, '\n'),
    Backspace: atStart && from > 0 && (() => insert(from - 1, from, '')),
    Delete: atEnd && to < text.length && (() => remove(to)),
    ArrowLeft: plainKey && atStart && from > 0 && (() => typeAt(from - 1)),
    ArrowRight: plainKey && atEnd && to < text.length && (() => typeAt(to + 1)),
    ArrowUp: plainKey && (() => typeOnLine(-1)),
    ArrowDown: plainKey && (() => typeOnLine(1)),
  };
  const action = actions[event.key];
  if (!action) return;
  event.preventDefault();
  action();
});

function remove(position: number): void {
  insert(position, position + 1, '');
}

function typeOnLine(step: number): void {
  const box = typing.getBoundingClientRect();
  const line = parseFloat(getComputedStyle(textBox).lineHeight);
  const caret = box.left + (box.width * input.selectionStart!) / Math.max(1, input.value.length);
  typeNear(caret, (box.top + box.bottom) / 2 + step * line);
}

page.addEventListener('pointerdown', event => {
  // The input keeps the focus. If it lost it, the page would change before the click arrives.
  if (event.target !== input) event.preventDefault();
});
page.addEventListener('click', event => {
  if (event.target === input) return;
  const piece = pieces.find(({ element }) => element === event.target);
  const word = piece && words.find(({ start, end }) => start === piece.start && end === piece.end);
  if (!word) {
    typeNear(event.clientX, event.clientY);
  } else if (openWord?.start === word.start) {
    typeAt(draft.to);
  } else {
    checking = false;
    openPicker(word);
  }
});

document.addEventListener('keydown', event => {
  const { target } = event;
  const inOtherField = target instanceof HTMLInputElement && /^(text|search)$/.test(target.type) && target !== input;
  if (event.key === 'z' && (event.ctrlKey || event.metaKey) && !event.shiftKey && !inOtherField) {
    event.preventDefault();
    undo();
    return;
  }
  if (picker.hidden) return;
  if (event.key === 'Escape') {
    typeAt(draft.to);
  } else if (/^[1-9]$/.test(event.key) && !inOtherField) {
    const button = picker.querySelectorAll<HTMLButtonElement>('.option')[Number(event.key) - 1];
    if (!button) return;
    event.preventDefault();
    button.click();
  }
});
// An on-screen keyboard opens after the focus and can cover the open word. The address bar of the browser also
// changes the height, but by less. It must not move the page while the person reads.
const LEAST_KEYBOARD_HEIGHT = 100;
let visibleHeight = visualViewport?.height ?? 0;
visualViewport?.addEventListener('resize', () => {
  const { height } = visualViewport!;
  const isKeyboard = visibleHeight - height > LEAST_KEYBOARD_HEIGHT;
  visibleHeight = height;
  if (isKeyboard && isTyping()) typing.scrollIntoView({ block: 'nearest' });
});
document.addEventListener('pointerdown', event => {
  if (!sheet.contains(event.target as Node)) closePicker();
});

checkButton.onclick = () => {
  const next = nextDoubtful(openWord?.start ?? -1);
  if (next) startChecking(next);
};
const greekText = () => rewrite(draft.text, words, questionMarks);
// Firefox on a computer has no share menu.
shareButton.hidden = !('share' in navigator);
shareButton.onclick = async () => {
  try {
    await navigator.share({ text: greekText() });
  } catch (error) {
    // The person closed the menu.
    if (error instanceof DOMException && error.name === 'AbortError') return;
    showStatus(strings[language].shareFailed);
  }
};
copyButton.onclick = async () => {
  const t = strings[language];
  const copied = await navigator.clipboard.writeText(greekText()).then(
    () => true,
    () => false,
  );
  if (copied) copyButton.textContent = t.copied;
  else showStatus(t.copyFailed);
};
retryButton.onclick = () => void start();
undoButton.onclick = undo;
clearButton.onclick = () => {
  keepForUndo();
  draft = emptyDraft;
  typeAt(0);
};
showTyped.checked = loadShowTyped();
page.classList.toggle('without-typed', !showTyped.checked);
showTyped.onchange = () => {
  page.classList.toggle('without-typed', !showTyped.checked);
  saveShowTyped(showTyped.checked);
};
// The lines break at other words when the width changes or the font arrives.
new ResizeObserver(showMarks).observe(textBox);
document.fonts.addEventListener('loadingdone', showMarks);
spellingsSearch.oninput = () => {
  mostShownSpellings = spellingsSearch.value.trim() ? MORE_SPELLINGS : NEWEST_SPELLINGS;
  showSpellings();
};
moreButton.onclick = () => {
  const isAllShown = document.querySelectorAll('#spellings li').length === spellings.size;
  mostShownSpellings = isAllShown ? NEWEST_SPELLINGS : mostShownSpellings + MORE_SPELLINGS;
  showSpellings();
  // The end of the short list can be far above the end of the long one.
  if (isAllShown) moreButton.scrollIntoView({ block: 'nearest' });
  // After the last words of a search, the button is gone, so the focus needs a new place.
  if (moreButton.hidden) find('spellings-title').focus({ preventScroll: true });
};
exportButton.onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([writeSpellings(spellings)], { type: 'text/plain' }));
  link.download = 'katharografo.txt';
  link.click();
  // Some browsers read the file only after the click has ended.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
};
find('import').onclick = () => importFile.click();
importFile.onchange = async () => {
  const [file] = importFile.files!;
  if (!file) return;
  const added = await file.text().then(readSpellings, () => null);
  // Without this, the browser does not report the same file a second time.
  importFile.value = '';
  if (!added) {
    filesStatus.textContent = strings[language].importFailed;
    return;
  }
  const changes = [...added].filter(([typed, spelling]) => spellings.get(typed) !== spelling);
  if (changes.length) {
    keepForUndo({ draft, spellings: new Map(spellings) });
    for (const entry of changes) remember(spellings, entry);
    areSpellingsSaved = saveSpellings(spellings);
    showSpellings();
    render();
  }
  filesStatus.textContent = strings[language].imported(changes.length);
};

/** Adds the text from another app below the text on the page. */
async function addSharedText(): Promise<void> {
  const shared = (await takeSharedText()).replace(/\r\n?/g, '\n').trim();
  if (!shared) return;
  keepForUndo();
  const end = draft.text.length;
  const added = (draft.text.trim() ? '\n\n' : '') + shared;
  draft = openRun(replace(draft, end, end, added), end + added.length);
  render();
}

async function start(): Promise<void> {
  loading = 'loading';
  showStatus();
  try {
    convert = await loadConverter();
    loading = 'ready';
    void keepOffline();
  } catch (error) {
    console.error(error);
    loading = 'failed';
  }
  render();
}

find<HTMLAnchorElement>('licences').href = licencesUrl;
startSettings(chosen => {
  language = chosen;
  showLanguage();
});
if (opensNoKeyboard) typeAt(draft.to);
offerInstall();
void addSharedText();
void start();
