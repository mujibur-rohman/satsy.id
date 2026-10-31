# Current landing hero: WhatsApp light and dark

`whatsapp-light.webp` and `whatsapp-dark.webp` are AI-generated illustrative
conversations for the revamped landing page, optimized to 820px-wide WebP.
The hero switches between them with the site's `.dark` theme class.
They are examples, not screenshots of a live account.

The reminder copy follows the `ramah` persona examples in
`projects/api/src/modules/agent/prompt.ts`: bill payment tomorrow at 09.00,
with the option to be reminded earlier. The second exchange records a
Rp25.000 coffee expense. Both variants use the same conversation.

The interactive feature examples use `LandingWhatsappChat`, composed from real
`Message` and `Bubble` components. All six examples share WhatsApp light/dark
tokens, a contact header, timestamps, and a decorative composer. All examples
use the fixed Teman Dekat (`ramah`) voice; persona switching is disabled.

## Earlier assets (retained)

The following assets belong to the earlier landing page and are retained for
reuse. Its phone-building script does not generate the current hero assets.

Generated with the built-in image generation tool. PNG files are the original
selected outputs. The landing page uses `phone-*.webp`: the phone cut out of its
cream background with a transparent alpha channel, so it sits cleanly on the
white landing surface and in dark mode. Regenerate them with
`npm run assets:phones` after replacing a PNG.
These are illustrative conversations, not live screenshots. PDF tools and
TikTok/Instagram downloader are marked as upcoming features on the page.

## Shared prompt for files, photos, and PDF

Use case: ui-mockup. Create a polished high-resolution portrait 1024x1536
marketing asset for Indonesian assistant Satsy. A single complete front-facing
modern phone, dark brown thin frame, large readable WhatsApp-style chat screen,
centered occupying 88% of image height. Cream #FFF6EC seamless studio background,
soft warm shadow. Screen cream, white incoming bubbles, pale peach outgoing
bubbles, dark brown #3D2B1F crisp large sans-serif Indonesian text. Tiny orange
circle S avatar, contact 'Satsy', subtitle 'Asisten pribadi'. Restrained orange
#F97A3D accents, no green. All phone edges visible. No surrounding labels, no
floating icons, no watermark. Legible clean interface with plenty of spacing;
input bar 'Pesan'.

### chat-files.png / chat-files.webp

File retrieval feature. Exact chat: user 'Satsy, minta file proposal kemarin dong';
assistant 'Ini proposal yang kamu cari.' Then a clear document attachment with
PDF icon and filename 'Proposal proyek.pdf', metadata 'PDF • 8 halaman'. User
'Nah, ini dia. Makasih!'; assistant 'Sama-sama. File kamu tersimpan rapi di sini.'

### chat-photos.png / chat-photos.webp

Photo retrieval feature. Exact chat user 'Minta foto liburan di Bali dong';
assistant 'Ini foto yang kamu simpan.' Then large beautiful photographic
attachment of Bali coastal cliffs turquoise sea with tropical palms at sunset,
followed by caption 'Liburan Bali.jpg'. User 'Simpan di folder liburan ya';
assistant 'Siap, sudah masuk folder Liburan.'

### chat-pdf.png / chat-pdf.webp

PDF tools feature. Exact chat user 'Gabungin dua PDF ini ya'; below two compact
attached documents 'Proposal.pdf' and 'Lampiran.pdf'. Assistant 'Sudah jadi satu
PDF.' Below attachment 'Proposal lengkap.pdf', metadata 'PDF • 12 halaman'. User
'Kompres juga biar kecil'; assistant 'Siap, versi ringkasnya sudah siap.' Below
attachment 'Proposal ringkas.pdf', metadata 'PDF • 840 KB'. Layout large readable
text.

## chat-downloader.png / chat-downloader.webp (standalone final prompt)

Create a portrait 1024x1536 premium product mockup: ONE COMPLETE FRONT-FACING
IPHONE centered on cream #FFF6EC background. Full dark brown metal phone frame
visible on ALL FOUR SIDES with rounded corners, dynamic island at top. Phone
fills 90 percent canvas height. Within screen show WhatsApp-style Indonesian
chat with assistant named 'Satsy', subtitle 'Asisten pribadi', avatar orange
circle with white S. ALL outgoing chat bubbles PALE PEACH, incoming WHITE, text
dark brown, icons ORANGE. Absolutely NO blue bubbles, NO ChatGPT logos, NO human
avatars. Exact messages user 'Download video TikTok ini ya'; small link card
'TikTok' and 'Resep kopi susu'; assistant 'Ini videonya, siap disimpan.' Then
medium image attachment of iced latte pouring with play icon, caption 'Resep
kopi susu.mp4'. User 'Kalau Instagram Reels juga bisa?'; assistant 'Bisa. Kirim
link Reels-nya ke sini.' Bottom input 'Pesan'. Spacious clean polished legible
screen. Soft warm studio shadow below phone, background plain cream. Keep entire
hardware phone visible, not just a screenshot.
