import type { LegalDocument } from "@/lib/legal/types"

/**
 * Syarat & ketentuan. Aturan paket, perpanjangan, dan pengembalian dana
 * mengikuti `docs/features/F11-langganan-dan-pembayaran.md` — kalau alurnya
 * berubah di sana, ubah juga di sini.
 */
export const TERMS: LegalDocument = {
  title: ["Syarat & ketentuan", "Terms & conditions"],
  intro: [
    "Syarat & ketentuan ini mengatur penggunaan Satsy. Dengan masuk dan memakai Satsy, kamu menyetujui ketentuan ini beserta Kebijakan privasi Satsy. Kalau kamu tidak setuju, jangan gunakan layanan ini.",
    "These terms & conditions govern your use of Satsy. By signing in and using Satsy, you agree to these terms and to Satsy's Privacy policy. If you do not agree, do not use the service.",
  ],
  effectiveDate: "2026-09-14",
  highlights: [
    [
      "Satsy membantu mengingat, tapi hasil AI bisa keliru. Jangan jadikan Satsy satu-satunya pengingat untuk urusan kesehatan, keselamatan, atau hukum.",
      "Satsy helps you remember, but AI can make mistakes. Don't rely on Satsy as your only reminder for health, safety, or legal matters.",
    ],
    [
      "Tidak ada penagihan otomatis. Langganan berakhir sendiri kalau tidak kamu perpanjang.",
      "No automatic billing. Subscriptions simply end if you don't renew them.",
    ],
    [
      "Data terstruktur tidak dihapus saat paket turun. Kalau file-mu melebihi 50 MB, file paling lama dihapus 7 hari setelah paket jadi Gratis sampai sisanya muat.",
      "Structured data isn't deleted when you downgrade. If your files exceed 50 MB, the oldest are removed 7 days after moving to Free until the rest fits.",
    ],
    [
      "Datamu tetap milikmu dan bisa kamu ekspor atau hapus kapan saja.",
      "Your data stays yours, and you can export or delete it at any time.",
    ],
  ],
  sections: [
    {
      id: "definisi",
      title: ["Definisi", "Definitions"],
      blocks: [
        {
          kind: "ul",
          items: [
            [
              "“Satsy” atau “kami”: layanan asisten pribadi Satsy beserta pengelolanya.",
              "“Satsy” or “we”: the Satsy personal assistant service and its operator.",
            ],
            [
              "“Kamu” atau “pengguna”: orang yang membuat akun dan memakai Satsy.",
              "“You” or “user”: the person who creates an account and uses Satsy.",
            ],
            [
              "“Layanan”: situs satsy.id, dashboard web, asisten Satsy di Telegram dan WhatsApp, serta fitur terkait.",
              "“Service”: the satsy.id website, web dashboard, the Satsy assistant on Telegram and WhatsApp, and related features.",
            ],
            [
              "“Kanal”: aplikasi chat yang kamu tautkan untuk berbicara dengan Satsy.",
              "“Channel”: a chat app you link to talk with Satsy.",
            ],
            [
              "“Konten”: pesan, item, catatan, file, dan data lain yang kamu kirim atau simpan di Satsy.",
              "“Content”: messages, items, notes, files, and other data you send to or store in Satsy.",
            ],
          ],
        },
      ],
    },
    {
      id: "layanan",
      title: ["Layanan Satsy", "The Satsy service"],
      blocks: [
        {
          kind: "p",
          text: [
            "Satsy adalah asisten pribadi berbasis chat yang membantu mengelola pengingat, tugas, acara, catatan, dan file, serta tersambung ke layanan lain seperti Google Calendar. Fitur bisa bertambah, berubah, atau dihentikan seiring pengembangan layanan. Untuk perubahan yang mengurangi fitur paket berbayar yang sedang berjalan, kami memberi tahu kamu terlebih dahulu.",
            "Satsy is a chat-based personal assistant that helps manage reminders, tasks, events, notes, and files, and connects to other services such as Google Calendar. Features may be added, changed, or discontinued as the service evolves. For changes that reduce features of an active paid plan, we will notify you in advance.",
          ],
        },
      ],
    },
    {
      id: "akun",
      title: ["Akun dan kanal", "Accounts and channels"],
      blocks: [
        {
          kind: "ul",
          items: [
            [
              "Akun dibuat dengan masuk menggunakan akun Google. Kamu wajib memberikan informasi yang benar.",
              "Accounts are created by signing in with a Google account. You must provide accurate information.",
            ],
            [
              "Kamu harus berusia 18 tahun ke atas, atau memakai Satsy dengan persetujuan orang tua atau wali.",
              "You must be 18 or older, or use Satsy with the consent of a parent or guardian.",
            ],
            [
              "Satu akun untuk satu orang. Akun tidak boleh dijual, dipinjamkan, atau dialihkan.",
              "One account per person. Accounts may not be sold, lent, or transferred.",
            ],
            [
              "Semua aktivitas lewat akun Google dan kanal yang tertaut dianggap sebagai aktivitasmu. Jaga keamanannya, dan kabari kami kalau ada akses yang tidak kamu kenali.",
              "All activity through your Google account and linked channels is treated as your activity. Keep them secure, and let us know about any access you don't recognize.",
            ],
          ],
        },
      ],
    },
    {
      id: "ai-dan-pengingat",
      title: ["Hasil AI dan pengingat", "AI output and reminders"],
      blocks: [
        {
          kind: "p",
          text: [
            "Satsy memakai AI untuk memahami pesan dan dokumen. AI bisa salah memahami maksud, keliru membaca tanggal, jam, angka, atau nama, dan pengingat bisa terlambat atau gagal terkirim karena gangguan jaringan atau kanal. Periksa kembali hasil yang penting.",
            "Satsy uses AI to understand messages and documents. AI can misunderstand intent or misread dates, times, numbers, or names, and reminders may be delayed or fail to arrive due to network or channel disruptions. Double-check anything important.",
          ],
        },
        {
          kind: "p",
          text: [
            "Satsy bukan penasihat hukum, keuangan, medis, atau profesional lainnya. Jangan jadikan Satsy satu-satunya pengingat untuk jadwal minum obat, keadaan darurat, tenggat hukum, atau hal lain yang berisiko tinggi kalau terlewat.",
            "Satsy is not a legal, financial, medical, or other professional adviser. Don't use Satsy as your only reminder for medication schedules, emergencies, legal deadlines, or anything else that carries high risk if missed.",
          ],
        },
      ],
    },
    {
      id: "konten",
      title: ["Konten dan data kamu", "Your content and data"],
      blocks: [
        {
          kind: "ul",
          items: [
            [
              "Konten tetap milikmu. Kamu memberi Satsy izin terbatas untuk menyimpan, memproses, dan menampilkan konten itu hanya untuk menjalankan layanan bagimu.",
              "Your content remains yours. You grant Satsy a limited permission to store, process, and display it solely to provide the service to you.",
            ],
            [
              "Kamu bertanggung jawab atas konten yang dikirim, termasuk memastikan kamu berhak menyimpannya. Satsy tidak pernah menghubungi orang ketiga atas namamu.",
              "You are responsible for the content you send, including making sure you have the right to store it. Satsy never contacts third parties on your behalf.",
            ],
            [
              "Tautan berbagi file bisa dibuka siapa pun yang memilikinya sampai kamu mencabutnya. Bagikan hanya kepada orang yang kamu percaya.",
              "File share links can be opened by anyone who has them until you revoke them. Only share them with people you trust.",
            ],
            [
              "Pengolahan data pribadi diatur dalam Kebijakan privasi Satsy.",
              "The processing of personal data is governed by Satsy's Privacy policy.",
            ],
          ],
        },
      ],
    },
    {
      id: "pihak-ketiga",
      title: ["Layanan pihak ketiga", "Third-party services"],
      blocks: [
        {
          kind: "p",
          text: [
            "Satsy bergantung pada layanan pihak ketiga, termasuk Telegram, WhatsApp, Google, penyedia AI, dan mitra pembayaran. Pemakaian layanan itu juga tunduk pada ketentuan masing-masing. Satsy tidak bertanggung jawab atas gangguan, pembatasan akun, atau perubahan kebijakan dari pihak ketiga, termasuk pembatasan nomor oleh WhatsApp. Kalau satu kanal terganggu, kami berusaha memberi tahu kamu lewat kanal lain atau email.",
            "Satsy depends on third-party services, including Telegram, WhatsApp, Google, AI providers, and payment partners. Your use of those services is also subject to their own terms. Satsy is not responsible for outages, account restrictions, or policy changes by third parties, including number restrictions imposed by WhatsApp. If a channel is disrupted, we will try to notify you through another channel or by email.",
          ],
        },
      ],
    },
    {
      id: "larangan",
      title: ["Yang tidak boleh dilakukan", "Prohibited use"],
      blocks: [
        {
          kind: "ul",
          items: [
            [
              "Menyimpan atau mengirim konten yang melanggar hukum Indonesia, termasuk pornografi anak, perjudian, dan ujaran kebencian.",
              "Storing or sending content that violates Indonesian law, including child sexual abuse material, gambling, and hate speech.",
            ],
            [
              "Memakai Satsy untuk penipuan, pelecehan, spam, atau mengumpulkan data orang lain tanpa hak.",
              "Using Satsy for fraud, harassment, spam, or collecting other people's data without authorization.",
            ],
            [
              "Mengunggah malware atau mencoba membobol, mengganggu, atau membebani sistem Satsy.",
              "Uploading malware or attempting to breach, disrupt, or overload Satsy's systems.",
            ],
            [
              "Mengakses layanan dengan bot atau skrip otomatis, atau mengakali batas energy dan paket.",
              "Accessing the service with bots or automated scripts, or circumventing energy and plan limits.",
            ],
            [
              "Menjual kembali atau menyewakan layanan Satsy tanpa izin tertulis.",
              "Reselling or renting out the Satsy service without written permission.",
            ],
          ],
        },
      ],
    },
    {
      id: "paket",
      title: ["Paket dan energy", "Plans and energy"],
      blocks: [
        {
          kind: "ul",
          items: [
            [
              "Satsy tersedia dalam paket Gratis, Small, Pro, dan Max. Isi dan harga tiap paket tercantum di halaman paket saat kamu memilih atau membayar.",
              "Satsy is available on Free, Small, Pro, and Max plans. Each plan's features and price are shown on the plans page when you choose or pay.",
            ],
            [
              "Setiap paket mendapat jatah energy bulanan. Energy terisi penuh lagi sebulan sekali pada tanggal periode paketmu dimulai — untuk paket Gratis, tanggal kamu mendaftar — dihitung di zona waktumu. Membayar periode baru memulai siklus energy baru. Satu energy terpakai untuk setiap pesan yang dijawab AI, entah diketik, voice note, atau file. Sisa energy tidak dibawa ke siklus berikutnya.",
              "Every plan gets a monthly energy allowance. It refills once a month on the day your plan period started — for Free, the day you signed up — measured in your timezone. Paying for a new period starts a new energy cycle. One energy is used for each message the AI answers, whether typed, a voice note, or a file. Unused energy does not carry over to the next cycle.",
            ],
            [
              "Saat energy habis, Satsy berhenti membalas sampai energy terisi lagi, kamu membeli energy tambahan, atau paket dinaikkan. Energy tambahan seharga Rp100 per unit dengan minimal pembelian Rp10.000 berlaku sampai isi ulang berikutnya dan tidak dibawa ke siklus berikutnya. Pesanmu tetap tersimpan, dan pengingat tetap dikirim.",
              "When energy runs out, Satsy stops replying until it refills, you buy extra energy, or you upgrade. Extra energy costs Rp100 per unit with a Rp10,000 minimum purchase, lasts until the next refill, and does not carry into the next cycle. Your messages are still saved, and reminders are still sent.",
            ],
            [
              "Setiap paket juga punya batas penyimpanan file: 50 MB di Gratis, 5 GB di Small, 15 GB di Pro, dan 35 GB di Max.",
              "Each plan also has a file storage limit: 50 MB on Free, 5 GB on Small, 15 GB on Pro, and 35 GB on Max.",
            ],
          ],
        },
      ],
    },
    {
      id: "pembayaran",
      title: ["Pembayaran dan perpanjangan", "Payment and renewal"],
      blocks: [
        {
          kind: "ul",
          items: [
            [
              "Pembayaran diproses oleh mitra pembayaran Tripay lewat QRIS, virtual account, atau e-wallet. Harga dalam Rupiah dan sudah termasuk biaya yang tampil di halaman checkout.",
              "Payments are processed by our payment partner Tripay via QRIS, virtual account, or e-wallet. Prices are in Rupiah and include the fees shown on the checkout page.",
            ],
            [
              "Paket aktif setelah pembayaran terkonfirmasi, untuk periode bulanan atau tahunan yang kamu pilih.",
              "A plan becomes active once payment is confirmed, for the monthly or yearly period you choose.",
            ],
            [
              "Tidak ada penagihan otomatis. Kami mengirim pengingat 3 hari sebelum dan pada hari paket berakhir, lengkap dengan tautan bayar.",
              "There is no automatic billing. We send reminders 3 days before and on the day your plan ends, with a payment link.",
            ],
            [
              "Setelah paket berakhir ada masa tenggang 3 hari dengan layanan penuh. Kalau belum diperpanjang, akun turun ke Gratis pada hari keempat.",
              "After a plan ends there is a 3-day grace period with full service. If it hasn't been renewed, the account moves to Free on the fourth day.",
            ],
            [
              "Saat turun ke Gratis, item, catatan, dan percakapan tetap tersimpan dan bisa dipakai. Kalau total file melebihi 50 MB, file paling lama dihapus permanen 7 hari kemudian sampai sisanya muat. Menghapus file sampai di bawah 50 MB atau memperpanjang sebelum tenggat itu membatalkan penghapusan.",
              "When moving to Free, items, notes, and conversations remain stored and usable. If your files exceed 50 MB in total, the oldest are permanently deleted 7 days later until the rest fits. Deleting files below 50 MB or renewing before that deadline cancels the deletion.",
            ],
            [
              "Turun dari Max ke Pro berlaku di akhir periode berjalan.",
              "Downgrading from Max to Pro takes effect at the end of the current period.",
            ],
          ],
        },
      ],
    },
    {
      id: "pengembalian-dana",
      title: ["Pengembalian dana", "Refunds"],
      blocks: [
        {
          kind: "p",
          text: [
            "Pembayaran yang sudah terkonfirmasi pada dasarnya tidak dapat dikembalikan, termasuk untuk sisa periode saat kamu berhenti memakai Satsy atau turun paket. Pengecualiannya:",
            "Confirmed payments are generally non-refundable, including for the remaining period if you stop using Satsy or downgrade. The exceptions are:",
          ],
        },
        {
          kind: "ul",
          items: [
            [
              "Pembayaran ganda untuk periode yang sama. Kami memperpanjang periodemu sesuai pembayaran kedua, atau mengembalikan dananya kalau kamu minta.",
              "Duplicate payments for the same period. We extend your period by the second payment, or refund it if you ask.",
            ],
            [
              "Pembayaran terkonfirmasi tetapi paket tidak aktif karena kesalahan di sisi Satsy dan tidak kami perbaiki.",
              "Payment was confirmed but the plan was not activated due to an error on Satsy's side that we did not fix.",
            ],
            [
              "Kamu menghapus akun saat langganan masih aktif. Sisa periode dikembalikan secara pro rata.",
              "You delete your account while a subscription is still active. The remaining period is refunded pro rata.",
            ],
            [
              "Kondisi lain yang diwajibkan peraturan perlindungan konsumen.",
              "Other situations required by consumer protection regulations.",
            ],
          ],
        },
        {
          kind: "p",
          text: [
            "Ajukan permintaan lewat email paling lambat 14 hari sejak pembayaran, dengan menyertakan email akun dan nomor transaksi. Dana yang disetujui dikembalikan ke rekening atau e-wallet atas nama pemilik akun dalam 14 hari kerja.",
            "Submit a request by email within 14 days of payment, including your account email and transaction number. Approved refunds are returned to a bank account or e-wallet in the account holder's name within 14 business days.",
          ],
        },
      ],
    },
    {
      id: "penangguhan",
      title: ["Penangguhan dan pengakhiran", "Suspension and termination"],
      blocks: [
        {
          kind: "p",
          text: [
            "Kami bisa membatasi, menangguhkan, atau menutup akun yang melanggar ketentuan ini, menunjukkan aktivitas mencurigakan, membahayakan keamanan sistem atau pengguna lain, atau diminta oleh otoritas yang berwenang. Kecuali dilarang hukum atau berisiko bagi keamanan, kami memberi tahu alasannya. Kalau layanan Satsy dihentikan seluruhnya, kami memberi tahu minimal 30 hari sebelumnya supaya kamu sempat mengekspor data, dan mengembalikan sisa langganan yang sudah dibayar secara pro rata.",
            "We may restrict, suspend, or close accounts that violate these terms, show suspicious activity, endanger system security or other users, or are the subject of a request from a competent authority. Unless prohibited by law or a security risk, we will tell you why. If the Satsy service is shut down entirely, we will give at least 30 days' notice so you can export your data, and refund any prepaid subscription pro rata.",
          ],
        },
      ],
    },
    {
      id: "hapus-akun",
      title: ["Menghapus akun", "Deleting your account"],
      blocks: [
        {
          kind: "p",
          text: [
            "Kamu bisa berhenti memakai Satsy dan menghapus akun kapan saja dari menu Data & privasi di dashboard. Penghapusan tidak bisa dibatalkan: item, catatan, percakapan, dan file ikut terhapus. Unduh salinan datamu terlebih dahulu kalau masih dibutuhkan. Data yang wajib disimpan karena hukum mengikuti Kebijakan privasi.",
            "You can stop using Satsy and delete your account at any time from the Data & privacy page in the dashboard. Deletion cannot be undone: items, notes, conversations, and files are deleted with it. Download a copy of your data first if you still need it. Data we are legally required to keep is handled as described in the Privacy policy.",
          ],
        },
      ],
    },
    {
      id: "tanggung-jawab",
      title: ["Batas tanggung jawab", "Limitation of liability"],
      blocks: [
        {
          kind: "p",
          text: [
            "Layanan disediakan sebagaimana adanya. Kami berusaha menjaga Satsy tetap tersedia dan akurat, tetapi tidak menjamin layanan selalu bebas gangguan atau kesalahan. Sejauh diizinkan hukum, Satsy tidak bertanggung jawab atas kerugian tidak langsung akibat pengingat yang terlewat, hasil AI yang keliru, atau gangguan layanan pihak ketiga. Tanggung jawab total Satsy terbatas pada jumlah yang kamu bayarkan untuk Satsy dalam 3 bulan terakhir sebelum kejadian.",
            "The service is provided as is. We work to keep Satsy available and accurate, but we don't guarantee it will always be free of interruptions or errors. To the extent permitted by law, Satsy is not liable for indirect losses resulting from missed reminders, incorrect AI output, or third-party service outages. Satsy's total liability is limited to the amount you paid for Satsy in the 3 months before the incident.",
          ],
        },
        {
          kind: "p",
          text: [
            "Batasan ini tidak menghapus hak yang dijamin peraturan perlindungan konsumen, atau tanggung jawab atas kerugian akibat kelalaian berat atau kesengajaan pihak Satsy.",
            "This limitation does not remove rights guaranteed by consumer protection regulations, or liability for losses caused by gross negligence or willful misconduct on Satsy's part.",
          ],
        },
      ],
    },
    {
      id: "perubahan",
      title: ["Perubahan ketentuan", "Changes to these terms"],
      blocks: [
        {
          kind: "p",
          text: [
            "Ketentuan ini bisa diperbarui. Tanggal berlaku di atas halaman menunjukkan versi terbaru. Untuk perubahan penting, kami memberi tahu lewat chat atau email minimal 7 hari sebelum berlaku. Kalau kamu tetap memakai Satsy setelah tanggal itu, kamu dianggap menyetujui ketentuan yang baru.",
            "These terms may be updated. The effective date at the top of the page shows the latest version. For significant changes, we will notify you via chat or email at least 7 days before they take effect. If you keep using Satsy after that date, you are deemed to accept the new terms.",
          ],
        },
      ],
    },
    {
      id: "hukum",
      title: ["Hukum dan penyelesaian sengketa", "Governing law and disputes"],
      blocks: [
        {
          kind: "p",
          text: [
            "Ketentuan ini tunduk pada hukum Republik Indonesia. Sengketa diselesaikan lebih dulu secara musyawarah dalam 30 hari sejak salah satu pihak menyampaikannya secara tertulis. Kalau tidak tercapai kesepakatan, sengketa diselesaikan melalui lembaga penyelesaian sengketa konsumen atau pengadilan yang berwenang di Indonesia.",
            "These terms are governed by the laws of the Republic of Indonesia. Disputes will first be resolved through good-faith discussion within 30 days of either party raising them in writing. If no agreement is reached, the dispute will be resolved through a consumer dispute resolution body or a competent court in Indonesia.",
          ],
        },
        {
          kind: "p",
          text: [
            "Ketentuan ini tersedia dalam Bahasa Indonesia dan Inggris. Kalau ada perbedaan tafsir, versi Bahasa Indonesia yang berlaku.",
            "These terms are available in Indonesian and English. If the two versions differ, the Indonesian version prevails.",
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
            "Pertanyaan tentang ketentuan ini, pembayaran, atau pengembalian dana bisa dikirim ke:",
            "Questions about these terms, payments, or refunds can be sent to:",
          ],
        },
        { kind: "contact" },
      ],
    },
  ],
}
