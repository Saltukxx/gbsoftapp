import json
import math
import sys
import zipfile
from datetime import datetime, timedelta
from pathlib import Path
from xml.etree import ElementTree as ET

BASE_DATE = datetime(1899, 12, 30)

HEADER_MAP = {
    'SiraNo': 'id',
    'Sira': 'id',
    'KimlikNo': 'nationalId',
    'IsimSoyisim': 'fullName',
    'IsimSoyisim2': 'fullName',
    'MezuniyetDurumu': 'education',
    'Gorevi': 'role',
    'TelefonNo': 'phone',
    'IseBasladigiTarih': 'startDateRaw',
    'KarsilikliVardiyaVarmi': 'reciprocalShift',
    'KarsilikliVardiyaKim': 'reciprocalWith',
    'Vardiya': 'shift',
    'VardiyaTercih': 'shiftPreference',
    'CalistigiBolge': 'region',
    'Sirket': 'company',
    'OperatorlukBelgesi': 'operatorCertificate',
    'BelgeEhliyeteIslenmeDurumu': 'licenseStatus',
}

HEADER_FALLBACKS = {
    'SıraNo': 'SiraNo',
    'İsimSoyisim': 'IsimSoyisim',
    'MezuniyetDurumu': 'MezuniyetDurumu',
    'Görevi': 'Gorevi',
    'TelefonNo': 'TelefonNo',
    'İşeBaşladığıTarih': 'IseBasladigiTarih',
    'KarşılıklıVardiyaVarmı': 'KarsilikliVardiyaVarmi',
    'KarşılıkVardiyaKim': 'KarsilikliVardiyaKim',
    'ÇalıştığıBölge': 'CalistigiBolge',
    'Şirket': 'Sirket',
    'OperatörlükBelgesi': 'OperatorlukBelgesi',
    'BelgeEhliyeteİşlenmeDurumu': 'BelgeEhliyeteIslenmeDurumu',
}

def normalize_header(value: str) -> str:
    if value is None:
        return ''
    value = value.replace('\n', ' ').replace('\r', ' ').strip()
    if not value:
        return ''
    for original, fallback in HEADER_FALLBACKS.items():
        if value.replace(' ', '') == original.replace(' ', ''):
            value = fallback
            break
    normalized = ''.join(ch for ch in value if ch.isalnum())
    return normalized

