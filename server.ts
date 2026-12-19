import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  DEFAULT_ROOM_SETTINGS,
  assignRoles,
  buildDebriefHighlights,
  checkSpyGuess,
  evaluateGameOutcome,
  generateRoomCode,
  getCriticalPrompt,
  normalizeRoomCode,
  pickSecretWord,
  sanitizeRoomSettings,
  sanitizeText,
  shuffleWithRng,
  tallyVotes,
  validateClueText,
  validatePlayerName,
  validateTopicInput,
} from './src/game/rules';
import { BUILT_IN_TOPICS, DEFAULT_TOPIC_ID } from './src/game/topics';
import type {
  ClueEntry,
  DebriefPayload,
  GamePhase,
  InvestigationRecord,
  OutcomeId,
  PublicPlayer,
  RoleId,
  RoomSettings,
  RoomSnapshot,
  SpyGuessSummary,
  TopicDeck,
  VoteEntry,
  VoteResultSummary,
} from './src/game/types';
import { AVATAR_COLORS, VOTE_REASON_CATEGORIES } from './src/game/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS_PER_ROOM = 24;
const MIN_PLAYERS_TO_START = 4;
const MAX_ROOMS = 200;
const STALE_ROOM_MS = 3 * 60 * 60 * 1000;

interface ServerPlayer {
  id: string;
  token: string;
  name: string;
  avatarColor: string;
  seatIndex: number;
  connected: boolean;
  alive: boolean;
  role: RoleId;
  secretWord: string | null;
  hasSubmittedClue: boolean;
  hasVoted: boolean;
  hasUsedRoleAction: boolean;
  eliminatedRound?: number;
  investigationHistory: InvestigationRecord[];
  protectedTargetId: string | null;
}

interface ActionLogItem {
  id: string;
  text: string;
  tone: 'neutral' | 'gold' | 'warn' | 'info';
}

interface ServerRoom {
  roomCode: string;
  hostId: string;
  hostToken: string;
  hostConnected: boolean;
  phase: GamePhase;
  round: number;
  timerEndAt: number | null;
  timerPaused: boolean;
  pausedRemainingMs: number | null;
  settings: RoomSettings;
  selectedTopic: TopicDeck;
  criticalPrompt: string;
  activeSpeakerId: string | null;
  speakerOrder: string[];
  players: ServerPlayer[];
  clues: ClueEntry[];
  currentVotes: VoteEntry[];
  voteHistory: VoteResultSummary[];
  lastVoteResult: VoteResultSummary | null;
  roundProtectedTargetId: string | null;
  accusedSpyId: string | null;
  spyGuess: SpyGuessSummary | null;
  debrief: DebriefPayload | null;
  actionLog: ActionLogItem[];
  lastActivityAt: number;
  phaseTimer: NodeJS.Timeout | null;
}

interface SocketMeta {
  roomCode: string | null;
  viewerRole: 'host' | 'player' | null;
  viewerId: string | null;
  msgTimestamps: number[];
  isAlive: boolean;
}

const rooms = new Map<string, ServerRoom>();
const socketMeta = new WeakMap<WebSocket, SocketMeta>();
const roomSockets = new Map<string, Set<WebSocket>>();

function createToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

function safeSend(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore closed socket send errors
    }
  }
}

function addActionLog(room: ServerRoom, text: string, tone: ActionLogItem['tone'] = 'neutral'): void {
  room.actionLog.unshift({ id: createId('log'), text, tone });
  if (room.actionLog.length > 18) {
    room.actionLog.length = 18;
  }
}

function clearRoomTimer(room: ServerRoom): void {
  if (room.phaseTimer) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
  }
}

function getRoomSockets(roomCode: string): Set<WebSocket> {
  let set = roomSockets.get(roomCode);
  if (!set) {
    set = new Set<WebSocket>();
    roomSockets.set(roomCode, set);
  }
  return set;
}

function attachSocketToRoom(ws: WebSocket, roomCode: string, viewerRole: 'host' | 'player', viewerId: string): void {
  detachSocket(ws);
  const meta = socketMeta.get(ws);
  if (!meta) return;
  meta.roomCode = roomCode;
  meta.viewerRole = viewerRole;
  meta.viewerId = viewerId;
  getRoomSockets(roomCode).add(ws);
}

function detachSocket(ws: WebSocket): void {
  const meta = socketMeta.get(ws);
  if (!meta || !meta.roomCode) return;
  const { roomCode, viewerRole, viewerId } = meta;
  const set = roomSockets.get(roomCode);
  if (set) {
    set.delete(ws);
    if (set.size === 0) roomSockets.delete(roomCode);
  }
  const room = rooms.get(roomCode);
  if (room) {
    const stillConnected = Array.from(roomSockets.get(roomCode) ?? []).some((sock) => {
      const m = socketMeta.get(sock);
      return m && m.viewerRole === viewerRole && m.viewerId === viewerId && sock.readyState === WebSocket.OPEN;
    });
    if (!stillConnected) {
      if (viewerRole === 'host') {
        room.hostConnected = false;
      } else if (viewerRole === 'player' && viewerId) {
        const p = room.players.find((pl) => pl.id === viewerId);
        if (p) {
          p.connected = false;
          broadcastRoom(room);
        }
      }
    }
  }
  meta.roomCode = null;
  meta.viewerRole = null;
  meta.viewerId = null;
}

