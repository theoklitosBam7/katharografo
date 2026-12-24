// The browser can refuse storage, for example in private windows. The page then works without it.
import { emptyDraft, type Draft } from './draft.ts';
import type { Spellings } from './spellings.ts';
import type { Language } from './strings.ts';

function read<T>(open: () => Storage, key: string, fallback: T): T {
  try {
    const value = open().getItem(key);
    return value === null ? fallback : (JSON.parse(value) as T);
  } catch {
    return fallback;
  }
}

function write(open: () => Storage, key: string, value: unknown): void {
  try {
    open().setItem(key, JSON.stringify(value));
  } catch {
    // Nothing to do: the choice lasts until the page closes.
  }
}

const device = () => localStorage;
/** This one empties when the tab closes, so the text does not stay on a shared computer. */
const tab = () => sessionStorage;

export const loadDraft = (): Draft => read(tab, 'draft', emptyDraft);
export const saveDraft = (draft: Draft): void => write(tab, 'draft', draft);

export const loadSpellings = (): Spellings => new Map(read<[string, string][]>(device, 'spellings', []));
export const saveSpellings = (spellings: Spellings): void => write(device, 'spellings', [...spellings]);

/** With auto, the page follows the device. */
export type Appearance = 'auto' | 'light' | 'dark';

// index.html also reads this one.
export const loadAppearance = (): Appearance => read<Appearance>(device, 'appearance', 'auto');
export const saveAppearance = (appearance: Appearance): void => write(device, 'appearance', appearance);

export const loadLanguage = (): Language =>
  read<Language>(device, 'language', navigator.language.startsWith('el') ? 'el' : 'en');
export const saveLanguage = (language: Language): void => write(device, 'language', language);
