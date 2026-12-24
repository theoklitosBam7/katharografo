// The language and the light or dark mode. Every page has these controls.
import { loadAppearance, loadLanguage, saveAppearance, saveLanguage, type Appearance } from './storage.ts';
import { strings, type Language } from './strings.ts';

const CONTROLS = `
  <fieldset class="choice" id="appearance">
    <label>
      <input type="radio" name="appearance" value="light" />
      <span
        ><svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path
            d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"
          /></svg
      ></span>
    </label>
    <label>
      <input type="radio" name="appearance" value="auto" />
      <span
        ><svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8" />
          <path class="filled" d="M12 4a8 8 0 0 1 0 16z" /></svg
      ></span>
    </label>
    <label>
      <input type="radio" name="appearance" value="dark" />
      <span
        ><svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 14.2A8.3 8.3 0 0 1 9.8 4a8.3 8.3 0 1 0 10.2 10.2z" /></svg
      ></span>
    </label>
  </fieldset>
  <fieldset class="choice" id="language">
    <label title="Ελληνικά" lang="el">
      <input type="radio" name="language" value="el" aria-label="Ελληνικά" />
      <span>ΕΛ</span>
    </label>
    <label title="English" lang="en">
      <input type="radio" name="language" value="en" aria-label="English" />
      <span>EN</span>
    </label>
  </fieldset>
`;

/** Shows the controls, and calls showPage with the language now and after each change. */
export function startSettings(showPage: (language: Language) => void): void {
  document.getElementById('settings')!.innerHTML = CONTROLS;
  const appearanceChoice = document.getElementById('appearance')!;
  const languageChoice = document.getElementById('language')!;
  const optionsOf = (choice: HTMLElement) => choice.querySelectorAll('input');

  const showAppearance = (appearance: Appearance): void => {
    document.documentElement.dataset.appearance = appearance;
    for (const option of optionsOf(appearanceChoice)) option.checked = option.value === appearance;
    // The color of the browser's own bar, which is one tag for each mode.
    for (const mode of ['light', 'dark']) {
      const tag = document.querySelector<HTMLMetaElement>(`meta[data-mode=${mode}]`)!;
      tag.media = appearance === 'auto' ? `(prefers-color-scheme: ${mode})` : appearance === mode ? 'all' : 'not all';
    }
  };
  const showLanguage = (language: Language): void => {
    const t = strings[language];
    document.documentElement.lang = language;
    for (const option of optionsOf(languageChoice)) option.checked = option.value === language;
    for (const option of optionsOf(appearanceChoice)) {
      const name = t.appearances[option.value as Appearance];
      option.setAttribute('aria-label', name);
      option.parentElement!.title = name;
    }
    languageChoice.setAttribute('aria-label', t.language);
    appearanceChoice.setAttribute('aria-label', t.appearance);
    showPage(language);
  };

  appearanceChoice.onchange = event => {
    const appearance = (event.target as HTMLInputElement).value as Appearance;
    saveAppearance(appearance);
    showAppearance(appearance);
  };
  languageChoice.onchange = event => {
    const language = (event.target as HTMLInputElement).value as Language;
    saveLanguage(language);
    showLanguage(language);
  };
  showAppearance(loadAppearance());
  showLanguage(loadLanguage());
}