function buildSnapshot(room: ServerRoom, viewerRole: 'host' | 'player', viewerId: string): RoomSnapshot {
  const isDebrief = room.phase === 'debrief';
  const publicPlayers: PublicPlayer[] = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    avatarColor: p.avatarColor,
    seatIndex: p.seatIndex,
    connected: p.connected,
    alive: p.alive,
    hasSubmittedClue: p.hasSubmittedClue,
    hasVoted: p.hasVoted,
    hasUsedRoleAction: p.hasUsedRoleAction,
    eliminatedRound: p.eliminatedRound,
    revealedRole: isDebrief || !p.alive ? p.role : undefined,
  }));

  const viewerPlayer =
    viewerRole === 'player' ? room.players.find((p) => p.id === viewerId) ?? null : null;

  const privateState = viewerPlayer && room.phase !== 'lobby'
    ? {
        playerId: viewerPlayer.id,
        role: viewerPlayer.role,
        secretWord: viewerPlayer.secretWord,
        investigationHistory: viewerPlayer.investigationHistory,
        protectedTargetId: viewerPlayer.protectedTargetId,
        protectedTargetName:
          viewerPlayer.protectedTargetId
            ? room.players.find((p) => p.id === viewerPlayer.protectedTargetId)?.name ?? null
            : null,
      }
    : null;

  const alivePlayers = room.players.filter((p) => p.alive);
  const accusedSpy = room.accusedSpyId
    ? room.players.find((p) => p.id === room.accusedSpyId) ?? null
    : null;

  return {
    roomCode: room.roomCode,
    viewerRole,
    viewerId,
    phase: room.phase,
    round: room.round,
    timerEndAt: room.timerEndAt,
    timerPaused: room.timerPaused,
    pausedRemainingMs: room.pausedRemainingMs,
    settings: room.settings,
    selectedTopic: {
      id: room.selectedTopic.id,
      title: room.selectedTopic.title,
      category: room.selectedTopic.category,
      difficulty: room.selectedTopic.difficulty,
      isCustom: room.selectedTopic.isCustom,
    },
    criticalPrompt: room.criticalPrompt,
    activeSpeakerId: room.activeSpeakerId,
    speakerOrder: room.speakerOrder,
    players: publicPlayers,
    clues: room.clues,
    lastVoteResult: room.lastVoteResult,
    accusedSpyId: accusedSpy?.id ?? null,
    accusedSpyName: accusedSpy?.name ?? null,
    debrief: isDebrief ? room.debrief : null,
    privateState,
    actionLog: room.actionLog,
    voteProgress: {
      submitted: alivePlayers.filter((p) => p.hasVoted).length,
      total: alivePlayers.length,
    },
    clueProgress: {
      submitted: alivePlayers.filter((p) => p.hasSubmittedClue).length,
      total: alivePlayers.length,
    },
  };
}

function broadcastRoom(room: ServerRoom): void {
  room.lastActivityAt = Date.now();
  const sockets = roomSockets.get(room.roomCode);
  if (!sockets) return;
  for (const sock of sockets) {
    const meta = socketMeta.get(sock);
    if (!meta || !meta.viewerRole || !meta.viewerId) continue;
    safeSend(sock, {
      type: 'room:state',
      state: buildSnapshot(room, meta.viewerRole, meta.viewerId),
    });
  }
}

function schedulePhaseTimer(room: ServerRoom, seconds: number, onExpire: () => void): void {
  clearRoomTimer(room);
  room.timerPaused = false;
  room.pausedRemainingMs = null;
  if (seconds <= 0) {
    room.timerEndAt = null;
    return;
  }
  const ms = seconds * 1000;
  room.timerEndAt = Date.now() + ms;
  room.phaseTimer = setTimeout(() => {
    room.phaseTimer = null;
    room.timerEndAt = null;
    onExpire();
  }, ms);
}

function finishGame(room: ServerRoom, outcome: OutcomeId, reason: string): void {
  clearRoomTimer(room);
  room.phase = 'debrief';
  room.timerEndAt = null;
  room.timerPaused = false;
  room.pausedRemainingMs = null;
  room.activeSpeakerId = null;

  const debriefPlayers = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    avatarColor: p.avatarColor,
    role: p.role,
    alive: p.alive,
    eliminatedRound: p.eliminatedRound,
  }));

  room.debrief = {
    outcome,
    reason,
    citizenWord: room.selectedTopic.citizenWord,
    spyWord: room.selectedTopic.spyWord,
    spyBlankMode: room.settings.spyBlankMode,
    players: debriefPlayers,
    allClues: room.clues,
    allVotes: room.voteHistory,
    spyGuess: room.spyGuess,
    reflectionQuestions: room.selectedTopic.reflectionQuestions,
    highlights: buildDebriefHighlights(room.voteHistory, debriefPlayers),
  };

  addActionLog(room, reason, 'gold');
  broadcastRoom(room);
}

