"""Manual, opt-in official Epic service requests only for these three models.
Run after finish_household.py, with the owner's signed-in Epic account.
"""
import os
import unreal as ue

SUBSYSTEM = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
LIB = ue.EditorAssetLibrary
PEOPLE = {"MH_GuWeidong": "ranger", "MH_ZhouJianshan": "father", "MH_ShenLan": "mother"}


def save(model):
    if not LIB.save_loaded_asset(model, only_if_is_dirty=False):
        raise RuntimeError("Could not save " + model.get_name())


def rig(name, story):
    model = ue.load_asset("/Game/Pineveil/People/" + name)
    if not model or LIB.get_metadata_tag(model, "PineveilStory") != story:
        raise RuntimeError("Unexpected study " + name)
    if LIB.get_metadata_tag(model, "PineveilWardrobe") != "1":
        raise RuntimeError("Missing wardrobe " + name)
    if not SUBSYSTEM.try_add_object_to_edit(model):
        raise RuntimeError("Cannot start editing " + name)
    try:
        if SUBSYSTEM.can_build_meta_human(model, False):
            ue.log("PINEVEIL already assembled or ready " + name)
            return
        if not isinstance(model.has_high_resolution_textures, bool):
            raise RuntimeError("Cannot read texture status")
        if LIB.get_metadata_tag(model, "PineveilRigCheckpoint") != "blend":
            params = ue.MetaHumanCharacterAutoRiggingRequestParams()
            params.blocking = True
            params.report_progress = False
            blend = next(attr for attr in dir(ue.MetaHumanRigType) if attr.startswith("JOINTS_AND_BLEND"))
            params.rig_type = getattr(ue.MetaHumanRigType, blend)
            ue.log("PINEVEIL starting " + name + " " + blend)
            filename = os.path.join(ue.Paths.project_content_dir(), "Pineveil", "People", name + ".uasset")
            size = os.path.getsize(filename)
            SUBSYSTEM.request_auto_rigging(model, params)
            save(model)
            ue.log("PINEVEIL rig checkpoint saved " + name)
            if os.path.getsize(filename) > size + 1024 * 1024:
                LIB.set_metadata_tag(model, "PineveilRigCheckpoint", "blend")
                save(model)
        if not model.has_high_resolution_textures:
            textures = ue.MetaHumanCharacterTextureRequestParams()
            textures.blocking = True
            textures.report_progress = False
            ue.log("PINEVEIL requesting texture sources " + name)
            SUBSYSTEM.request_texture_sources(model, textures)
            save(model)
        if not SUBSYSTEM.can_build_meta_human(model, True):
            if model.has_high_resolution_textures:
                LIB.remove_metadata_tag(model, "PineveilRigCheckpoint")
                save(model)
            raise RuntimeError("Epic assembly prerequisites unmet for " + name)
        save(model)
        ue.log("PINEVEIL verified complete " + name)
    finally:
        SUBSYSTEM.remove_object_to_edit(model)


if __name__ == "__main__":
    role_filter = ue.SystemLibrary.get_command_line().split("-PineveilRole=")
    chosen = role_filter[-1].split()[0] if len(role_filter) == 2 else None
    if chosen and chosen not in PEOPLE.values():
        raise ValueError("Unknown role")
    for asset, role in PEOPLE.items():
        if chosen and chosen != role:
            continue
        rig(asset, role)
        ue.SystemLibrary.collect_garbage()
