"""Run against the two native probe directories used for a Dusk print."""
from pathlib import Path
import hashlib
import json
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT / "tools"))
from house_archive import print_record
from house_geometry import m, s, e, verify
from home_proposal import build, SOURCE
from home_checks import check
from pypdf import PdfReader


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def test_furnishing(temp):
    from home_fit import LAYOUT, beds, furniture, inspect, study
    data = json.loads(SOURCE.read_text(encoding="utf8"))
    initial = digest(build(data,temp))
    items = {k:furniture(k) for k in LAYOUT}
    bedding = list(beds())
    checks = inspect(data,items,bedding)
    plate = study(data,items,bedding,checks,temp)
    assert digest(plate) == digest(ROOT/"output/pdf/PV-01-N01-fit.pdf")
    # Shift the tea table over the edge of the living room route. A real
    # obstruction must fail even though the unfurnished plan still works.
    box,lines = items["tea"]
    items["tea"] = box-[0,760,0,760],lines
    try:
        inspect(data,items,bedding)
    except AssertionError as failure:
        assert failure.args[0][0]=="tea",failure
    else:
        raise AssertionError("furniture on route accepted")
    assert digest(build(data,temp)) == initial
    print("furnishing survey reproduced, blocked route rejected, fixed drawing unchanged")


def test_house_record(temp):
    verify()
    assert s["fixtures"]["count"] == 17
    assert len(s["fixtures"]["lights"]) == 27
    assert s["authoring"]["objects"]["Father_Table"]["bones"]["Hand_R"]
    assert len(s["contract"]["survey"]["plan"]) == 4
    # Mutate a deserialised test record, never a world asset or a player save.
    measured = digest(ROOT / "output/pdf/PV-01-H01.pdf")
    initial = s["placedBounds"]["dining_east"][0]
    payload = json.loads(json.dumps(s["placedBounds"]))
    payload["dining_east"][0][0] += 140
    restored = json.loads(json.dumps(payload))
    assert restored["dining_east"][0][0] == initial[0] + 140
    s["placedBounds"] = restored
    e["chair"]["delta"][0] += 140
    for name in ("dining_east", "dining", "sofa", "crate"):
        m.pop(name)
    for key in ("rack", "chair", "setting", "plan"):
        e.pop(key)
    assert digest(print_record(temp)) == measured
    print("Dusk H01 fixed sheet digest unchanged", measured)


def test_proposals(temp):
    a = json.loads(SOURCE.read_text(encoding="utf8"))
    check(a)
    before = digest(build(a,temp))
    assert before == digest(ROOT / "output/pdf/PV-01-N01.pdf")
    b = json.loads(json.dumps(a))
    b["house"] = "PV-02"
    b["windows"][0][3] = 1660
    check(b)
    alt = build(b,temp)
    assert digest(alt) != before
    schedule = PdfReader(alt).pages[1].extract_text()
    assert "PV-02" in schedule and "1660" in schedule
    assert digest(build(a,temp)) == before
    print("separate IDs and window schedules, reprint identical")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(dir=ROOT / ".work") as work:
        test_furnishing(Path(work))
        test_house_record(Path(work))
        test_proposals(Path(work))
