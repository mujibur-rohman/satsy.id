# Desain AI & Agent

Versi 0.2 · 2026-09-04

Semua detail API di dokumen ini diverifikasi terhadap dokumentasi OpenAI Responses API per 2026-09-04. Dokumen ini sebelumnya ditulis untuk Claude API; pola-pola lama yang tidak lagi berlaku dicatat di bagian 8.

## 1. Pemilihan model

| Model | ID | Konteks | Input $/1M | Cached $/1M | Output $/1M |
|-------|-----|---------|-----------|-------------|-------------|
| GPT-5.6 Sol | `gpt-5.6-sol` | 1.050K | $4,00 | $0,40 | $20,00 |
| GPT-5.6 Terra | `gpt-5.6-terra` | 1.050K | $2,00 | $0,20 | $12,00 |
| GPT-4o mini | `gpt-4o-mini` | 128K ⚠ | $0,15 | $0,075 | $0,60 |

⚠ Konteks `gpt-4o-mini` belum diverifikasi ke halaman resmi; angka lain sudah.

Harga Sol bersifat **promosi sampai setidaknya 21 November 2026**. Seluruh model biaya di [05](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/05-unit-economics.md) bergantung pada harga itu, jadi tanggal tersebut adalah tanggal peninjauan ulang yang harus masuk kalender.

**Default: routing dua tingkat, `gpt-4o-mini` untuk CRUD dan `gpt-5.6-sol` untuk giliran kompleks.**

| Jenis giliran | Model | Porsi perkiraan |
|---------------|-------|-----------------|
| CRUD sederhana — "ingetin besok jam 9", "udah selesai", "batalin" | `gpt-4o-mini` | ~70% |
| Capture + klasifikasi media | `gpt-4o-mini` | ~15% |
| Tanya jawab memori, ringkas dokumen, penalaran multi-langkah, review malam | `gpt-5.6-sol` | ~15% |

Penentu rute adalah satu panggilan klasifikasi murah di depan, atau heuristik: pesan pendek tanpa lampiran dan tanpa tanda tanya hampir selalu CRUD.

