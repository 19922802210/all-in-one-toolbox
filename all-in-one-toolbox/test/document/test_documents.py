import importlib.util
import io
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

export = load('export_doc', ROOT / 'scripts/export-document.py')
extract = load('extract_doc', ROOT / 'scripts/extract-document.py')

class Documents(unittest.TestCase):
    def test_docx_and_xlsx_roundtrip(self):
        from openpyxl import load_workbook
        text = '中文测试\n=1+1\n第二行'
        with tempfile.TemporaryDirectory() as d:
            for ext in ('.docx', '.xlsx'):
                p = Path(d) / ('sample' + ext)
                p.write_bytes(export.render(text, ext))
                extracted = extract.extract(p)
                self.assertIn('中文测试', extracted)
                self.assertIn('=1+1', extracted)
                if ext == '.xlsx':
                    sheet = load_workbook(p).active
                    self.assertEqual(sheet['A2'].data_type, 's')
                    self.assertEqual(sheet['A2'].value, '=1+1')

    def test_pdf_roundtrip(self):
        # PDF 文字层用纯 Python 的 pypdf 读取（跨平台）；pdftotext 存在时再额外核对英文。
        # Read the PDF text layer with pypdf (pure Python, cross-platform); pdftotext is optional.
        from pypdf import PdfReader
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / 'sample.pdf'
            p.write_bytes(export.render('中文测试\nHello PDF', '.pdf'))
            text = PdfReader(str(p)).pages[0].extract_text()
            self.assertIn('中文测试', text)
            self.assertIn('Hello PDF', text)
            if shutil.which('pdftotext'):
                run = subprocess.run(['pdftotext', str(p), '-'], capture_output=True)
                self.assertEqual(run.returncode, 0)
                self.assertIn('Hello PDF', run.stdout.decode('utf-8', 'replace'))

    def test_limits_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            src, dst = Path(d) / 'in.txt', Path(d) / 'out.docx'
            src.write_text('中文', encoding='utf-8')
            dst.write_bytes(b'keep')
            run = subprocess.run([sys.executable, str(ROOT / 'scripts/export-document.py'), str(src), str(dst)], capture_output=True)
            self.assertNotEqual(run.returncode, 0)
            self.assertEqual(dst.read_bytes(), b'keep')
        with self.assertRaises(ValueError):
            export.render('a' * 65537, '.docx')
        with self.assertRaises(ValueError):
            export.render('valid', '.doc')

if __name__ == '__main__':
    unittest.main()
