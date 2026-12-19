import { useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { BUILT_IN_TOPICS } from '../game/topics';
import { validateTopicInput } from '../game/rules';
import type { DifficultyLevel, TopicDeck } from '../game/types';

interface TopicEditorModalProps {
  open: boolean;
  selectedTopicId: string;
  customTopics: TopicDeck[];
  onClose: () => void;
  onSelectBuiltIn: (topicId: string) => void;
  onSelectCustom: (topic: TopicDeck) => void;
  onSaveCustom: (topic: TopicDeck) => void;
  onDeleteCustom: (topicId: string) => void;
}

export function TopicEditorModal({
  open,
  selectedTopicId,
  customTopics,
  onClose,
  onSelectBuiltIn,
  onSelectCustom,
  onSaveCustom,
  onDeleteCustom,
}: TopicEditorModalProps) {
  const [tab, setTab] = useState<'library' | 'create'>('library');
  const [categoryFilter, setCategoryFilter] = useState<string>('semua');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Topik Kelas');
  const [citizenWord, setCitizenWord] = useState('');
  const [spyWord, setSpyWord] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('sedang');
  const [prompt1, setPrompt1] = useState('');
  const [prompt2, setPrompt2] = useState('');
  const [reflection, setReflection] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (!open) return null;

  const categories = ['semua', 'IPA', 'IPS', 'Bahasa', 'Etika Digital', 'Kustom'];

  const filteredBuiltIn = BUILT_IN_TOPICS.filter((t) =>
    categoryFilter === 'semua'
      ? true
      : categoryFilter === 'Kustom'
      ? false
      : t.category.toLowerCase().includes(categoryFilter.toLowerCase())
  );

  const showCustom =
    categoryFilter === 'semua' || categoryFilter === 'Kustom';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateTopicInput({
      title,
      category,
      citizenWord,
      spyWord,
      difficulty,
      prompts: [prompt1, prompt2].filter((p) => p.trim().length > 0),
      reflectionQuestions: reflection.trim() ? [reflection] : [],
    });
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    setFormError(null);
    onSaveCustom(res.value);
    onSelectCustom(res.value);
    setTitle('');
    setCitizenWord('');
    setSpyWord('');
    setPrompt1('');
    setPrompt2('');
    setReflection('');
    setTab('library');
    onClose();
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 35, 0.58)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="topic-modal-title"
    >
      <div className="surface-parchment flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-black/10 px-6 py-4">
          <div>
            <h2 id="topic-modal-title" className="text-lg font-bold text-[#1f1a15]">
              Pilih atau Buat Topik Kelas
            </h2>
            <p className="text-xs text-[#5a5146]">
              Pasangan konsep rahasia dan pertanyaan pemantik berpikir kritis
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela topik"
            className="btn-press flex h-9 w-9 items-center justify-center rounded-lg border border-black/15 text-[#1f1a15] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-black/10 px-6 py-3">
          <div className="inline-flex rounded-lg bg-black/5 p-1">
            <button
              type="button"
              onClick={() => setTab('library')}
              className={`btn-press whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-semibold ${
                tab === 'library'
                  ? 'bg-white text-[#1f1a15] shadow-sm'
                  : 'text-[#5a5146] hover:text-[#1f1a15]'
              }`}
            >
              Pustaka Topik ({BUILT_IN_TOPICS.length + customTopics.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`btn-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-semibold ${
                tab === 'create'
                  ? 'bg-white text-[#1f1a15] shadow-sm'
                  : 'text-[#5a5146] hover:text-[#1f1a15]'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              Buat Topik Kustom
            </button>
          </div>
        </div>

        {tab === 'library' ? (
          <div className="scroll-pane flex-1 space-y-5 p-6">
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`btn-press rounded-md border px-3 py-1.5 text-xs font-semibold capitalize ${
                    categoryFilter === cat
                      ? 'border-[#1f1a15] bg-[#1f1a15] text-white'
                      : 'border-black/15 bg-white text-[#5a5146] hover:text-[#1f1a15]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {showCustom && customTopics.length > 0 && (
              <section className="space-y-2.5">
                <h3 className="text-xs font-bold text-[#5a5146]">Topik Kustom Tersimpan</h3>
                <div className="divide-y divide-black/10 rounded-xl border border-black/10 bg-white">
                  {customTopics.map((topic) => {
                    const isSelected = topic.id === selectedTopicId;
                    return (
                      <div key={topic.id} className="flex items-center justify-between gap-3 px-4 py-3">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCustom(topic);
                            onClose();
                          }}
                          className="flex-1 text-left"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#1f1a15]">{topic.title}</span>
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1f7a4d]">
                                <Check className="h-3.5 w-3.5" /> Dipilih
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[#5a5146]">
                            {topic.category} · {topic.difficulty} · {topic.prompts.length} pemantik
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCustom(topic.id)}
                          aria-label={`Hapus topik ${topic.title}`}
                          className="btn-press flex h-8 w-8 items-center justify-center rounded-md border border-black/10 text-[#b93832] hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="space-y-2.5">
              {filteredBuiltIn.length > 0 && (
                <h3 className="text-xs font-bold text-[#5a5146]">Paket Bawaan Siap Pakai</h3>
              )}
              <div className="divide-y divide-black/10 rounded-xl border border-black/10 bg-white">
                {filteredBuiltIn.map((topic) => {
                  const isSelected = topic.id === selectedTopicId;
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => {
                        onSelectBuiltIn(topic.id);
                        onClose();
                      }}
                      className={`btn-press flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                        isSelected ? 'bg-[#fdf6e7]' : 'hover:bg-black/[0.02]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#1f1a15]">{topic.title}</span>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#c97f17]">
                              <Check className="h-3.5 w-3.5" /> Aktif
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#5a5146]">
                          {topic.category} · Tingkat {topic.difficulty} · {topic.prompts.length} pemantik berpikir kritis
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-[#0277b5]">Pilih</span>
                    </button>
                  );
                })}
                {filteredBuiltIn.length === 0 && customTopics.length === 0 && (
                  <p className="px-4 py-6 text-center text-sm text-[#5a5146]">
                    Belum ada topik kustom. Klik tab Buat Topik Kustom untuk menambahkan materi pelajaran Anda.
                  </p>
                )}
              </div>
            </section>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="scroll-pane flex-1 space-y-4 p-6">
            {formError && (
              <div
                role="alert"
                className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-[#b93832]"
              >
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#1f1a15]">Kata Utama Warga *</span>
                <input
                  type="text"
                  value={citizenWord}
                  onChange={(e) => setCitizenWord(e.target.value)}
                  maxLength={40}
                  placeholder="Contoh: Mitosis"
                  required
                  className="w-full rounded-lg border border-black/20 bg-white px-3 py-2.5 text-sm text-[#1f1a15] placeholder:text-black/35"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#1f1a15]">Kata Pengecoh Penyusup *</span>
                <input
                  type="text"
                  value={spyWord}
                  onChange={(e) => setSpyWord(e.target.value)}
                  maxLength={40}
                  placeholder="Contoh: Meiosis"
                  required
                  className="w-full rounded-lg border border-black/20 bg-white px-3 py-2.5 text-sm text-[#1f1a15] placeholder:text-black/35"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-xs font-semibold text-[#1f1a15]">Judul Paket (Opsional)</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={60}
                  placeholder="Otomatis dari kedua kata jika dikosongkan"
                  className="w-full rounded-lg border border-black/20 bg-white px-3 py-2.5 text-sm text-[#1f1a15] placeholder:text-black/35"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#1f1a15]">Kesulitan</span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                  className="w-full rounded-lg border border-black/20 bg-white px-3 py-2.5 text-sm text-[#1f1a15]"
                >
                  <option value="mudah">Mudah</option>
                  <option value="sedang">Sedang</option>
                  <option value="menantang">Menantang</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#1f1a15]">Mata Pelajaran / Kategori</span>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                maxLength={32}
                placeholder="Contoh: Biologi Kelas 9"
                className="w-full rounded-lg border border-black/20 bg-white px-3 py-2.5 text-sm text-[#1f1a15] placeholder:text-black/35"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#1f1a15]">Pemantik Berpikir Kritis 1 (Opsional)</span>
              <input
                type="text"
                value={prompt1}
                onChange={(e) => setPrompt1(e.target.value)}
                maxLength={120}
                placeholder="Misal: Apa hasil akhir paling penting dari proses ini?"
                className="w-full rounded-lg border border-black/20 bg-white px-3 py-2.5 text-sm text-[#1f1a15] placeholder:text-black/35"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#1f1a15]">Pemantik Berpikir Kritis 2 (Opsional)</span>
              <input
                type="text"
                value={prompt2}
                onChange={(e) => setPrompt2(e.target.value)}
                maxLength={120}
                placeholder="Misal: Berikan satu contoh nyata yang mudah diamati."
                className="w-full rounded-lg border border-black/20 bg-white px-3 py-2.5 text-sm text-[#1f1a15] placeholder:text-black/35"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#1f1a15]">Pertanyaan Refleksi Penutup (Opsional)</span>
              <input
                type="text"
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                maxLength={140}
                placeholder="Misal: Bukti mana yang paling cepat membedakan kedua konsep?"
                className="w-full rounded-lg border border-black/20 bg-white px-3 py-2.5 text-sm text-[#1f1a15] placeholder:text-black/35"
              />
            </label>

            <p className="text-xs text-[#5a5146]">
              Catatan: Topik kustom disimpan di browser ini agar guru bisa memakainya ulang di kelas berikutnya.
            </p>

            <div className="flex items-center justify-end gap-3 border-t border-black/10 pt-4">
              <button
                type="button"
                onClick={() => setTab('library')}
                className="btn-press rounded-lg border border-black/20 px-4 py-2 text-sm font-semibold text-[#1f1a15] hover:bg-black/5"
              >
                Batal
              </button>
              <button
                type="submit"
                className="btn-press rounded-lg bg-[#c97f17] px-5 py-2 text-sm font-bold text-white hover:bg-[#b26d0f]"
              >
                Simpan & Pakai Topik
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
