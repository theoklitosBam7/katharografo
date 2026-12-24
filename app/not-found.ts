// The page for addresses that do not exist.
import '@fontsource-variable/commissioner/full.css';
import './style.css';
import { startSettings } from './settings.ts';
import { strings } from './strings.ts';

const texts = {
  el: {
    title: 'Η σελίδα δεν υπάρχει',
    help: 'Ίσως ο σύνδεσμος έχει κάποιο λάθος.',
    home: 'Γράψε greeklish',
    app: 'Καθαρογράφω',
  },
  en: {
    title: 'This page does not exist',
    help: 'The link may have a mistake.',
    home: 'Type Greeklish',
    app: 'Katharografo',
  },
};

startSettings(language => {
  const t = texts[language];
  document.title = `${t.title} | ${t.app}`;
  document.getElementById('tagline')!.textContent = strings[language].tagline;
  document.getElementById('title')!.textContent = t.title;
  document.getElementById('help')!.textContent = t.help;
  document.getElementById('home')!.textContent = t.home;
});