def parse_shared_strings(zf: zipfile.ZipFile) -> dict[int, str]:
    shared_strings: dict[int, str] = {}
    try:
        with zf.open('xl/sharedStrings.xml') as fp:
            tree = ET.parse(fp)
    except KeyError:
        return shared_strings
    root = tree.getroot()
    ns = {'a': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    for idx, si in enumerate(root.findall('a:si', ns)):
        parts: list[str] = []
        for t in si.findall('.//a:t', ns):
            parts.append(t.text or '')
        shared_strings[idx] = ''.join(parts)
    return shared_strings

def excel_cell_value(cell, shared_strings, ns):
    cell_type = cell.get('t')
    value_node = cell.find('a:v', ns)
    if value_node is None:
        return ''
    raw = value_node.text or ''
    if cell_type == 's':
        try:
            return shared_strings.get(int(raw), '')
        except ValueError:
            return ''
    return raw

def excel_serial_to_iso(serial):
    if serial in (None, ''):
        return None
    try:
        value = float(serial)
    except (TypeError, ValueError):
        return None
    if math.isnan(value):
        return None
    # Excel erroneously treats 1900 as leap year; base date handles this.
    days = int(value)
    return (BASE_DATE + timedelta(days=days)).date().isoformat()

def extract_sheet_rows(sheet_path: str, shared_strings: dict[int, str], zf: zipfile.ZipFile):
    with zf.open(sheet_path) as fp:
        tree = ET.parse(fp)
    root = tree.getroot()
    ns = {'a': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    data_rows = []
    for row in root.findall('.//a:sheetData/a:row', ns):
        cells = []
        for cell in row.findall('a:c', ns):
            cells.append(excel_cell_value(cell, shared_strings, ns))
        data_rows.append(cells)
    return data_rows

def main():
    if len(sys.argv) < 3:
        print('Usage: python scripts/convert_personnel_excel_to_json.py <excel_path> <output_json>')
        sys.exit(1)
    excel_path = Path(sys.argv[1])
    output_path = Path(sys.argv[2])
    if not excel_path.exists():
        raise SystemExit(f'Excel file not found: {excel_path}')

    with zipfile.ZipFile(excel_path) as zf:
        shared_strings = parse_shared_strings(zf)
        # Determine sheet mapping
        workbook = ET.parse(zf.open('xl/workbook.xml'))
        ns = {'a': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
        sheets = workbook.findall('a:sheets/a:sheet', ns)
        sheet_map = {}
        rels = ET.parse(zf.open('xl/_rels/workbook.xml.rels'))
        rel_ns = {'r': 'http://schemas.openxmlformats.org/package/2006/relationships'}
        rel_map = {rel.get('Id'): rel.get('Target') for rel in rels.findall('r:Relationship', rel_ns)}
        for sheet in sheets:
            sheet_map[sheet.get('name')] = f"xl/{rel_map[sheet.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')]}"

        target_sheet_path = sheet_map.get('Tüm Personel') or sheet_map.get('Tum Personel')
        if not target_sheet_path:
            available = ', '.join(sheet_map.keys()) or 'none'
            raise SystemExit(f"Cannot find 'Tüm Personel' sheet. Available: {available}")
        rows = extract_sheet_rows(target_sheet_path, shared_strings, zf)

    if len(rows) < 2:
        raise SystemExit('Sheet does not contain header row.')

    header_cells = rows[1]
    header_map = {}
    for idx, cell in enumerate(header_cells):
        key = normalize_header(cell)
        if key in HEADER_MAP:
            header_map[idx] = HEADER_MAP[key]

    required_fields = {'id', 'fullName', 'role'}
    if not required_fields.issubset(set(header_map.values())):
        raise SystemExit(f'Missing required headers. Found: {sorted(header_map.values())}')

    parsed_rows = []
    for row in rows[2:]:
        record = {field: None for field in HEADER_MAP.values()}
        empty = True
        for idx, value in enumerate(row):
            if idx not in header_map:
                continue
            field = header_map[idx]
            stripped = value.strip() if isinstance(value, str) else value
            if stripped:
                empty = False
            record[field] = stripped
        if empty:
            continue
        if not record.get('id') and record.get('fullName'):
            # attempt to infer sequential id
            record['id'] = str(len(parsed_rows) + 1)
        if not record.get('fullName'):
            continue
        parsed_rows.append(record)

    converted = []
    for row in parsed_rows:
        try:
            identifier = int(row['id'])
        except (TypeError, ValueError):
            continue
        start_iso = excel_serial_to_iso(row.get('startDateRaw'))
        converted.append({
            'id': identifier,
            'nationalId': (row.get('nationalId') or '').strip() or None,
            'fullName': (row.get('fullName') or '').strip(),
            'education': (row.get('education') or '').strip() or None,
            'role': (row.get('role') or '').strip() or None,
            'phone': (row.get('phone') or '').strip() or None,
            'startDate': start_iso,
            'reciprocalShift': (row.get('reciprocalShift') or '').strip() or None,
            'reciprocalWith': (row.get('reciprocalWith') or '').strip() or None,
            'shift': (row.get('shift') or '').strip() or None,
            'shiftPreference': (row.get('shiftPreference') or '').strip() or None,
            'region': (row.get('region') or '').strip() or None,
            'company': (row.get('company') or '').strip() or None,
            'operatorCertificate': (row.get('operatorCertificate') or '').strip() or None,
            'licenseStatus': (row.get('licenseStatus') or '').strip() or None
        })

    converted.sort(key=lambda item: item['id'])

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open('w', encoding='utf-8') as fp:
        json.dump(converted, fp, ensure_ascii=False, indent=2)

    print(f'Exported {len(converted)} personnel records to {output_path}')

if __name__ == '__main__':
    main()
