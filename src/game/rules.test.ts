import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignRoles,
  checkSpyGuess,
  clampSpyCount,
  evaluateGameOutcome,
  generateRoomCode,
  getSeatCoordinates,
  pickSecretWord,
  tallyVotes,
  validateClueText,
  validatePlayerName,
  validateTopicInput,
} from './rules';
import type { VoteEntry } from './types';

function makeSeededRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('generateRoomCode returns readable 6-char uppercase code without ambiguous chars', () => {
  const code = generateRoomCode(makeSeededRng(123));
  assert.equal(code.length, 6);
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
});

test('validatePlayerName and validateClueText enforce clean boundaries', () => {
  assert.equal(validatePlayerName(' ').ok, false);
  assert.equal(validatePlayerName('A').ok, false);
  const validName = validatePlayerName('  Budi   Santoso  ');
  assert.equal(validName.ok, true);
  if (validName.ok) assert.equal(validName.value, 'Budi Santoso');

  assert.equal(validateClueText('hi').ok, false);
  const validClue = validateClueText('  Membutuhkan cahaya matahari untuk energi  ');
  assert.equal(validClue.ok, true);
});

test('validateTopicInput rejects identical words and accepts custom topic decks', () => {
  const same = validateTopicInput({
    citizenWord: 'Fotosintesis',
    spyWord: 'fotosintesis!',
  });
  assert.equal(same.ok, false);

  const ok = validateTopicInput({
    title: 'Demokrasi vs Oligarki',
    category: 'IPS',
    citizenWord: 'Demokrasi',
    spyWord: 'Oligarki',
    difficulty: 'menantang',
    prompts: ['Siapa pemegang keputusan utama?'],
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.isCustom, true);
    assert.equal(ok.value.citizenWord, 'Demokrasi');
    assert.equal(ok.value.prompts.length, 1);
    assert.ok(ok.value.reflectionQuestions.length >= 1);
  }
});

test('assignRoles assigns exact role counts for hybrid Spy + deduction roles', () => {
  const ids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
  const roles = assignRoles(
    ids,
    { spyCount: 2, enableSeer: true, enableGuardian: true, enableJester: true },
    makeSeededRng(7)
  );
  const values = Object.values(roles);
  assert.equal(values.length, 8);
  assert.equal(values.filter((r) => r === 'spy').length, 2);
  assert.equal(values.filter((r) => r === 'seer').length, 1);
  assert.equal(values.filter((r) => r === 'guardian').length, 1);
  assert.equal(values.filter((r) => r === 'jester').length, 1);
  assert.equal(values.filter((r) => r === 'citizen').length, 3);
});

test('clampSpyCount limits spies safely by class size', () => {
  assert.equal(clampSpyCount(4, 3), 1);
  assert.equal(clampSpyCount(7, 3), 2);
  assert.equal(clampSpyCount(12, 5), 3);
});

test('pickSecretWord returns spy word or null on blank mode', () => {
  const topic = { citizenWord: 'Fotosintesis', spyWord: 'Respirasi' };
  assert.equal(pickSecretWord('citizen', topic, false), 'Fotosintesis');
  assert.equal(pickSecretWord('seer', topic, true), 'Fotosintesis');
  assert.equal(pickSecretWord('spy', topic, false), 'Respirasi');
  assert.equal(pickSecretWord('spy', topic, true), null);
});

test('checkSpyGuess normalizes case, whitespace, accents and punctuation', () => {
  assert.equal(checkSpyGuess('  fotosintesis! ', 'Fotosintesis'), true);
  assert.equal(checkSpyGuess('Perubahan   Fisika', 'perubahan fisika'), true);
  assert.equal(checkSpyGuess('Respirasi', 'Fotosintesis'), false);
});

test('tallyVotes detects tie, eliminates majority, and respects Guardian protection', () => {
  const lookup = {
    a: { name: 'Ani', role: 'citizen' as const },
    b: { name: 'Budi', role: 'spy' as const },
    c: { name: 'Cici', role: 'seer' as const },
    d: { name: 'Dodi', role: 'guardian' as const },
  };
  const alive = ['a', 'b', 'c', 'd'];

  const tieVotes: VoteEntry[] = [
    { round: 1, voterId: 'a', voterName: 'Ani', targetId: 'b', targetName: 'Budi', reasonCategory: 'Umum', reasonNote: '' },
    { round: 1, voterId: 'b', voterName: 'Budi', targetId: 'a', targetName: 'Ani', reasonCategory: 'Umum', reasonNote: '' },
  ];
  const tieRes = tallyVotes(1, tieVotes, alive, null, lookup);
  assert.equal(tieRes.isTie, true);
  assert.equal(tieRes.eliminatedId, null);

  const majorityVotes: VoteEntry[] = [
    { round: 1, voterId: 'a', voterName: 'Ani', targetId: 'b', targetName: 'Budi', reasonCategory: 'Bukti', reasonNote: '' },
    { round: 1, voterId: 'c', voterName: 'Cici', targetId: 'b', targetName: 'Budi', reasonCategory: 'Bukti', reasonNote: '' },
    { round: 1, voterId: 'd', voterName: 'Dodi', targetId: 'b', targetName: 'Budi', reasonCategory: 'Bukti', reasonNote: '' },
  ];
  const blocked = tallyVotes(1, majorityVotes, alive, 'b', lookup);
  assert.equal(blocked.protectedBlocked, true);
  assert.equal(blocked.eliminatedId, null);

  const elim = tallyVotes(1, majorityVotes, alive, 'a', lookup);
  assert.equal(elim.eliminatedId, 'b');
  assert.equal(elim.eliminatedRole, 'spy');
});

test('evaluateGameOutcome resolves all end conditions cleanly', () => {
  assert.equal(
    evaluateGameOutcome(
      [
        { role: 'citizen', alive: true },
        { role: 'spy', alive: false },
      ],
      { eliminatedRole: 'spy', spyGuessCorrect: false }
    ),
    'citizens_win'
  );
  assert.equal(
    evaluateGameOutcome(
      [
        { role: 'citizen', alive: true },
        { role: 'spy', alive: false },
      ],
      { eliminatedRole: 'spy', spyGuessCorrect: true }
    ),
    'spy_win'
  );
  assert.equal(
    evaluateGameOutcome(
      [
        { role: 'citizen', alive: true },
        { role: 'jester', alive: false },
        { role: 'spy', alive: true },
      ],
      { eliminatedRole: 'jester' }
    ),
    'jester_win'
  );
  assert.equal(
    evaluateGameOutcome([
      { role: 'citizen', alive: true },
      { role: 'spy', alive: true },
    ]),
    'spy_win'
  );
  assert.equal(
    evaluateGameOutcome([
      { role: 'citizen', alive: true },
      { role: 'seer', alive: true },
      { role: 'spy', alive: true },
    ]),
    'ongoing'
  );
});

test('getSeatCoordinates keeps every seat inside the Clockwork Sanctum board', () => {
  for (let i = 0; i < 16; i++) {
    const pos = getSeatCoordinates(i, 16);
    assert.ok(Math.abs(pos.x) <= 6.5, `x out of bounds: ${pos.x}`);
    assert.ok(Math.abs(pos.z) <= 6.5, `z out of bounds: ${pos.z}`);
  }
});
