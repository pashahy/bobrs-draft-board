export const heroes = Object.freeze([
  'Abrams', 'Apollo', 'Baba', 'Bebop', 'Billy', 'Calico', 'Celeste', 'Deadman Danny',
  'The Doorman', 'Drifter', 'Dynamo', 'Graves', 'Grey Talon', 'Haze', 'Holliday',
  'Infernus', 'Ivy', 'Kelvin', 'Lady Geist', 'Lash', 'McGinnis', 'Mina', 'Mirage',
  'Mo & Krill', 'Nurse Harrow', 'Paige', 'Paradox', 'Pocket', 'Rat King', 'Rem',
  'Seven', 'Shiv', 'Silver', 'Sinclair', 'Solomon', 'Venator', 'Victor', 'Vindicta',
  'Violet', 'Viscous', 'Vyper', 'Warden', 'Wraith', 'Yamato',
]);

export const turns = Object.freeze([
  'ban', 'ban', 'ban', 'ban', 'pick', 'pick', 'pick', 'pick', 'pick', 'pick',
  'ban', 'ban', 'pick', 'pick', 'pick', 'pick', 'pick', 'pick',
]);

export const teams = ['Изумруд', 'Гром'];
export const actionName = { ban: 'Бан', pick: 'Пик' };
export const newDraft = () => ({ rev: 0, moves: [], preview: null });
export const turnAt = index => ({ kind: turns[index], seat: index % 2 });

export function available(draft, hero) {
  return heroes.includes(hero) && !draft.moves.includes(hero);
}

export function validDraft(draft) {
  return draft && Number.isSafeInteger(draft.rev) && Array.isArray(draft.moves) &&
    draft.moves.length <= turns.length && draft.rev >= draft.moves.length &&
    new Set(draft.moves).size === draft.moves.length &&
    draft.moves.every(hero => heroes.includes(hero)) &&
    (draft.preview === null || (draft.moves.length < turns.length && available(draft, draft.preview)));
}

export function apply(draft, seat, action) {
  const index = draft.moves.length;
  if (index >= turns.length || seat !== turnAt(index).seat || action?.rev !== draft.rev) return null;
  if (action.kind === 'preview' && available(draft, action.hero) && action.hero !== draft.preview) {
    return { ...draft, rev: draft.rev + 1, preview: action.hero };
  }
  if (action.kind === 'commit' && action.hero === draft.preview && available(draft, action.hero)) {
    return { rev: draft.rev + 1, moves: [...draft.moves, action.hero], preview: null };
  }
  return null;
}
