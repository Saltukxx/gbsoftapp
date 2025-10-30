import json
import math
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

HEADER_MAP = {
    'SN': 'id',
    'SiraNo': 'id',
    'PLAKA': 'plate',
    'MARKA': 'brand',
    'CINSI': 'category',
    'Cinsi': 'category',
    'YIL': 'year',
    'TIPI': 'model',
    'Tipi': 'model',
    'KullanilanYer': 'usageLocation',
    'KullanilanYerI': 'usageLocation',
    'KULLANILANYER': 'usageLocation',
    'YAKIT': 'fuelType'
}

HEADER_FALLBACKS = {
    'S.N': 'SN',
    'CİNSİ': 'Cinsi',
    'CİNSİ ': 'Cinsi',
    'TİPİ': 'Tipi',
    'KULLANILAN YER': 'KullanilanYer',
    'KULLANILAN YERİ': 'KullanilanYeri',
    'KULLANILAN\nYER': 'KullanilanYer',
    'TEMİZLİK ŞUBE KULLANILAN YER': 'KullanilanYer',
    'YAKIT TÜRÜ': 'YakitTuru'
}

EXTRA_FALLBACKS = {
    'KullanilanYeri': 'usageLocation',
    'YakitTuru': 'fuelType'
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
    if normalized in EXTRA_FALLBACKS:
        normalized = EXTRA_FALLBACKS[normalized]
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
        parts = []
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


def clean_text(value):
    if value is None:
        return None
    value = str(value).replace('\n', ' ').replace('\r', ' ').strip()
    if not value:
        return None
    value = ' '.join(value.split())
    return value


def main():
    if len(sys.argv) < 3:
        print('Usage: python scripts/convert_vehicle_excel_to_json.py <excel_path> <output_json>')
        sys.exit(1)
    excel_path = Path(sys.argv[1])
    output_path = Path(sys.argv[2])
    if not excel_path.exists():
        raise SystemExit(f'Excel file not found: {excel_path}')

    with zipfile.ZipFile(excel_path) as zf:
        shared_strings = parse_shared_strings(zf)
        workbook = ET.parse(zf.open('xl/workbook.xml'))
        ns = {'a': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
        sheets = workbook.findall('a:sheets/a:sheet', ns)
        sheet_map = {}
        rels = ET.parse(zf.open('xl/_rels/workbook.xml.rels'))
        rel_ns = {'r': 'http://schemas.openxmlformats.org/package/2006/relationships'}
        rel_map = {rel.get('Id'): rel.get('Target') for rel in rels.findall('r:Relationship', rel_ns)}
        for sheet in sheets:
            sheet_map[sheet.get('name')] = f"xl/{rel_map[sheet.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')]}"

        # Use the first sheet if named sheet is not provided
        sheet_name = 'Sayfa1' if 'Sayfa1' in sheet_map else next(iter(sheet_map))
        rows = extract_sheet_rows(sheet_map[sheet_name], shared_strings, zf)

    if len(rows) < 2:
        raise SystemExit('Sheet does not contain header row.')

    header_cells = rows[1]
    header_map = {}
    for idx, cell in enumerate(header_cells):
        key = normalize_header(cell)
        if key in HEADER_MAP:
            header_map[idx] = HEADER_MAP[key]

    required = {'id', 'plate'}
    if not required.issubset(set(header_map.values())):
        raise SystemExit(f'Missing required headers. Found: {sorted(header_map.values())}')

    parsed_rows = []
    for raw_row in rows[2:]:
        record = {field: None for field in HEADER_MAP.values()}
        empty = True
        for idx, value in enumerate(raw_row):
            if idx not in header_map:
                continue
            field = header_map[idx]
            text_value = clean_text(value)
            if text_value:
                empty = False
            record[field] = text_value
        if empty:
            continue
        if not record.get('id') and record.get('plate'):
            record['id'] = str(len(parsed_rows) + 1)
        if not record.get('plate'):
            continue
        parsed_rows.append(record)

    vehicles = []
    for record in parsed_rows:
        try:
            identifier = int(float(record['id'])) if record['id'] is not None else len(vehicles) + 1
        except (TypeError, ValueError):
            identifier = len(vehicles) + 1

        year_value = record.get('year')
        if year_value is not None:
            try:
                year_value = str(int(float(year_value)))
            except (ValueError, TypeError):
                year_value = clean_text(year_value)

        vehicles.append({
            'id': identifier,
            'plate': record.get('plate'),
            'brand': record.get('brand'),
            'category': record.get('category'),
            'year': year_value,
            'model': record.get('model'),
            'usageLocation': record.get('usageLocation'),
            'fuelType': record.get('fuelType')
        })

    vehicles.sort(key=lambda item: item['id'])

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open('w', encoding='utf-8') as fp:
        json.dump(vehicles, fp, ensure_ascii=False, indent=2)

    print(f'Exported {len(vehicles)} vehicles to {output_path}')


if __name__ == '__main__':
    main()
