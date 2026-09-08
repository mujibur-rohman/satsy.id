"""
Builds the beta test tracker workbook from docs/07-beta-readiness-telegram.md.

The doc stays the source of truth. Re-running this regenerates the sheet, so a
case added to the doc is never missing from the tracker — but it also means
anything a tester types into the file is lost on a rebuild. That trade is
deliberate and is stated on the Bacaan sheet.
"""

import re
import sys
from collections import Counter, OrderedDict

from openpyxl import Workbook
from openpyxl.formatting.rule import CellIsRule, FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

DOC = sys.argv[1]
OUT = sys.argv[2]

# Brand palette from projects/app/CLAUDE.md. Excel wants ARGB without the hash.
INK = "3D2B1F"
INK_MUTED = "6B5344"
CREAM = "FFF6EC"
PEACH = "FFE0C7"
LINE = "EADCCB"
PRIMARY = "F97A3D"
SUCCESS_TINT = "E3F5EC"
SUCCESS_TEXT = "1B5F41"
DANGER_TINT = "FCE9E9"
DANGER_TEXT = "8E2626"
WARN_TINT = "FEF3DC"
WARN_TEXT = "7A5407"

STATUSES = ["NOT RUN", "PASS", "FAIL", "BLOCKED", "NOT APPLICABLE"]

# Cases that cannot be run yet, and why. Pre-filling them keeps a tester from
# spending an afternoon discovering what the doc already knows, and keeps the
# gate sheet honest about what is actually outstanding.
PRESET = {
    "BIL-17": (
        "BLOCKED",
        "Dukungan grup belum dibangun; kanal tidak mengenali percakapan grup "
        "sama sekali. Jangan dijalankan sampai fitur grup Max ada.",
    ),
}

thin = Side(style="thin", color=LINE)
BORDER = Border(left=thin, right=thin, top=thin, bottom=thin)


def parse(path):
    section = None
    rows = []
    for line in open(path, encoding="utf-8").read().split("\n"):
        heading = re.match(r"^## (\d+)\. (.+)$", line)
        if heading:
            section = (int(heading.group(1)), heading.group(2))
            continue
        if not (line.startswith("|") and section):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) == 5 and re.match(r"^[A-Z]{2,4}-\d+$", cells[0]):
            rows.append(
                {
                    "section_no": section[0],
                    "section": f"{section[0]}. {section[1]}",
                    "id": cells[0],
                    "priority": cells[1],
                    "action": cells[2],
                    "expected": cells[3],
                    "verify": cells[4],
                }
            )
    return rows


def strip_md(text):
    """Markdown emphasis and links are noise in a cell."""
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = text.replace("**", "").replace("`", "")
    return text.strip()


def style_header(ws, headers, widths, freeze="A2"):
    ws.append(headers)
    for index, (title, width) in enumerate(zip(headers, widths), start=1):
        cell = ws.cell(row=1, column=index)
        cell.font = Font(bold=True, color="FFFFFF", size=11)
        cell.fill = PatternFill("solid", fgColor=INK)
        cell.alignment = Alignment(vertical="center", horizontal="left")
        cell.border = BORDER
        ws.column_dimensions[get_column_letter(index)].width = width
    ws.row_dimensions[1].height = 26
    ws.freeze_panes = freeze


