import type {
  OutcomeId,
  RoleId,
  RoomSettings,
  TopicDeck,
  VoteEntry,
  VoteResultSummary,
} from './types';

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  spyCount: 1,
  spyBlankMode: false,
  enableSeer: true,
  enableGuardian: true,
  enableJester: false,
  clueMode: 'turn',
  clueSeconds: 45,
  investigationSeconds: 30,
  discussionSeconds: 90,
  votingSeconds: 45,
  spyGuessSeconds: 25,
};

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(rng: () => number = Math.random, length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length) % ROOM_CODE_ALPHABET.length;
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function validatePlayerName(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = sanitizeText(raw, 20);
  if (cleaned.length < 2) {
    return { ok: false, error: 'Nama pemain minimal 2 karakter.' };
  }
  return { ok: true, value: cleaned };
}

export function validateClueText(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = sanitizeText(raw, 160);
  if (cleaned.length < 3) {
    return { ok: false, error: 'Petunjuk minimal 3 karakter agar bermakna untuk didiskusikan.' };
  }
  return { ok: true, value: cleaned };
}

export function normalizeForCompare(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateTopicInput(raw: Partial<TopicDeck>): { ok: true; value: TopicDeck } | { ok: false; error: string } {
  const title = sanitizeText(raw.title ?? '', 60);
  const category = sanitizeText(raw.category ?? 'Topik Kustom', 32) || 'Topik Kustom';
  const citizenWord = sanitizeText(raw.citizenWord ?? '', 40);
  const spyWord = sanitizeText(raw.spyWord ?? '', 40);
  const difficulty =
    raw.difficulty === 'mudah' || raw.difficulty === 'sedang' || raw.difficulty === 'menantang'
      ? raw.difficulty
      : 'sedang';

  if (citizenWord.length < 2 || spyWord.length < 2) {
    return { ok: false, error: 'Kata Warga dan Kata Penyusup masing-masing minimal 2 karakter.' };
  }
  if (normalizeForCompare(citizenWord) === normalizeForCompare(spyWord)) {
    return { ok: false, error: 'Kata Warga dan Kata Penyusup harus berbeda agar deduksi berjalan.' };
  }

  const finalTitle = title.length >= 2 ? title : `${citizenWord} vs ${spyWord}`;
  const rawPrompts = Array.isArray(raw.prompts) ? raw.prompts : [];
  const prompts = rawPrompts
    .map((p) => sanitizeText(p, 120))
    .filter((p) => p.length >= 5)
    .slice(0, 5);

  if (prompts.length === 0) {
    prompts.push(
      'Sebutkan ciri utama atau syarat yang membedakan konsep ini.',
      'Berikan contoh konkret penerapan konsep ini dalam kehidupan sehari-hari.',
      'Jelaskan dampak atau manfaat langsung dari konsep ini.'
    );
  }

  const rawReflections = Array.isArray(raw.reflectionQuestions) ? raw.reflectionQuestions : [];
  const reflectionQuestions = rawReflections
    .map((q) => sanitizeText(q, 140))
    .filter((q) => q.length >= 5)
    .slice(0, 4);

  if (reflectionQuestions.length === 0) {
    reflectionQuestions.push(
      `Petunjuk mana yang paling tegas membedakan ${citizenWord} dari ${spyWord}?`,
      'Bukti apa yang sempat membuat kelas ragu atau salah menduga?'
    );
  }

  return {
    ok: true,
    value: {
      id: raw.id ? sanitizeText(raw.id, 60) : `custom-${Date.now()}-${generateRoomCode(Math.random, 4).toLowerCase()}`,
      title: finalTitle,
      category,
      citizenWord,
      spyWord,
      difficulty,
      prompts,
      reflectionQuestions,
      isCustom: true,
      createdAt: Date.now(),
    },
  };
}

export function shuffleWithRng<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function clampSpyCount(playerCount: number, requested: number): number {
  const maxSpies = Math.max(1, Math.floor((playerCount - 1) / 3));
  return Math.max(1, Math.min(maxSpies, Math.round(requested || 1)));
}

export function assignRoles(
  playerIds: string[],
  settings: Pick<RoomSettings, 'spyCount' | 'enableSeer' | 'enableGuardian' | 'enableJester'>,
  rng: () => number = Math.random
): Record<string, RoleId> {
  const shuffled = shuffleWithRng(playerIds, rng);
  const roles: Record<string, RoleId> = {};
  const count = shuffled.length;
  if (count === 0) return roles;

  let cursor = 0;
  const spyTotal = count >= 4 ? clampSpyCount(count, settings.spyCount) : 1;

  for (let i = 0; i < spyTotal && cursor < count; i++, cursor++) {
    roles[shuffled[cursor]] = 'spy';
  }

  if (settings.enableSeer && cursor < count && count >= 4) {
    roles[shuffled[cursor]] = 'seer';
    cursor++;
  }

  if (settings.enableGuardian && cursor < count && count >= 5) {
    roles[shuffled[cursor]] = 'guardian';
    cursor++;
  }

  if (settings.enableJester && cursor < count && count >= 6) {
    roles[shuffled[cursor]] = 'jester';
    cursor++;
  }

  while (cursor < count) {
    roles[shuffled[cursor]] = 'citizen';
    cursor++;
  }

  return roles;
}

export function pickSecretWord(role: RoleId, topic: Pick<TopicDeck, 'citizenWord' | 'spyWord'>, spyBlankMode: boolean): string | null {
  if (role === 'spy') {
    return spyBlankMode ? null : topic.spyWord;
  }
  return topic.citizenWord;
}

export function checkSpyGuess(guessText: string, citizenWord: string): boolean {
  const normGuess = normalizeForCompare(guessText);
  const normTarget = normalizeForCompare(citizenWord);
  if (!normGuess || !normTarget) return false;
  return normGuess === normTarget;
}

export function tallyVotes(
  round: number,
  votes: VoteEntry[],
  alivePlayerIds: string[],
  protectedPlayerId: string | null,
  playerLookup: Record<string, { name: string; role: RoleId }>
): VoteResultSummary {
  const aliveSet = new Set(alivePlayerIds);
  const validVotes = votes.filter((v) => aliveSet.has(v.voterId) && aliveSet.has(v.targetId));
  const counts: Record<string, number> = {};

  for (const v of validVotes) {
    counts[v.targetId] = (counts[v.targetId] ?? 0) + 1;
  }

  let maxVotes = 0;
  let tiedIds: string[] = [];

  for (const [targetId, count] of Object.entries(counts)) {
    if (count > maxVotes) {
      maxVotes = count;
      tiedIds = [targetId];
    } else if (count === maxVotes) {
      tiedIds.push(targetId);
    }
  }

  if (maxVotes === 0 || tiedIds.length !== 1) {
    return {
      round,
      counts,
      eliminatedId: null,
      eliminatedName: null,
      eliminatedRole: null,
      isTie: maxVotes > 0 && tiedIds.length > 1,
      tiedIds,
      protectedBlocked: false,
      votes: validVotes,
    };
  }

  const candidateId = tiedIds[0];
  if (protectedPlayerId && candidateId === protectedPlayerId) {
    return {
      round,
      counts,
      eliminatedId: null,
      eliminatedName: null,
      eliminatedRole: null,
      isTie: false,
      tiedIds: [],
      protectedBlocked: true,
      votes: validVotes,
    };
  }

  const info = playerLookup[candidateId];
  return {
    round,
    counts,
    eliminatedId: candidateId,
    eliminatedName: info?.name ?? 'Pemain',
    eliminatedRole: info?.role ?? 'citizen',
    isTie: false,
    tiedIds: [],
    protectedBlocked: false,
    votes: validVotes,
  };
}

export function evaluateGameOutcome(
  players: Array<{ role: RoleId; alive: boolean }>,
  options?: { eliminatedRole?: RoleId | null; spyGuessCorrect?: boolean }
): OutcomeId {
  if (options?.eliminatedRole === 'jester') {
    return 'jester_win';
  }
  if (options?.spyGuessCorrect === true) {
    return 'spy_win';
  }

  const aliveSpies = players.filter((p) => p.alive && p.role === 'spy').length;
  const aliveNonSpies = players.filter((p) => p.alive && p.role !== 'spy').length;

  if (aliveSpies === 0) {
    return 'citizens_win';
  }
  if (aliveSpies >= aliveNonSpies) {
    return 'spy_win';
  }
  return 'ongoing';
}

export function getCriticalPrompt(topic: Pick<TopicDeck, 'prompts'>, round: number): string {
  if (!topic.prompts || topic.prompts.length === 0) {
    return 'Sebutkan satu petunjuk logis yang menggambarkan konsep Anda.';
  }
  const idx = Math.max(0, round - 1) % topic.prompts.length;
  return topic.prompts[idx];
}

export function sanitizeRoomSettings(raw: Partial<RoomSettings>, playerCount: number): RoomSettings {
  const num = (v: unknown, min: number, max: number, fallback: number) => {
    const parsed = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
    return Math.max(min, Math.min(max, parsed));
  };

  return {
    spyCount: clampSpyCount(Math.max(4, playerCount), raw.spyCount ?? DEFAULT_ROOM_SETTINGS.spyCount),
    spyBlankMode: Boolean(raw.spyBlankMode ?? DEFAULT_ROOM_SETTINGS.spyBlankMode),
    enableSeer: raw.enableSeer !== undefined ? Boolean(raw.enableSeer) : DEFAULT_ROOM_SETTINGS.enableSeer,
    enableGuardian: raw.enableGuardian !== undefined ? Boolean(raw.enableGuardian) : DEFAULT_ROOM_SETTINGS.enableGuardian,
    enableJester: Boolean(raw.enableJester ?? DEFAULT_ROOM_SETTINGS.enableJester),
    clueMode: raw.clueMode === 'simultaneous' ? 'simultaneous' : 'turn',
    clueSeconds: num(raw.clueSeconds, 15, 180, DEFAULT_ROOM_SETTINGS.clueSeconds),
    investigationSeconds: num(raw.investigationSeconds, 15, 90, DEFAULT_ROOM_SETTINGS.investigationSeconds),
    discussionSeconds: num(raw.discussionSeconds, 30, 300, DEFAULT_ROOM_SETTINGS.discussionSeconds),
    votingSeconds: num(raw.votingSeconds, 20, 180, DEFAULT_ROOM_SETTINGS.votingSeconds),
    spyGuessSeconds: num(raw.spyGuessSeconds, 15, 90, DEFAULT_ROOM_SETTINGS.spyGuessSeconds),
  };
}

/**
 * Returns grounded world (x, z) positions around the sunlit 8x8 Clockwork Sanctum island
 * avoiding the 4 corner fire braziers and leaving the central dais open for discussion glow.
 */
export function getSeatCoordinates(seatIndex: number, totalSeats: number): { x: number; z: number; angle: number } {
  const count = Math.max(1, totalSeats);
  const angle = (seatIndex / count) * Math.PI * 2 - Math.PI / 2;
  const radius = count <= 10 ? 5.2 : 6.0;
  // Slightly squircle so pawns stay comfortably inside the beveled sandstone tiles
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const maxAbs = Math.max(Math.abs(cos), Math.abs(sin)) || 1;
  const blend = 0.25;
  const rx = (cos * (1 - blend) + (cos / maxAbs) * blend) * radius;
  const rz = (sin * (1 - blend) + (sin / maxAbs) * blend) * radius;
  return { x: rx, z: rz, angle };
}

export function buildDebriefHighlights(
  votes: VoteResultSummary[],
  players: Array<{ id: string; name: string; role: RoleId }>
): string[] {
  const highlights: string[] = [];
  const roleById = new Map(players.map((p) => [p.id, p]));

  const lastBlocked = votes.find((v) => v.protectedBlocked);
  if (lastBlocked) {
    highlights.push('Penjaga berhasil menggagalkan eliminasi di putaran kritis.');
  }

  const spyCatchRound = votes.find((v) => v.eliminatedRole === 'spy');
  if (spyCatchRound && spyCatchRound.eliminatedName) {
    const correctVoters = spyCatchRound.votes
      .filter((v) => v.targetId === spyCatchRound.eliminatedId)
      .map((v) => v.voterName);
    if (correctVoters.length > 0) {
      highlights.push(
        `Deduksi tajam di Ronde ${spyCatchRound.round}: ${correctVoters.slice(0, 3).join(', ')} berhasil membaca petunjuk ${spyCatchRound.eliminatedName}.`
      );
    }
  }

  const reasonCounts: Record<string, number> = {};
  for (const r of votes) {
    for (const v of r.votes) {
      reasonCounts[v.reasonCategory] = (reasonCounts[v.reasonCategory] ?? 0) + 1;
    }
  }
  const topReason = Object.entries(reasonCounts).sort((a, b) => b[1] - a[1])[0];
  if (topReason) {
    highlights.push(`Alasan voting paling sering digunakan: "${topReason[0]}" (${topReason[1]} suara).`);
  }

  if (highlights.length === 0) {
    const citizenNames = players
      .filter((p) => roleById.get(p.id)?.role === 'citizen')
      .map((p) => p.name);
    if (citizenNames.length > 0) {
      highlights.push('Diskusi selesai! Ajak kelas membandingkan petunjuk pertama dan alasan akhir.');
    }
  }

  return highlights.slice(0, 3);
}
