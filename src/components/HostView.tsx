import { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { PHASE_LABELS, ROLE_META, type RoomSettings, type RoomSnapshot, type TopicDeck } from '../game/types';
import { TopicEditorModal } from './TopicEditorModal';

interface HostViewProps {
  state: RoomSnapshot;
  customTopics: TopicDeck[];
  serverError: string | null;
  onClearError: () => void;
  onSelectBuiltInTopic: (topicId: string) => void;
  onSelectCustomTopic: (topic: TopicDeck) => void;
  onSaveCustomTopic: (topic: TopicDeck) => void;
  onDeleteCustomTopic: (topicId: string) => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onKickPlayer: (playerId: string) => void;
  onStartGame: () => void;
  onNextPhase: () => void;
  onSkipToDiscussion: () => void;
  onToggleTimerPause: () => void;
  onNewRound: () => void;
  onLeaveRoom: () => void;
}

function useRemainingSeconds(timerEndAt: number | null, paused: boolean, pausedRemainingMs: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!timerEndAt || paused) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [timerEndAt, paused]);

  if (paused && pausedRemainingMs !== null) {
    return Math.max(0, Math.ceil(pausedRemainingMs / 1000));
  }
  if (!timerEndAt) return null;
  return Math.max(0, Math.ceil((timerEndAt - now) / 1000));
}