function hasActiveInvestigationRoles(room: ServerRoom): boolean {
  return room.players.some(
    (p) =>
      p.alive &&
      ((p.role === 'seer' && room.settings.enableSeer) ||
        (p.role === 'guardian' && room.settings.enableGuardian))
  );
}

function enterCluePhase(room: ServerRoom): void {
  clearRoomTimer(room);
  room.phase = 'clue';
  room.criticalPrompt = getCriticalPrompt(room.selectedTopic, room.round);
  for (const p of room.players) {
    p.hasSubmittedClue = false;
  }
  const aliveIds = shuffleWithRng(room.players.filter((p) => p.alive).map((p) => p.id));
  room.speakerOrder = aliveIds;
  room.activeSpeakerId = room.settings.clueMode === 'turn' ? aliveIds[0] ?? null : null;
  addActionLog(room, `Ronde ${room.round} dimulai: giliran memberi petunjuk.`, 'info');
  const duration =
    room.settings.clueMode === 'simultaneous'
      ? Math.max(room.settings.clueSeconds, 45)
      : room.settings.clueSeconds;
  schedulePhaseTimer(room, duration, () => {
    if (room.phase !== 'clue') return;
    if (room.settings.clueMode === 'turn') {
      advanceSpeakerOrPhase(room);
    } else {
      afterCluePhase(room);
    }
  });
  broadcastRoom(room);
}

function advanceSpeakerOrPhase(room: ServerRoom): void {
  if (room.phase !== 'clue') return;
  if (room.settings.clueMode === 'simultaneous') {
    afterCluePhase(room);
    return;
  }
  const remaining = room.speakerOrder.filter((id) => {
    const p = room.players.find((pl) => pl.id === id);
    return p && p.alive && !p.hasSubmittedClue;
  });
  const currentIdx = room.activeSpeakerId ? room.speakerOrder.indexOf(room.activeSpeakerId) : -1;
  const nextSpeaker = room.speakerOrder.slice(currentIdx + 1).find((id) => {
    const p = room.players.find((pl) => pl.id === id);
    return p && p.alive && !p.hasSubmittedClue;
  });

  if (nextSpeaker) {
    room.activeSpeakerId = nextSpeaker;
    schedulePhaseTimer(room, room.settings.clueSeconds, () => advanceSpeakerOrPhase(room));
    broadcastRoom(room);
    return;
  }

  if (remaining.length > 0 && remaining[0] !== room.activeSpeakerId) {
    room.activeSpeakerId = remaining[0];
    schedulePhaseTimer(room, room.settings.clueSeconds, () => advanceSpeakerOrPhase(room));
    broadcastRoom(room);
    return;
  }

  afterCluePhase(room);
}

function afterCluePhase(room: ServerRoom): void {
  if (hasActiveInvestigationRoles(room)) {
    enterInvestigationPhase(room);
  } else {
    enterDiscussionPhase(room);
  }
}

function enterInvestigationPhase(room: ServerRoom): void {
  clearRoomTimer(room);
  room.phase = 'investigation';
  room.activeSpeakerId = null;
  room.roundProtectedTargetId = null;
  for (const p of room.players) {
    p.hasUsedRoleAction = false;
    p.protectedTargetId = null;
  }
  addActionLog(room, 'Fase Investigasi: Pengamat dan Penjaga bertindak diam-diam.', 'info');
  schedulePhaseTimer(room, room.settings.investigationSeconds, () => {
    if (room.phase === 'investigation') enterDiscussionPhase(room);
  });
  broadcastRoom(room);
}

function enterDiscussionPhase(room: ServerRoom): void {
  clearRoomTimer(room);
  room.phase = 'discussion';
  room.activeSpeakerId = null;
  addActionLog(room, 'Diskusi kritis dibuka! Uji semua petunjuk sebelum voting.', 'gold');
  schedulePhaseTimer(room, room.settings.discussionSeconds, () => {
    if (room.phase === 'discussion') enterVotingPhase(room);
  });
  broadcastRoom(room);
}

function enterVotingPhase(room: ServerRoom): void {
  clearRoomTimer(room);
  room.phase = 'voting';
  room.currentVotes = [];
  room.activeSpeakerId = null;
  for (const p of room.players) {
    p.hasVoted = false;
  }
  addActionLog(room, 'Voting berbukti dibuka: pilih tersangka beserta alasan logis.', 'warn');
  schedulePhaseTimer(room, room.settings.votingSeconds, () => {
    if (room.phase === 'voting') resolveVoting(room);
  });
  broadcastRoom(room);
}

