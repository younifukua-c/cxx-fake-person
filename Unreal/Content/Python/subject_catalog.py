"""Authoring sources only. Never resolve a missing person to another character."""
import hashlib
import json
import math
import os
import re
from itertools import combinations
from pathlib import Path
import shlex
import sys


ROOT = "/Game/Pineveil/People"
CAST = json.loads(Path(__file__).with_name("household.json").read_text(encoding="utf8"))
PAIR = ("keeper", "father")
FAMILY = (*PAIR, "mother")
OPTIONAL = "/MetaHumanCharacter/Optional/"
LOOK = {
    "keeper": ("Bo", .304, .44, 1.02, {
        "Hair": "S_SideSweptFringe", "Eyebrows": "M_Full", "Eyelashes": "S_Fine",
        "Peachfuzz": "M_Thin"}),
    "ranger": ("Bruce", .324, .64, .85, {
        "Hair": "S_Messy", "Eyebrows": "M_Thick", "Eyelashes": "S_Fine",
        "Mustache": "S_Full", "Beard": "M_Stubble", "Peachfuzz": "M_Thin"}),
    "father": ("Walter", .335, .52, 1.01, {
        "Hair": "S_RecedeMessy", "Eyebrows": "M_Unruly", "Eyelashes": "S_Sparse",
        "Mustache": "M_Stubble", "Beard": "S_Stubble", "Peachfuzz": "M_Thin"}),
    "mother": ("Sook-ja", .272, .31, .99, {
        "Hair": "S_Updo", "Eyebrows": "M_Natural", "Eyelashes": "S_Fine",
        "Peachfuzz": "M_Thin"})
}


def wardrobe_item(slot, style):
    if slot == "Outfits":
        return OPTIONAL + "Clothing/WI_" + style
    group = {"Mustache": "Mustaches", "Beard": "Beards"}.get(slot, slot)
    return OPTIONAL + f"Grooms/Bindings/{group}/WI_{slot}_{style}"


def role_arg(command):
    args = [arg.strip('"') for arg in shlex.split(command, posix=False)]
    roles = [arg for arg in args if arg.lower().startswith("-pineveilrole")]
    if not roles:
        return None
    name = roles[0].removeprefix("-PineveilRole=")
    if len(roles) != 1 or name not in CAST:
        raise ValueError("Select one -PineveilRole from household.json")
    return name


def selected(command, exists=None):
    """Bulk creation preserves its previous scope. Readback includes new assets once present."""
    requested = role_arg(command)
    if requested:
        return {requested: CAST[requested]}
    return {role: spec for role, spec in CAST.items()
            if not spec.get("on_request") or (exists and exists(source(role)))}


def source(role):
    return ROOT + "/" + CAST[role]["asset"]


def body_targets(constraints, spec):
    """Read active Creator pins only. These are targets, not skin measurements."""
    sizes = {}
    for dim in constraints:
        if not dim.is_active:
            continue
        key = str(dim.name)
        if key in sizes or not math.isfinite(dim.target_measurement):
            raise RuntimeError(f"Invalid active measurement: {key}")
        sizes[key] = dim.target_measurement
    for key, expected in spec["body"].items():
        tolerance = .001 if key == "Muscularity" else .1
        if key not in sizes or abs(sizes[key] - expected) > tolerance:
            raise RuntimeError(f"{spec['asset']} measurement mismatch: {key} {sizes.get(key)} vs {expected}")
    return sizes


def preset(role, sculpt=False):
    name = CAST[role]["sculpt_from_preset"] if sculpt else LOOK[role][0]
    if not isinstance(name, str) or not name.replace("-", "").isalnum():
        raise ValueError("Expected a local character preset name")
    return OPTIONAL + "Presets/" + name


def folder(role, pipeline="Optimized"):
    return "/Game/Pineveil/" + pipeline + "/" + CAST[role]["asset"]


def authoring_record(role):
    """Use the design profile only at export time. Packaged PCs need no story files."""
    story_file = Path(__file__).resolve().parents[3] / "src/stories" / (role + ".json")
    story = json.loads(story_file.read_text(encoding="utf8"))
    spec = CAST[role]
    row = dict(role=role, id=story["appearance"]["model"], starting_age=story["identity"]["age"],
                asset=source(role), destination=folder(role), height_cm=spec["body"]["Height"],
                targets=spec["body"], hair_source=wardrobe_item("Hair", LOOK[role][4]["Hair"]),
                sculpt_preset=preset(role, sculpt=True) if spec.get("sculpt_from_preset") else None,
                skin_reference=preset(role), wardrobe_items=spec.get("wardrobe_items", {}))
    # Registered source identity only. This is not a measured Actor or a new DNA export.
    if "body_dna_sha256" in spec:
        row["body_dna_sha256"] = spec["body_dna_sha256"]
    return row


