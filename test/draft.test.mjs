import assert from 'node:assert/strict';
import test from 'node:test';
import { apply, heroes, newDraft, turnAt, turns, validDraft } from '../site/draft.js';

test('18 alternating turns, each side with six picks and three bans', () => {
  let draft = newDraft();
  const counts = [{ ban: 0, pick: 0 }, { ban: 0, pick: 0 }];
  for (let i = 0; i < turns.length; i++) {
    const { seat, kind } = turnAt(i);
    const hero = heroes[i];
    assert.equal(seat, i % 2);
    counts[seat][kind]++;
    const preview = { kind: 'preview', hero, rev: draft.rev };
    assert.equal(apply(draft, 1 - seat, preview), null);
    assert.equal(apply(draft, seat, { ...preview, kind: 'commit' }), null);
    if (i) assert.equal(apply(draft, seat, { ...preview, hero: heroes[0] }), null);
    draft = apply(draft, seat, preview);
    assert.equal(draft.preview, hero);
    assert.equal(apply(draft, seat, { ...preview, kind: 'commit' }), null);
    draft = apply(draft, seat, { kind: 'commit', hero, rev: draft.rev });
    assert.equal(draft.moves.at(-1), hero);
    assert.equal(draft.preview, null);
    assert.ok(validDraft(draft));
  }
  assert.deepEqual(counts, [{ ban: 3, pick: 6 }, { ban: 3, pick: 6 }]);
  assert.equal(apply(draft, 0, { kind: 'preview', hero: heroes.at(-1), rev: draft.rev }), null);
});
