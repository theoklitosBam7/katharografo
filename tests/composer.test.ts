import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDraft, openRun, pickSpelling, replace } from '../app/draft.ts';
import {
  applyChoices,
  findSpellings,
  guessSpellings,
  readSpellings,
  remember,
  toRemember,
  writeSpellings,
  type Spellings,
} from '../app/spellings.ts';
import { loadEngine } from '../scripts/files.ts';

const convert = await loadEngine();
const write = (text: string) => replace(emptyDraft, 0, 0, text);
const show = (draft = emptyDraft, spellings: Spellings = new Map()) =>
  applyChoices(draft.text, convert(draft.text).words, draft.picks, spellings);

test('opens the word around a position', () => {
  const draft = write('kala  eimai\nedw');
  const run = (position: number) => {
    const { from, to } = openRun(draft, position);
    return draft.text.slice(from, to);
  };
  assert.deepEqual([0, 2, 4, 5, 6, 11, 12, 15, 99].map(run), [
    'kala',
    'kala',
    'kala',
    '',
    'eimai',
    'eimai',
    'edw',
    'edw',
    'edw',
  ]);
});

test('a choice at one place follows its word when the text before it changes', () => {
  let draft = write('filo kai filo');
  draft = pickSpelling(draft, { start: 9, typed: 'filo', spelling: 'φύλλο' });
  const outputs = () => show(draft).map(word => word.output);
  assert.deepEqual(outputs(), ['φίλο', 'και', 'φύλλο']);
  draft = replace(draft, 5, 8, 'to megalo');
  assert.deepEqual(outputs(), ['φίλο', 'το', 'μεγάλο', 'φύλλο']);
  draft = replace(draft, 15, 19, 'fila');
  assert.deepEqual(draft.picks, []);
});

test('remembers rare words and names, but not everyday words', () => {
  const remember = (typed: string, spelling: string) => toRemember(show(write(typed))[0]!, spelling, convert);
  assert.deepEqual(remember('Filo', 'Φύλλο'), ['filo', 'φύλλο']);
  assert.deepEqual(remember('Spanoulis', 'Σπανούλης'), ['spanoulis', 'Σπανούλης']);
  assert.equal(remember('ths', 'τις'), null);
  assert.equal(remember('FILO', 'ΦΥΛΛΟ'), null);
});

test('uses remembered spellings with the capitals that were typed', () => {
  const spellings: Spellings = new Map([
    ['filo', 'φύλλο'],
    ['party', 'party'],
  ]);
  const words = show(write('Filo filo FILO Party'), spellings);
  assert.deepEqual(
    words.map(word => word.output),
    ['Φύλλο', 'φύλλο', 'ΦΥΛΛΟ', 'Party'],
  );
  assert.ok(words[1]!.alternatives.includes('φίλο'));
  assert.ok(words.every(word => !word.doubtful));
});

test('reads the spellings back from a file, also after an edit on Windows', () => {
  const spellings: Spellings = new Map([
    ['spanoulhs', 'Σπανούλης'],
    ['nyork', 'Νέα Υόρκη'],
  ]);
  assert.deepEqual(readSpellings(writeSpellings(spellings)), spellings);
  assert.deepEqual(readSpellings('Spanoulhs=Σπανούλης\r\n\r\nnyork =  Νέα Υόρκη \r\n'), spellings);
});

test('finds spellings on either side, the newest first', () => {
  const spellings: Spellings = new Map([
    ['kwstas', 'Κώστας'],
    ['spanoulhs', 'Σπανούλης'],
    ['kwsths', 'Κωστής'],
  ]);
  const find = (letters: string) => findSpellings(spellings, letters).map(([typed]) => typed);
  assert.deepEqual(find(''), ['kwsths', 'spanoulhs', 'kwstas']);
  assert.deepEqual(find('ΚΩΣ'), ['kwsths', 'kwstas']);
  assert.deepEqual(find('Noul'), ['spanoulhs']);
  assert.deepEqual(find('xyz'), []);
  remember(spellings, ['kwstas', 'Κωστάς']);
  assert.deepEqual(find(''), ['kwstas', 'kwsths', 'spanoulhs']);
});

test('refuses a file that is not a list of spellings', () => {
  assert.equal(readSpellings(''), null);
  assert.equal(readSpellings('filo = φύλλο\nshopping list'), null);
  assert.equal(readSpellings('filo ='), null);
});

test('offers spellings for a name that the engine does not know', () => {
  assert.deepEqual(guessSpellings('Spanoulis'), ['Σπανούλης', 'Σπανουλής', 'Σπάνουλης']);
  assert.equal(guessSpellings('Papadopoulos')[0], 'Παπαδόπουλος');
  assert.deepEqual(guessSpellings('mpla'), ['μπλα']);
  assert.deepEqual(guessSpellings('Μητρογλου'), ['Μητρόγλου', 'Μητρογλού', 'Μήτρογλου']);
  assert.deepEqual(guessSpellings('caf\u00e9'), []);
});
