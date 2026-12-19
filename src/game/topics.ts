import type { TopicDeck } from './types';

export const BUILT_IN_TOPICS: TopicDeck[] = [
  {
    id: 'ipa-fotosintesis-respirasi',
    title: 'Fotosintesis vs Respirasi',
    category: 'IPA · Sains',
    citizenWord: 'Fotosintesis',
    spyWord: 'Respirasi',
    difficulty: 'mudah',
    prompts: [
      'Sebutkan satu syarat atau bahan utama yang dibutuhkan proses ini.',
      'Jelaskan manfaat langsung proses ini bagi makhluk hidup di sekitar.',
      'Di bagian tubuh atau waktu kapan proses ini paling mudah terjadi?',
    ],
    reflectionQuestions: [
      'Petunjuk mana yang paling jelas membedakan Fotosintesis dari Respirasi?',
      'Mengapa petunjuk yang terlalu umum justru memudahkan Penyusup menyamar?',
    ],
  },
  {
    id: 'ipa-fisika-kimia',
    title: 'Perubahan Fisika vs Kimia',
    category: 'IPA · Sains',
    citizenWord: 'Perubahan Fisika',
    spyWord: 'Perubahan Kimia',
    difficulty: 'sedang',
    prompts: [
      'Berikan satu contoh peristiwa sehari-hari yang menggambarkan konsep ini.',
      'Apakah materi asli dapat kembali ke wujud semula setelah peristiwa ini?',
      'Tanda apa yang paling sering diamati siswa saat peristiwa ini berlangsung?',
    ],
    reflectionQuestions: [
      'Bukti empiris apa yang menjadi pembeda mutlak kedua jenis perubahan ini?',
      'Apakah ada pernyataan yang benar untuk keduanya sehingga sempat mengecoh kelas?',
    ],
  },
  {
    id: 'ipa-energi',
    title: 'Energi Terbarukan vs Fosil',
    category: 'IPA · Lingkungan',
    citizenWord: 'Energi Terbarukan',
    spyWord: 'Energi Fosil',
    difficulty: 'mudah',
    prompts: [
      'Jelaskan dampak penggunaan energi ini terhadap lingkungan jangka panjang.',
      'Dari mana sumber energi ini berasal secara alami?',
      'Sebutkan satu tantangan nyata dalam pemanfaatannya di Indonesia.',
    ],
    reflectionQuestions: [
      'Argumen sebab-akibat mana yang paling kuat saat kalian memilih tersangka?',
      'Bagaimana kita mengevaluasi klaim tentang energi ramah lingkungan secara kritis?',
    ],
  },
  {
    id: 'ips-demokrasi-oligarki',
    title: 'Demokrasi vs Oligarki',
    category: 'IPS · Kewarganegaraan',
    citizenWord: 'Demokrasi',
    spyWord: 'Oligarki',
    difficulty: 'menantang',
    prompts: [
      'Siapa yang paling berperan dalam pengambilan keputusan pada sistem ini?',
      'Apa indikator keberhasilan atau risiko utama dari sistem ini?',
      'Bagaimana suara masyarakat biasa diperlakukan dalam sistem ini?',
    ],
    reflectionQuestions: [
      'Mengapa penting membedakan antara bentuk resmi dan praktik nyata dalam sistem pemerintahan?',
      'Adakah bias pribadi yang memengaruhi kecurigaan kalian saat berdiskusi?',
    ],
  },
  {
    id: 'ips-inflasi-deflasi',
    title: 'Inflasi vs Deflasi',
    category: 'IPS · Ekonomi',
    citizenWord: 'Inflasi',
    spyWord: 'Deflasi',
    difficulty: 'sedang',
    prompts: [
      'Bagaimana perubahan daya beli uang saat fenomena ekonomi ini terjadi?',
      'Apa contoh dampak yang dirasakan keluarga saat berbelanja?',
      'Siapa pihak yang perlu paling waspada saat kondisi ini berlangsung?',
    ],
    reflectionQuestions: [
      'Arah sebab-akibat mana yang langsung mengungkap perbedaan kedua konsep?',
      'Strategi bertanya apa yang paling efektif untuk menguji pemahaman teman?',
    ],
  },
  {
    id: 'bahasa-fakta-opini',
    title: 'Fakta vs Opini',
    category: 'Bahasa · Literasi',
    citizenWord: 'Fakta',
    spyWord: 'Opini',
    difficulty: 'mudah',
    prompts: [
      'Bagaimana cara membuktikan kebenaran pernyataan jenis ini?',
      'Kata atau ciri apa yang sering muncul pada kalimat jenis ini?',
      'Mengapa jenis pernyataan ini penting atau berisiko di media sosial?',
    ],
    reflectionQuestions: [
      'Apakah selama voting tadi kalian lebih banyak memakai fakta petunjuk atau opini/dugaan?',
      'Bagaimana cara mengubah sebuah opini menjadi diskusi yang berbasis bukti?',
    ],
  },
  {
    id: 'bahasa-deduktif-induktif',
    title: 'Penalaran Deduktif vs Induktif',
    category: 'Bahasa · Logika',
    citizenWord: 'Deduktif',
    spyWord: 'Induktif',
    difficulty: 'menantang',
    prompts: [
      'Ceritakan urutan berpikir dari awal menuju kesimpulan pada pola ini.',
      'Bagaimana posisi kalimat utama dalam paragraf dengan pola ini?',
      'Apa keunggulan atau kelemahan pola berpikir ini dalam penelitian?',
    ],
    reflectionQuestions: [
      'Apakah kelompok kalian menggunakan penalaran deduktif atau induktif saat menuduh Penyusup?',
      'Mana yang lebih rawan salah kesimpulan jika bukti masih sedikit?',
    ],
  },
  {
    id: 'digital-hoaks-satire',
    title: 'Hoaks vs Satire',
    category: 'Etika Digital · Literasi',
    citizenWord: 'Hoaks',
    spyWord: 'Satire',
    difficulty: 'sedang',
    prompts: [
      'Apa tujuan utama pembuat konten jenis ini ketika mengunggahnya?',
      'Bagaimana reaksi pembaca yang seharusnya saat menemukan konten ini?',
      'Ciri bahasa atau sumber apa yang perlu dicek untuk mengenalinya?',
    ],
    reflectionQuestions: [
      'Mengapa niat penulis penting saat kita menilai sebuah informasi di internet?',
      'Kebiasaan cek fakta apa yang ingin kalian terapkan setelah permainan ini?',
    ],
  },
  {
    id: 'digital-privasi-keamanan',
    title: 'Privasi vs Keamanan Data',
    category: 'Etika Digital · TIK',
    citizenWord: 'Privasi Data',
    spyWord: 'Keamanan Data',
    difficulty: 'sedang',
    prompts: [
      'Berikan satu contoh tindakan nyata siswa untuk menjaga hal ini.',
      'Apa risiko utama jika aspek ini dilanggar oleh pihak lain?',
      'Siapa yang paling berhak mengendalikan aspek ini?',
    ],
    reflectionQuestions: [
      'Di mana titik temu antara privasi dan keamanan dalam aplikasi sehari-hari?',
      'Mengapa contoh konkret lebih bernilai daripada definisi hafalan saat berdiskusi?',
    ],
  },
];

export const DEFAULT_TOPIC_ID = BUILT_IN_TOPICS[0].id;
