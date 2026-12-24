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
/**
 * On the website the text goes away with the tab, so it does not stay on a shared computer. The installed app keeps it,
 * because a phone can close an app in the background at any time.
 */
export const keepsDraft = (): boolean => matchMedia('(display-mode: standalone)').matches;
const draftStorage = () => (keepsDraft() ? localStorage : sessionStorage);

export const loadDraft = (): Draft => read(draftStorage, 'draft', emptyDraft);
export const saveDraft = (draft: Draft): void => write(draftStorage, 'draft', draft);

export const loadSpellings = (): Spellings => new Map(read<[string, string][]>(device, 'spellings', []));
export const saveSpellings = (spellings: Spellings): void => write(device, 'spellings', [...spellings]);

export const loadShowTyped = (): boolean => read(device, 'show-typed', true);
export const saveShowTyped = (shown: boolean): void => write(device, 'show-typed', shown);

/** With auto, the page follows the device. */
export type Appearance = 'auto' | 'light' | 'dark';

// index.html also reads this one.
export const loadAppearance = (): Appearance => read<Appearance>(device, 'appearance', 'auto');
export const saveAppearance = (appearance: Appearance): void => write(device, 'appearance', appearance);

export const loadLanguage = (): Language =>
  read<Language>(device, 'language', navigator.language.startsWith('el') ? 'el' : 'en');
export const saveLanguage = (language: Language): void => write(device, 'language', language);