function formatTimer(seconds: number | null): string {
  if (seconds === null) return '--:--';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function HostView({
  state,
  customTopics,
  serverError,
  onClearError,
  onSelectBuiltInTopic,
  onSelectCustomTopic,
  onSaveCustomTopic,
  onDeleteCustomTopic,
  onUpdateSettings,
  onKickPlayer,
  onStartGame,
  onNextPhase,
  onSkipToDiscussion,
  onToggleTimerPause,
  onNewRound,
  onLeaveRoom,
}: HostViewProps) {
  const [topicOpen, setTopicOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);

  const remaining = useRemainingSeconds(state.timerEndAt, state.timerPaused, state.pausedRemainingMs);
  const activeSpeaker = state.activeSpeakerId
    ? state.players.find((p) => p.id === state.activeSpeakerId) ?? null
    : null;
  const roundClues = state.clues.filter((c) => c.round === state.round);

  const handleCopyCode = async () => {
    try {
      const shareUrl = `${window.location.origin}${window.location.pathname}?room=${state.roomCode}`;
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const nextPhaseLabel =
    state.phase === 'reveal'
      ? 'Mulai Fase Petunjuk'
      : state.phase === 'clue'
      ? state.settings.clueMode === 'turn'
        ? 'Giliran Berikutnya'
        : 'Tutup Petunjuk'
      : state.phase === 'investigation'
      ? 'Buka Diskusi'
      : state.phase === 'discussion'
      ? 'Buka Voting'
      : state.phase === 'voting'
      ? 'Hitung Voting'
      : state.phase === 'spy_guess'
      ? 'Selesaikan Ronde'
      : 'Ronde Baru';

  return (
    <div className="pointer-events-none flex h-full w-full flex-col justify-between p-3 sm:p-5">
      {/* Top Bar: Minimal Single-Row Header Leaving 3D Center Wide Open */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="surface-slate pointer-events-auto flex items-center gap-3 rounded-xl px-4 py-2">
          <span className="font-display text-sm font-extrabold text-[#f8f5ef] whitespace-nowrap">
            Saksi Bayangan
          </span>
          <span className="text-white/30" aria-hidden="true">·</span>
          <span className="text-xs font-semibold text-[#fbbf24] whitespace-nowrap">
            {PHASE_LABELS[state.phase]}
          </span>
          {state.phase !== 'lobby' && (
            <>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span className="font-mono-num text-xs font-semibold text-[#f8f5ef]/85 whitespace-nowrap">
                Ronde {state.round}
              </span>
            </>
          )}
          <span className="text-white/30" aria-hidden="true">·</span>
          <span className="font-mono-num text-xs font-medium text-[#f8f5ef]/80 whitespace-nowrap">
            {state.players.length} siswa
          </span>
        </div>

        <div className="surface-slate pointer-events-auto flex items-center gap-3 rounded-xl px-4 py-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#f8f5ef]/70">Kode:</span>
            <span className="font-mono-num text-base font-bold tracking-[0.16em] text-[#fde68a]">
              {state.roomCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              aria-label="Salin tautan gabung ruang"
              className="btn-press inline-flex h-7 items-center gap-1 rounded-md border border-white/20 px-2 text-xs font-semibold text-[#f8f5ef] hover:bg-white/10"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#4ade80]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Tersalin' : 'Salin'}</span>
            </button>
          </div>

          {remaining !== null && (
            <>
              <span className="text-white/25" aria-hidden="true">·</span>
              <span
                className={`font-mono-num text-sm font-bold ${
                  remaining <= 10 ? 'text-[#fca5a5]' : 'text-[#f8f5ef]'
                }`}
              >
                {formatTimer(remaining)}
              </span>
            </>
          )}

          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Keluar dari ruang guru"
            className="btn-press inline-flex h-7 items-center justify-center rounded-md border border-white/20 px-2 text-[#f8f5ef]/80 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Server Error Banner */}
      {serverError && (
        <div className="pointer-events-auto mx-auto mt-2 max-w-lg rounded-xl border border-red-400/50 bg-[#4c1d1d] px-4 py-2 text-center text-xs font-semibold text-red-100">
          <span>{serverError}</span>
          <button type="button" onClick={onClearError} className="ml-3 underline">
            Tutup
          </button>
        </div>
      )}

      {/* Middle Zone: Keep center 3D sky-island clear except for focused debate/debrief moments */}
      <div className="flex flex-1 items-center justify-between gap-4 py-3 overflow-hidden">
        {/* Left Compact Status/Prompt Strip when playing */}
        {state.phase !== 'lobby' && state.phase !== 'debrief' && (
          <div className="pointer-events-auto flex max-w-xs flex-col gap-2.5 self-start">
            <div className="surface-parchment rounded-xl p-4 space-y-1.5">
              <p className="text-xs font-bold text-[#c97f17]">
                {state.selectedTopic.category} · {state.selectedTopic.title}
              </p>
              {state.phase === 'clue' && (
                <>
                  <p className="font-display text-sm font-bold text-[#1f1a15] leading-snug">
                    {state.criticalPrompt}
                  </p>
                  <p className="text-xs text-[#5a5146]">
                    {activeSpeaker
                      ? `Giliran bicara: ${activeSpeaker.name}`
                      : `Terkirim: ${state.clueProgress.submitted} / ${state.clueProgress.total} siswa`}
                  </p>
                </>
              )}
              {state.phase === 'reveal' && (
                <p className="text-xs leading-relaxed text-[#5a5146]">
                  Minta siswa memeriksa kartu peran dan kata rahasia di perangkat masing-masing secara diam-diam.
                </p>
              )}
              {state.phase === 'investigation' && (
                <p className="text-xs leading-relaxed text-[#5a5146]">
                  Pengamat dan Penjaga sedang menjalankan kemampuan rahasia di perangkat masing-masing.
                </p>
              )}
              {state.phase === 'discussion' && (
                <p className="text-xs leading-relaxed text-[#5a5146]">
                  Ajak kelas membandingkan petunjuk yang paling akurat dengan yang terdengar terlalu umum atau bertentangan.
                </p>
              )}
              {state.phase === 'voting' && (
                <p className="text-xs font-semibold text-[#1f1a15]">
                  Suara masuk: <span className="font-mono-num">{state.voteProgress.submitted} / {state.voteProgress.total}</span>
                </p>
              )}
              {state.phase === 'spy_guess' && (
                <p className="text-xs leading-relaxed text-[#1f1a15]">
                  <strong>{state.accusedSpyName}</strong> teridentifikasi sebagai Penyusup dan sedang mencoba menebak Kata Utama Warga.
                </p>
              )}
            </div>

            {state.lastVoteResult && state.phase === 'clue' && (
              <div className="surface-slate rounded-xl px-3.5 py-2.5 text-xs text-[#f8f5ef]/90">
                {state.lastVoteResult.protectedBlocked
                  ? `Penjaga menggagalkan eliminasi di Ronde ${state.lastVoteResult.round}.`
                  : state.lastVoteResult.isTie
                  ? `Voting Ronde ${state.lastVoteResult.round} seri — tidak ada yang gugur.`
                  : state.lastVoteResult.eliminatedName
                  ? `${state.lastVoteResult.eliminatedName} tereliminasi (${ROLE_META[state.lastVoteResult.eliminatedRole ?? 'citizen'].shortLabel}).`
                  : ''}
              </div>
            )}
          </div>
        )}

        {/* Center Focused Boards (Discussion / Debrief only — otherwise 100% open 3D island!) */}
        {state.phase === 'discussion' && (
          <div className="surface-parchment pointer-events-auto mx-auto flex max-h-[60vh] w-full max-w-2xl flex-col rounded-2xl overflow-hidden">
            <div className="border-b border-black/10 px-5 py-3.5">
              <h2 className="font-display text-base font-bold text-[#1f1a15]">
                Papan Bukti Petunjuk · {state.selectedTopic.title}
              </h2>
              <p className="text-xs text-[#5a5146]">Pemantik: {state.criticalPrompt}</p>
            </div>
            <div className="scroll-pane grid grid-cols-1 gap-2.5 p-5 sm:grid-cols-2">
              {state.clues.length === 0 ? (
                <p className="col-span-full py-6 text-center text-sm text-[#5a5146]">
                  Belum ada petunjuk tertulis yang terkirim. Lanjutkan diskusi lisan di kelas.
                </p>
              ) : (
                state.clues.map((clue) => (
                  <div
                    key={clue.id}
                    className="rounded-xl border border-black/10 bg-white px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold" style={{ color: clue.avatarColor }}>
                        {clue.playerName}
                      </span>
                      <span className="font-mono-num text-[#5a5146]">Ronde {clue.round}</span>
                    </div>
                    <p className="mt-1 text-sm text-[#1f1a15] leading-snug">{clue.text}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {state.phase === 'debrief' && state.debrief && (
          <div className="surface-parchment pointer-events-auto mx-auto flex max-h-[68vh] w-full max-w-4xl flex-col rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 bg-[#efe8da] px-6 py-4">
              <div>
                <p className="text-xs font-bold text-[#c97f17]">
                  {state.debrief.outcome === 'citizens_win'
                    ? 'Tim Warga Menang'
                    : state.debrief.outcome === 'jester_win'
                    ? 'Penguji Asumsi Menang'
                    : 'Tim Penyusup Menang'}
                </p>
                <h2 className="font-display text-xl font-extrabold text-[#1f1a15]">
                  {state.debrief.reason}
                </h2>
              </div>
              <div className="flex items-center gap-4 text-sm">
                <div>
                  <span className="block text-[11px] font-semibold text-[#5a5146]">Kata Warga</span>
                  <strong className="text-[#0277b5]">{state.debrief.citizenWord}</strong>
                </div>
                <span className="h-7 w-px bg-black/15" aria-hidden="true" />
                <div>
                  <span className="block text-[11px] font-semibold text-[#5a5146]">
                    {state.debrief.spyBlankMode ? 'Mode Penyusup' : 'Kata Penyusup'}
                  </span>
                  <strong className="text-[#b93832]">
                    {state.debrief.spyBlankMode ? 'Tanpa Kata' : state.debrief.spyWord}
                  </strong>
                </div>
              </div>
            </div>

            <div className="scroll-pane grid flex-1 grid-cols-1 gap-5 p-6 md:grid-cols-2">
              <div className="space-y-4">
                <section className="space-y-2">
                  <h3 className="text-xs font-bold text-[#5a5146]">Peran Asli Pemain</h3>
                  <div className="divide-y divide-black/10 rounded-xl border border-black/10 bg-white">
                    {state.debrief.players.map((p) => (
                      <div key={p.id} className="flex items-center justify-between px-3.5 py-2 text-sm">
                        <span className="flex items-center gap-2 font-semibold text-[#1f1a15]">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: p.avatarColor }}
                          />
                          {p.name}
                        </span>
                        <span className="text-xs font-semibold text-[#5a5146]">
                          {ROLE_META[p.role].label}
                          {!p.alive && p.eliminatedRound ? ` · Gugur R${p.eliminatedRound}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-2">
                  <h3 className="text-xs font-bold text-[#5a5146]">Sorotan Deduksi</h3>
                  <ul className="space-y-1.5 rounded-xl border border-black/10 bg-white p-3.5 text-sm text-[#1f1a15]">
                    {state.debrief.highlights.map((h, i) => (
                      <li key={i} className="leading-snug">
                        {i + 1}. {h}
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              <div className="space-y-4">
                <section className="space-y-2">
                  <h3 className="text-xs font-bold text-[#5a5146]">Pertanyaan Refleksi Guru</h3>
                  <div className="space-y-2 rounded-xl border border-[#c97f17]/30 bg-[#fdf6e7] p-4 text-sm text-[#1f1a15]">
                    {state.debrief.reflectionQuestions.map((q, i) => (
                      <p key={i} className="font-medium leading-relaxed">
                        {i + 1}. {q}
                      </p>
                    ))}
                  </div>
                </section>

                <section className="space-y-2">
                  <h3 className="text-xs font-bold text-[#5a5146]">Riwayat Petunjuk & Alasan Voting</h3>
                  <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-black/10 bg-white p-3 text-xs">
                    {state.debrief.allClues.map((c) => (
                      <div key={c.id} className="flex gap-2">
                        <span className="shrink-0 font-mono-num text-[#5a5146]">R{c.round}</span>
                        <span>
                          <strong>{c.playerName}:</strong> {c.text}
                        </span>
                      </div>
                    ))}
                    {state.debrief.allVotes.map((vr) =>
                      vr.votes.map((v, idx) => (
                        <div key={`${vr.round}-${v.voterId}-${idx}`} className="border-t border-black/5 pt-1.5 text-[#5a5146]">
                          <strong>{v.voterName}</strong> memilih <strong>{v.targetName}</strong> · {v.reasonCategory}
                          {v.reasonNote ? ` ("${v.reasonNote}")` : ''}
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}

        {/* Right Side Lobby Control Panel (Compact, keeps 3D island spacious on the left/center) */}
        {state.phase === 'lobby' && (
          <aside className="surface-parchment pointer-events-auto ml-auto flex max-h-[68vh] w-full max-w-sm flex-col rounded-2xl overflow-hidden">
            <div className="border-b border-black/10 px-5 py-3.5">
              <p className="text-xs font-semibold text-[#c97f17]">Persiapan Lobi</p>
              <h2 className="font-display text-base font-bold text-[#1f1a15]">
                {state.selectedTopic.title}
              </h2>
              <p className="text-xs text-[#5a5146]">
                {state.selectedTopic.category} · Tingkat {state.selectedTopic.difficulty}
              </p>
            </div>

            <div className="scroll-pane flex-1 space-y-4 p-5">
              {/* Role & Mode Settings */}
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#1f1a15]">Mode Petunjuk</span>
                  <div className="inline-flex rounded-md bg-black/5 p-0.5">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ clueMode: 'turn' })}
                      className={`rounded px-2.5 py-1 font-semibold ${
                        state.settings.clueMode === 'turn' ? 'bg-white text-[#1f1a15] shadow-sm' : 'text-[#5a5146]'
                      }`}
                    >
                      Giliran
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ clueMode: 'simultaneous' })}
                      className={`rounded px-2.5 py-1 font-semibold ${
                        state.settings.clueMode === 'simultaneous' ? 'bg-white text-[#1f1a15] shadow-sm' : 'text-[#5a5146]'
                      }`}
                    >
                      Serentak
                    </button>
                  </div>
                </div>

                <label className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#1f1a15]">Mode Spy tanpa kata (Blank)</span>
                  <input
                    type="checkbox"
                    checked={state.settings.spyBlankMode}
                    onChange={(e) => onUpdateSettings({ spyBlankMode: e.target.checked })}
                    className="h-4 w-4 accent-[#c97f17]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#1f1a15]">Aktifkan Pengamat (Seer)</span>
                  <input
                    type="checkbox"
                    checked={state.settings.enableSeer}
                    onChange={(e) => onUpdateSettings({ enableSeer: e.target.checked })}
                    className="h-4 w-4 accent-[#c97f17]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#1f1a15]">Aktifkan Penjaga (Guardian)</span>
                  <input
                    type="checkbox"
                    checked={state.settings.enableGuardian}
                    onChange={(e) => onUpdateSettings({ enableGuardian: e.target.checked })}
                    className="h-4 w-4 accent-[#c97f17]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#1f1a15]">Aktifkan Penguji Asumsi (6+ siswa)</span>
                  <input
                    type="checkbox"
                    checked={state.settings.enableJester}
                    onChange={(e) => onUpdateSettings({ enableJester: e.target.checked })}
                    className="h-4 w-4 accent-[#c97f17]"
                  />
                </label>
              </div>

              <div className="border-t border-black/10 pt-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#5a5146]">Daftar Siswa ({state.players.length}/24)</span>
                  <span className="text-[#5a5146]">Minimal 4 siswa</span>
                </div>
                {state.players.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-black/20 bg-white/60 px-3 py-4 text-center text-xs text-[#5a5146]">
                    Belum ada siswa yang masuk. Minta siswa membuka halaman ini di HP/laptop lalu masukkan kode <strong className="font-mono-num text-[#1f1a15]">{state.roomCode}</strong>.
                  </p>
                ) : (
                  <ul className="divide-y divide-black/10 rounded-xl border border-black/10 bg-white">
                    {state.players.map((p) => (
                      <li key={p.id} className="flex items-center justify-between px-3 py-2 text-sm">
                        <span className="flex items-center gap-2 font-medium text-[#1f1a15]">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: p.avatarColor }}
                          />
                          {p.name}
                          {!p.connected && (
                            <span className="text-[11px] text-[#b93832]">(terputus)</span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => onKickPlayer(p.id)}
                          aria-label={`Keluarkan ${p.name}`}
                          className="btn-press rounded p-1 text-[#5a5146] hover:bg-red-50 hover:text-[#b93832]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </aside>
        )}

        {/* Right Side Clue Feed during Clue Phase */}
        {state.phase === 'clue' && roundClues.length > 0 && (
          <aside className="surface-parchment pointer-events-auto ml-auto flex max-h-[54vh] w-full max-w-xs flex-col self-start rounded-xl overflow-hidden">
            <div className="border-b border-black/10 px-4 py-2.5 text-xs font-bold text-[#5a5146]">
              Petunjuk Masuk ({roundClues.length})
            </div>
            <div className="scroll-pane space-y-2 p-3">
              {roundClues.map((c) => (
                <div key={c.id} className="rounded-lg border border-black/10 bg-white px-3 py-2 text-xs">
                  <span className="font-bold" style={{ color: c.avatarColor }}>
                    {c.playerName}
                  </span>
                  <p className="mt-0.5 text-[#1f1a15] leading-snug">{c.text}</p>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <footer className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="surface-slate pointer-events-auto inline-flex items-center gap-1.5 rounded-t-lg px-3.5 py-1 text-[11px] font-semibold text-[#f8f5ef]/85 hover:text-white"
        >
          {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {dockCollapsed ? 'Tampilkan Kontrol Guru' : 'Sembunyikan Kontrol'}
        </button>

        {!dockCollapsed && (
          <div className="surface-dock pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl px-4 py-2.5">
            <button
              type="button"
              onClick={() => setTopicOpen(true)}
              className="btn-press inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-[#f8f5ef] hover:bg-white/10"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Atur Topik
            </button>

            {state.phase === 'lobby' ? (
              <button
                type="button"
                onClick={onStartGame}
                disabled={state.players.length < 4}
                className="btn-press inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#c97f17] px-5 py-1.5 text-xs font-bold text-white hover:bg-[#b26d0f] disabled:cursor-not-allowed disabled:border disabled:border-white/15 disabled:bg-white/10 disabled:text-white/65"
              >
                <Play className="h-3.5 w-3.5" />
                Mulai Ronde ({state.players.length}/4+)
              </button>
            ) : state.phase === 'debrief' ? (
              <button
                type="button"
                onClick={onNewRound}
                className="btn-press inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#c97f17] px-5 py-1.5 text-xs font-bold text-white hover:bg-[#b26d0f]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Ronde Baru
              </button>
            ) : (
              <>
                {(state.timerEndAt || state.timerPaused) && (
                  <button
                    type="button"
                    onClick={onToggleTimerPause}
                    className="btn-press inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-[#f8f5ef] hover:bg-white/10"
                  >
                    {state.timerPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    {state.timerPaused ? 'Lanjut Timer' : 'Jeda Timer'}
                  </button>
                )}

                {(state.phase === 'clue' || state.phase === 'investigation') && (
                  <button
                    type="button"
                    onClick={onSkipToDiscussion}
                    className="btn-press inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-[#f8f5ef] hover:bg-white/10"
                  >
                    Buka Diskusi
                  </button>
                )}

                <button
                  type="button"
                  onClick={onNextPhase}
                  className="btn-press inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#c97f17] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#b26d0f]"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  {nextPhaseLabel}
                </button>
              </>
            )}
          </div>
        )}
      </footer>

      <TopicEditorModal
        open={topicOpen}
        selectedTopicId={state.selectedTopic.id}
        customTopics={customTopics}
        onClose={() => setTopicOpen(false)}
        onSelectBuiltIn={onSelectBuiltInTopic}
        onSelectCustom={onSelectCustomTopic}
        onSaveCustom={onSaveCustomTopic}
        onDeleteCustom={onDeleteCustomTopic}
      />
    </div>
  );
}
