#!/usr/bin/env python3
"""Offline text extraction; output can be selected as a UTF-8 attachment.
PDF requires pdftotext; scanned images need separate OCR. DOC is unsupported.
"""
import argparse
import pathlib
import subprocess
import sys
import zipfile
import xml.etree.ElementTree as ET

MAX_ARCHIVE = 20 * 1024 * 1024
MAX_OUTPUT = 64 * 1024

def xml_text(archive, name):
    info = archive.getinfo(name)
    if info.file_size > MAX_ARCHIVE:
        raise ValueError('XML part too large')
    return ET.fromstring(archive.read(info))

def extract(path):
    path = pathlib.Path(path)
    suffix = path.suffix.lower()
    if path.stat().st_size > MAX_ARCHIVE:
        raise ValueError('File exceeds 20 MB')
    if suffix == '.pdf':
        result = subprocess.run(['pdftotext', '-layout', str(path), '-'], capture_output=True, check=True, timeout=30)
        text = result.stdout.decode('utf-8')
    elif suffix in ('.docx', '.xlsx'):
        with zipfile.ZipFile(path) as archive:
            if sum(i.file_size for i in archive.infolist()) > MAX_ARCHIVE:
                raise ValueError('Expanded document exceeds 20 MB')
            if suffix == '.docx':
                root = xml_text(archive, 'word/document.xml')
                ns = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
                text = '\n'.join(''.join(n.text or '' for n in para.iter(ns + 't')) for para in root.iter(ns + 'p'))
            else:
                ns = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
                names = archive.namelist()
                shared = []
                if 'xl/sharedStrings.xml' in names:
                    root = xml_text(archive, 'xl/sharedStrings.xml')
                    shared = [''.join(t.text or '' for t in si.iter(ns + 't')) for si in root.iter(ns + 'si')]
                sheets = sorted(n for n in names if n.startswith('xl/worksheets/sheet') and n.endswith('.xml'))
                lines = []
                for sheet in sheets:
                    lines.append('[' + sheet + ']')
                    root = xml_text(archive, sheet)
                    for row in root.iter(ns + 'row'):
                        cells = []
                        for cell in row.iter(ns + 'c'):
                            value = cell.find(ns + 'v')
                            val = value.text if value is not None and value.text else ''
                            if cell.get('t') == 's': val = shared[int(val)]
                            elif cell.get('t') == 'inlineStr': val = ''.join(t.text or '' for t in cell.iter(ns + 't'))
                            cells.append((cell.get('r') or '') + ': ' + val)
                        lines.append('\t'.join(cells))
                text = '\n'.join(lines)
    else:
        raise ValueError('Only PDF, DOCX and XLSX are supported; convert DOC to DOCX first')
    if not text.strip():
        raise ValueError('No extractable text; scanned PDF requires OCR')
    if len(text.encode('utf-8')) > MAX_OUTPUT:
        raise ValueError('Extracted text exceeds 64 KB; split the document')
    return text

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('input')
    parser.add_argument('output', help='UTF-8 .txt output; existing files are not overwritten')
    args = parser.parse_args()
    try:
        text = extract(args.input)
        with open(args.output, 'x', encoding='utf-8') as out:
            out.write(text)
    except (OSError, ValueError, KeyError, IndexError, ET.ParseError, zipfile.BadZipFile, subprocess.SubprocessError) as error:
        print('Extraction failed:', error, file=sys.stderr)
        sys.exit(1)

