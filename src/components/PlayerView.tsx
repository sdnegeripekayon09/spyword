import { useEffect, useState } from 'react';
import { Eye, EyeOff, LogOut, Mountain, ShieldCheck, Search, Send } from 'lucide-react';
import {
  PHASE_LABELS,
  ROLE_META,
  VOTE_REASON_CATEGORIES,
  type RoomSnapshot,
} from '../game/types';

interface PlayerViewProps {
  state: RoomSnapshot;
  show3DBackground: boolean;
  serverError: string | null;
  onClearError: () => void;
  onToggle3D: () => void;
  onSubmitClue: (text: string) => void;
  onSeerScan: (targetId: string) => void;
  onGuardianProtect: (targetId: string) => void;
  onSubmitVote: (targetId: string, reasonCategory: string, reasonNote: string) => void;
  onSubmitSpyGuess: (guess: string) => void;
  onLeaveRoom: () => void;
}

function useRemainingSeconds(timerEndAt: number | null, paused: boolean, pausedRemainingMs: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!timerEndAt || paused) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [timerEndAt, paused]);
  if (paused && pausedRemainingMs !== null) return Math.max(0, Math.ceil(pausedRemainingMs / 1000));
  if (!timerEndAt) return null;
  return Math.max(0, Math.ceil((timerEndAt - now) / 1000));
}

