"""Read back one rigged character per process via Epic's DCC pipeline.
Keeps full-resolution downloads inside Saved, independently of the browser.
"""
import json
from pathlib import Path
import unreal as ue

ROOT = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_saved_dir()))
SYSTEM = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
LIB = ue.EditorAssetLibrary
CAST = json.loads((ROOT / "HouseholdReport.json").read_text(encoding="utf8"))


def capture(model, destination):
    world = ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_editor_world()
    lib = ue.RenderingLibrary
    for key, texture in model.synthesized_face_textures.items():
        kind = str(key).split(".")[-1].split(":")[0].strip(" <>").replace("_", "").upper()
        if kind not in ("BASECOLOR", "NORMAL", "CAVITY"):
            continue
        try:
            width = texture.blueprint_get_size_x()
            height = texture.blueprint_get_size_y()
            ue.log(f"PINEVEIL {kind} readback {width}x{height}")
            if width < 2048:
                continue
            try:
                task = ue.AssetExportTask()
                task.object = texture
                task.filename = str(destination / (kind + ".png"))
                task.automated = True
                task.prompt = False
                task.replace_identical = True
                if ue.Exporter.run_asset_export_task(task) and Path(task.filename).stat().st_size > 32768:
                    ue.log("PINEVEIL PNG exported " + kind)
                    continue
            except Exception as exc:
                ue.log_warning("PINEVEIL PNG " + str(exc))
            target = lib.create_render_target2d(world, width, height, ue.TextureRenderTargetFormat.RTF_RGBA8)
            canvas, size, context = lib.begin_draw_canvas_to_render_target(world, target)
            try:
                canvas.draw_texture(texture, ue.Vector2D(0, 0), size, ue.Vector2D(0, 0),
                                    ue.Vector2D(1, 1), ue.LinearColor(1, 1, 1, 1), ue.BlendMode.BLEND_OPAQUE)
            finally:
                lib.end_draw_canvas_to_render_target(world, context)
            lib.export_render_target(world, target, str(destination), kind + ".png")
            lib.release_render_target2d(target)
        except Exception as e:
            ue.log_warning("PINEVEIL readback " + str(e))


def collect(role):
    if role not in ("ranger", "father", "mother"):
        raise RuntimeError("Use -PineveilRole=ranger, father or mother")
    path = CAST[role]["asset"]
    model = ue.load_asset(path)
    if not model or LIB.get_metadata_tag(model, "PineveilStory") != role:
        raise RuntimeError("Invalid asset " + role)
    if not model.has_high_resolution_textures:
        raise RuntimeError("No texture sources " + role)
    destination = Path("E:/temp/Pineveil/SkinStudies") / role
    destination.mkdir(exist_ok=True, parents=True)
    if not SYSTEM.try_add_object_to_edit(model):
        raise RuntimeError("Unable to open " + role)
    return path, model, destination


def finish(role, path, model, destination):
    try:
        if not SYSTEM.can_build_meta_human(model, True):
            raise RuntimeError("Missing rig " + role)
        ue.log("PINEVEIL DCC ready " + role)
        try:
            capture(model, destination)
        except Exception as exc:
            ue.log_warning("PINEVEIL fallback " + str(exc))
        params = ue.MetaHumanDCCExportParams()
        params.external_path = destination.as_posix()
        params.bake_make_up = False
        params.compress_in_zip_file = False
        params.archive_name = role
        result = ue.MetaHumanCharacterExportBlueprintLibrary.export_dcc(model, params)
        files = [f.relative_to(destination).as_posix() for f in destination.rglob("*") if f.is_file()]
        ue.log(f"PINEVEIL DCC {role} exported {len(files)} files ({result})")
        if not any(f.lower().endswith((".png", ".tga", ".exr", ".tif")) for f in files):
            raise RuntimeError("Missing source textures for " + role)
        report = dict(asset=path, ready=True, files=files)
        (destination.parent / (role + ".json")).write_text(json.dumps(report, indent=2), encoding="utf8")
    finally:
        SYSTEM.remove_object_to_edit(model)


def export_after_ticks(role):
    # The first editor tick only creates 32px placeholders. The following
    # ticks populate them from the saved high-frequency source buffers.
    import traceback
    path, model, destination = collect(role)
    ticks = 0

    def check(_delta):
        nonlocal ticks
        ticks += 1
        if ticks < 120:
            return
        sizes = [t.blueprint_get_size_x() for t in model.synthesized_face_textures.values() if t]
        if ticks < 280 and (not sizes or min(sizes) < 2048):
            return
        ue.unregister_slate_post_tick_callback(handle)
        try:
            ue.log(f"PINEVEIL after {ticks} ticks {sizes}")
            finish(role, path, model, destination)
        except Exception:
            ue.log_error(traceback.format_exc())
        finally:
            ue.EditorPythonScripting.set_keep_python_script_alive(False)

    handle = ue.register_slate_post_tick_callback(check)
    ue.EditorPythonScripting.set_keep_python_script_alive(True)
    ue.log("PINEVEIL waiting for face sources")


if __name__ == "__main__":
    export_after_ticks(ue.SystemLibrary.get_command_line().split("-PineveilRole=")[-1].split()[0])