**Routing di sini berperilaku berbeda dari rencana Claude sebelumnya.** `gpt-4o-mini` sangat murah (Rp5/giliran CRUD, dibanding Rp23 untuk Haiku 4.5), tapi `gpt-5.6-sol` mahal di giliran kompleks (Rp365, dibanding Rp141 untuk Sonnet 5). Karena giliran kompleks mendominasi biaya meskipun hanya 15% volume, hasil bersihnya **lebih mahal** daripada rencana Haiku+Sonnet: Rp59/giliran vs Rp46. [05](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/05-unit-economics.md#2-biaya-per-giliran) menunjukkan `gpt-4o-mini` + `gpt-5.6-terra` (Rp35/giliran) memberi margin yang jauh lebih sehat kalau kualitas Terra ternyata cukup. Ini keputusan bisnis yang harus diambil sadar, bukan default teknis.

### 1.1 Revisi: model tidak lagi berpindah di tengah percakapan

Diterapkan 2026-09-08, setelah laporan "personanya berubah-ubah tiap balasan".

Routing dua tingkat di atas berpindah **per giliran**, dan salah satu pemicunya adalah `answersQuestion` — benar setiap kali balasan satsy sebelumnya diakhiri `?`. Pengguna yang mengirim ulang kalimat yang sama karena merasa pesannya tidak nyampe akan berganti model di giliran berikutnya, lalu berganti lagi, dan seterusnya.

Hasilnya terlihat persis seperti persona yang bocor: balasan datar, lalu balasan penuh karakter, lalu datar lagi. Penyebabnya bukan prompt. `gpt-4o-mini` tidak sanggup memegang blok persona melawan ~200 baris instruksi developer, jadi setiap giliran yang jatuh ke sana kehilangan kata ganti, pembuka, dan panjang yang ditetapkan persona.

**Sekarang: setiap balasan yang dibaca pengguna datang dari `complexModel`.** Heuristik lama tetap dipakai, tapi yang dipilihnya bukan lagi model melainkan `reasoning.effort`: level yang lebih murah untuk pengarsipan biasa, yang lebih mahal untuk giliran yang harus merangkai konteks. Biaya berubah tanpa suaranya ikut berubah.

Kedua level itu ada di env (`OPENAI_EFFORT_SIMPLE`, `OPENAI_EFFORT_COMPLEX`), bukan di router, karena **level mana yang valid adalah properti model** dan id model-nya sendiri sudah di env. `minimal` adalah nilai `gpt-5.6-sol`; arahkan `OPENAI_MODEL_COMPLEX` ke `gpt-5.6-luna` dan permintaan yang sama balik dengan 400, `none` ditawarkan sebagai gantinya. Menaruh level di kode berarti satu suntingan env bisa mematikan seluruh jalur balasan.

Validasinya enum, jadi salah ketik gagal saat boot. Yang tidak bisa ditangkap di situ: level yang valid secara ejaan tapi tidak didukung model yang dipilih. Hanya API yang tahu, dan hanya saat request. Karena itu default keduanya `low` — satu-satunya level yang diterima semua model di tabel §1.

`gpt-4o-mini` tersisa untuk satu pemanggil: `degraded`, penurunan fair-use setelah kuota giliran bulanan habis (F11 §5). Env-nya ikut berganti nama — `OPENAI_MODEL_SIMPLE` → `OPENAI_MODEL_DEGRADED` — karena variabel yang tidak lagi merutekan giliran sederhana tapi masih bernama `SIMPLE` adalah jebakan yang menunggu orang berikutnya. Di sana balasan datar memang konsekuensi yang disengaja, bukan bug — dan hanya di jalur itu `temperature` dikirim (0.2), karena model non-reasoning defaultnya 1.0 dan itulah sumber variasi kata terbesar yang tersisa.

**Konsekuensi biaya, dan ini harus diambil sadar:** ~70% giliran yang tadinya Rp5 sekarang jalan di `gpt-5.6-sol`. Angka Rp59/giliran di [05](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/05-unit-economics.md#2-biaya-per-giliran) tidak berlaku lagi dan harus dihitung ulang. Tuas yang paling jelas sekarang bukan lagi menurunkan sebagian giliran ke model murah — itu yang barusan kita bongkar — melainkan memindahkan seluruh jalur ke `gpt-5.6-terra`, yang tetap satu suara untuk semua giliran.

**Peringatan tentang cache saat routing:** cache prompt terikat model. Setiap model menulis entri cache sendiri, jadi cascade dua model berarti dua kali biaya tulis cache. Ini sudah diperhitungkan di [05](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/05-unit-economics.md).

## 2. Konfigurasi permintaan

```ts
// Agent Worker — bentuk permintaan utama (Responses API).
const response = await client.responses.create({
  model: "gpt-5.6-sol",
  max_output_tokens: 4096,
  reasoning: { effort: "low" },   // percakapan pendek; naikkan untuk tugas penalaran
  input: inputItems,              // lihat bagian 3
  tools: TOOLS,                   // urutan harus deterministik
  parallel_tool_calls: true,
  prompt_cache_key: `user:${userId}`,
});
```

Catatan per parameter:

- **`reasoning: { effort }`** — nilai yang didukung GPT-5.6: `minimal`, `low`, `medium`, `high`, `xhigh`, `max`. Untuk balasan chat pendek, `low` sudah cukup. Naikkan ke `medium` atau `high` hanya untuk penyusunan review dan tanya jawab dokumen. **Mengubah `reasoning.effort` di tengah percakapan membatalkan cache**, jadi tetapkan per rute, jangan diubah-ubah dalam satu percakapan.
- **Token penalaran ditagih sebagai token output.** Ini perbedaan biaya yang paling mudah terlewat: `max_output_tokens` 4096 dibagi antara penalaran dan teks balasan, dan jumlahnya muncul di `usage.output_tokens_details.reasoning_tokens`. Anggaran token di [05](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/05-unit-economics.md) sudah menyertakan perkiraan ini, tapi angkanya masih tebakan sampai diukur.
- **`max_output_tokens`** — 4096 cukup untuk balasan chat. Jangan diperkecil sampai memotong balasan di tengah kalimat; ingat penalaran ikut memakan jatah ini.
- **`gpt-4o-mini` bukan model penalaran.** Jangan kirim `reasoning` ke rute CRUD — hemat, dan tidak ada yang hilang untuk pekerjaan sesederhana itu.
- **Structured outputs** memakai `text: { format: { type: "json_schema", strict: true, schema } }`.
- **Streaming** untuk balasan panjang (ringkasan dokumen, review). Untuk balasan chat pendek, non-streaming lebih sederhana dan tetap di bawah timeout.

### Penanganan penolakan

Penolakan muncul sebagai **item konten bertipe `refusal`** di dalam output, bukan sebagai alasan berhenti:

```json
{ "type": "refusal", "refusal": "I'm sorry, I cannot assist with that request." }
```

Kalau kode langsung mengambil teks dari item pertama tanpa memeriksa tipenya, hasilnya kosong dan satsy diam. Aturan "satsy tidak pernah diam" berlaku di sini: periksa tipe setiap item output, dan kalau ketemu `refusal`, balas dengan pesan netral.

**Tidak ada fallback sisi server.** Rencana Claude sebelumnya mengandalkan `betas: ["server-side-fallback-2026-07-01"]`. Padanannya tidak ada di OpenAI, jadi fallback harus ditulis sendiri di sisi klien:

```ts
async function withFallback(req) {
  const res = await client.responses.create(req);
  if (res.output.some((i) => i.type === "refusal")) {
    return client.responses.create({ ...req, model: "gpt-5.6-terra" });
  }
  return res;
}
```

Ini menambah latensi pada kasus penolakan, dan penolakan tidak selalu hilang dengan ganti model. Batasi ke satu percobaan ulang.

## 3. Struktur prompt & caching

Caching prompt adalah pencocokan prefix. Satu byte berubah di posisi N membatalkan cache untuk semua yang setelahnya.

Ini bukan optimasi belakangan — struktur prompt harus dirancang di sekitarnya sejak awal, karena kegagalan caching **tidak memunculkan error apa pun**. Permintaan tetap berhasil; tagihannya saja yang naik berlipat.

**Ambang minimum: 1.024 token input terlihat** untuk GPT-5.6 ke atas (2.048 untuk model lama, termasuk `gpt-4o-mini`). Prefix satsy dirancang ~3.200 token, jadi lolos di kedua ambang — tapi ini berarti prefix tidak boleh dipangkas terlalu agresif, karena di bawah ambang caching berhenti bekerja sama sekali.

**TTL 30 menit** untuk GPT-5.6, dihitung dari penulisan atau penggunaan ulang terakhir, dan bisa diatur lewat `prompt_cache_options.ttl`. Ini jauh lebih longgar daripada 5 menit di Claude, dan mengubah kesimpulan lama: percakapan yang jedanya 10–20 menit sekarang masih kena cache. Model lama seperti `gpt-4o-mini` memakai TTL 5–10 menit.

### Susunan yang benar

```
┌─ tools ───────────────────────────────────┐
│ Definisi tool, urutan deterministik.       │  STABIL
│ Jangan bangun dari Object.keys() atau      │
│ Set — urutannya bisa berubah antar proses. │
├─ input[0] role: "developer" ──────────────┤
│ Kepribadian, aturan, format balasan.       │  STABIL
│ Tidak boleh ada tanggal atau nama          │
│ pengguna di sini.                          │
├─ input[1] role: "developer" ──────────────┤
│ Profil pengguna: nama, zona waktu, paket,  │  PER-SESI
│ persona.                                   │
│              ← cache breakpoint eksplisit  │
├─ input[2..n-1] ───────────────────────────┤
│ Riwayat percakapan.                        │  BERTAMBAH
├─ input[n] role: "user" ───────────────────┤
│ Memori yang diambil + waktu sekarang +     │  VOLATIL
│ pesan pengguna.                            │
└───────────────────────────────────────────┘
```

GPT-5.6 mendukung dua mode: **implisit**, yang menaruh breakpoint otomatis di batas pesan, dan **eksplisit** lewat `prompt_cache_breakpoint: { mode: "explicit" }`. Untuk satsy, eksplisit lebih baik — batas antara bagian per-sesi dan riwayat adalah tempat yang kita tahu benar, dan menyerahkannya ke heuristik berarti kehilangan kendali atas satu-satunya hal yang menentukan tagihan.

Pakai `prompt_cache_key` per pengguna supaya permintaan pengguna yang sama diarahkan ke node cache yang sama.

**Yang ditaruh di blok paket, dan yang tidak.** `input[1]` memuat nama paket dan **batas-batasnya** — bukan sisa kuota, dan bukan harga.

Sisa kuota sengaja tidak ikut. Blok ini berada tepat sebelum cache breakpoint, jadi apa pun yang bergerak selama satu sesi menulis ulang prefix dan membuat riwayat percakapan kehilangan cache read-nya — beberapa kali sejam untuk pengguna yang memang sedang membuat banyak hal. Batasnya sendiri sudah cukup bagi model untuk memperingatkan sebelum mencoba; angka "tinggal satu" muncul di tempat yang memang sudah mengetahuinya, yaitu pesan penolakan yang dikembalikan tool.

Harga juga tidak ikut, dengan alasan berbeda: ia akan basi diam-diam setiap kali daftar harga berubah, dan model akan menyebutkan angka lama dengan percaya diri penuh. **Penawaran upgrade dikirim sebagai template dari service, bukan dikarang model.**

**Batas paket ada di prompt supaya model tidak perlu mencoba dulu.** Anggaran giliran AI sudah diperiksa sebelum model dipanggil, tapi kuota per jenis tidak bisa: sebelum model menjawab, tidak ada yang tahu bahwa "besok jam 9 meeting" akan jadi sebuah pengingat. Penegakannya ada di `ItemsService`, dan penolakannya kembali sebagai hasil tool ([F11 §7](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F11-langganan-dan-pembayaran.md#7-penegakan-kuota)).

Yang mengurangi panggilan tool sia-sia adalah blok batas di atas: model yang tahu paket ini hanya boleh 3 pengingat sehari bisa mengatakannya lebih dulu, atau menawarkan jalan lain — menyimpan sebagai catatan, mengganti item yang ada — alih-alih memanggil `create_item` dan melaporkan kegagalan.

### Kesalahan yang harus dihindari

| Anti-pola | Akibat |
|-----------|--------|
| `Waktu sekarang: ${new Date()}` di `input[0]` | Cache batal di **setiap** permintaan. Ini kegagalan caching paling umum. |
| Definisi tool dibangun dari objek yang urutannya tidak dijamin | Cache batal secara acak antar proses |
| Memori yang diambil disisipkan sebelum riwayat percakapan | Setiap giliran mengubah prefix; riwayat tidak pernah jadi cache read |
| Mengubah `reasoning.effort` di tengah percakapan | Membatalkan cache |
| Mengubah `text.format` atau `parallel_tool_calls` di tengah percakapan | Membatalkan cache |
| Meringkas atau memotong riwayat di tengah jalan | Ini menulis ulang prefix — cache miss dari titik itu |
| Prefix dipangkas sampai di bawah 1.024 token | Caching berhenti total, tanpa error |

Waktu sekarang harus berada di **pesan terakhir**, bukan di instruksi developer. Ini terasa salah tapi ini satu-satunya tempat yang benar — dan dokumentasi OpenAI menyarankan hal yang sama: taruh materi stabil di depan, materi volatil setelah breakpoint terakhir.

### Ekonomi

Cache read berbiaya 0,1× harga input dasar di GPT-5.6 (Sol: $0,40 vs $4,00). Cache write berbiaya 1,25× ($5,00 vs $4,00). Dengan dua permintaan sudah impas.

`gpt-4o-mini` berbeda dan ini penting: cache read-nya **0,5× harga input** ($0,075 vs $0,15), bukan 0,1×. Diskonnya jauh lebih kecil. Untungnya biaya absolutnya sangat rendah sehingga tidak banyak berpengaruh — tapi jangan asumsikan rasio yang sama berlaku di semua model.

### Verifikasi

Wajib ada assertion di integration test:

```ts
// Permintaan kedua dengan prefix identik harus membaca dari cache.
expect(second.usage.input_tokens_details.cached_tokens).toBeGreaterThan(0);
```

Dan metrik produksi yang memberi alarm kalau `cached_tokens` nol pada permintaan berulang. Ini satu-satunya cara mendeteksi regresi caching — tidak ada sinyal lain.

## 4. Instruksi developer

Kerangka `input[0]`, bagian yang stabil dan tidak boleh berisi apa pun yang berubah. Dikirim dengan `role: "developer"`, yang menurut dokumentasi OpenAI punya presedensi tertinggi di atas `system` dan `user`.

Teks lengkapnya ada di [prompt.ts](../projects/api/src/modules/agent/prompt.ts),
[prompt.en.ts](../projects/api/src/modules/agent/prompt.en.ts), dan
[prompt-personas.en.ts](../projects/api/src/modules/agent/prompt-personas.en.ts);
menyalinnya ke sini cuma menghasilkan dua versi yang pelan-pelan berbeda. Yang
perlu dicatat di dokumen ini adalah **pembagiannya**, karena itu yang gampang
dirusak tanpa sadar.

### 4.1 Blok ini mengatur pekerjaan, bukan suara

Presedensi `role: "developer"` memotong dua arah. Aturan kerja di sini memang harus menang atas apa pun — tapi itu juga berarti satu aturan **nada** yang tertinggal di sini akan diam-diam mengalahkan ketiga blok persona di `input[1]`.

Itu yang terjadi sampai 2026-09-08. Blok ini pernah memuat `GAYA BALASAN` dengan "Pendek. Dua sampai empat kalimat", aturan emoji, dan larangan pembuka — 160 baris melawan 8 baris persona. Tiga peran yang [F09-usulan §3](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F09-usulan-persona-berkarakter.md) rancang berbeda tajam kembali terdengar seperti satu bot, persis seperti yang diperingatkan §1 dokumen itu.

Sekarang pembagiannya tegas:

| | `input[0]` — instruksi developer | `input[1]` — blok persona |
|---|---|---|
| Mengatur | pekerjaan, akurasi, keputusan tool, cakupan | hubungan, lensa perhatian, bahasa, adaptasi konteks, humor |
| Berisi contoh | tidak | ya, enam situasi per persona |
| Kalau bertabrakan | menang untuk pekerjaan | menang untuk suara |

Blok `PRESEDENSI` di awal `input[0]` menyatakan pembagian itu ke model secara eksplisit, dan blok persona ditutup dengan kalimat yang menyatakan dirinya menang soal nada. Dua-duanya dijaga tes di [prompt.spec.ts](../projects/api/src/modules/agent/prompt.spec.ts): instruksi developer tidak boleh memuat aturan panjang maupun aturan emoji, dan setiap persona harus memuat keduanya.

### 4.2 Urutan keputusan menggantikan aturan yang saling bertabrakan

"Kerjakan dulu, konfirmasi setelahnya" tetap prinsip yang paling penting — itu pembeda konkret dari asisten yang terasa merepotkan. Tapi sebagai butir lepas ia bertabrakan dengan aturan waktu yang menyuruh bertanya, dan pengecualiannya berjarak 50 baris dari aturannya. Model yang sudah dua kali bertanya dan tidak dijawab memilih cabang "kerjakan dulu" lalu mengarang jamnya sendiri.

Keduanya sekarang jadi satu daftar bernomor, nomor kecil menang:

1. Ubah/hapus sesuatu yang disebut dengan kata-kata → cari dulu itemnya.
2. Waktu wajib tapi ambigu → tanya, satu pertanyaan, jangan panggil tool.
3. Sudah dua kali bertanya dan belum dijawab → berhenti bertanya, ambil pilihan pertama yang ditawarkan, sebutkan bahwa itu bisa digeser.
4. Selain itu → kerjakan dulu, konfirmasi setelahnya.
5. Jawaban datang → panggil tool dulu, baru balas, tanpa konfirmasi kedua.

Butir 3 punya pasangan di sisi kode: `agent.service.ts` mendeteksi pesan yang dikirim ulang saat pertanyaan satsy masih menggantung, dan menyelipkan `<ulang>` ke pesan giliran itu berisi pertanyaan yang sudah diajukan. Tanpa itu model membaca pertanyaannya sendiri sebagai undangan menyusun pertanyaan baru.

### 4.3 Lantai isi balasan

Bagian `ISI BALASAN` menyebut apa yang wajib **ada**, bukan berapa panjangnya — panjang milik persona. Konfirmasi wajib menjawab empat hal (apa, jadi apa, kapan, polanya kalau berulang) plus satu detail operasional, dan "Oke." atau "Sudah tersimpan." yang berdiri sendiri dinyatakan bukan balasan yang sah.

Ini yang menjawab keluhan "balasannya singkat-singkat" tanpa memaksa persona
menjadi karikatur. Panjang mengikuti konteks; yang wajib tetap kepadatan dan
kelengkapan faktanya.

## 5. Tool

Tool didefinisikan dengan `type: "function"` dan `strict: true` sebagai field top-level, dengan `additionalProperties: false` dan daftar `required` yang lengkap. Skema masuk di `parameters`.

| Tool | Kegunaan | Catatan |
|------|----------|---------|
| `create_item` | Buat reminder / task / note / event | Satu tool untuk empat jenis; `kind` sebagai parameter. `due_weekday` dipakai kode untuk memeriksa hari di `due_at` ([F02](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F02-smart-capture.md)) |
| `update_item` | Ubah judul, waktu, status, prioritas | `due_weekday` memeriksa tanggal baru, sama seperti `create_item` |
| `complete_item` | Tandai selesai | Dipisah dari update karena paling sering dipakai |
| `snooze_item` | Tunda | Menerima durasi relatif |
| `delete_item` | Soft delete | |
| `search_items` | Cari item dengan filter | Untuk "tugas apa aja minggu ini" |
| `search_memory` | Pencarian hybrid ke memori & dokumen | Lihat [F06](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F06-memori-dan-pencarian.md) |
| `save_memory` | Simpan fakta atau preferensi | Dipanggil saat pengguna menyatakan sesuatu yang tahan lama |
| `get_agenda` | Ambil agenda rentang waktu | Menjawab "hari ini ada apa" |
| `update_preferences` | Ubah persona | |

Contoh definisi:

```ts
{
  type: "function",
  name: "create_item",
  description:
    "Buat item baru: pengingat, tugas, catatan, atau acara. " +
    "Panggil ini segera ketika pengguna menyebutkan sesuatu yang perlu " +
    "diingat atau dikerjakan — jangan menunggu konfirmasi.",
  strict: true,
  parameters: {
    type: "object",
    additionalProperties: false,
    required: ["kind", "title"],
    properties: {
      kind:  { type: "string", enum: ["reminder", "task", "note", "event"] },
      title: { type: "string", description: "Ringkas, seperti yang diucapkan pengguna" },
      body:  { type: ["string", "null"] },
      due_at: {
        type: ["string", "null"],
        description:
          "ISO 8601 dengan offset zona waktu pengguna. Hitung dari waktu " +
          "sekarang yang diberikan di pesan terakhir.",
      },
      recurrence: {
        type: ["string", "null"],
        description: "RRULE RFC 5545, mis. FREQ=WEEKLY;BYDAY=MO",
      },
      priority: { type: ["integer", "null"], minimum: 1, maximum: 4 },
      tags:     { type: "array", items: { type: "string" } },
    },
  },
}
```

### Aturan eksekusi tool

- **Tool paralel aktif secara default** di GPT-5 ke atas. Satu balasan bisa berisi beberapa item `function_call`. Jalankan bersamaan, lalu kembalikan **semua** hasilnya sebelum permintaan berikutnya. Kendalikan lewat `parallel_tool_calls: false` kalau perlu satu tool per giliran.
- **Panggilan dan hasil dicocokkan lewat `call_id`.** Model mengembalikan item `{ type: "function_call", call_id, name, arguments }`; kode membalas dengan item `{ type: "function_call_output", call_id, output }`. Salah memasangkan `call_id` menghasilkan error, bukan kegagalan senyap — ini lebih baik daripada bentuk Claude.
- **Tool yang gagal tetap harus mengembalikan `function_call_output`** yang isinya menjelaskan kegagalan. Menghilangkannya membuat model bingung dan balasannya jadi aneh.
- **Parse `arguments` dengan `JSON.parse`,** jangan pencocokan string mentah. `arguments` adalah string ber-encode JSON, bukan objek.

### Loop agent

**Tidak ada helper `toolRunner` di Responses API.** Rencana Claude sebelumnya memakai `client.beta.messages.toolRunner`; padanannya tidak ada. Dua pilihan:

1. **Tulis loop sendiri** — kumpulkan item `function_call` dari `output`, jalankan, sisipkan `function_call_output`, panggil ulang sampai tidak ada lagi panggilan tool.
2. **Pakai Agents SDK** kalau orkestrasi yang lebih lengkap dibutuhkan. Ini menambah dependensi dan lapisan abstraksi; untuk sepuluh tool sederhana, loop tulis tangan lebih mudah di-debug.

Rekomendasi: **loop sendiri**, karena hook logging dan penanganan error yang kita butuhkan sederhana dan Agents SDK membawa lebih banyak daripada yang dipakai.

**Batas giliran:** maksimum 6 giliran tool per pesan pengguna. Di atas itu, hentikan dan balas dengan apa yang sudah didapat. Loop yang lepas kendali adalah cara paling cepat menghabiskan anggaran AI satu pengguna dalam satu pesan.

## 6. Pengambilan memori

Detail di [F06](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F06-memori-dan-pencarian.md). Yang penting untuk agent:

Memori **tidak** diambil untuk setiap giliran. Pengambilan hanya berjalan kalau ada tanda pesan itu merujuk masa lalu: kata tanya, kata rujukan ("yang kemarin", "file itu"), atau nama entitas yang sudah dikenal. Untuk "ingetin besok jam 9", pengambilan memori adalah biaya murni tanpa manfaat.

Ketika berjalan, batasnya **maksimum 5 potongan, total ≤ 1.500 token.** Godaan untuk memberi model konteks sebanyak mungkin adalah kesalahan yang paling mahal di aplikasi seperti ini — biayanya linear terhadap jumlah pesan, dan potongan yang tidak relevan justru menurunkan kualitas jawaban.

## 7. Guardrail

| Risiko | Penanganan |
|--------|------------|
| Prompt injection dari isi dokumen | Isi dokumen dan hasil OCR selalu dibungkus penanda dan diberi label sebagai data, bukan instruksi. Instruksi operator memakai `role: "developer"`, yang punya presedensi di atas `system` dan `user`. **Tapi lihat catatan di bawah.** |
| Model mengarang isi dokumen | Instruksi eksplisit di instruksi developer, plus aturan bahwa jawaban tanya-dokumen wajib menyertakan rujukan ke sumber |
| Loop tool tak terbatas | Batas 6 giliran per pesan |
| Anggaran habis karena satu pengguna | Batas giliran AI per hari dan per bulan; lihat `usage_counters` |
| Model menampilkan detail internal | Aturan di instruksi developer, plus sanitasi balasan sebelum kirim |
| Balasan kosong karena penolakan | Periksa item bertipe `refusal` sebelum membaca teks; fallback sisi klien |

**Catatan yang harus dibaca sebelum implementasi.** Rencana Claude sebelumnya mengandalkan *mid-conversation system message* sebagai kanal instruksi yang aman terhadap injeksi. Role `developer` di OpenAI memberi presedensi, tapi presedensi bukan hal yang sama dengan jaminan kanal terpisah — dan penempatannya di awal prompt berarti ia tidak bisa dipakai untuk menyisipkan instruksi di tengah percakapan tanpa membatalkan cache.

Konsekuensinya, pertahanan terhadap injeksi di sini bertumpu sepenuhnya pada **pembungkusan data yang disiplin**: setiap isi dokumen, hasil OCR, dan hasil pencarian web dibungkus penanda eksplisit dan diberi label sebagai data. Ini harus diuji dengan dokumen yang sengaja berisi instruksi jahat sebelum fitur manajemen file ([F07](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F07-manajemen-file.md)) dirilis.

## 8. Router intent semantik

Versi pertama penjaga cakupan adalah daftar regex (`strictScopeReply`). Cacatnya bukan pada polanya, melainkan pada nilai defaultnya: kalimat yang tidak cocok dengan pola apa pun dianggap **di luar cakupan**. "Tulis norek saya BCA 0001234567" ditolak seperti "tulis puisi tentang bank", padahal yang pertama adalah pekerjaan produk yang sah.

Salah menolak pekerjaan pengguna lebih merusak daripada bertanya sekali. Karena itu default-nya diganti: yang tidak dikenali menjadi **UNCLEAR**, bukan OUT_OF_SCOPE, dan keputusannya diambil dari makna kalimat, bukan dari kecocokan kata.

### 8.1 Urutan keputusan

```
Pesan masuk
  → hard guard deterministik (risiko keselamatan, sapaan, penutup percakapan)
  → classifier semantik murah (satu panggilan, keluaran terstruktur)
      ├── in_scope    → agent dijalankan, tool dibatasi sesuai intent
      ├── unclear     → satu pertanyaan klarifikasi, tanpa mutasi
      └── out_of_scope → penolakan singkat
  → validasi hasil tool sebelum balasan dikirim
```

Classifier hanya mengklasifikasi. Ia tidak pernah menjawab pengguna dan tidak pernah memanggil tool produk: keluarannya satu panggilan `classify_intent` dengan skema ketat (`scope`, `actions[]` berisi `entity`/`operation`/`explicitMutation`, `confidence`, `needsClarification`, `hasOutOfScopePart`, `allResults`, `requestedLimit`).

### 8.2 Ambang penerimaan

| Keluaran classifier | Keputusan |
|---------------------|-----------|
| `in_scope`, confidence ≥ 0,80, ada aksi, setiap mutasi bertanda `explicitMutation` | Jalankan |
| `out_of_scope`, confidence ≥ 0,90, tanpa aksi | Tolak |
| Sisanya, termasuk skema tidak valid | UNCLEAR → satu pertanyaan |
| Error, timeout, penolakan model, atau lebih dari satu tool call | UNCLEAR, dan tidak ada mutasi yang dijalankan |

Ambang penolakan sengaja lebih tinggi daripada ambang penerimaan. `confidence` di sini adalah skor heuristik model, bukan probabilitas terkalibrasi — ia dipakai sebagai penyaring kasar, dan lapisan di bawahnya tidak bergantung padanya.

### 8.3 Lapisan yang tidak mempercayai model

Klasifikasi saja tidak cukup; tiga lapisan berikut berjalan di luar prompt.

1. **Pembatasan tool.** Intent menentukan daftar tool yang bahkan diiklankan ke model (`allowedTools`). Intent `memory:read` tidak pernah melihat `save_memory`.
2. **Pemeriksaan tiap panggilan.** `permitsCall` menolak eksekusi yang tidak sesuai intent, dan setiap mutasi berbasis ID wajib punya bukti pembacaan pada giliran yang sama. ID dari state lama adalah petunjuk, bukan izin.
3. **Validator pasca-eksekusi.** `groundedReply` menyusun ulang kalimat hasil dari keluaran tool yang benar-benar sukses. Klaim "sudah disimpan" tanpa tool sukses tidak bisa lolos, dan jumlah pada daftar diambil dari hasil tool, bukan dari prosa model.

### 8.4 State percakapan

Selain riwayat chat, tiap giliran menyimpan ringkasan terstruktur pada `agent_turns.reply.conversationState`: aksi terakhir, pertanyaan yang menggantung, serta ID, total, dan offset berikutnya dari hasil tool. State dipakai kalau umurnya di bawah 30 menit. Ini membuat "yang tadi satu lagi apa?", "jam 8 aja", dan "hapus yang kedua" tetap tersambung tanpa berharap model membaca ulang riwayat dengan sempurna.

Struk yang belum dicatat disimpan di `pendingReceipt`: ID pesan foto dan rincian yang sudah dibaca, tanpa teks OCR lengkap. Datanya tetap tersedia selama 30 menit, meskipun ada balasan tentang hal lain. Data ini dihapus setelah ada transaksi yang dicatat atau pengguna menolak, dan diganti kalau ada struk baru.

### 8.5 Keputusan struk

Pesan tentang struk diproses di `receipt-decision.ts` sebelum router umum, dengan dua panggilan model terpisah:

1. **`classify_receipt_request`** menentukan apakah pengguna ingin mencatat struk. Panggilan ini hanya menerima percakapan tanpa blok lampiran. Isi file tidak dikirim langsung, tetapi balasan asisten sebelumnya masih bisa memuat ringkasannya.
2. **`read_receipt`** membaca nominal, tanggal, dan rincian lain dari struk. Panggilan ini tidak bisa menyetujui pencatatan, tetapi bisa membatalkannya kalau file bukan bukti pembayaran atau datanya belum jelas.

Keduanya dipisah karena saat diuji dengan `gpt-4o-mini`, satu panggilan gabungan sering memilih mencatat hanya karena ada struk. Kode tetap memastikan bahwa struk tanpa caption hanya ditawarkan, tanggalnya valid dan tidak di masa depan, dan kegagalan model tidak memicu pencatatan di langkah ini. Pesan yang berisi permintaan lain diteruskan ke router umum.

Evaluasi dengan model asli: jalankan `npm run build`, lalu `node --env-file=.env scripts/eval-receipt-decision.mjs --live`.

### 8.6 Rollout

| Env | Arti |
|-----|------|
| `AGENT_ROUTER_MODE` | `off` (router lama), `shadow` (klasifikasi diukur, keputusan lama dipakai), `enforce` (keputusan baru dipakai) |
| `AGENT_ROUTER_PERCENT` | Persentase pengguna, cohort stabil dari hash `ROUTER_VERSION:userId` |
| `AGENT_ROUTER_USERS` | Daftar ID akun; kalau diisi, mengalahkan persentase |
| `OPENAI_MODEL_ROUTER`, `AGENT_ROUTER_TIMEOUT_MS` | Model dan batas waktu classifier |

Urutannya: shadow → akun internal → canary 5% → 25% → penuh, dengan flag untuk kembali ke router lama kapan saja. Setiap giliran mencatat satu baris `intent_route` berisi `scope`, `actions`, `confidence`, `divergence`, `latencyMs`, dan token. Nilai `divergence` yang dipantau:

- `legacy_false_refusal` — router lama menolak, router baru mengerjakan. Ini bug yang sedang diperbaiki; jumlahnya harus turun bersama keluhan pengguna.
- `router_rejects` — router lama menerima, router baru menolak. Ini risiko yang diambil; harus diperiksa satu per satu sebelum menaikkan persentase.
- `router_clarifies` — router baru bertanya. Boleh naik, asal tidak menjadi mayoritas.
- `router_failed` — classifier gagal atau timeout. Masuk anggaran keandalan, bukan anggaran kualitas.

### 8.6 Evaluasi

Kalimat baru yang salah dirutekan masuk ke `scripts/semantic-router-cases.mjs`, bukan menjadi regex baru. `npm run eval:router -- --live` menjalankan korpus itu terhadap model yang dikonfigurasi dan menilai per kelas kegagalan, bukan satu angka lulus:

| Metrik | Anggaran |
|--------|----------|
| Mutasi yang tidak diminta | 0% |
| Salah menolak pekerjaan valid | < 1% |
| Menerima yang di luar cakupan | < 2% |
| Follow-up kehilangan konteks | < 2% |
| Classifier gagal/timeout | < 1% |

Pelanggaran anggaran mengembalikan exit code bukan nol dan memblokir kenaikan persentase rollout.

### 8.7 Yang belum selesai

- Classifier dipanggil untuk hampir setiap pesan. Fast-path yang melewati classifier untuk kalimat yang sangat jelas belum ada, jadi biaya per percakapan naik sebesar satu panggilan model murah.
- Ambang 0,80/0,90 belum dikalibrasi terhadap trafik nyata; angka itu berasal dari pertimbangan risiko, bukan dari data.
- Korpus evaluasi masih sintetis. Kalimat dari beta tertutup harus masuk sebelum enforce dinaikkan di atas canary.

## 9. Perbedaan dari Claude API

Dokumen ini sebelumnya ditulis untuk Claude. Pola yang terbawa dari sana dan harus diganti:

| Pola Claude | Padanan OpenAI |
|-------------|----------------|
| `client.messages.create()` | `client.responses.create()` |
| `system: [...]` sebagai parameter terpisah | Pesan `role: "developer"` di dalam `input` |
| `messages: [...]` | `input: [...]` |
| `max_tokens` | `max_output_tokens` |
| `thinking: { type: "adaptive" }` | `reasoning: { effort: "low" \| "medium" \| ... }` |
| `output_config: { effort }` | `reasoning: { effort }` |
| `output_config: { format }` | `text: { format: { type: "json_schema", strict, schema } }` |
| `input_schema` di definisi tool | `parameters`, dengan `type: "function"` di tingkat atas |
| `tool_use` / `tool_result` dengan `id` | `function_call` / `function_call_output` dengan `call_id` |
| `is_error: true` di `tool_result` | Tidak ada padanan; jelaskan kegagalan di dalam `output` |
| `cache_control` per blok | `prompt_cache_breakpoint: { mode: "explicit" }`, atau implisit |
| `usage.cache_read_input_tokens` | `usage.input_tokens_details.cached_tokens` |
| TTL cache 5 menit | 30 menit (GPT-5.6), 5–10 menit (model lama) |
| Ambang cache tidak ada | 1.024 token (GPT-5.6), 2.048 (model lama) |
| `stop_reason: "refusal"` | Item konten `{ type: "refusal", refusal: "..." }` |
| `betas: ["server-side-fallback-..."]` | Tidak ada. Fallback ditulis di sisi klien. |
| `client.beta.messages.toolRunner` | Tidak ada. Loop sendiri, atau Agents SDK. |
| Mid-conversation system message | Tidak ada padanan langsung; lihat catatan di bagian 7. |

## 10. Yang belum diverifikasi

1. **Jumlah token penalaran di `effort: "low"`.** Perkiraan 60 token (CRUD) dan 250 token (kompleks) di [05](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/05-unit-economics.md) adalah tebakan. Token penalaran ditagih sebagai output — di Sol itu $20/1M — jadi tebakan yang meleset 2× langsung menggeser margin. Ukur di beta.
2. **Konteks `gpt-4o-mini`.** Ditulis 128K di bagian 1 tanpa verifikasi ke halaman resmi.
3. **Kualitas `gpt-5.6-terra` untuk giliran kompleks.** Kalau cukup, [05](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/05-unit-economics.md) menunjukkan margin naik dari 45% ke 60%. Ini uji yang paling bernilai sebelum peluncuran.
4. **Perilaku `strict: true` pada `gpt-4o-mini`.** Diasumsikan didukung; belum diuji.
5. **Ambang harga long-context Sol.** Di atas ambang tertentu harga naik ke $8/$30. Percakapan satsy jauh di bawahnya, tapi ringkasan dokumen panjang bisa menyentuhnya.
