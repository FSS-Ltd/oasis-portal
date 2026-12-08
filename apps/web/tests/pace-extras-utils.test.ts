import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extraCountsBySubject,
  parsePaceNumberList,
} from '../src/components/pace/pace-extras-utils.ts';

test('reads single PACEs and runs into sorted unique numbers', () => {
  assert.deepEqual(parsePaceNumberList('1015-1017, 1013 1016;1001'), {
    paceNumbers: [1001, 1013, 1015, 1016, 1017],
    error: null,
  });
  assert.deepEqual(parsePaceNumberList('   '), { paceNumbers: [], error: null });
});

test('rejects text, backwards runs and numbers outside the catalogue', () => {
  assert.match(parsePaceNumberList('10a3').error ?? '', /not a PACE number/);
  assert.match(parsePaceNumberList('1020-1010').error ?? '', /backwards/);
  assert.match(parsePaceNumberList('1140-1145').error ?? '', /outside the catalogue/);
  assert.match(parsePaceNumberList('1000').error ?? '', /outside the catalogue/);
});

test('groups spare counts by subject and skips empty rows', () => {
  const counts = extraCountsBySubject([
    { subjectId: 'eng', paceNumber: 1013, quantity: 2 },
    { subjectId: 'eng', paceNumber: 1014, quantity: 0 },
    { subjectId: 'math', paceNumber: 1050, quantity: 1 },
  ]);
  assert.deepEqual([...(counts.get('eng') ?? [])], [[1013, 2]]);
  assert.deepEqual([...(counts.get('math') ?? [])], [[1050, 1]]);
});
