import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadEngine, readData } from '../scripts/files.ts';
import { createReferenceEngine } from '../src/reference-engine.ts';

const convert = await loadEngine();
const reference = createReferenceEngine(readData());

test('converts everyday Greeklish', () => {
  const examples = {
    'thelo na pao sti thalassa': 'θέλω να πάω στη θάλασσα',
    'efharisto para poli': 'ευχαριστώ πάρα πολύ',
    '8elw na paw sthn A8hna': 'θέλω να πάω στην Αθήνα',
    KALHMERA: 'ΚΑΛΗΜΕΡΑ',
    'Ti kaneis?': 'Τι κάνεις;',
    'ola kala.\n\n  ta leme': 'όλα καλά.\n\n  τα λέμε',
  };
  for (const [latin, greek] of Object.entries(examples)) assert.equal(convert(latin).text, greek);
});

test('puts the accents on Greek typed without them', () => {
  const examples = {
    'θελω να παω στη θαλασσα': 'θέλω να πάω στη θάλασσα',
    'Δεν ξερω που ειναι το ρολοι': 'Δεν ξέρω πού είναι το ρολόι',
    'το παιδακι που παιζει': 'το παιδάκι που παίζει',
    'Μαιος, Αθηνα': 'Μάιος, Αθήνα',
    'kalimera, τι κανεις?': 'καλημέρα, τι κάνεις;',
    'ΘΕΛΩ ΝΑ ΠΑΩ': 'ΘΕΛΩ ΝΑ ΠΑΩ',
  };
  for (const [typed, greek] of Object.entries(examples)) assert.equal(convert(typed).text, greek);
  // A name that no list has.
  assert.equal(convert('ο Μπαρουτογλου').words[1]!.certainty, 0);
});

test('a person who types accents means the words without them', () => {
  assert.equal(convert('που πας').text, 'πού πας');
  assert.equal(convert('που πας, Μαρία').text, 'που πας, Μαρία');
  assert.equal(convert('Μαρία, ελα εδω').text, 'Μαρία, έλα εδώ');
});

test('th before a vowel is θ, and elsewhere it can be τη', () => {
  const examples = {
    "tha arthw, th' arthw": "θα αρθώ, θ' αρθώ",
    'sth thalassa thn eida': 'στη θάλασσα την είδα',
    'ayth leei ths alhtheias': 'αυτή λέει της αλήθειας',
    'The end': 'The end',
  };
  for (const [typed, greek] of Object.entries(examples)) assert.equal(convert(typed).text, greek);
});

test('θ before an apostrophe is short for θα', () => {
  const examples = {
    "th' akousw": "θ' ακούσω",
    'Pote th’akouseis?': 'Πότε θ’ακούσεις;',
    "u' agorasoume": "θ' αγοράσουμε",
    "θ' αγορασω": "θ' αγοράσω",
    'th mana': 'τη μάνα',
    "sto 8' mpike": "στο 8' μπήκε",
  };
  for (const [typed, greek] of Object.entries(examples)) assert.equal(convert(typed).text, greek);
});

test('converts the words on both sides of an apostrophe', () => {
  const examples = {
    'σ’αγαπω πολυ': 'σ’αγαπώ πολύ',
    "s'agapo": "σ'αγαπώ",
    "απ'ολα, θα'ναι ωραια": "απ'όλα, θα'ναι ωραία",
    "S'AGAPO": "Σ'ΑΓΑΠΩ",
  };
  for (const [typed, greek] of Object.entries(examples)) assert.equal(convert(typed).text, greek);
  for (const text of ["I don't", "John's", "O'Neal", "o'clock", "rock'n'roll"]) assert.equal(convert(text).text, text);
});

test('writes shorthand in full', () => {
  assert.equal(convert('dn kserw gt').text, 'δεν ξέρω γιατί');
  assert.equal(convert('o filos m k egw').text, 'ο φίλος μου και εγώ');
});

