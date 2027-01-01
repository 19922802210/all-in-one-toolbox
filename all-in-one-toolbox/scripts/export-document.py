#!/usr/bin/env python3
"""Export a UTF-8 assistant reply locally. Never uploads or overwrites files."""
import argparse
import io
import os
from pathlib import Path
import sys

MAX_TEXT = 64 * 1024

def render(text, suffix):
    if not text.strip():
        raise ValueError('输入文本为空')
    if len(text.encode('utf-8')) > MAX_TEXT:
        raise ValueError('文本超过 64 KiB，请拆分后重试')
    out = io.BytesIO()
    if suffix == '.docx':
        from docx import Document
        document = Document()
        for line in text.split('\n'):
            document.add_paragraph(line)
        document.save(out)
    elif suffix == '.xlsx':
        from openpyxl import Workbook
        book = Workbook()
        sheet = book.active
        sheet.title = 'Reply'
        sheet.column_dimensions['A'].width = 80
        for row, line in enumerate(text.split('\n'), 1):
            if len(line) > 32767:
                raise ValueError('Excel 单行超过 32767 字符，请拆分')
            cell = sheet.cell(row=row, column=1, value=line)
            cell.data_type = 's'  # user text is never interpreted as a formula
        book.save(out)
    elif suffix == '.pdf':
        from reportlab.pdfgen import canvas
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.cidfonts import UnicodeCIDFont
        from reportlab.lib.pagesizes import A4
        # 优先嵌入本机真实中文字体（带 ToUnicode，复制/检索不乱码）；找不到再退回 CID 字体映射。
        # Prefer an installed CJK font (embedded with ToUnicode so copy/search works); fall back to a CID font.
        font = 'STSong-Light'
        candidates = [os.environ.get('EXPORT_PDF_FONT', '')]
        if os.name == 'nt':
            candidates += [r'C:\Windows\Fonts\msyh.ttc', r'C:\Windows\Fonts\simsun.ttc', r'C:\Windows\Fonts\simhei.ttf']
        elif sys.platform == 'darwin':
            candidates += ['/System/Library/Fonts/PingFang.ttc', '/System/Library/Fonts/STHeiti Light.ttc']
        else:
            candidates += ['/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc']
        for path in candidates:
            if not path or not os.path.exists(path):
                continue
            try:
                from reportlab.pdfbase.ttfonts import TTFont
                pdfmetrics.registerFont(TTFont('ReplyCJK', path, subfontIndex=0))
                font = 'ReplyCJK'
                break
            except Exception:
                continue
        if font == 'STSong-Light':
            pdfmetrics.registerFont(UnicodeCIDFont('STSong-Light'))
        page = canvas.Canvas(out, pagesize=A4)
        width, height = A4
        size, leading, margin = 11, 18, 48
        page.setFont(font, size)
        y = height - margin
        for line in text.split('\n'):
            chunks, current = [], ''
            for char in line:
                if current and pdfmetrics.stringWidth(current + char, font, size) > width - 2 * margin:
                    chunks.append(current)
                    current = ''
                current += char
            chunks.append(current)
            for chunk in chunks:
                if y < margin:
                    page.showPage()
                    page.setFont(font, size)
                    y = height - margin
                page.drawString(margin, y, chunk)
                y -= leading
        page.save()
    else:
        raise ValueError('输出格式只支持 .docx、.xlsx、.pdf')
    return out.getvalue()

def main():
    p = argparse.ArgumentParser(description='从 UTF-8 文本文件离线生成 Word、Excel 或 PDF')
    p.add_argument('input', help='包含回复的 UTF-8 文本文件')
    p.add_argument('output', help='输出文件，必须是 .docx / .xlsx / .pdf，不覆盖已有文件')
    args = p.parse_args()
    try:
        raw = Path(args.input).read_bytes()
        if len(raw) > MAX_TEXT:
            raise ValueError('输入超过 64 KiB，请拆分后重试')
        content = render(raw.decode('utf-8-sig'), Path(args.output).suffix.lower())
        with open(args.output, 'xb') as f:
            f.write(content)
        print('已生成:', args.output)
    except (OSError, ValueError, UnicodeError, ImportError) as error:
        print('导出失败:', error, file=sys.stderr)
        return 1
    return 0

if __name__ == '__main__':
    sys.exit(main())
