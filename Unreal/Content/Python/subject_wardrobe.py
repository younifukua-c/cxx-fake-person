"""Dress an individual MetaHuman through its native collection, before assembly.

The editable source keeps its existing study outfit on disk. Only the generated
actor receives the fitted items. Call in the dedicated, unsaved assembly process.
"""
from collections import defaultdict
from contextlib import contextmanager
from copy import copy
import re

import unreal as ue

from subject_catalog import CAST, wardrobe_item
from subject_sizing import sized_items


DEFAULT = wardrobe_item("Outfits", "DefaultGarment")
SLOTS = ("Outfits", "SkeletalMesh")


def package(item):
    return item.get_path_name().split(".", 1)[0]


def selections(collection, slots):
    """Read applied items rather than unused options in the source palette."""
    found = defaultdict(list)
    for data in collection.default_instance.get_slot_selection_data():
        selection = data.selection
        slot = str(selection.slot_name)
        if slot not in slots:
            continue
        entry = collection.try_find_item(selection.selected_item)
        item = entry.get_editor_property("wardrobe_item") if entry else None
        if not item:
            raise RuntimeError("Unresolved selected item in " + slot)
        # SetSingleSlotSelection mutates the array backing this struct view.
        # Keep an owned key for restoration after the generated collection exits.
        found[slot].append((package(item), copy(selection.selected_item)))
    return found


def paths(items):
    return {slot: [path for path, _ in values] for slot, values in items.items() if values}


def select_keys(collection, slot, keys):
    instance = collection.default_instance
    # SetSingleSlotSelection removes the previous option, including the study
    # shorts. Additional garments share the same UE Outfits slot.
    instance.set_single_slot_selection(slot, keys[0] if keys else ue.MetaHumanPaletteItemKey())
    for key in keys[1:]:
        selection = ue.MetaHumanPipelineSlotSelection(slot_name=slot, selected_item=key)
        if not instance.try_add_slot_selection(selection):
            raise RuntimeError("Cannot layer items in " + slot)


def equip(collection, items):
    """Resolve all keys before changing any selection. UE handles compatibility."""
    keys = defaultdict(list)
    for slot, rows in items.items():
        for path, item in rows:
            key = collection.try_add_item_from_wardrobe_item(slot, item)
            if key is None:
                raise RuntimeError("Incompatible with " + slot + ": " + path)
            keys[slot].append(key)
    for slot, group in keys.items():
        select_keys(collection, slot, group)
    if paths(selections(collection, items)) != paths(items):
        raise RuntimeError("Wardrobe readback disagrees with the requested selections")


def load_item(path):
    item = ue.load_asset(path)
    if not isinstance(item, ue.MetaHumanWardrobeItem) or package(item) != path:
        raise RuntimeError("Expected a MetaHuman wardrobe item at " + path)
    return item


def prepare_preset(model, reference, styles):
    """Reconcile only a newly derived preset, preserving hand-edited versions."""
    collection = model.internal_collection
    allowed = set(styles) | {"Beard", "Mustache"}
    current = paths(selections(collection, allowed))
    if current != paths(selections(reference.internal_collection, allowed)):
        raise RuntimeError("Preserving custom preset selections")
    changes = {}
    for slot, style in styles.items():
        path = wardrobe_item(slot, style)
        if current.get(slot) != [path]:
            changes[slot] = [(path, load_item(path))]
    equip(collection, changes)
    for slot in current.keys() - styles.keys():
        select_keys(collection, slot, [])
    if paths(selections(collection, allowed)) != {k: [wardrobe_item(k, v)] for k, v in styles.items()}:
        raise RuntimeError("Did not apply the complete study look")


def project_items(role, body=None):
    """Load approved, imported WI packages. A blank catalogue is a study only."""
    spec = CAST[role].get("wardrobe_items")
    if spec is None:
        return {}
    required = {"outerwear", "trousers", "footwear"}
    if not isinstance(spec, dict) or not required.issubset(spec):
        raise ValueError("Provide outerwear, trousers and paired footwear for " + role)
    # Imported legacy paths are for isolated slot checks only. A real assembly
    # always supplies the active body pins and needs an approved size binding.
    bindings = {}
    if body is not None:
        bindings = sized_items(body, CAST[role].get("body_dna_sha256"), spec)
        spec = {key: row["wardrobe_item"] for key, row in bindings.items()}
    elif set(spec) != required or any(isinstance(v, dict) for v in spec.values()):
        raise ValueError("Verify the body before loading sized items")
    result = defaultdict(list)
    seen = set()
    for category, value in spec.items():
        group = [value] if isinstance(value, str) else value
        if not isinstance(group, list) or len(group) not in ((1, 2) if category == "footwear" else (1,)):
            raise ValueError("Unexpected item count for " + category)
        for path in group:
            if (not isinstance(path, str) or not re.fullmatch(r"/Game/(?:\w+/)*\w+", path)
                    or any(k in path.lower() for k in ("/developers/", "/preview/", "defaultgarment"))
                    or path.casefold() in seen):
                raise ValueError(f"Missing, repeated or study-only garment in {category}: {path}")
            seen.add(path.casefold())
            item = load_item(path)
            pipeline = item.get_pipeline()
            if isinstance(pipeline, ue.MetaHumanOutfitPipeline):
                slot = "Outfits"
            elif isinstance(pipeline, ue.MetaHumanSkeletalMeshPipeline):
                slot = "SkeletalMesh"
            else:
                raise RuntimeError("Unsupported clothing pipeline " + path)
            if bindings and bindings[category]["pipeline"] != slot:
                raise RuntimeError("Wardrobe pipeline differs from the approved binding " + path)
            result[slot].append((path, item))
    return result


@contextmanager
def wear_for_build(model, items):
    """Select local WI items for the build only. Never save or re-rig the source."""
    if not items:
        yield
        return
    collection = model.internal_collection
    before = selections(collection, SLOTS)
    if paths(before) == paths(items):
        yield
        return
    if paths(before) != {"Outfits": [DEFAULT]}:
        raise RuntimeError("Preserving hand-edited clothing")
    try:
        if "Outfits" not in items:
            select_keys(collection, "Outfits", [])
        equip(collection, items)
        if paths(selections(collection, SLOTS)) != paths(items):
            raise RuntimeError("Study clothing still selected")
        yield
    finally:
        for slot in SLOTS:
            select_keys(collection, slot, [key for _, key in before.get(slot, [])])
        if paths(selections(collection, SLOTS)) != paths(before):
            raise RuntimeError("Could not restore authoring selections. Discard unsaved session.")
