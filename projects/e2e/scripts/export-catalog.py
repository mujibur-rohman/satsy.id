"""Copies the web test cases out of docs/qa/Satsy_End_to_End_Test_Cases.xlsx
into catalog/web-cases.json, so the suite and the coverage script can read
them without Excel.

Chat sheets (15-32, 34) are left out on purpose: chat has its own suite.

    pip install openpyxl   # once
    npm run catalog
"""
import json
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
XLSX = ROOT.parents[1] / "docs" / "qa" / "Satsy_End_to_End_Test_Cases.xlsx"
OUT = ROOT / "catalog" / "web-cases.json"

WEB_SHEETS = {f"{n:02d}" for n in range(1, 15)} | {"33"}
COLS = ["id", "feature", "scenario", "kind", "priority", "precondition",
        "data", "steps", "expected", "platform"]

cases = []
for ws in load_workbook(XLSX, read_only=True).worksheets:
    if ws.title[:2] not in WEB_SHEETS:
        continue
    for row in ws.iter_rows(min_row=2, values_only=True):
        if not row or not row[0]:
            continue
        case = dict(zip(COLS, row[: len(COLS)]))
        case["sheet"] = ws.title
        cases.append(case)

OUT.parent.mkdir(exist_ok=True)
OUT.write_text(json.dumps(cases, ensure_ascii=False, indent=1) + "\n")
print(f"{len(cases)} web cases -> {OUT.relative_to(ROOT)}")
