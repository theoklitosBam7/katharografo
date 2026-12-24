// The text as the person typed it. One stretch without spaces, the run, is open for typing; the rest is shown in Greek.

/** A spelling that the person chose at one place. */
export interface Pick {
  start: number;
  typed: string;
  spelling: string;
}

export interface Draft {
  text: string;
  /** The run is text.slice(from, to). It is empty between two spaces. */
  from: number;
  to: number;
  picks: Pick[];
}

export const emptyDraft: Draft = { text: '', from: 0, to: 0, picks: [] };

/** Opens the run around a position. */
export function openRun(draft: Draft, position: number): Draft {
  const at = Math.max(0, Math.min(position, draft.text.length));
  const before = /\S*$/.exec(draft.text.slice(0, at))![0].length;
  const after = /^\S*/.exec(draft.text.slice(at))![0].length;
  return { ...draft, from: at - before, to: at + after };
}

/** Replaces a part of the text. The run then holds the replacement, and picks outside it keep their words. */
export function replace(draft: Draft, from: number, to: number, typed: string): Draft {
  const moved = typed.length - (to - from);
  const picks = draft.picks
    .filter(({ start, typed: word }) => start + word.length <= from || start >= to)
    .map(pick => (pick.start >= to ? { ...pick, start: pick.start + moved } : pick));
  return { text: draft.text.slice(0, from) + typed + draft.text.slice(to), from, to: from + typed.length, picks };
}

export function pickSpelling(draft: Draft, pick: Pick): Draft {
  return { ...draft, picks: [...draft.picks.filter(({ start }) => start !== pick.start), pick] };
}
