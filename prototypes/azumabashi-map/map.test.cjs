'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const m = require('./map.cjs');
const reload = x => JSON.parse(JSON.stringify(x));

function reachShrine() {
  let s = m.createMap('exp-1');
  for (let i=1; i<m.cells.length; i++) {
    assert.equal(m.nextCell(s), i);
    s = m.move(s, i);
    if (i===5) s = reload(s);
  }
  assert.equal(s.phase, 'shrine');
  return s;
}

function returnToCamp(s) {
  for (let i=m.cells.length-2; i>=0; i--) {
    assert.equal(m.nextCell(s), i);
    s = m.move(s, i);
    if (i===5) s = reload(s);
  }
  assert.equal(s.phase, 'camp');
  assert.equal(s.visitedThrough, m.cells.length-1);
  assert.equal(m.nextCell(s), null);
  assert.equal(m.move(s, null), s);
}

test('Only the adjacent highlighted cell moves the player; shrine discovery survives reload', () => {
  const s = m.createMap('exp-1');
  assert.equal(m.move(s, 2), s);
  assert.equal(m.inspectShrine(s), s);
  assert.equal(m.engage(s), null);
  const shrine = reload(reachShrine());
  assert.equal(m.nextCell(shrine), null);
  assert.equal(m.engage(shrine), null);
  assert.equal(m.inspectShrine(shrine).phase, 'decision');
});

test('Combat is optional and skipping preserves discovery', () => {
  const s = m.inspectShrine(reachShrine());
  returnToCamp(m.bypass(s));
});

for (const outcome of ['victory','retreat','defeat']) {
  test(outcome+' returns the matching expedition to its preserved trail without granting loot', () => {
    const { state, request } = m.engage(m.inspectShrine(reachShrine()));
    assert.deepEqual(request, {
      version:1, expeditionId:'exp-1', encounterId:'azumabashi-wolf-v1',
      exploration:{cell:10, visitedThrough:10}
    });
    const result = { version:1, expeditionId:request.expeditionId, encounterId:request.encounterId,
      outcome, pendingRewards:outcome === 'defeat' ? [] : [{id:'test-material',quantity:1}] };
    for (const invalid of [{expeditionId:'exp-2'}, {encounterId:'other'}, {outcome:'bypass'}, {version:2}, {pendingRewards:null}]) {
      assert.equal(m.resumeReturn(state,{...result,...invalid}), state);
    }
    const returning = m.resumeReturn(reload(state), result);
    assert.notEqual(returning.phase, state.phase);
    assert.equal(Object.hasOwn(returning,'pendingRewards'), false);
    assert.equal(m.resumeReturn(returning, result), returning);
    returnToCamp(returning);
  });
}