def garment_source(role, category):
    """Verify an authoring mesh independently from imported wardrobe items."""
    item = CAST[role].get(category+"_source")
    if not item:
        return None
    file = item["file"]
    if not file.endswith(".glb") or Path(file).name != file:
        raise ValueError("Expected a wardrobe filename")
    path = Path(__file__).resolve().parents[2]/"WardrobeSources"/file
    if hashlib.sha256(path.read_bytes()).hexdigest() != item["sha256"]:
        raise ValueError("Refit the motion to the changed "+category)
    return dict(file=file, sha256=item["sha256"])


def study_inputs(role, plugin):
    """Probe installed Creator inputs without loading a mesh, rigging or calling Epic."""
    packages = [preset(role)]
    if CAST[role].get("sculpt_from_preset"):
        packages.append(preset(role, sculpt=True))
    packages.extend(wardrobe_item(slot, style) for slot, style in LOOK[role][4].items())
    packages.append(wardrobe_item("Outfits", "DefaultGarment"))
    result = {}
    for package in packages:
        path = plugin / (package.removeprefix("/MetaHumanCharacter/") + ".uasset")
        if not path.is_file():
            result[package] = "missing"
            continue
        with path.open("rb") as file:
            header = file.read(65536)
        kind = b"/Script/MetaHumanCharacter.MetaHumanCharacter" if "/Presets/" in package else b"MetaHumanWardrobeItem"
        result[package] = "header_found" if package.encode() in header and kind in header else "verify_in_editor"
    return result


def local_sources(content, roles):
    """Check serialized references without opening UE. Unknown packages need editor review."""
    rows = []
    for role in roles:
        row = authoring_record(role)
        row["fitting_sources"] = {k: garment_source(role, k) for k in ("outerwear", "trousers", "footwear")}
        path = content / (row["asset"].removeprefix("/Game/") + ".uasset")
        target = content / row["destination"].removeprefix("/Game/")
        row.update(source_present=path.is_file(), assembly_directory_present=target.is_dir())
        if path.is_file():
            with path.open("rb") as file:
                header = file.read(1024 * 1024)
            row["source_reference"] = row["asset"].encode() + b"\0" in header
            row["hair_reference"] = row["hair_source"].encode() in header
            row["default_garment_reference"] = wardrobe_item("Outfits", "DefaultGarment").encode() in header
            for field in ("bHasFaceDNABlendshapes", "bHasHighResolutionTextures"):
                row[field] = field.encode() + b"\0\x05\0\0\0True\0" in header
        rows.append(row)
    return rows


def distinct_subjects(records):
    """A shared skeleton is expected. A shared body, face or actor is not."""
    for key in ("asset", "actor", "body_mesh", "face_mesh", "body_dna_sha256"):
        used = {}
        for role, row in records.items():
            if key not in row:
                continue
            if key == "body_dna_sha256" and (not isinstance(row[key], str)
                                             or not re.fullmatch(r"[0-9a-f]{64}", row[key])):
                raise ValueError("Invalid registered body DNA for " + role)
            path = row[key].casefold()
            if not path or path in used:
                raise ValueError(f"Duplicate {key} for {role} and {used.get(path)}")
            used[path] = role


def require_family(records):
    """Check the assembled actors, not the target dimensions from the design."""
    errors = {role: row["game"]["issues"] for role, row in records.items() if row["game"]["issues"]}
    if errors:
        raise RuntimeError("Incomplete native household " + json.dumps(errors))
    for role, row in records.items():
        digest = row.get("body_dna_sha256")
        if not digest or digest != CAST[role].get("body_dna_sha256"):
            raise RuntimeError("Missing or mismatched body DNA registration for " + role)
    for a, b in combinations(records.values(), 2):
        if max(abs(x-y) for x, y in zip(a["shape"], b["shape"], strict=True)) < .08:
            raise RuntimeError("Indistinguishable head proportions")
        if a["game"]["hair"]["asset"] == b["game"]["hair"]["asset"]:
            raise RuntimeError("Expected distinct hairstyles")


distinct_subjects(CAST)


if __name__ == "__main__":
    # Offline inventory is a list of work items, never a list of spawnable actors.
    content = Path(__file__).resolve().parents[1]
    role = role_arg(" ".join(sys.argv[1:]))
    roles = (role,) if role else FAMILY if "--family" in sys.argv else PAIR if "--pair" in sys.argv else CAST
    records = local_sources(content, roles)
    if role:
        plugin = Path(os.environ.get("PINEVEIL_MH_CONTENT",
                      "E:/Epic Games/UE_5.9/Engine/Plugins/MetaHuman/MetaHumanCharacter/Content"))
        records[0]["editor_inputs"] = study_inputs(role, plugin)
        records[0]["body_digest_registered"] = bool(CAST[role].get("body_dna_sha256"))
        _, u, v, roughness, styles = LOOK[role]
        records[0]["sculpt"] = dict(
            face_regions_mm=CAST[role]["face"], skin=dict(u=u, v=v, roughness=roughness),
            grooms={slot: wardrobe_item(slot, style) for slot, style in styles.items()})
    print(json.dumps(records, indent=2))