function resolveVoting(room: ServerRoom): void {
  if (room.phase !== 'voting') return;
  clearRoomTimer(room);
  const aliveIds = room.players.filter((p) => p.alive).map((p) => p.id);
  const lookup: Record<string, { name: string; role: RoleId }> = {};
  for (const p of room.players) {
    lookup[p.id] = { name: p.name, role: p.role };
  }

  const summary = tallyVotes(
    room.round,
    room.currentVotes,
    aliveIds,
    room.roundProtectedTargetId,
    lookup
  );

  room.lastVoteResult = summary;
  room.voteHistory.push(summary);

  if (summary.protectedBlocked) {
    addActionLog(room, 'Penjaga berhasil melindungi target voting! Tidak ada eliminasi ronde ini.', 'info');
    proceedToNextRound(room);
    return;
  }

  if (summary.isTie || !summary.eliminatedId) {
    addActionLog(
      room,
      summary.isTie
        ? 'Suara seri! Tidak ada eliminasi — kelas perlu menajamkan bukti di ronde berikutnya.'
        : 'Tidak ada suara yang masuk. Ronde berlanjut.',
      'neutral'
    );
    proceedToNextRound(room);
    return;
  }

  const target = room.players.find((p) => p.id === summary.eliminatedId);
  if (!target) {
    proceedToNextRound(room);
    return;
  }

  target.alive = false;
  target.eliminatedRound = room.round;

  if (target.role === 'jester') {
    finishGame(
      room,
      'jester_win',
      `${target.name} adalah Penguji Asumsi! Kelompok terpengaruh dugaan sehingga Penguji Asumsi menang.`
    );
    return;
  }

  if (target.role === 'spy') {
    const remainingSpies = room.players.filter((p) => p.alive && p.role === 'spy').length;
    if (remainingSpies === 0) {
      room.phase = 'spy_guess';
      room.accusedSpyId = target.id;
      addActionLog(
        room,
        `${target.name} ternyata Penyusup! Satu kesempatan terakhir untuk menebak Kata Utama Warga.`,
        'gold'
      );
      schedulePhaseTimer(room, room.settings.spyGuessSeconds, () => {
        if (room.phase === 'spy_guess') {
          resolveSpyGuess(room, '');
        }
      });
      broadcastRoom(room);
      return;
    }
    addActionLog(room, `${target.name} tereliminasi dan merupakan salah satu Penyusup!`, 'gold');
  } else {
    addActionLog(room, `${target.name} tereliminasi — ternyata bukan Penyusup.`, 'warn');
  }

  const outcome = evaluateGameOutcome(room.players, { eliminatedRole: target.role });
  if (outcome === 'spy_win') {
    finishGame(room, 'spy_win', 'Jumlah Penyusup menyamai Warga. Penyusup memenangkan ronde ini!');
    return;
  }
  if (outcome === 'citizens_win') {
    finishGame(room, 'citizens_win', 'Semua Penyusup berhasil diidentifikasi! Tim Warga menang.');
    return;
  }

  proceedToNextRound(room);
}

function resolveSpyGuess(room: ServerRoom, rawGuess: string): void {
  if (room.phase !== 'spy_guess') return;
  clearRoomTimer(room);
  const spy = room.players.find((p) => p.id === room.accusedSpyId);
  const cleaned = sanitizeText(rawGuess, 50);
  const correct = cleaned.length > 0 && checkSpyGuess(cleaned, room.selectedTopic.citizenWord);

  room.spyGuess = {
    playerId: spy?.id ?? '',
    playerName: spy?.name ?? 'Penyusup',
    guessText: cleaned || '(Tidak sempat menebak)',
    correct,
  };

  if (correct) {
    finishGame(
      room,
      'spy_win',
      `${spy?.name ?? 'Penyusup'} tertangkap, namun berhasil menebak Kata Utama "${room.selectedTopic.citizenWord}"!`
    );
  } else {
    finishGame(
      room,
      'citizens_win',
      `${spy?.name ?? 'Penyusup'} berhasil ditangkap dan gagal menebak Kata Utama. Tim Warga menang!`
    );
  }
}

function proceedToNextRound(room: ServerRoom): void {
  const outcome = evaluateGameOutcome(room.players);
  if (outcome === 'spy_win') {
    finishGame(room, 'spy_win', 'Penyusup berhasil menyamakan jumlah dengan Warga!');
    return;
  }
  if (outcome === 'citizens_win') {
    finishGame(room, 'citizens_win', 'Semua Penyusup telah ditemukan!');
    return;
  }
  room.round += 1;
  enterCluePhase(room);
}

