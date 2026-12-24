// The page that says how many mistakes the app makes. scripts/accuracy.ts measures the numbers.
import '@fontsource-variable/commissioner/full.css';
import './style.css';
import scores from './scores.json' with { type: 'json' };
import { startSettings } from './settings.ts';
import { strings, type Language } from './strings.ts';

// The app before this one, express-greeklish, on the same messages. We measured it once, on 24 December 2026.
const OLD_APP_WRONG = 35.6;

const PAPER = 'https://aclanthology.org/2024.lrec-main.1330';

const greek = {
  title: (wrong: number) => `${wrong} στις 100 λέξεις βγαίνουν λάθος`,
  intro: (messages: number) =>
    `Δοκιμάσαμε την εφαρμογή σε ${messages} αληθινά μηνύματα σε greeklish, που τα μετέγραψαν στα ελληνικά και άνθρωποι. Ούτε αυτοί συμφωνούν πάντα μεταξύ τους, οπότε κανείς δεν φτάνει στο μηδέν.`,
  people: 'Δύο άνθρωποι, το ίδιο μήνυμα',
  differ: (count: number) => `${count} στις 100 λέξεις διαφέρουν`,
  app: 'Καθαρογράφω',
  oldApp: 'Η προηγούμενη εφαρμογή μας',
  wrong: (count: number) => `${count} στις 100 λάθος`,
  redLine: (caught: number) => `Η κόκκινη υπογράμμιση πιάνει ${caught} στα 100 λάθη`,
  redLineText: (marked: number) =>
    `Η εφαρμογή βάζει κόκκινη υπογράμμιση σε ${marked} στις 100 λέξεις, εκεί που δεν είναι σίγουρη. Τα άλλα λάθη δεν τα εντοπίζει, οπότε διάβασε το κείμενο πριν το στείλεις.`,
  mistakes: 'Τι λάθη κάνει',
  mistakesText: 'Οι αριθμοί είναι στα 100 λάθη. Τα παραδείγματα είναι δικά μας, όχι από τα μηνύματα.',
  kinds: {
    spelling: 'Άλλη ελληνική λέξη ή ορθογραφία',
    latin: 'Λέξη που έμεινε με λατινικά γράμματα',
    accent: 'Λάθος μόνο στον τόνο',
    count: 'Λέξεις ενωμένες, χωρισμένες ή που λείπουν',
    english: 'Ξένη λέξη που έγινε ελληνική',
  },
  right: 'Σωστό:',
  sets: 'Ποια μηνύματα',
  set: 'Μηνύματα',
  setSize: 'Πόσα',
  setWrong: 'Λάθος λέξεις',
  setNames: {
    accepted: 'Σχόλια στο Gazzetta που δημοσιεύτηκαν',
    rejected: 'Σχόλια στο Gazzetta που κόπηκαν',
    survivor: 'Μηνύματα σε chatbot για το Survivor',
  },
  rules: 'Πώς μετράμε',
  rulesList: [
    'Μια λέξη με λάθος τόνο είναι λάθος. Τα κεφαλαία και η στίξη δεν μετράνε.',
    'Κάθε μήνυμα το έγραψαν στα ελληνικά 4 ή 6 άνθρωποι. Συγκρίνουμε με όλους.',
    'Με τα ίδια μηνύματα βελτιώσαμε και την εφαρμογή. Στα δικά σου κείμενα μπορεί να κάνει περισσότερα λάθη.',
    `Τα μηνύματα είναι από <a href="${PAPER}">έρευνα των Toumazatos, Pavlopoulos, Androutsopoulos και Vassos</a> (2024). Τα έγραψαν άλλοι άνθρωποι, γι’ αυτό δεν τα δείχνουμε εδώ.`,
  ],
  try: 'Δοκίμασέ το',
};