def build(rows, out):
    wb = Workbook()

    # ---------------------------------------------------------------- Kasus uji
    ws = wb.active
    ws.title = "Kasus uji"
    headers = [
        "Bagian",
        "ID",
        "P",
        "Input/aksi",
        "Harapan respons",
        "Verifikasi lanjutan",
        "Status",
        "Tester",
        "Tanggal",
        "Bukti (link)",
        "Catatan",
    ]
    widths = [34, 10, 6, 46, 46, 46, 16, 14, 12, 30, 40]
    style_header(ws, headers, widths, freeze="D2")

    for row in rows:
        status, note = PRESET.get(row["id"], ("NOT RUN", ""))
        ws.append(
            [
                row["section"],
                row["id"],
                row["priority"],
                strip_md(row["action"]),
                strip_md(row["expected"]),
                strip_md(row["verify"]),
                status,
                "",
                "",
                "",
                note,
            ]
        )

    last = ws.max_row
    for r in range(2, last + 1):
        for c in range(1, len(headers) + 1):
            cell = ws.cell(row=r, column=c)
            cell.border = BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=c in (1, 4, 5, 6, 11))
            cell.font = Font(size=10, color=INK)
        ws.cell(row=r, column=3).alignment = Alignment(
            horizontal="center", vertical="top"
        )
        ws.cell(row=r, column=7).alignment = Alignment(
            horizontal="center", vertical="top"
        )
        ws.row_dimensions[r].height = 30

    status_range = f"G2:G{last}"
    validation = DataValidation(
        type="list",
        formula1='"' + ",".join(STATUSES) + '"',
        allow_blank=False,
        showDropDown=False,
    )
    validation.error = "Pilih salah satu status dari daftar."
    validation.errorTitle = "Status tidak dikenal"
    ws.add_data_validation(validation)
    validation.add(status_range)

    def paint(text, fill, font_color, bold=False):
        ws.conditional_formatting.add(
            status_range,
            CellIsRule(
                operator="equal",
                formula=[f'"{text}"'],
                fill=PatternFill(start_color=fill, end_color=fill, fill_type="solid"),
                font=Font(color=font_color, bold=bold, size=10),
            ),
        )

    paint("PASS", SUCCESS_TINT, SUCCESS_TEXT)
    paint("FAIL", DANGER_TINT, DANGER_TEXT, bold=True)
    paint("BLOCKED", WARN_TINT, WARN_TEXT)
    paint("NOT APPLICABLE", LINE, INK_MUTED)

    # A P0 that failed is the row that decides whether the beta ships, so the
    # whole line is marked rather than just its status cell.
    ws.conditional_formatting.add(
        f"A2:K{last}",
        FormulaRule(
            formula=[f'AND($C2="P0",$G2="FAIL")'],
            fill=PatternFill(
                start_color=DANGER_TINT, end_color=DANGER_TINT, fill_type="solid"
            ),
        ),
    )
    # A FAIL with no evidence link cannot be acted on by anyone else.
    ws.conditional_formatting.add(
        f"J2:J{last}",
        FormulaRule(
            formula=[f'AND($G2="FAIL",LEN(TRIM($J2))=0)'],
            fill=PatternFill(
                start_color=WARN_TINT, end_color=WARN_TINT, fill_type="solid"
            ),
        ),
    )

    ws.auto_filter.ref = f"A1:K{last}"

    # ---------------------------------------------------------------- Ringkasan
    summary = wb.create_sheet("Ringkasan")
    style_header(
        summary,
        ["Bagian", "Total", "P0", "NOT RUN", "PASS", "FAIL", "BLOCKED", "N/A", "Selesai"],
        [40, 9, 9, 11, 9, 9, 11, 9, 11],
    )

    sections = list(OrderedDict.fromkeys(row["section"] for row in rows))
    data = f"'Kasus uji'!$A$2:$A${last}"
    prio = f"'Kasus uji'!$C$2:$C${last}"
    stat = f"'Kasus uji'!$G$2:$G${last}"

    for index, section in enumerate(sections, start=2):
        ref = f"$A{index}"
        summary.append(
            [
                section,
                f"=COUNTIF({data},{ref})",
                f'=COUNTIFS({data},{ref},{prio},"P0")',
                f'=COUNTIFS({data},{ref},{stat},"NOT RUN")',
                f'=COUNTIFS({data},{ref},{stat},"PASS")',
                f'=COUNTIFS({data},{ref},{stat},"FAIL")',
                f'=COUNTIFS({data},{ref},{stat},"BLOCKED")',
                f'=COUNTIFS({data},{ref},{stat},"NOT APPLICABLE")',
                # Share of cases that have been run at all, N/A excluded from
                # the denominator: a case that does not apply is not pending.
                f"=IFERROR(({get_column_letter(5)}{index}+{get_column_letter(6)}{index}"
                f"+{get_column_letter(7)}{index})/({get_column_letter(2)}{index}"
                f"-{get_column_letter(8)}{index}),0)",
            ]
        )

    total_row = len(sections) + 2
    summary.append(
        [
            "Semua bagian",
            f"=SUM(B2:B{total_row - 1})",
            f"=SUM(C2:C{total_row - 1})",
            f"=SUM(D2:D{total_row - 1})",
            f"=SUM(E2:E{total_row - 1})",
            f"=SUM(F2:F{total_row - 1})",
            f"=SUM(G2:G{total_row - 1})",
            f"=SUM(H2:H{total_row - 1})",
            f"=IFERROR((E{total_row}+F{total_row}+G{total_row})/(B{total_row}-H{total_row}),0)",
        ]
    )

    for r in range(2, total_row + 1):
        for c in range(1, 10):
            cell = summary.cell(row=r, column=c)
            cell.border = BORDER
            cell.font = Font(size=10, color=INK, bold=(r == total_row))
            if c > 1:
                cell.alignment = Alignment(horizontal="center")
            if r == total_row:
                cell.fill = PatternFill("solid", fgColor=PEACH)
        summary.cell(row=r, column=9).number_format = "0%"
        summary.cell(row=r, column=1).alignment = Alignment(wrap_text=True)

    summary.conditional_formatting.add(
        f"F2:F{total_row}",
        CellIsRule(
            operator="greaterThan",
            formula=["0"],
            fill=PatternFill(
                start_color=DANGER_TINT, end_color=DANGER_TINT, fill_type="solid"
            ),
            font=Font(color=DANGER_TEXT, bold=True, size=10),
        ),
    )

    # --------------------------------------------------------- Gerbang rilis
    gate = wb.create_sheet("Gerbang rilis")
    style_header(gate, ["Gerbang", "Angka", "Syarat lulus"], [46, 14, 52])

    gate_rows = [
        (
            "P0 yang gagal",
            f'=COUNTIFS({prio},"P0",{stat},"FAIL")',
            "Harus 0. Satu P0 gagal berarti beta tidak jalan.",
        ),
        (
            "P0 yang belum dijalankan",
            f'=COUNTIFS({prio},"P0",{stat},"NOT RUN")',
            "Harus 0 sebelum keputusan rilis diambil.",
        ),
        (
            "P0 yang terblokir",
            f'=COUNTIFS({prio},"P0",{stat},"BLOCKED")',
            "Setiap blokir butuh alasan tertulis dan pemilik.",
        ),
        (
            "P1 yang gagal",
            f'=COUNTIFS({prio},"P1",{stat},"FAIL")',
            "Boleh > 0, tapi wajib punya tiket dan tanggal perbaikan.",
        ),
        (
            "FAIL tanpa tautan bukti",
            f'=COUNTIFS({stat},"FAIL",\'Kasus uji\'!$J$2:$J${last},"")',
            "Harus 0. FAIL tanpa bukti tidak bisa ditindaklanjuti siapa pun.",
        ),
        (
            "Total kasus dijalankan",
            f'=COUNTIF({stat},"PASS")+COUNTIF({stat},"FAIL")+COUNTIF({stat},"BLOCKED")',
            f"Dari {len(rows)} kasus, di luar yang ditandai NOT APPLICABLE.",
        ),
    ]
    for label, formula, requirement in gate_rows:
        gate.append([label, formula, requirement])

    for r in range(2, len(gate_rows) + 2):
        for c in range(1, 4):
            cell = gate.cell(row=r, column=c)
            cell.border = BORDER
            cell.font = Font(size=10, color=INK)
            cell.alignment = Alignment(vertical="top", wrap_text=c != 2)
        gate.cell(row=r, column=2).alignment = Alignment(horizontal="center")
        gate.row_dimensions[r].height = 28

    # The first five gates must all read zero; anything else is red.
    gate.conditional_formatting.add(
        "B2:B6",
        CellIsRule(
            operator="greaterThan",
            formula=["0"],
            fill=PatternFill(
                start_color=DANGER_TINT, end_color=DANGER_TINT, fill_type="solid"
            ),
            font=Font(color=DANGER_TEXT, bold=True, size=10),
        ),
    )
    gate.conditional_formatting.add(
        "B2:B6",
        CellIsRule(
            operator="equal",
            formula=["0"],
            fill=PatternFill(
                start_color=SUCCESS_TINT, end_color=SUCCESS_TINT, fill_type="solid"
            ),
            font=Font(color=SUCCESS_TEXT, bold=True, size=10),
        ),
    )

    # ------------------------------------------------------------------ Bacaan
    notes = wb.create_sheet("Bacaan")
    notes.column_dimensions["A"].width = 110
    lines = [
        ("Tracker beta readiness Telegram — satsy", "h1"),
        ("", ""),
        (
            f"{len(rows)} kasus uji, dibangkitkan dari docs/07-beta-readiness-telegram.md.",
            "",
        ),
        ("", ""),
        ("Cara pakai", "h2"),
        ("Isi kolom Status di sheet 'Kasus uji' lewat dropdown. Empat kolom sesudahnya "
         "— Tester, Tanggal, Bukti, Catatan — diisi tangan.", ""),
        ("Sheet 'Ringkasan' dan 'Gerbang rilis' menghitung sendiri; jangan diketik.", ""),
        ("Pakai filter di baris judul untuk menyaring per bagian, prioritas, atau status.", ""),
        ("", ""),
        ("Arti status", "h2"),
        ("NOT RUN — belum dijalankan. Ini nilai awal semua baris.", ""),
        ("PASS — perilaku sesuai kolom Harapan respons DAN Verifikasi lanjutan. "
         "Keduanya, bukan salah satu.", ""),
        ("FAIL — tidak sesuai. Wajib mengisi kolom Bukti: screenshot, video pendek, "
         "atau log dengan requestId, plus waktu kejadian dalam WIB.", ""),
        ("BLOCKED — tidak bisa dijalankan karena hal lain. Tulis penyebabnya di Catatan.", ""),
        ("NOT APPLICABLE — fitur belum ada atau kasusnya tidak berlaku di rilis ini. "
         "Tidak dihitung sebagai tunggakan.", ""),
        ("", ""),
        ("Yang diwarnai otomatis", "h2"),
        ("Baris merah — P0 yang gagal. Ini yang memutuskan beta jalan atau tidak.", ""),
        ("Sel Bukti kuning — FAIL yang belum ada tautan buktinya.", ""),
        ("Angka merah di Gerbang rilis — gerbang yang belum lulus.", ""),
        ("", ""),
        ("Peringatan soal regenerasi", "h2"),
        ("File ini dibangkitkan dari dokumen. Kalau dibangkitkan ulang setelah "
         "dokumennya berubah, semua isian Status dan Catatan hilang.", ""),
        ("Kalau eksekusi sudah berjalan, simpan salinannya dulu, lalu pindahkan "
         "hasilnya dengan VLOOKUP terhadap kolom ID.", ""),
        ("", ""),
        ("Yang belum bisa diuji", "h2"),
        ("BIL-17 (satsy masuk grup) ditandai BLOCKED sejak awal: dukungan grup belum "
         "dibangun sama sekali. Jangan dijalankan, dan jangan pakai 'Max bisa masuk "
         "grup' untuk berjualan sampai fiturnya ada.", ""),
    ]
    for text, kind in lines:
        notes.append([text])
        cell = notes.cell(row=notes.max_row, column=1)
        cell.alignment = Alignment(wrap_text=True, vertical="top")
        if kind == "h1":
            cell.font = Font(bold=True, size=16, color=INK)
        elif kind == "h2":
            cell.font = Font(bold=True, size=12, color=DANGER_TEXT)
        else:
            cell.font = Font(size=10, color=INK)
        notes.row_dimensions[notes.max_row].height = 30 if kind == "" and text else 22

    for sheet in wb.worksheets:
        sheet.sheet_view.showGridLines = False

    wb.save(out)

    counts = Counter(row["priority"] for row in rows)
    print(f"{len(rows)} cases -> {out}")
    print("  priorities:", dict(counts))
    print("  sections:", len(sections))


if __name__ == "__main__":
    build(parse(DOC), OUT)