function resetToLobby(room: ServerRoom): void {
  clearRoomTimer(room);
  room.phase = 'lobby';
  room.round = 1;
  room.timerEndAt = null;
  room.timerPaused = false;
  room.pausedRemainingMs = null;
  room.activeSpeakerId = null;
  room.speakerOrder = [];
  room.clues = [];
  room.currentVotes = [];
  room.voteHistory = [];
  room.lastVoteResult = null;
  room.roundProtectedTargetId = null;
  room.accusedSpyId = null;
  room.spyGuess = null;
  room.debrief = null;
  room.criticalPrompt = getCriticalPrompt(room.selectedTopic, 1);

  for (const p of room.players) {
    p.alive = true;
    p.role = 'citizen';
    p.secretWord = null;
    p.hasSubmittedClue = false;
    p.hasVoted = false;
    p.hasUsedRoleAction = false;
    p.eliminatedRound = undefined;
    p.investigationHistory = [];
    p.protectedTargetId = null;
  }

  addActionLog(room, 'Ruang kembali ke lobi. Siap untuk ronde baru!', 'info');
  broadcastRoom(room);
}

function handleWsMessage(ws: WebSocket, rawData: string): void {
  const meta = socketMeta.get(ws);
  if (!meta) return;

  // Per-socket rate limit: max 30 messages / 2s
  const now = Date.now();
  meta.msgTimestamps = meta.msgTimestamps.filter((ts) => now - ts < 2000);
  if (meta.msgTimestamps.length >= 30) {
    safeSend(ws, { type: 'error', message: 'Terlalu banyak permintaan. Mohon tunggu sebentar.' });
    return;
  }
  meta.msgTimestamps.push(now);

  let msg: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawData);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
    msg = parsed as Record<string, unknown>;
  } catch {
    safeSend(ws, { type: 'error', message: 'Format pesan tidak valid.' });
    return;
  }

  const type = typeof msg.type === 'string' ? msg.type : '';

  if (type === 'room:create') {
    if (rooms.size >= MAX_ROOMS) {
      safeSend(ws, { type: 'error', message: 'Server sedang penuh. Coba beberapa saat lagi.' });
      return;
    }
    let code = generateRoomCode();
    let tries = 0;
    while (rooms.has(code) && tries < 20) {
      code = generateRoomCode();
      tries++;
    }
    const defaultTopic = BUILT_IN_TOPICS.find((t) => t.id === DEFAULT_TOPIC_ID) ?? BUILT_IN_TOPICS[0];
    const hostId = createId('host');
    const hostToken = createToken();
    const room: ServerRoom = {
      roomCode: code,
      hostId,
      hostToken,
      hostConnected: true,
      phase: 'lobby',
      round: 1,
      timerEndAt: null,
      timerPaused: false,
      pausedRemainingMs: null,
      settings: { ...DEFAULT_ROOM_SETTINGS },
      selectedTopic: defaultTopic,
      criticalPrompt: getCriticalPrompt(defaultTopic, 1),
      activeSpeakerId: null,
      speakerOrder: [],
      players: [],
      clues: [],
      currentVotes: [],
      voteHistory: [],
      lastVoteResult: null,
      roundProtectedTargetId: null,
      accusedSpyId: null,
      spyGuess: null,
      debrief: null,
      actionLog: [{ id: createId('log'), text: `Ruang ${code} siap. Bagikan kode ke siswa.`, tone: 'gold' }],
      lastActivityAt: Date.now(),
      phaseTimer: null,
    };
    rooms.set(code, room);
    attachSocketToRoom(ws, code, 'host', hostId);
    safeSend(ws, {
      type: 'room:session',
      roomCode: code,
      viewerRole: 'host',
      viewerId: hostId,
      token: hostToken,
    });
    safeSend(ws, {
      type: 'room:state',
      state: buildSnapshot(room, 'host', hostId),
    });
    return;
  }

  if (type === 'room:join') {
    const code = normalizeRoomCode(String(msg.roomCode ?? ''));
    const room = rooms.get(code);
    if (!room) {
      safeSend(ws, { type: 'error', message: `Ruang dengan kode "${code || '-'}" tidak ditemukan.` });
      return;
    }
    if (room.phase !== 'lobby') {
      safeSend(ws, { type: 'error', message: 'Ronde di ruang ini sudah dimulai. Tunggu ronde berikutnya.' });
      return;
    }
    if (room.players.length >= MAX_PLAYERS_PER_ROOM) {
      safeSend(ws, { type: 'error', message: 'Ruang sudah penuh (maksimal 24 siswa).' });
      return;
    }
    const nameRes = validatePlayerName(msg.name);
    if (!nameRes.ok) {
      safeSend(ws, { type: 'error', message: nameRes.error });
      return;
    }
    const dup = room.players.some((p) => p.name.toLowerCase() === nameRes.value.toLowerCase());
    if (dup) {
      safeSend(ws, { type: 'error', message: `Nama "${nameRes.value}" sudah digunakan di ruang ini.` });
      return;
    }
    const requestedColor = typeof msg.avatarColor === 'string' ? msg.avatarColor : '';
    const allowedColor = AVATAR_COLORS.find((c) => c.hex.toLowerCase() === requestedColor.toLowerCase());
    const color =
      allowedColor?.hex ?? AVATAR_COLORS[room.players.length % AVATAR_COLORS.length].hex;

    const playerId = createId('pl');
    const token = createToken();
    const player: ServerPlayer = {
      id: playerId,
      token,
      name: nameRes.value,
      avatarColor: color,
      seatIndex: room.players.length,
      connected: true,
      alive: true,
      role: 'citizen',
      secretWord: null,
      hasSubmittedClue: false,
      hasVoted: false,
      hasUsedRoleAction: false,
      investigationHistory: [],
      protectedTargetId: null,
    };
    room.players.push(player);
    addActionLog(room, `${player.name} bergabung ke panggung.`, 'info');
    attachSocketToRoom(ws, code, 'player', playerId);
    safeSend(ws, {
      type: 'room:session',
      roomCode: code,
      viewerRole: 'player',
      viewerId: playerId,
      token,
    });
    broadcastRoom(room);
    return;
  }

  if (type === 'room:reconnect') {
    const code = normalizeRoomCode(String(msg.roomCode ?? ''));
    const token = typeof msg.token === 'string' ? msg.token : '';
    const role = msg.viewerRole === 'host' ? 'host' : msg.viewerRole === 'player' ? 'player' : null;
    const room = rooms.get(code);
    if (!room || !token || !role) {
      safeSend(ws, { type: 'room:session_expired' });
      return;
    }
    if (role === 'host') {
      if (room.hostToken !== token) {
        safeSend(ws, { type: 'room:session_expired' });
        return;
      }
      room.hostConnected = true;
      attachSocketToRoom(ws, code, 'host', room.hostId);
      safeSend(ws, { type: 'room:state', state: buildSnapshot(room, 'host', room.hostId) });
      return;
    }
    const player = room.players.find((p) => p.token === token);
    if (!player) {
      safeSend(ws, { type: 'room:session_expired' });
      return;
    }
    player.connected = true;
    attachSocketToRoom(ws, code, 'player', player.id);
    broadcastRoom(room);
    return;
  }

  // All subsequent messages require an active room membership
  if (!meta.roomCode || !meta.viewerRole || !meta.viewerId) {
    safeSend(ws, { type: 'error', message: 'Anda belum terhubung ke ruang mana pun.' });
    return;
  }
  const room = rooms.get(meta.roomCode);
  if (!room) {
    safeSend(ws, { type: 'room:session_expired' });
    return;
  }

  // Host-only controls
  if (type.startsWith('host:')) {
    if (meta.viewerRole !== 'host' || meta.viewerId !== room.hostId) {
      safeSend(ws, { type: 'error', message: 'Hanya guru/host yang dapat melakukan tindakan ini.' });
      return;
    }

    if (type === 'host:select_topic') {
      if (msg.topicId && typeof msg.topicId === 'string') {
        const found = BUILT_IN_TOPICS.find((t) => t.id === msg.topicId);
        if (!found) {
          safeSend(ws, { type: 'error', message: 'Paket topik bawaan tidak ditemukan.' });
          return;
        }
        room.selectedTopic = found;
      } else if (msg.customTopic && typeof msg.customTopic === 'object') {
        const validated = validateTopicInput(msg.customTopic as Partial<TopicDeck>);
        if (!validated.ok) {
          safeSend(ws, { type: 'error', message: validated.error });
          return;
        }
        room.selectedTopic = validated.value;
      } else {
        return;
      }
      room.criticalPrompt = getCriticalPrompt(room.selectedTopic, room.round);
      addActionLog(room, `Topik dipilih: ${room.selectedTopic.title}.`, 'info');
      broadcastRoom(room);
      return;
    }

    if (type === 'host:update_settings') {
      const next = sanitizeRoomSettings(
        (msg.settings as Partial<RoomSettings>) ?? {},
        Math.max(MIN_PLAYERS_TO_START, room.players.length)
      );
      room.settings = next;
      broadcastRoom(room);
      return;
    }

    if (type === 'host:kick_player') {
      if (room.phase !== 'lobby') return;
      const targetId = typeof msg.playerId === 'string' ? msg.playerId : '';
      const idx = room.players.findIndex((p) => p.id === targetId);
      if (idx === -1) return;
      const [removed] = room.players.splice(idx, 1);
      room.players.forEach((p, i) => {
        p.seatIndex = i;
      });
      // Notify removed socket if connected
      const sockets = roomSockets.get(room.roomCode);
      if (sockets) {
        for (const s of sockets) {
          const m = socketMeta.get(s);
          if (m && m.viewerRole === 'player' && m.viewerId === targetId) {
            safeSend(s, { type: 'room:kicked', message: 'Anda telah dikeluarkan dari ruang oleh guru.' });
            detachSocket(s);
          }
        }
      }
      addActionLog(room, `${removed.name} dikeluarkan dari lobi.`, 'neutral');
      broadcastRoom(room);
      return;
    }

    if (type === 'host:start_game') {
      if (room.players.length < MIN_PLAYERS_TO_START) {
        safeSend(ws, {
          type: 'error',
          message: `Minimal ${MIN_PLAYERS_TO_START} siswa diperlukan untuk memulai permainan.`,
        });
        return;
      }
      const roleMap = assignRoles(
        room.players.map((p) => p.id),
        room.settings
      );
      room.round = 1;
      room.clues = [];
      room.currentVotes = [];
      room.voteHistory = [];
      room.lastVoteResult = null;
      room.roundProtectedTargetId = null;
      room.accusedSpyId = null;
      room.spyGuess = null;
      room.debrief = null;
      room.criticalPrompt = getCriticalPrompt(room.selectedTopic, 1);
      room.phase = 'reveal';
      room.timerEndAt = null;
      room.timerPaused = false;
      room.pausedRemainingMs = null;

      for (const p of room.players) {
        p.alive = true;
        p.eliminatedRound = undefined;
        p.role = roleMap[p.id] ?? 'citizen';
        p.secretWord = pickSecretWord(p.role, room.selectedTopic, room.settings.spyBlankMode);
        p.hasSubmittedClue = false;
        p.hasVoted = false;
        p.hasUsedRoleAction = false;
        p.investigationHistory = [];
        p.protectedTargetId = null;
      }

      addActionLog(room, 'Peran dan kata rahasia telah dibagikan secara privat.', 'gold');
      broadcastRoom(room);
      return;
    }

    if (type === 'host:next_phase') {
      if (room.phase === 'reveal') {
        enterCluePhase(room);
      } else if (room.phase === 'clue') {
        if (room.settings.clueMode === 'turn') {
          advanceSpeakerOrPhase(room);
        } else {
          afterCluePhase(room);
        }
      } else if (room.phase === 'investigation') {
        enterDiscussionPhase(room);
      } else if (room.phase === 'discussion') {
        enterVotingPhase(room);
      } else if (room.phase === 'voting') {
        resolveVoting(room);
      } else if (room.phase === 'spy_guess') {
        resolveSpyGuess(room, '');
      }
      return;
    }

    if (type === 'host:skip_to_discussion') {
      if (room.phase === 'clue' || room.phase === 'investigation') {
        enterDiscussionPhase(room);
      }
      return;
    }

    if (type === 'host:toggle_timer_pause') {
      if (!room.timerEndAt && !room.timerPaused) return;
      if (!room.timerPaused && room.timerEndAt) {
        const rem = Math.max(1000, room.timerEndAt - Date.now());
        clearRoomTimer(room);
        room.timerPaused = true;
        room.pausedRemainingMs = rem;
        room.timerEndAt = null;
      } else if (room.timerPaused && room.pausedRemainingMs) {
        const secs = Math.ceil(room.pausedRemainingMs / 1000);
        const phaseAtResume = room.phase;
        schedulePhaseTimer(room, secs, () => {
          if (room.phase !== phaseAtResume) return;
          if (room.phase === 'clue') advanceSpeakerOrPhase(room);
          else if (room.phase === 'investigation') enterDiscussionPhase(room);
          else if (room.phase === 'discussion') enterVotingPhase(room);
          else if (room.phase === 'voting') resolveVoting(room);
          else if (room.phase === 'spy_guess') resolveSpyGuess(room, '');
        });
      }
      broadcastRoom(room);
      return;
    }

    if (type === 'host:new_round') {
      resetToLobby(room);
      return;
    }
    return;
  }

  // Player-only actions
  if (meta.viewerRole !== 'player') return;
  const player = room.players.find((p) => p.id === meta.viewerId);
  if (!player) return;

  if (type === 'player:submit_clue') {
    if (room.phase !== 'clue' || !player.alive) return;
    if (player.hasSubmittedClue) {
      safeSend(ws, { type: 'error', message: 'Anda sudah mengirim petunjuk di ronde ini.' });
      return;
    }
    if (room.settings.clueMode === 'turn' && room.activeSpeakerId !== player.id) {
      safeSend(ws, { type: 'error', message: 'Belum giliran Anda untuk mengirim petunjuk.' });
      return;
    }
    const res = validateClueText(msg.text);
    if (!res.ok) {
      safeSend(ws, { type: 'error', message: res.error });
      return;
    }
    player.hasSubmittedClue = true;
    const entry: ClueEntry = {
      id: createId('clue'),
      round: room.round,
      playerId: player.id,
      playerName: player.name,
      avatarColor: player.avatarColor,
      text: res.value,
      promptLabel: room.criticalPrompt,
      submittedAt: Date.now(),
    };
    room.clues.push(entry);
    addActionLog(room, `${player.name} mengirim petunjuk.`, 'neutral');

    const alive = room.players.filter((p) => p.alive);
    if (alive.every((p) => p.hasSubmittedClue)) {
      afterCluePhase(room);
    } else if (room.settings.clueMode === 'turn') {
      advanceSpeakerOrPhase(room);
    } else {
      broadcastRoom(room);
    }
    return;
  }

  if (type === 'player:seer_scan') {
    if (room.phase !== 'investigation' || !player.alive || player.role !== 'seer') return;
    if (player.hasUsedRoleAction) {
      safeSend(ws, { type: 'error', message: 'Kemampuan Pengamat sudah digunakan di ronde ini.' });
      return;
    }
    const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
    const target = room.players.find((p) => p.id === targetId && p.alive && p.id !== player.id);
    if (!target) {
      safeSend(ws, { type: 'error', message: 'Pilih pemain aktif lain untuk dipindai.' });
      return;
    }
    player.hasUsedRoleAction = true;
    player.investigationHistory.push({
      round: room.round,
      targetId: target.id,
      targetName: target.name,
      isSuspicious: target.role === 'spy',
    });
    maybeFinishInvestigation(room);
    return;
  }

  if (type === 'player:guardian_protect') {
    if (room.phase !== 'investigation' || !player.alive || player.role !== 'guardian') return;
    if (player.hasUsedRoleAction) {
      safeSend(ws, { type: 'error', message: 'Kemampuan Penjaga sudah digunakan di ronde ini.' });
      return;
    }
    const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
    const target = room.players.find((p) => p.id === targetId && p.alive);
    if (!target) {
      safeSend(ws, { type: 'error', message: 'Pilih pemain aktif untuk dilindungi.' });
      return;
    }
    player.hasUsedRoleAction = true;
    player.protectedTargetId = target.id;
    room.roundProtectedTargetId = target.id;
    maybeFinishInvestigation(room);
    return;
  }

  if (type === 'player:submit_vote') {
    if (room.phase !== 'voting' || !player.alive) return;
    if (player.hasVoted) {
      safeSend(ws, { type: 'error', message: 'Suara Anda sudah tercatat.' });
      return;
    }
    const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
    const target = room.players.find((p) => p.id === targetId && p.alive && p.id !== player.id);
    if (!target) {
      safeSend(ws, { type: 'error', message: 'Pilih satu tersangka aktif selain diri sendiri.' });
      return;
    }
    const rawReason = typeof msg.reasonCategory === 'string' ? msg.reasonCategory : '';
    const reasonCategory = VOTE_REASON_CATEGORIES.includes(rawReason)
      ? rawReason
      : VOTE_REASON_CATEGORIES[0];
    const reasonNote = sanitizeText(msg.reasonNote ?? '', 120);

    player.hasVoted = true;
    room.currentVotes.push({
      round: room.round,
      voterId: player.id,
      voterName: player.name,
      targetId: target.id,
      targetName: target.name,
      reasonCategory,
      reasonNote,
    });

    const alive = room.players.filter((p) => p.alive);
    if (alive.every((p) => p.hasVoted)) {
      resolveVoting(room);
    } else {
      broadcastRoom(room);
    }
    return;
  }

  if (type === 'player:submit_spy_guess') {
    if (room.phase !== 'spy_guess' || room.accusedSpyId !== player.id) return;
    const guess = sanitizeText(msg.guessText ?? '', 50);
    if (guess.length < 2) {
      safeSend(ws, { type: 'error', message: 'Masukkan tebakan kata minimal 2 karakter.' });
      return;
    }
    resolveSpyGuess(room, guess);
  }
}

