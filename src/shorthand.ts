// Short forms that people type in messages. The sentence decides when one has several meanings.
// engine/shorthand.blood holds the same table.
const SHORTHAND: Record<string, string[]> = {
  dn: ['δεν'],
  gt: ['γιατί'],
  tn: ['την', 'τον'],
  mn: ['μην'],
  kt: ['κάτι'],
  tr: ['τώρα'],
  tpt: ['τίποτα'],
  epd: ['επειδή'],
  dld: ['δηλαδή'],
  prp: ['πρέπει'],
  smr: ['σήμερα'],
  tlk: ['τελικά'],
  pnt: ['πάντα'],
  mlk: ['μαλάκα'],
  klmr: ['καλημέρα'],
  klsp: ['καλησπέρα'],
  klnxt: ['καληνύχτα'],
  k: ['και'],
  m: ['μου', 'με'],
  n: ['να'],
  p: ['που'],
  s: ['σου', 'σε'],
  t: ['το', 'τα', 'του', 'τη'],
};

/**
 * The full Greek words for a short form. A single letter is one only when it is small and stands alone: s' agapo, p.x.
 * and the initial K. are something else.
 */
export function shorthand(source: string, alone: boolean): string[] {
  if (source.length === 1 && (!alone || /[A-Z]/.test(source))) return [];
  const latin = source.toLowerCase();
  return Object.hasOwn(SHORTHAND, latin) ? SHORTHAND[latin]! : [];
}
