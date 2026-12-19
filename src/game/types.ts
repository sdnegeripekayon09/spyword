export type GamePhase =
  | 'lobby'
  | 'reveal'
  | 'clue'
  | 'investigation'
  | 'discussion'
  | 'voting'
  | 'spy_guess'
  | 'debrief';

export type RoleId = 'citizen' | 'spy' | 'seer' | 'guardian' | 'jester';

export type ClueMode = 'turn' | 'simultaneous';

export type DifficultyLevel = 'mudah' | 'sedang' | 'menantang';

export type OutcomeId = 'ongoing' | 'citizens_win' | 'spy_win' | 'jester_win';

export interface TopicDeck {
  id: string;
  title: string;
  category: string;
  citizenWord: string;
  spyWord: string;
  difficulty: DifficultyLevel;
  prompts: string[];
  reflectionQuestions: string[];
  isCustom?: boolean;
  createdAt?: number;
}

export interface RoomSettings {
  spyCount: number;
  spyBlankMode: boolean;
  enableSeer: boolean;
  enableGuardian: boolean;
  enableJester: boolean;
  clueMode: ClueMode;
  clueSeconds: number;
  investigationSeconds: number;
  discussionSeconds: number;
  votingSeconds: number;
  spyGuessSeconds: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  avatarColor: string;
  seatIndex: number;
  connected: boolean;
  alive: boolean;
  hasSubmittedClue: boolean;
  hasVoted: boolean;
  hasUsedRoleAction: boolean;
  eliminatedRound?: number;
  revealedRole?: RoleId;
}

export interface InvestigationRecord {
  round: number;
  targetId: string;
  targetName: string;
  isSuspicious: boolean;
}

export interface PrivatePlayerState {
  playerId: string;
  role: RoleId;
  secretWord: string | null;
  investigationHistory: InvestigationRecord[];
  protectedTargetId: string | null;
  protectedTargetName: string | null;
}

export interface ClueEntry {
  id: string;
  round: number;
  playerId: string;
  playerName: string;
  avatarColor: string;
  text: string;
  promptLabel: string;
  submittedAt: number;
}

export interface VoteEntry {
  round: number;
  voterId: string;
  voterName: string;
  targetId: string;
  targetName: string;
  reasonCategory: string;
  reasonNote: string;
}

export interface VoteResultSummary {
  round: number;
  counts: Record<string, number>;
  eliminatedId: string | null;
  eliminatedName: string | null;
  eliminatedRole: RoleId | null;
  isTie: boolean;
  tiedIds: string[];
  protectedBlocked: boolean;
  votes: VoteEntry[];
}

export interface SpyGuessSummary {
  playerId: string;
  playerName: string;
  guessText: string;
  correct: boolean;
}

export interface DebriefPayload {
  outcome: OutcomeId;
  reason: string;
  citizenWord: string;
  spyWord: string;
  spyBlankMode: boolean;
  players: Array<{
    id: string;
    name: string;
    avatarColor: string;
    role: RoleId;
    alive: boolean;
    eliminatedRound?: number;
  }>;
  allClues: ClueEntry[];
  allVotes: VoteResultSummary[];
  spyGuess: SpyGuessSummary | null;
  reflectionQuestions: string[];
  highlights: string[];
}

export interface PublicTopicSummary {
  id: string;
  title: string;
  category: string;
  difficulty: DifficultyLevel;
  isCustom?: boolean;
}

export interface RoomSnapshot {
  roomCode: string;
  viewerRole: 'host' | 'player';
  viewerId: string;
  phase: GamePhase;
  round: number;
  timerEndAt: number | null;
  timerPaused: boolean;
  pausedRemainingMs: number | null;
  settings: RoomSettings;
  selectedTopic: PublicTopicSummary;
  criticalPrompt: string;
  activeSpeakerId: string | null;
  speakerOrder: string[];
  players: PublicPlayer[];
  clues: ClueEntry[];
  lastVoteResult: VoteResultSummary | null;
  accusedSpyId: string | null;
  accusedSpyName: string | null;
  debrief: DebriefPayload | null;
  privateState: PrivatePlayerState | null;
  actionLog: Array<{ id: string; text: string; tone: 'neutral' | 'gold' | 'warn' | 'info' }>;
  voteProgress: { submitted: number; total: number };
  clueProgress: { submitted: number; total: number };
}