export function PlayerView({
  state,
  show3DBackground,
  serverError,
  onClearError,
  onToggle3D,
  onSubmitClue,
  onSeerScan,
  onGuardianProtect,
  onSubmitVote,
  onSubmitSpyGuess,
  onLeaveRoom,
}: PlayerViewProps) {
  const [cardRevealed, setCardRevealed] = useState(false);
  const [clueInput, setClueInput] = useState('');
  const [selectedVoteTarget, setSelectedVoteTarget] = useState('');
  const [reasonCategory, setReasonCategory] = useState(VOTE_REASON_CATEGORIES[0]);
  const [reasonNote, setReasonNote] = useState('');
  const [spyGuess, setSpyGuess] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const me = state.players.find((p) => p.id === state.viewerId) ?? null;
  const priv = state.privateState;
  const remaining = useRemainingSeconds(state.timerEndAt, state.timerPaused, state.pausedRemainingMs);
  const errorMessage = localError || serverError;

  // Auto-hide secret card whenever phase changes to prevent accidental peeks
  useEffect(() => {
    setCardRevealed(false);
    setLocalError(null);
  }, [state.phase, state.round]);

  const isMyClueTurn =
    state.phase === 'clue' &&
    Boolean(me?.alive) &&
    !me?.hasSubmittedClue &&
    (state.settings.clueMode === 'simultaneous' || state.activeSpeakerId === me?.id);

  const activeSpeakerName =
    state.activeSpeakerId ? state.players.find((p) => p.id === state.activeSpeakerId)?.name : null;

  const handleClueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (clueInput.trim().length < 3) {
      setLocalError('Petunjuk minimal 3 karakter.');
      return;
    }
    setLocalError(null);
    onClearError();
    onSubmitClue(clueInput);
    setClueInput('');
  };

  const handleVoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVoteTarget) {
      setLocalError('Pilih salah satu teman yang paling mencurigakan.');
      return;
    }
    setLocalError(null);
    onClearError();
    onSubmitVote(selectedVoteTarget, reasonCategory, reasonNote);
    setSelectedVoteTarget('');
    setReasonNote('');
  };

  const handleSpyGuessSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (spyGuess.trim().length < 2) {
      setLocalError('Tulis tebakan kata utama minimal 2 karakter.');
      return;
    }
    setLocalError(null);
    onClearError();
    onSubmitSpyGuess(spyGuess);
  };

  const aliveOthers = state.players.filter((p) => p.alive && p.id !== state.viewerId);
  const aliveAll = state.players.filter((p) => p.alive);

  return (
    <div
      className="pointer-events-none flex h-full w-full flex-col justify-between p-3 sm:p-5"
      style={!show3DBackground ? { backgroundColor: '#ece5d6' } : undefined}
    >
      {/* Compact Sticky Header (<= 10% mobile height) */}
      <header className="surface-slate pointer-events-auto mx-auto flex w-full max-w-lg items-center justify-between gap-2 rounded-xl px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono-num font-bold text-[#fde68a]">{state.roomCode}</span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="truncate font-semibold text-[#f8f5ef]">
              {PHASE_LABELS[state.phase]}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {remaining !== null && (
            <span className="font-mono-num text-xs font-bold text-[#f8f5ef]">
              {String(Math.floor(remaining / 60)).padStart(2, '0')}:
              {String(remaining % 60).padStart(2, '0')}
            </span>
          )}
          <button
            type="button"
            onClick={onToggle3D}
            aria-label={show3DBackground ? 'Sembunyikan latar 3D' : 'Tampilkan latar 3D'}
            className="btn-press inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 text-[#f8f5ef] hover:bg-white/10"
          >
            <Mountain className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Keluar dari kelas"
            className="btn-press inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 text-[#f8f5ef] hover:bg-white/10"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Mobile-First Scrollable Action Deck */}
      <main className="scroll-pane pointer-events-auto mx-auto my-3 flex w-full max-w-lg flex-1 flex-col gap-3">
        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-medium text-[#b93832]"
          >
            {errorMessage}
          </div>
        )}

        {/* Anti-Peek Secret Role & Word Drawer (Available throughout active play) */}
        {priv && state.phase !== 'lobby' && state.phase !== 'debrief' && (
          <section className="surface-parchment rounded-2xl p-4">
            <button
              type="button"
              onClick={() => setCardRevealed((v) => !v)}
              className="btn-press flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-black/15 bg-white px-4 py-2.5 text-left"
            >
              <div>
                <span className="block text-[11px] font-semibold text-[#5a5146]">
                  Kartu Rahasia Saya (Pastikan tidak diintip teman)
                </span>
                <span className="font-display text-sm font-bold text-[#1f1a15]">
                  {cardRevealed ? ROLE_META[priv.role].label : 'Ketuk untuk membuka peran & kata'}
                </span>
              </div>
              {cardRevealed ? (
                <EyeOff className="h-5 w-5 shrink-0 text-[#5a5146]" />
              ) : (
                <Eye className="h-5 w-5 shrink-0 text-[#c97f17]" />
              )}
            </button>

            {cardRevealed && (
              <div className="mt-3 space-y-2 rounded-xl border border-black/10 bg-[#fdf6e7] p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-[#5a5146]">Kata Rahasia:</span>
                  <strong className="font-display text-xl font-extrabold text-[#1f1a15]">
                    {priv.secretWord ?? '(Tidak Ada Kata — Mode Blank)'}
                  </strong>
                </div>
                <p className="text-xs leading-relaxed text-[#5a5146]">
                  {ROLE_META[priv.role].summary}
                </p>
                {priv.investigationHistory.length > 0 && (
                  <div className="border-t border-black/10 pt-2 text-xs">
                    <span className="font-bold text-[#0277b5]">Catatan Investigasi:</span>
                    <ul className="mt-1 space-y-0.5 text-[#1f1a15]">
                      {priv.investigationHistory.map((rec, i) => (
                        <li key={i}>
                          Ronde {rec.round}: <strong>{rec.targetName}</strong> →{' '}
                          <span className={rec.isSuspicious ? 'font-bold text-[#b93832]' : 'font-semibold text-[#1f7a4d]'}>
                            {rec.isSuspicious ? 'Mencurigakan (Penyusup)' : 'Warga / Sekutu'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Phase-Specific Student Interaction Cards */}
        {state.phase === 'lobby' && (
          <section className="surface-parchment space-y-4 rounded-2xl p-5">
            <div className="flex items-center gap-3">
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-extrabold text-white"
                style={{ backgroundColor: me?.avatarColor ?? '#0277b5' }}
              >
                {(me?.name ?? '?').slice(0, 1).toUpperCase()}
              </span>
              <div>
                <h1 className="font-display text-lg font-extrabold text-[#1f1a15]">
                  Halo, {me?.name}!
                </h1>
                <p className="text-xs text-[#5a5146]">
                  Menunggu guru memulai · Topik: {state.selectedTopic.title}
                </p>
              </div>
            </div>
            <div className="border-t border-black/10 pt-3">
              <p className="mb-2 text-xs font-semibold text-[#5a5146]">
                Teman di kelas ({state.players.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {state.players.map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-black/10 bg-white px-2.5 py-1 text-xs font-semibold text-[#1f1a15]"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: p.avatarColor }}
                    />
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          </section>
        )}

        {state.phase === 'reveal' && (
          <section className="surface-parchment rounded-2xl p-5 text-center space-y-2">
            <h2 className="font-display text-lg font-bold text-[#1f1a15]">
              Hafalkan peran & kata rahasia Anda
            </h2>
            <p className="text-sm text-[#5a5146]">
              Ketuk kartu di atas untuk melihat identitas Anda, lalu sembunyikan lagi sebelum guru memulai giliran petunjuk.
            </p>
          </section>
        )}

        {state.phase === 'clue' && (
          <section className="surface-parchment space-y-4 rounded-2xl p-5">
            <div className="space-y-1">
              <p className="text-xs font-bold text-[#c97f17]">Pertanyaan Pemantik · Ronde {state.round}</p>
              <h2 className="font-display text-base font-bold text-[#1f1a15] leading-snug">
                {state.criticalPrompt}
              </h2>
            </div>

            {!me?.alive ? (
              <p className="rounded-xl bg-black/5 p-3 text-sm text-[#5a5146]">
                Anda sudah tereliminasi. Ikuti jalannya diskusi secara tenang sampai akhir ronde.
              </p>
            ) : me.hasSubmittedClue ? (
              <p className="rounded-xl border border-[#1f7a4d]/30 bg-emerald-50 p-3 text-sm font-medium text-[#1f7a4d]">
                Petunjuk Anda sudah terkirim. Simak petunjuk teman lainnya untuk menemukan ketidaksesuaian!
              </p>
            ) : isMyClueTurn ? (
              <form onSubmit={handleClueSubmit} className="space-y-3">
                <textarea
                  value={clueInput}
                  onChange={(e) => setClueInput(e.target.value)}
                  maxLength={160}
                  rows={3}
                  placeholder="Tulis 1 kalimat petunjuk tanpa menyebutkan kata rahasia secara langsung..."
                  className="w-full rounded-xl border border-black/20 bg-white p-3 text-sm text-[#1f1a15] placeholder:text-black/35"
                />
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-xs text-[#5a5146]">{clueInput.length}/160</span>
                  <button
                    type="submit"
                    className="btn-press inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#c97f17] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#b26d0f]"
                  >
                    <Send className="h-4 w-4" />
                    Kirim Petunjuk
                  </button>
                </div>
              </form>
            ) : (
              <p className="rounded-xl bg-black/5 p-3 text-sm text-[#5a5146]">
                Menunggu giliran <strong>{activeSpeakerName ?? 'teman lainnya'}</strong> memberi petunjuk.
              </p>
            )}

            {state.clues.length > 0 && (
              <div className="border-t border-black/10 pt-3 space-y-2">
                <p className="text-xs font-bold text-[#5a5146]">Petunjuk Terkirim</p>
                <div className="space-y-1.5">
                  {state.clues.slice(-6).map((c) => (
                    <div key={c.id} className="rounded-lg border border-black/10 bg-white px-3 py-2 text-xs">
                      <strong style={{ color: c.avatarColor }}>{c.playerName}</strong>
                      <span className="mx-1.5 text-[#5a5146]">·</span>
                      <span className="text-[#1f1a15]">{c.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {state.phase === 'investigation' && (
          <section className="surface-parchment space-y-4 rounded-2xl p-5">
            {me?.alive && priv?.role === 'seer' && !me.hasUsedRoleAction ? (
              <>
                <div className="flex items-center gap-2 text-[#0277b5]">
                  <Search className="h-5 w-5" />
                  <h2 className="font-display text-base font-bold text-[#1f1a15]">
                    Tugas Pengamat (Seer)
                  </h2>
                </div>
                <p className="text-sm text-[#5a5146]">
                  Pilih 1 teman untuk dipindai diam-diam. Hasil hanya muncul di kartu rahasia Anda.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {aliveOthers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSeerScan(p.id)}
                      className="btn-press min-h-[46px] rounded-xl border border-black/15 bg-white px-3 py-2 text-sm font-semibold text-[#1f1a15] hover:border-[#0277b5] hover:bg-sky-50"
                    >
                      Pindai {p.name}
                    </button>
                  ))}
                </div>
              </>
            ) : me?.alive && priv?.role === 'guardian' && !me.hasUsedRoleAction ? (
              <>
                <div className="flex items-center gap-2 text-[#1f7a4d]">
                  <ShieldCheck className="h-5 w-5" />
                  <h2 className="font-display text-base font-bold text-[#1f1a15]">
                    Tugas Penjaga (Guardian)
                  </h2>
                </div>
                <p className="text-sm text-[#5a5146]">
                  Pilih 1 teman (boleh diri sendiri) untuk dilindungi dari eliminasi voting ronde ini.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {aliveAll.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onGuardianProtect(p.id)}
                      className="btn-press min-h-[46px] rounded-xl border border-black/15 bg-white px-3 py-2 text-sm font-semibold text-[#1f1a15] hover:border-[#1f7a4d] hover:bg-emerald-50"
                    >
                      Lindungi {p.name}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="space-y-2 text-center py-2">
                <h2 className="font-display text-base font-bold text-[#1f1a15]">
                  Fase Investigasi Berlangsung
                </h2>
                <p className="text-sm text-[#5a5146]">
                  {me?.hasUsedRoleAction
                    ? 'Aksi rahasia Anda sudah tercatat. Tunggu pemain peran lain selesai.'
                    : 'Gunakan waktu ini untuk meninjau ulang petunjuk sebelum diskusi terbuka.'}
                </p>
              </div>
            )}
          </section>
        )}

        {state.phase === 'discussion' && (
          <section className="surface-parchment space-y-3 rounded-2xl p-5">
            <div>
              <h2 className="font-display text-base font-bold text-[#1f1a15]">
                Papan Bukti Diskusi
              </h2>
              <p className="text-xs text-[#5a5146]">
                Bandingkan konsistensi petunjuk teman sebelum voting dimulai.
              </p>
            </div>
            <div className="space-y-2">
              {state.clues.map((c) => (
                <div key={c.id} className="rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm">
                  <div className="flex justify-between text-xs">
                    <strong style={{ color: c.avatarColor }}>{c.playerName}</strong>
                    <span className="font-mono-num text-[#5a5146]">R{c.round}</span>
                  </div>
                  <p className="mt-1 text-[#1f1a15] leading-snug">{c.text}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {state.phase === 'voting' && (
          <section className="surface-parchment space-y-4 rounded-2xl p-5">
            <h2 className="font-display text-base font-bold text-[#1f1a15]">
              Voting Berbasis Bukti
            </h2>
            {!me?.alive ? (
              <p className="text-sm text-[#5a5146]">
                Anda sudah tereliminasi dan tidak dapat memberi suara.
              </p>
            ) : me.hasVoted ? (
              <p className="rounded-xl border border-[#1f7a4d]/30 bg-emerald-50 p-3 text-sm font-medium text-[#1f7a4d]">
                Suara dan alasan Anda sudah tercatat. Menunggu teman lain ({state.voteProgress.submitted}/{state.voteProgress.total}).
              </p>
            ) : (
              <form onSubmit={handleVoteSubmit} className="space-y-4">
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-[#1f1a15]">Pilih Tersangka</span>
                  <div className="grid grid-cols-2 gap-2">
                    {aliveOthers.map((p) => {
                      const active = selectedVoteTarget === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedVoteTarget(p.id)}
                          aria-pressed={active}
                          className={`btn-press min-h-[46px] rounded-xl border-2 px-3 py-2 text-sm font-bold ${
                            active
                              ? 'border-[#b93832] bg-red-50 text-[#b93832]'
                              : 'border-black/15 bg-white text-[#1f1a15]'
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[#1f1a15]">Alasan Logis Utama</span>
                  <select
                    value={reasonCategory}
                    onChange={(e) => setReasonCategory(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-black/20 bg-white px-3 text-sm text-[#1f1a15]"
                  >
                    {VOTE_REASON_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[#1f1a15]">Catatan Bukti (Opsional)</span>
                  <input
                    type="text"
                    value={reasonNote}
                    onChange={(e) => setReasonNote(e.target.value)}
                    maxLength={120}
                    placeholder="Contoh: Petunjuknya cocok dengan konsep lain"
                    className="min-h-[44px] w-full rounded-xl border border-black/20 bg-white px-3 text-sm text-[#1f1a15] placeholder:text-black/35"
                  />
                </label>

                <button
                  type="submit"
                  className="btn-press min-h-[48px] w-full rounded-xl bg-[#b93832] px-5 py-3 text-sm font-bold text-white hover:bg-[#9f2d28]"
                >
                  Kirim Suara & Bukti
                </button>
              </form>
            )}
          </section>
        )}

        {state.phase === 'spy_guess' && (
          <section className="surface-parchment space-y-4 rounded-2xl p-5">
            {state.accusedSpyId === state.viewerId ? (
              <form onSubmit={handleSpyGuessSubmit} className="space-y-3">
                <p className="text-xs font-bold text-[#c97f17]">Kesempatan Terakhir Penyusup!</p>
                <h2 className="font-display text-lg font-extrabold text-[#1f1a15]">
                  Tebak Kata Utama Warga
                </h2>
                <p className="text-sm text-[#5a5146]">
                  Jika tebakan Anda tepat berdasarkan semua petunjuk tadi, Tim Penyusup tetap menang!
                </p>
                <input
                  type="text"
                  value={spyGuess}
                  onChange={(e) => setSpyGuess(e.target.value)}
                  maxLength={50}
                  placeholder="Ketik kata utama warga..."
                  required
                  className="min-h-[48px] w-full rounded-xl border border-black/20 bg-white px-4 text-base font-semibold text-[#1f1a15]"
                />
                <button
                  type="submit"
                  className="btn-press min-h-[48px] w-full rounded-xl bg-[#c97f17] px-5 py-3 text-sm font-bold text-white hover:bg-[#b26d0f]"
                >
                  Kirim Tebakan Terakhir
                </button>
              </form>
            ) : (
              <div className="space-y-2 text-center py-3">
                <h2 className="font-display text-base font-bold text-[#1f1a15]">
                  {state.accusedSpyName} ternyata Penyusup!
                </h2>
                <p className="text-sm text-[#5a5146]">
                  Ia sedang mendapat satu kesempatan terakhir untuk menebak Kata Utama Warga.
                </p>
              </div>
            )}
          </section>
        )}

        {state.phase === 'debrief' && state.debrief && (
          <section className="surface-parchment space-y-4 rounded-2xl p-5">
            <div>
              <p className="text-xs font-bold text-[#c97f17]">
                {state.debrief.outcome === 'citizens_win'
                  ? 'Tim Warga Menang'
                  : state.debrief.outcome === 'jester_win'
                  ? 'Penguji Asumsi Menang'
                  : 'Tim Penyusup Menang'}
              </p>
              <h2 className="font-display text-lg font-extrabold text-[#1f1a15]">
                {state.debrief.reason}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-black/10 bg-[#fdf6e7] p-3 text-center">
              <div>
                <span className="block text-[11px] font-semibold text-[#5a5146]">Kata Warga</span>
                <strong className="text-sm font-bold text-[#0277b5]">{state.debrief.citizenWord}</strong>
              </div>
              <div>
                <span className="block text-[11px] font-semibold text-[#5a5146]">Kata Penyusup</span>
                <strong className="text-sm font-bold text-[#b93832]">
                  {state.debrief.spyBlankMode ? 'Mode Blank' : state.debrief.spyWord}
                </strong>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#5a5146]">Pertanyaan Refleksi</p>
              {state.debrief.reflectionQuestions.map((q, i) => (
                <p key={i} className="text-sm text-[#1f1a15] leading-snug">
                  {i + 1}. {q}
                </p>
              ))}
            </div>

            <p className="text-center text-xs text-[#5a5146]">
              Menunggu guru membuka ronde berikutnya.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
