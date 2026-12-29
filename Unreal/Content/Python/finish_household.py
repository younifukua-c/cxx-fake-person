"""Fit wardrobe and skin locally on the selected UE studies.
Only applies to the unpublished studies created by build_household.py.
Does not request cloud rigging or download textures.
"""
from pathlib import Path
import sys
import unreal as ue

sys.path.insert(0, str(Path(__file__).resolve().parent))
from subject_catalog import CAST, LOOK, preset, selected, source, wardrobe_item
from subject_wardrobe import prepare_preset

SYSTEM = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
LIB = ue.EditorAssetLibrary


def wardrobe(person, slots):
    collection = person.internal_collection
    for slot, style in {**slots, "Outfits": "DefaultGarment"}.items():
        item = wardrobe_item(slot, style)
        garment = ue.load_asset(item)
        if not garment:
            raise RuntimeError(item)
        key = collection.try_add_item_from_wardrobe_item(slot, garment)
        if key is None:
            raise RuntimeError("No palette key " + item)
        selection = ue.MetaHumanPipelineSlotSelection(slot_name=slot, selected_item=key)
        if not collection.default_instance.try_add_slot_selection(selection):
            raise RuntimeError("Unable to equip " + item)


def style(role):
    model = ue.load_asset(source(role))
    if not model or LIB.get_metadata_tag(model, "PineveilStory") != role:
        raise RuntimeError("Wrong character: " + role)
    if LIB.get_metadata_tag(model, "PineveilWardrobe"):
        ue.log("PINEVEIL existing wardrobe " + role)
        return
    derived = CAST[role].get("sculpt_from_preset")
    if derived and LIB.get_metadata_tag(model, "PineveilSculptBase") != preset(role, sculpt=True):
        raise RuntimeError("Preserving unverified study " + role)
    if not derived and len(model.internal_collection.default_instance.get_slot_selection_data()) != 1:
        raise RuntimeError("Preserving custom wardrobe " + role)
    _, u, v, roughness, slots = LOOK[role]
    reference = ue.load_asset(preset(role))
    settings = reference.skin_settings
    skin = settings.skin
    skin.u, skin.v, skin.roughness = u, v, roughness
    skin.show_top_underwear = True
    settings.skin = skin
    if derived:
        prepare_preset(model, ue.load_asset(preset(role, sculpt=True)), {**slots, "Outfits": "DefaultGarment"})
    else:
        wardrobe(model, slots)
    if not SYSTEM.try_add_object_to_edit(model):
        raise RuntimeError("Could not edit " + role)
    try:
        model.preview_material_type = ue.MetaHumanCharacterSkinPreviewMaterial.EDITABLE
        SYSTEM.commit_skin_settings(model, settings)
        SYSTEM.commit_eyes_settings(model, reference.eyes_settings)
        selected = [str(d.selection.slot_name) for d in model.internal_collection.default_instance.get_slot_selection_data()]
        if set(selected) != set(slots) | {"Character", "Outfits"}:
            raise RuntimeError(str(selected))
        LIB.set_metadata_tag(model, "PineveilWardrobe", "1")
    finally:
        SYSTEM.remove_object_to_edit(model)
    if not LIB.save_loaded_asset(model, only_if_is_dirty=False):
        raise RuntimeError("Failed to save " + role)
    ue.log(f"PINEVEIL dressed {role} texture {skin.face_texture_index} slots {selected}")


if __name__ == "__main__":
    for story in selected(ue.SystemLibrary.get_command_line()):
        style(story)
