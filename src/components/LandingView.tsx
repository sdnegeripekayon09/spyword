import { useState } from 'react';
import { ArrowLeft, Presentation, Users } from 'lucide-react';
import { AVATAR_COLORS } from '../game/types';
import { normalizeRoomCode, validatePlayerName } from '../game/rules';

interface LandingViewProps {
  initialRoomCode?: string;
  connectionStatus: 'connecting' | 'connected' | 'reconnecting' | 'offline';
  serverError: string | null;
  onClearError: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (roomCode: string, name: string, avatarColor: string) => void;
}

export function LandingView({
  initialRoomCode = '',
  connectionStatus,
  serverError,
  onClearError,
  onCreateRoom,
  onJoinRoom,
}: LandingViewProps) {
  const [mode, setMode] = useState<'choice' | 'join'>(initialRoomCode ? 'join' : 'choice');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [playerName, setPlayerName] = useState('');
  const [selectedColor, setSelectedColor] = useState(AVATAR_COLORS[0].hex);
  const [localError, setLocalError] = useState<string | null>(null);

  const errorMessage = localError || serverError;

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    const cleanedCode = normalizeRoomCode(roomCode);
    if (cleanedCode.length < 4) {
      setLocalError('Masukkan kode ruang yang valid (6 karakter dari layar guru).');
      return;
    }
    const nameRes = validatePlayerName(playerName);
    if (!nameRes.ok) {
      setLocalError(nameRes.error);
      return;
    }
    setLocalError(null);
    onJoinRoom(cleanedCode, nameRes.value, selectedColor);
  };

  return (
    <main className="pointer-events-none flex h-full w-full flex-col justify-between p-4 sm:p-8">
      {/* Clean Top Bar: Wordmark + single quiet descriptor */}
      <header className="flex items-center justify-between gap-4">
        <div className="surface-slate pointer-events-auto rounded-xl px-4 py-2.5">
          <span className="font-display text-base font-extrabold tracking-tight text-[#f8f5ef] whitespace-nowrap">
            Saksi Bayangan
          </span>
          <span className="mx-2 text-[#f8f5ef]/35" aria-hidden="true">·</span>
          <span className="text-xs font-medium text-[#f8f5ef]/80 whitespace-nowrap">
            Deduksi Kelas 3D
          </span>
        </div>

        <div className="surface-slate pointer-events-auto rounded-xl px-3.5 py-2 text-xs font-medium text-[#f8f5ef]/85 whitespace-nowrap">
          {connectionStatus === 'connected'
            ? 'Server siap'
            : connectionStatus === 'reconnecting'
            ? 'Menyambung ulang...'
            : 'Menghubungkan...'}
        </div>
      </header>

      {/* Bottom-left anchored parchment entry card so the 3D sunlit floating island dominates center viewport */}
      <section className="flex w-full items-end justify-center sm:justify-start">
        <div className="surface-parchment pointer-events-auto w-full max-w-[390px] rounded-2xl p-5 sm:p-6">
          {mode === 'choice' ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#c97f17]">
                  Who is the Spy · Peran Deduksi · Berpikir Kritis
                </p>
                <h1 className="font-display text-2xl font-extrabold leading-tight text-[#1f1a15] sm:text-3xl">
                  Panggung deduksi untuk diskusi kelas yang hidup
                </h1>
                <p className="text-sm leading-relaxed text-[#5a5146]">
                  Satu layar proyektor untuk guru, perangkat masing-masing untuk siswa. Uji petunjuk, bandingkan bukti, dan bongkar penyusup lewat argumen logis.
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-[#b93832]"
                >
                  {errorMessage}
                </div>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    onClearError();
                    onCreateRoom();
                  }}
                  className="btn-press inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#c97f17] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#b26d0f]"
                >
                  <Presentation className="h-4 w-4 shrink-0" />
                  Buat Ruang Guru
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearError();
                    setLocalError(null);
                    setMode('join');
                  }}
                  className="btn-press inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#1f1a15]/20 bg-white px-5 py-2.5 text-sm font-bold text-[#1f1a15] hover:bg-black/5"
                >
                  <Users className="h-4 w-4 shrink-0" />
                  Gabung Siswa
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#1f1a15]">
                    Gabung ke Ruang Kelas
                  </h2>
                  <p className="text-xs text-[#5a5146]">
                    Masukkan kode 6 karakter dari layar proyektor guru
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMode('choice');
                    setLocalError(null);
                    onClearError();
                  }}
                  aria-label="Kembali ke pilihan masuk"
                  className="btn-press flex h-10 w-10 items-center justify-center rounded-lg border border-black/15 bg-white text-[#1f1a15] hover:bg-black/5"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-[#b93832]"
                >
                  {errorMessage}
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#1f1a15]">Kode Ruang</span>
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
                  maxLength={6}
                  placeholder="Contoh: AB23CD"
                  autoComplete="off"
                  required
                  className="font-mono-num min-h-[46px] w-full rounded-xl border border-black/20 bg-white px-4 py-2.5 text-center text-lg font-bold tracking-[0.22em] text-[#1f1a15] uppercase placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-black/35"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#1f1a15]">Nama Panggilan</span>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  maxLength={20}
                  placeholder="Contoh: Rina"
                  autoComplete="off"
                  required
                  className="min-h-[46px] w-full rounded-xl border border-black/20 bg-white px-4 py-2.5 text-sm font-medium text-[#1f1a15] placeholder:text-black/35"
                />
              </label>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#1f1a15]">Warna Pion 3D</span>
                <div className="grid grid-cols-8 gap-2">
                  {AVATAR_COLORS.map((c) => {
                    const active = selectedColor === c.hex;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedColor(c.hex)}
                        aria-label={`Pilih warna pion ${c.name}`}
                        aria-pressed={active}
                        className={`btn-press h-9 w-full rounded-lg border-2 ${
                          active ? 'border-[#1f1a15] scale-105' : 'border-transparent opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                className="btn-press min-h-[48px] w-full rounded-xl bg-[#0277b5] px-5 py-3 text-sm font-bold text-white hover:bg-[#0369a1]"
              >
                Masuk Panggung Kelas
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
