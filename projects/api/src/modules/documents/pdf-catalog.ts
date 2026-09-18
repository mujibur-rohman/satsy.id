import type { PdfOperation } from '../../database/entities/index.js';

export interface PdfCapability {
  id: PdfOperation;
  name: string;
  description: string;
  accepts: string;
  produces: string;
}

export const PDF_CAPABILITIES: readonly PdfCapability[] = [
  { id: 'PDF01', name: 'Gabung PDF', description: 'Gabungkan beberapa PDF sesuai urutan input.', accepts: '2–10 PDF', produces: 'PDF' },
  { id: 'PDF02', name: 'Pisah PDF', description: 'Pisahkan PDF per halaman atau rentang.', accepts: 'PDF', produces: 'Beberapa PDF' },
  { id: 'PDF03', name: 'Ambil halaman', description: 'Buat PDF baru dari halaman yang dipilih.', accepts: 'PDF', produces: 'PDF' },
  { id: 'PDF04', name: 'Urutkan halaman', description: 'Susun ulang semua halaman tanpa mengubah sumber.', accepts: 'PDF', produces: 'PDF' },
  { id: 'PDF05', name: 'Putar halaman', description: 'Putar halaman 90°, 180°, atau 270°.', accepts: 'PDF', produces: 'PDF' },
  { id: 'PDF06', name: 'Hapus halaman', description: 'Hapus halaman terpilih dari salinan baru.', accepts: 'PDF', produces: 'PDF' },
  { id: 'PDF07', name: 'Gambar ke PDF', description: 'Jadikan JPEG, PNG, atau WebP sebagai halaman PDF.', accepts: 'Gambar', produces: 'PDF' },
  { id: 'PDF08', name: 'Kompres PDF', description: 'Optimalkan ukuran dan laporkan target aktual.', accepts: 'PDF', produces: 'PDF' },
  { id: 'PDF09', name: 'PDF ke gambar', description: 'Render halaman sebagai PNG atau JPEG.', accepts: 'PDF', produces: 'Gambar' },
  { id: 'PDF10', name: 'Ekstrak teks / OCR', description: 'Ambil teks native atau OCR scan Indonesia/Inggris.', accepts: 'PDF', produces: 'TXT / searchable PDF' },
  { id: 'PDF11', name: 'Tabel ke Excel / CSV', description: 'Ekstrak baris tabel sebagai nilai aman untuk spreadsheet.', accepts: 'PDF', produces: 'XLSX / CSV' },
  { id: 'PDF12', name: 'PDF ke Word', description: 'Buat DOCX dengan teks yang dapat diedit.', accepts: 'PDF', produces: 'DOCX' },
] as const;
