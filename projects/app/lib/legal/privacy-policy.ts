import type { LegalDocument } from "@/lib/legal/types"
import { LEGAL_CONTACT } from "@/lib/legal/contact"

/**
 * Kebijakan privasi. Sumber faktanya satsy-hub `docs/06-privasi-keamanan-pdp.md` dan
 * halaman Data & privasi di dashboard — kalau salah satunya berubah (misalnya
 * subprosesor baru atau aturan retensi), ubah juga di sini.
 */
export const PRIVACY_POLICY: LegalDocument = {
  title: ["Kebijakan privasi", "Privacy policy"],
  intro: [
    "Satsy menyimpan hal-hal yang penting buat kamu: jadwal, catatan, sampai dokumen. Kebijakan ini menjelaskan data apa yang kami kumpulkan, untuk apa, siapa saja yang ikut memprosesnya, dan bagaimana kamu mengendalikannya. Kebijakan ini disusun dengan mengacu pada Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi.",
    "Satsy holds things that matter to you: schedules, notes, and documents. This policy explains what data we collect, why, who else processes it, and how you stay in control. It is written with reference to Indonesian Law No. 27 of 2022 on Personal Data Protection.",
  ],
  effectiveDate: "2026-10-01",
  highlights: [
    [
      "Datamu dipakai untuk menjalankan fitur yang kamu minta, bukan untuk iklan.",
      "Your data is used to run the features you ask for, not for advertising.",
    ],
    [
      "Satsy tidak memakai datamu untuk melatih model AI.",
      "Satsy does not use your data to train AI models.",
    ],
    [
      "Kamu bisa mengunduh salinan data atau menghapus akun kapan saja dari dashboard.",
      "You can download a copy of your data or delete your account at any time from the dashboard.",
    ],
    [
      "Isi data tidak terenkripsi ujung ke ujung, karena Satsy perlu membacanya untuk bekerja. Kami jelaskan alasannya di bawah.",
      "Content is not end-to-end encrypted because Satsy needs to read it to work. We explain why below.",
    ],
  ],
  sections: [
    {
      id: "cakupan",
      title: ["Cakupan kebijakan", "Scope"],
      blocks: [
        {
          kind: "p",
          text: [
            `Kebijakan ini berlaku untuk seluruh layanan Satsy: situs satsy.id, dashboard web, asisten Satsy di Telegram dan WhatsApp, serta integrasi yang kamu sambungkan. Layanan ini dikelola oleh ${LEGAL_CONTACT.operator}. Dalam kebijakan ini, “kami” berarti ${LEGAL_CONTACT.operator}, dan “kamu” berarti pengguna.`,
            `This policy covers all Satsy services: the satsy.id website, the web dashboard, the Satsy assistant on Telegram and WhatsApp, and integrations you connect. The service is operated by ${LEGAL_CONTACT.operator}. In this policy, “we” means ${LEGAL_CONTACT.operator}, and “you” means the user.`,
          ],
        },
      ],
    },
    {
      id: "data-dikumpulkan",
      title: ["Data yang kami kumpulkan", "Data we collect"],
      blocks: [
        {
          kind: "ul",
          items: [
            [
              "Data akun Google: nama, alamat email, dan ID akun Google saat kamu masuk.",
              "Google account data: name, email address, and Google account ID when you sign in.",
            ],
            [
              "Identitas kanal: user ID dan username Telegram, atau nomor WhatsApp yang kamu tautkan.",
              "Channel identity: your Telegram user ID and username, or the WhatsApp number you link.",
            ],
            [
              "Isi percakapan: pesan yang kamu kirim ke Satsy dan balasan Satsy.",
              "Conversation content: messages you send to Satsy and Satsy's replies.",
            ],
            [
              "Item yang kamu buat: pengingat, tugas, acara, dan catatan.",
              "Items you create: reminders, tasks, events, and notes.",
            ],
            [
              "Lampiran: foto, dokumen, PDF, dan voice note yang kamu kirim, beserta teks yang dibaca darinya.",
              "Attachments: photos, documents, PDFs, and voice notes you send, along with text extracted from them.",
            ],
            [
              "Memori: fakta dan preferensi yang disimpulkan dari percakapan supaya Satsy mengingat konteksmu.",
              "Memories: facts and preferences inferred from conversations so Satsy remembers your context.",
            ],
            [
              "Preferensi dan jawaban onboarding: bahasa, zona waktu, gaya bicara Satsy, dan kebutuhan yang kamu pilih.",
              "Preferences and onboarding answers: language, time zone, Satsy's speaking style, and the needs you select.",
            ],
            [
              "Data integrasi: data dari layanan eksternal, hanya kalau kamu menyambungkannya.",
              "Integration data: data from external services, only if you connect them.",
            ],
            [
              "Data pembayaran langganan: paket, nominal, metode, dan status pembayaran. Satsy tidak meminta detail kartu atau rekening untuk pembayaran langganan. Nomor rekening yang sengaja kamu simpan sebagai catatan tetap menjadi bagian dari kontenmu.",
              "Subscription payment data: plan, amount, method, and payment status. Satsy does not ask for card or bank details to pay for a subscription. Bank account numbers you deliberately save as notes remain part of your content.",
            ],
            [
              "Data teknis: log keamanan, catatan aktivitas akun, dan hitungan pemakaian untuk batas paket.",
              "Technical data: security logs, account activity records, and usage counts for plan limits.",
            ],
            [
              "Kunjungan halaman depan: waktu kunjungan dan penanda browser acak yang disimpan sebagai hash untuk menghitung total dan pengunjung unik.",
              "Homepage visits: visit time and a random browser identifier stored as a hash to count total and unique visitors.",
            ],
          ],
        },
      ],
    },
    {
      id: "data-tidak-dikumpulkan",
      title: ["Data yang tidak kami kumpulkan", "Data we don't collect"],
      blocks: [
        {
          kind: "p",
          text: [
            "Satsy tidak mengambil lokasi presisi, daftar kontak di ponselmu, riwayat browsing, data biometrik, atau rekaman suara di luar voice note yang sengaja kamu kirim. Satsy juga tidak membaca chat lain di Telegram atau WhatsApp-mu — hanya pesan yang kamu tujukan ke Satsy.",
            "Satsy does not collect precise location, your phone's contact list, browsing history, biometric data, or audio beyond voice notes you deliberately send. Satsy also does not read your other Telegram or WhatsApp chats — only messages you send to Satsy.",
          ],
        },
      ],
    },
    {
      id: "tujuan",
      title: ["Untuk apa datamu dipakai", "How we use your data"],
      blocks: [
        {
          kind: "ul",
          items: [
            [
              "Memahami pesanmu lalu membuat pengingat, tugas, acara, atau catatan.",
              "Understanding your messages and creating reminders, tasks, events, or notes.",
            ],
            [
              "Mengirim pengingat dan balasan di chat yang kamu pakai.",
              "Sending reminders and replies in the chat you use.",
            ],
            [
              "Menyimpan, mencari, dan menampilkan data di dashboard.",
              "Storing, searching, and displaying data in the dashboard.",
            ],
            [
              "Memproses data dari layanan eksternal sesuai integrasi yang kamu sambungkan.",
              "Processing external service data for integrations you connect.",
            ],
            [
              "Memproses pembayaran dan mengatur paket langganan.",
              "Processing payments and managing your subscription plan.",
            ],
            [
              "Menjaga keamanan akun, mencegah penyalahgunaan, dan menghitung batas pemakaian wajar.",
              "Keeping accounts secure, preventing abuse, and tracking fair-use limits.",
            ],
            [
              "Mengirim pemberitahuan penting tentang akun, paket, atau kanal, lewat chat atau email.",
              "Sending important notices about your account, plan, or channel, via chat or email.",
            ],
            [
              "Memperbaiki layanan dengan data pemakaian agregat yang tidak memuat isi pesan.",
              "Improving the service using aggregate usage data that contains no message content.",
            ],
          ],
        },
        {
          kind: "p",
          text: [
            "Satsy tidak menjual data pribadi, tidak menampilkan iklan, dan tidak mengirim pesan yang tidak kamu minta. Setiap pesan dari Satsy adalah balasan, pengingat yang kamu jadwalkan, atau pemberitahuan penting tentang akunmu.",
            "Satsy does not sell personal data, does not show ads, and does not send unsolicited messages. Every message from Satsy is a reply, a reminder you scheduled, or an important notice about your account.",
          ],
        },
      ],
    },
    {
      id: "dasar-pemrosesan",
      title: ["Dasar pemrosesan", "Legal basis"],
      blocks: [
        {
          kind: "ul",
          items: [
            [
              "Pelaksanaan perjanjian: menyimpan item, mengirim pengingat, dan menjalankan fitur yang kamu minta.",
              "Performance of a contract: storing items, sending reminders, and running the features you request.",
            ],
            [
              "Persetujuan: menyambungkan layanan eksternal, dan membuka isi datamu untuk bantuan teknis. Persetujuan ini bisa kamu tarik kapan saja.",
              "Consent: connecting external services, and opening your content for technical support. You can withdraw this consent at any time.",
            ],
            [
              "Kepentingan yang sah: keamanan, pencegahan penyalahgunaan, dan statistik pemakaian agregat.",
              "Legitimate interest: security, abuse prevention, and aggregate usage statistics.",
            ],
            [
              "Kewajiban hukum: pencatatan transaksi untuk pajak dan permintaan dari otoritas yang berwenang.",
              "Legal obligation: transaction records for tax purposes and requests from competent authorities.",
            ],
          ],
        },
      ],
    },
    {
      id: "ai",
      title: ["Pemrosesan dengan AI", "AI processing"],
      blocks: [
        {
          kind: "p",
          text: [
            "Untuk memahami pesanmu, Satsy mengirim pesan, potongan dokumen, transkrip voice note, dan memori yang relevan ke penyedia AI. Penyedia AI memproses data itu atas nama Satsy untuk menjawab permintaanmu. Satsy tidak memakai datamu untuk melatih model AI.",
            "To understand your messages, Satsy sends messages, document excerpts, voice note transcripts, and relevant memories to an AI provider. The AI provider processes that data on Satsy's behalf to answer your request. Satsy does not use your data to train AI models.",
          ],
        },
        {
          kind: "p",
          text: [
            "Hasil AI bisa keliru atau tidak lengkap, misalnya salah membaca tanggal atau nama. Periksa kembali informasi penting, dan kamu selalu bisa mengoreksi hasilnya lewat chat atau dashboard.",
            "AI output can be wrong or incomplete, for example misreading a date or a name. Double-check important information; you can always correct the result through chat or the dashboard.",
          ],
        },
      ],
    },
    {
      id: "pihak-ketiga",
      title: [
        "Layanan pihak ketiga yang memproses data",
        "Third parties that process data",
      ],
      blocks: [
        {
          kind: "p",
          text: [
            "Satsy memakai beberapa penyedia layanan untuk berjalan. Mereka hanya menerima data yang diperlukan untuk fungsinya masing-masing:",
            "Satsy relies on several service providers. Each receives only the data needed for its function:",
          ],
        },
        {
          kind: "ul",
          items: [
            [
              "OpenAI — pemrosesan bahasa, pembacaan gambar dan dokumen, serta transkripsi voice note.",
              "OpenAI — language processing, reading images and documents, and voice note transcription.",
            ],
            [
              "Amazon Web Services (S3) — penyimpanan lampiran di bucket privat terenkripsi.",
              "Amazon Web Services (S3) — attachment storage in an encrypted private bucket.",
            ],
            [
              "Google — masuk dengan akun Google dan layanan terhubung yang kamu izinkan.",
              "Google — Google sign-in and connected services you authorize.",
            ],
            [
              "Telegram dan WhatsApp — mengantar pesan antara kamu dan Satsy.",
              "Telegram and WhatsApp — delivering messages between you and Satsy.",
            ],
            [
              "Tripay — memproses pembayaran QRIS, virtual account, dan e-wallet.",
              "Tripay — processing QRIS, virtual account, and e-wallet payments.",
            ],
            [
              "Resend — mengirim email pemberitahuan akun.",
              "Resend — sending account notification emails.",
            ],
            [
              "Penyedia server dan database — tempat aplikasi dan data Satsy berjalan.",
              "Server and database hosting providers — where Satsy's application and data run.",
            ],
          ],
        },
        {
          kind: "p",
          text: [
            "Selain itu, data hanya dibagikan kalau diwajibkan hukum atau atas permintaan resmi otoritas yang berwenang.",
            "Beyond this, data is shared only when required by law or upon an official request from a competent authority.",
          ],
        },
      ],
    },
    {
      id: "transfer",
      title: ["Pemrosesan di luar Indonesia", "Processing outside Indonesia"],
      blocks: [
        {
          kind: "p",
          text: [
            "Sebagian penyedia di atas memproses data di luar wilayah Indonesia. Kami memilih penyedia yang menerapkan standar pelindungan data yang setara atau lebih tinggi, dan melakukan transfer sesuai ketentuan UU Pelindungan Data Pribadi.",
            "Some of the providers above process data outside Indonesia. We choose providers that apply equivalent or higher data protection standards, and carry out transfers in line with Indonesia's Personal Data Protection Law.",
          ],
        },
      ],
    },
    {
      id: "keamanan",
      title: ["Keamanan data", "Data security"],
      blocks: [
        {
          kind: "ul",
          items: [
            [
              "Semua koneksi dienkripsi saat transit dengan TLS.",
              "All connections are encrypted in transit with TLS.",
            ],
            [
              "Database dan lampiran dienkripsi saat tersimpan. Token integrasi dienkripsi terpisah di aplikasi.",
              "The database and attachments are encrypted at rest. Integration tokens are separately encrypted within the application.",
            ],
            [
              "Tautan unduhan file kedaluwarsa dalam 5 menit. Tautan berbagi file aktif sampai kamu mencabutnya.",
              "File download links expire in 5 minutes. File share links stay active until you revoke them.",
            ],
            [
              "Tim Satsy tidak membuka isi datamu, kecuali atas izinmu untuk bantuan teknis atau karena diwajibkan hukum.",
              "The Satsy team does not open your content, except with your permission for technical support or when required by law.",
            ],
          ],
        },
        {
          kind: "p",
          text: [
            "Isi data tidak terenkripsi ujung ke ujung. Asisten AI perlu membaca isi pesan untuk bekerja, jadi klaim enkripsi ujung ke ujung akan menyesatkan. Yang kami jamin adalah enkripsi saat transit dan saat tersimpan, kontrol akses yang ketat, dan tidak ada pelatihan model dengan datamu.",
            "Content is not end-to-end encrypted. An AI assistant has to read message content to work, so claiming end-to-end encryption would be misleading. What we guarantee is encryption in transit and at rest, strict access controls, and no model training on your data.",
          ],
        },
        {
          kind: "p",
          text: [
            "Lampiran disimpan di Amazon S3. AWS mencakup Amazon S3 dalam program audit ISO/IEC 27001 dan SOC 2. Sertifikasi serta laporan tersebut berlaku untuk AWS sebagai penyedia infrastruktur, bukan sertifikasi untuk Satsy.",
            "Attachments are stored in Amazon S3. AWS includes Amazon S3 in its ISO/IEC 27001 and SOC 2 audit programs. These certifications and reports apply to AWS as the infrastructure provider; they are not certifications of Satsy.",
          ],
        },
        {
          kind: "p",
          text: [
            "Kamu ikut menjaga keamanan dengan melindungi akun Google dan kanal chat yang tertaut ke Satsy. Kabari kami kalau ada aktivitas mencurigakan di akunmu.",
            "You help keep things secure by protecting the Google account and chat channels linked to Satsy. Let us know if you notice suspicious activity on your account.",
          ],
        },
      ],
    },
    {
      id: "retensi",
      title: ["Berapa lama data disimpan", "How long we keep data"],
      blocks: [
        {
          kind: "ul",
          items: [
            [
              "Item, catatan, memori, percakapan, dan preferensi disimpan selama akunmu aktif, sampai kamu menghapusnya.",
              "Items, notes, memories, conversations, and preferences are kept while your account is active, until you delete them.",
            ],
            [
              "Lampiran disimpan selama paket berbayar aktif. Saat paket turun ke Gratis, file masih bisa diunduh selama 7 hari, lalu dihapus permanen. Data lain tidak dihapus karena paket turun.",
              "Attachments are kept while a paid plan is active. When the plan moves to Free, files remain downloadable for 7 days, then are permanently deleted. Other data is not deleted because of a downgrade.",
            ],
            [
              "Saat akun dihapus, data aplikasi dan file tersimpan ikut dihapus. Catatan transaksi yang wajib disimpan untuk pajak atau hukum mengikuti masa simpan yang diatur peraturan, tanpa isi percakapanmu.",
              "When an account is deleted, application data and stored files are deleted with it. Transaction records required for tax or legal purposes follow the retention period set by regulation, without your conversation content.",
            ],
          ],
        },
      ],
    },
    {
      id: "hak",
      title: ["Hak kamu atas data", "Your rights"],
      blocks: [
        {
          kind: "ul",
          items: [
            [
              "Akses dan salinan: unduh seluruh datamu dalam format JSON atau CSV dari menu Data & privasi di dashboard.",
              "Access and copy: download all your data as JSON or CSV from the Data & privacy page in the dashboard.",
            ],
            [
              "Perbaikan: ubah item, catatan, dan preferensi lewat chat atau dashboard.",
              "Correction: edit items, notes, and preferences through chat or the dashboard.",
            ],
            [
              "Penghapusan: hapus item satu per satu, atau hapus akun beserta seluruh datanya dari menu Data & privasi.",
              "Deletion: delete items one by one, or delete your account and all its data from the Data & privacy page.",
            ],
            [
              "Menarik persetujuan: putuskan konektor aktif dari pengaturan; untuk integrasi lain, cabut akses dari akun penyedia layanan.",
              "Withdrawing consent: disconnect active connectors in settings; for other integrations, revoke access in the service provider account.",
            ],
            [
              "Keberatan dan pengaduan: hubungi kami lewat kontak di bawah. Kamu juga berhak mengajukan pengaduan ke lembaga pelindungan data pribadi yang berwenang.",
              "Objections and complaints: contact us using the details below. You also have the right to file a complaint with the competent personal data protection authority.",
            ],
          ],
        },
        {
          kind: "p",
          text: [
            "Untuk permintaan yang tidak bisa dijalankan sendiri dari dashboard, kami mungkin meminta verifikasi bahwa kamu pemilik akun sebelum memprosesnya.",
            "For requests you cannot complete yourself from the dashboard, we may ask you to verify that you own the account before we process them.",
          ],
        },
      ],
    },
    {
      id: "cookie",
      title: ["Cookie", "Cookies"],
      blocks: [
        {
          kind: "p",
          text: [
            "Satsy memakai cookie sesi supaya kamu tetap masuk, cookie bahasa untuk mengingat pilihanmu, dan cookie anonim selama satu tahun untuk menghitung pengunjung unik halaman depan. Penanda cookie kunjungan disimpan di server sebagai hash; kami tidak menyimpan IP atau isi aktivitas dalam laporan ini. Satsy tidak memakai cookie iklan atau pelacak pihak ketiga.",
            "Satsy uses a session cookie to keep you signed in, a language cookie to remember your choice, and a one-year anonymous cookie to count unique homepage visitors. The visit cookie identifier is stored on the server as a hash; this report does not store IP addresses or activity content. Satsy does not use advertising cookies or third-party trackers.",
          ],
        },
      ],
    },
    {
      id: "anak",
      title: ["Pengguna di bawah umur", "Minors"],
      blocks: [
        {
          kind: "p",
          text: [
            "Satsy ditujukan untuk pengguna berusia 18 tahun ke atas. Pengguna di bawah 18 tahun hanya boleh memakai Satsy dengan persetujuan orang tua atau wali. Kalau kamu orang tua atau wali dan mengetahui data anak tersimpan tanpa persetujuan, hubungi kami untuk menghapusnya.",
            "Satsy is intended for users aged 18 and over. Users under 18 may only use Satsy with the consent of a parent or guardian. If you are a parent or guardian and learn that a child's data was stored without consent, contact us to have it deleted.",
          ],
        },
      ],
    },
    {
      id: "insiden",
      title: [
        "Kalau terjadi kegagalan pelindungan data",
        "If a data breach occurs",
      ],
      blocks: [
        {
          kind: "p",
          text: [
            "Kalau terjadi kegagalan pelindungan data pribadi yang berdampak padamu, kami akan memberi tahu kamu dan otoritas yang berwenang paling lambat 3 × 24 jam sejak kejadian diketahui, sesuai UU Pelindungan Data Pribadi. Pemberitahuan memuat data yang terdampak, waktu dan cara kejadiannya, serta langkah yang kami ambil.",
            "If a personal data breach affects you, we will notify you and the competent authority within 3 × 24 hours of becoming aware of it, as required by Indonesia's Personal Data Protection Law. The notice will cover the data affected, when and how it happened, and the steps we are taking.",
          ],
        },
      ],
    },
    {
      id: "perubahan",
      title: ["Perubahan kebijakan", "Changes to this policy"],
      blocks: [
        {
          kind: "p",
          text: [
            "Kebijakan ini bisa diperbarui mengikuti perkembangan fitur atau peraturan. Tanggal berlaku di atas halaman selalu menunjukkan versi terbaru. Untuk perubahan penting, seperti penyedia pihak ketiga baru yang memproses isi datamu, kami memberi tahu lewat chat atau email sebelum perubahan berlaku.",
            "This policy may be updated as features or regulations change. The effective date at the top of the page always shows the latest version. For significant changes, such as a new third party processing your content, we will notify you via chat or email before the change takes effect.",
          ],
        },
      ],
    },
    {
      id: "kontak",
      title: ["Hubungi kami", "Contact us"],
      blocks: [
        {
          kind: "p",
          text: [
            "Pertanyaan, permintaan, atau pengaduan tentang data pribadimu bisa dikirim ke:",
            "Questions, requests, or complaints about your personal data can be sent to:",
          ],
        },
        { kind: "contact" },
      ],
    },
  ],
}