function maybeFinishInvestigation(room: ServerRoom): void {
  const activeActors = room.players.filter(
    (p) =>
      p.alive &&
      ((p.role === 'seer' && room.settings.enableSeer) ||
        (p.role === 'guardian' && room.settings.enableGuardian))
  );
  if (activeActors.length > 0 && activeActors.every((p) => p.hasUsedRoleAction)) {
    enterDiscussionPhase(room);
  } else {
    broadcastRoom(room);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 32 * 1024,
  });

  wss.on('connection', (ws) => {
    socketMeta.set(ws, {
      roomCode: null,
      viewerRole: null,
      viewerId: null,
      msgTimestamps: [],
      isAlive: true,
    });

    ws.on('pong', () => {
      const m = socketMeta.get(ws);
      if (m) m.isAlive = true;
    });

    ws.on('message', (data) => {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      handleWsMessage(ws, text);
    });

    ws.on('close', () => {
      detachSocket(ws);
    });

    ws.on('error', () => {
      detachSocket(ws);
    });
  });

  // Periodic heartbeat to clear dead mobile sockets
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      const m = socketMeta.get(ws);
      if (!m) continue;
      if (!m.isAlive) {
        detachSocket(ws);
        ws.terminate();
        continue;
      }
      m.isAlive = false;
      ws.ping();
    }
  }, 30000);

  // Clean up abandoned rooms
  const cleanup = setInterval(() => {
    const cutoff = Date.now() - STALE_ROOM_MS;
    for (const [code, room] of rooms.entries()) {
      const sockets = roomSockets.get(code);
      if ((!sockets || sockets.size === 0) && room.lastActivityAt < cutoff) {
        clearRoomTimer(room);
        rooms.delete(code);
      }
    }
  }, 10 * 60 * 1000);

  server.on('close', () => {
    clearInterval(heartbeat);
    clearInterval(cleanup);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Saksi Bayangan server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