test('a letter that touches a mark is not shorthand', () => {
  const written = convert("s' agapw, p.x. m@lkia").words.map(word => word.output);
  for (const word of ['σου', 'σε', 'που', 'μου', 'με']) assert.ok(!written.includes(word), written.join(' '));
});

test('leaves links, addresses, names of accounts and English alone', () => {
  const kept = [
    'https://example.com/kala?q=1',
    'info@example.com',
    '@kalimera',
    '#thalassa',
    'Good morning, what happened?',
    '',
  ];
  for (const text of kept) assert.equal(convert(text).text, text);
  assert.equal(convert('des www.example.com/kala, kala?').text, 'δες www.example.com/kala, καλά;');
});

test('the words around a short word decide whether it is English', () => {
  const english = [
    'What time is it?',
    'I love you',
    "I don't know what to do",
    'I don’t know',
    'do you want to go out',
  ];
  for (const text of english) assert.equal(convert(text).text, text);
  const mixed = {
    'to meeting einai avrio': 'το meeting είναι αύριο',
    'as pame gia coffee an thes': 'ας πάμε για coffee αν θες',
    'thank you para poly': 'thank you πάρα πολύ',
    'I omada mou kai i Google': 'Η ομάδα μου και η Google',
  };
  for (const [latin, greek] of Object.entries(mixed)) assert.equal(convert(latin).text, greek);
});

test('reports positions, doubts and other spellings', () => {
  const { words } = convert('😀 kala qwrtzx');
  assert.deepEqual(
    words.map(({ start, end, output }) => ({ start, end, output })),
    [
      { start: 3, end: 7, output: 'καλά' },
      { start: 8, end: 14, output: 'qwrtzx' },
    ],
  );
  assert.equal(words[1]!.certainty, 0);
  assert.ok(convert('filo').words[0]!.alternatives.includes('φύλλο'));
});

test('tells everyday words from rare ones', () => {
  assert.equal(convert('ths').words[0]!.common, true);
  assert.equal(convert('Aristotelhs').words[0]!.common, false);
});

test('one long word cannot block the engine', () => {
  const start = performance.now();
  convert('XAXAXA'.repeat(500));
  convert('uhxuhxuhxuhxuhxuhxuhxuhxuhxuhxuhxuhxuhx '.repeat(20));
  convert('https://github.com/' + 'thalassa'.repeat(200));
  assert.ok(performance.now() - start < 2000);
});

test('gives the same answer as the TypeScript twin', () => {
  // The dictionary lists ΓΕΣ in capitals, so its last letter must match the final sigma of γες.
  assert.deepEqual(convert('yes'), reference('yes'));

  // A fixed seed, so that a failure repeats.
  let seed = 494;
  const pick = <T>(items: T[]): T => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return items[Math.floor((seed / 2147483648) * items.length)]!;
  };
  const pieces = [
    ...'aeioyuwhvxkstnmp8349'.split(''),
    ...[
      ' dn ',
      ' gt ',
      ' k ',
      ' m ',
      ' t ',
      ' S ',
      'th',
      'ei',
      'oi',
      'ou',
      'mp',
      'nd',
      'kala',
      'THELO',
      'Athina',
      'file',
      ' is ',
      ' to ',
      ' I ',
      ' love ',
      ' don’t ',
      " don't ",
      "O'Ne",
      "'s ",
      "'ll ",
      "'n'",
      " th'",
      ' θ’',
      "u' ",
      'καλά',
      'Άννα',
      'θελω',
      'ρολοι',
      'Μαιος',
      ' που ',
      ' η ',
      ...'αειουςΣγκντμπΑ'.split(''),
      'ΐ',
      'é',
      'ж',
      '😀',
      '·',
      '…',
    ],
    ...[' ', ' ', ' ', ' ', '\n', '.', '?', '!', ',', ';', "'", '’', '@', '#', '_', 'www.', 'https://', '.com', '\t'],
  ];
  for (let i = 0; i < 3000; i++) {
    const text = Array.from({ length: 24 }, () => pick(pieces)).join('');
    assert.deepEqual(convert(text), reference(text), JSON.stringify(text));
  }
});
