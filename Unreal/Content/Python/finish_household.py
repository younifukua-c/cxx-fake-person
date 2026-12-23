"""Fit wardrobe and skin locally on the three existing UE studies.
Only applies to the unpublished studies created by build_household.py.
Does not request cloud rigging or download textures.
"""
import json
from pathlib import Path
import unreal as ue

CONTENT = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_content_dir()))
CAST = json.loads((CONTENT / "Python/household.json").read_text(encoding="utf8"))
LOOK = {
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
ROOT = "/MetaHumanCharacter/Optional/"
SYSTEM = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
LIB = ue.EditorAssetLibrary


def wardrobe(person, slots):
    collection = person.internal_collection
    for slot, style in {**slots, "Outfits": "DefaultGarment"}.items():
        folder = {"Mustache": "Mustaches", "Beard": "Beards"}.get(slot, slot)
        item = "Clothing/WI_DefaultGarment" if slot == "Outfits" else f"Grooms/Bindings/{folder}/WI_{slot}_{style}"
        garment = ue.load_asset(ROOT + item)
        if not garment:
            raise RuntimeError(item)
        key = collection.try_add_item_from_wardrobe_item(slot, garment)
        if key is None:
            raise RuntimeError("No palette key " + item)
        selection = ue.MetaHumanPipelineSlotSelection(slot_name=slot, selected_item=key)
        if not collection.default_instance.try_add_slot_selection(selection):
            raise RuntimeError("Unable to equip " + item)


def style(role):
    asset = CAST[role]["asset"]
    model = ue.load_asset("/Game/Pineveil/People/" + asset)
    if LIB.get_metadata_tag(model, "PineveilStory") != role:
        raise RuntimeError("Wrong character: " + role)
    if LIB.get_metadata_tag(model, "PineveilWardrobe"):
        ue.log("PINEVEIL existing wardrobe " + role)
        return
    if len(model.internal_collection.default_instance.get_slot_selection_data()) != 1:
        raise RuntimeError("Preserving custom wardrobe " + role)
    preset, u, v, roughness, slots = LOOK[role]
    reference = ue.load_asset(ROOT + "Presets/" + preset)
    settings = reference.skin_settings
    skin = settings.skin
    skin.u, skin.v, skin.roughness = u, v, roughness
    skin.show_top_underwear = True
    settings.skin = skin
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
    for story in LOOK:
        style(story)