const english: typeof greek = {
  title: wrong => `${wrong} in 100 words come out wrong`,
  intro: messages =>
    `We tried the app on ${messages} real Greeklish messages that people also rewrote in Greek by hand. Those people do not always agree with each other, so nobody gets to zero.`,
  people: 'Two people, the same message',
  differ: count => `${count} in 100 words differ`,
  app: 'Katharografo',
  oldApp: 'Our previous app',
  wrong: count => `${count} in 100 wrong`,
  redLine: caught => `The red underline catches ${caught} in 100 mistakes`,
  redLineText: marked =>
    `The app puts a red underline on ${marked} in 100 words, where it is not sure. It does not notice the other mistakes, so read the text before you send it.`,
  mistakes: 'What it gets wrong',
  mistakesText: 'The numbers are out of every 100 mistakes. The examples are our own, not from the messages.',
  kinds: {
    spelling: 'Another Greek word or spelling',
    latin: 'A word that stayed in Latin letters',
    accent: 'Only the accent is wrong',
    count: 'Words joined, split or missing',
    english: 'A foreign word that became Greek',
  },
  right: 'Correct:',
  sets: 'Which messages',
  set: 'Messages',
  setSize: 'How many',
  setWrong: 'Wrong words',
  setNames: {
    accepted: 'Published comments on Gazzetta, a sports site',
    rejected: 'Comments that Gazzetta rejected',
    survivor: 'Messages to a chatbot about the TV show Survivor',
  },
  rules: 'How we count',
  rulesList: [
    'A word with a wrong accent is wrong. Capitals and punctuation do not count.',
    'For each message, 4 or 6 people wrote a Greek version. We compare with all of them.',
    'We also used these messages to improve the app. It may make more mistakes with your own texts.',
    `The messages come from <a href="${PAPER}">a study by Toumazatos, Pavlopoulos, Androutsopoulos and Vassos</a> (2024). Other people wrote them, so we do not show them here.`,
  ],
  try: 'Try it',
};

const texts = { el: greek, en: english };

/** A hundred strokes, the wrong ones first and in red. The text next to them says the same. */
function hundred(name: string, result: string, wrong: number): string {
  const strokes = Array.from({ length: 100 }, (_, i) => (i < wrong ? '<i class="wrong"></i>' : '<i></i>')).join('');
  return `<li><p><strong>${name}</strong> <span>${result}</span></p>
    <div class="strokes" aria-hidden="true">${strokes}</div></li>`;
}

/** Marks the words that differ from the right ones. */
function markWrong(output: string, right: string): string {
  const rightWords = right.split(' ');
  return output
    .split(' ')
    .map((word, i) => (word === rightWords[i] ? word : `<mark>${word}</mark>`))
    .join(' ');
}

function showPage(language: Language): void {
  const t = texts[language];
  const wrong = Math.round(scores.wrong);
  const peopleDiffer = Math.round(scores.peopleDiffer);
  const oldAppWrong = Math.round(OLD_APP_WRONG);
  const percent = new Intl.NumberFormat(language, { style: 'percent', minimumFractionDigits: 1 });

  const mistakes = scores.mistakes.map(
    ({ kind, share, typed, output, right }) => `<li><b>${Math.round(share)}</b>
      <div>${t.kinds[kind as keyof typeof t.kinds]}
        <small>${typed} → <em lang="el">${markWrong(output, right)}</em></small>
        <small>${t.right} <em lang="el">${right}</em></small>
      </div></li>`,
  );
  const sets = Object.entries(scores.sets).map(
    ([id, set]) => `<tr><th scope="row">${t.setNames[id as keyof typeof t.setNames]}</th>
      <td>${set.messages}</td><td>${percent.format(set.wrong / 100)}</td></tr>`,
  );

  document.title = `${t.title(wrong)} | ${t.app}`;
  document.getElementById('tagline')!.textContent = strings[language].tagline;
  document.getElementById('report')!.innerHTML = `
    <h1>${t.title(wrong)}</h1>
    <p>${t.intro(scores.messages)}</p>
    <ul class="hundreds">
      ${hundred(t.people, t.differ(peopleDiffer), peopleDiffer)}
      ${hundred(t.app, t.wrong(wrong), wrong)}
      ${hundred(t.oldApp, t.wrong(oldAppWrong), oldAppWrong)}
    </ul>
    <h2>${t.redLine(Math.round(scores.redLine.caught))}</h2>
    <p>${t.redLineText(Math.round(scores.redLine.marked))}</p>
    <h2>${t.mistakes}</h2>
    <p>${t.mistakesText}</p>
    <ul class="mistakes">${mistakes.join('')}</ul>
    <h2>${t.sets}</h2>
    <table>
      <thead><tr><th scope="col">${t.set}</th><th scope="col">${t.setSize}</th><th scope="col">${t.setWrong}</th></tr></thead>
      <tbody>${sets.join('')}</tbody>
    </table>
    <h2>${t.rules}</h2>
    <ul class="rules">${t.rulesList.map(rule => `<li>${rule}</li>`).join('')}</ul>
    <a class="try" href="./">${t.try}</a>`;
}

startSettings(showPage);