export interface AvatarPaletteOption {
  id: string;
  name: string;
  hex: string;
}

export const AVATAR_COLORS: AvatarPaletteOption[] = [
  { id: 'sky', name: 'Biru Langit', hex: '#0284C7' },
  { id: 'amber', name: 'Emas', hex: '#D97706' },
  { id: 'forest', name: 'Hijau Daun', hex: '#15803D' },
  { id: 'coral', name: 'Merah Bata', hex: '#DC2626' },
  { id: 'violet', name: 'Nila', hex: '#6D28D9' },
  { id: 'teal', name: 'Toska', hex: '#0D9488' },
  { id: 'rose', name: 'Mawar', hex: '#BE185D' },
  { id: 'slate', name: 'Batu Tulis', hex: '#475569' },
];

export const VOTE_REASON_CATEGORIES: string[] = [
  'Petunjuk terlalu umum / aman',
  'Bertentangan dengan sifat konsep',
  'Mengikuti jawaban pemain lain',
  'Menghindari pertanyaan kunci',
  'Ada bukti dari investigasi',
  'Alasan logis lainnya',
];

export const ROLE_META: Record<
  RoleId,
  { label: string; shortLabel: string; team: 'warga' | 'penyusup' | 'netral'; summary: string; tip: string }
> = {
  citizen: {
    label: 'Warga (Peneliti)',
    shortLabel: 'Warga',
    team: 'warga',
    summary: 'Beri petunjuk akurat tanpa terlalu gamblang, lalu temukan Penyusup lewat bukti logika.',
    tip: 'Bandingkan apakah petunjuk teman sesuai dengan konsep utama Anda.',
  },
  spy: {
    label: 'Penyusup (Spy)',
    shortLabel: 'Penyusup',
    team: 'penyusup',
    summary: 'Anda menerima konsep pengecoh yang mirip. Dengarkan pola jawaban warga agar tidak mencurigakan.',
    tip: 'Jika tereliminasi, Anda mendapat satu kesempatan menebak kata utama warga.',
  },
  seer: {
    label: 'Pengamat (Seer)',
    shortLabel: 'Pengamat',
    team: 'warga',
    summary: 'Sekali per ronde pada fase Investigasi, pindai satu pemain untuk tahu apakah ia Mencurigakan atau Warga.',
    tip: 'Sampaikan temuan secara logis agar tidak langsung ditebak oleh Penyusup.',
  },
  guardian: {
    label: 'Penjaga (Guardian)',
    shortLabel: 'Penjaga',
    team: 'warga',
    summary: 'Sekali per ronde pada fase Investigasi, lindungi satu pemain agar tidak tereliminasi pada voting ronde ini.',
    tip: 'Lindungi pemain yang argumennya paling penting bagi kelompok.',
  },
  jester: {
    label: 'Penguji Asumsi',
    shortLabel: 'Penguji',
    team: 'netral',
    summary: 'Tujuanmu menguji kekritisan kelas: jika kamu terpilih tereliminasi, kamu menang karena kelompok terpengaruh asumsi.',
    tip: 'Ajak kelas membedakan fakta kuat dari sekadar opini mayoritas.',
  },
};

export const PHASE_LABELS: Record<GamePhase, string> = {
  lobby: 'Lobi Persiapan',
  reveal: 'Pembagian Peran',
  clue: 'Fase Petunjuk',
  investigation: 'Investigasi Peran',
  discussion: 'Diskusi Kritis',
  voting: 'Voting Berbukti',
  spy_guess: 'Tebakan Terakhir',
  debrief: 'Debrief & Refleksi',
};
