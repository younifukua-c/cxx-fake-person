"""Dusk H01. Print the initial installation record from the verified survey only."""
import hashlib
import pypdfium2 as pdfium
from pypdf import PdfReader
from house_geometry import ROOT, OUT, verify
from house_drawing import floorplan, schedule
from house_sheet import Sheet

HOUSE = "PV-01"
EDITION = "H01"


def print_record(output):
    path = output / f"{HOUSE}-{EDITION}.pdf"
    drawing = Sheet(path, "初装", EDITION)
    drawing.c.setTitle("雾松庄园 · 首宅建造存图 | " + HOUSE + " " + EDITION)
    for render in (floorplan, schedule):
        render(drawing)
        drawing.c.showPage()
    drawing.c.save()
    pages = PdfReader(path).pages
    text = "".join(page.extract_text() for page in pages)
    assert len(pages) == 2 and all(s in text for s in [EDITION, "前墙", "净开", "公卫", "门廊", "标高"])
    assert not any(s in text for s in ["清洁架", "1400 × 2000", "800 × 2000", "\n图纸\n", "沙发", "餐桌", "餐椅"])
    return path


def publish(path):
    with pdfium.PdfDocument(path) as pages:
        for number in (1, 2):
            page = pages[number-1]
            bitmap = page.render(scale=220/72)
            assert (bitmap.width, bitmap.height) == (2573, 3638)
            bitmap.to_pil().save(ROOT / f"Unreal/Plans/Pineveil-01-{number}.png")
            bitmap.close()
            page.close()


if __name__ == "__main__":
    verify()
    OUT.mkdir(exist_ok=True, parents=True)
    record = print_record(OUT)
    print(record, hashlib.sha256(record.read_bytes()).hexdigest())
    publish(record)
