"""Offscreen UE lighting check. Uses only transient editor actors, no map saves."""
from pathlib import Path
import unreal as ue
import math
import json

saved = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_saved_dir()))
folder = saved / "HeadStudies"
folder.mkdir(exist_ok=True)
system = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
actors = ue.get_editor_subsystem(ue.EditorActorSubsystem)
world = ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_editor_world()
render = ue.RenderingLibrary
report = json.loads((saved / "HouseholdReport.json").read_text(encoding="utf8"))


def console(command):
    ue.SystemLibrary.execute_console_command(world, command)


def create(kind, pos):
    actor = actors.spawn_actor_from_class(kind, ue.Vector(*pos), ue.Rotator(), transient=True)
    if not actor:
        raise RuntimeError("Missing " + kind.__name__)
    return actor


def lamp(pos, power, temperature, radius):
    actor = create(ue.PointLight, pos)
    light = actor.get_component_by_class(ue.PointLightComponent)
    light.set_mobility(ue.ComponentMobility.MOVABLE)
    light.set_intensity(power)
    light.set_editor_property("use_temperature", True)
    light.set_temperature(temperature)
    light.set_source_radius(radius)
    return actor


def render_person(role):
    spec = report[role]
    model = ue.load_asset(spec["asset"])
    if not system.try_add_object_to_edit(model):
        raise RuntimeError("Unavailable " + role)
    spawned = []
    try:
        ue.log(f"PINEVEIL loading {role}, assembly ready {system.can_build_meta_human(model, False)}")
        system.assemble_for_preview(model)
        actor = system.spawn_meta_human_actor(model, True)
        if not actor:
            raise RuntimeError("No preview")
        spawned.append(actor)
        actor.set_actor_location_and_rotation(ue.Vector(), ue.Rotator(), False, True)
        for m in actor.get_components_by_class(ue.SkeletalMeshComponent):
            ue.log(f"PINEVEIL {m.get_name()} {m.skeletal_mesh_asset} {m.get_world_rotation()}")
            m.set_forced_lod(1)
        for c in actor.get_components_by_class(ue.GroomComponent):
            ue.log("PINEVEIL groom " + c.get_name())
        center = spec["landmarks"][20][2]-3.5
        spawned.extend([lamp((107,-72,center+64), 2700, 5600, 32),
                        lamp((38,96,center+16), 1500, 3200, 20),
                        lamp((-68,-64,center+57), 3350, 8800, 22)])
        camera = create(ue.SceneCapture2D, (96,0,center))
        spawned.append(camera)
        cap = camera.get_component_by_class(ue.SceneCaptureComponent2D)
        cap.set_editor_property("capture_every_frame", False)
        cap.set_editor_property("capture_on_movement", False)
        cap.set_editor_property("always_persist_rendering_state", True)
        target = render.create_render_target2d(world, 1440, 1440, ue.TextureRenderTargetFormat.RTF_RGBA8)
        cap.set_editor_property("texture_target", target)
        cap.set_editor_property("capture_source", ue.SceneCaptureSource.SCS_FINAL_COLOR_LDR)
        cap.set_editor_property("fov_angle", 26.0)
        post = cap.get_editor_property("post_process_settings")
        post.set_editor_property("override_auto_exposure_method", True)
        post.set_editor_property("auto_exposure_method", ue.AutoExposureMethod.AEM_MANUAL)
        post.set_editor_property("override_auto_exposure_bias", True)
        post.set_editor_property("auto_exposure_bias", -2.0)
        post.set_editor_property("override_auto_exposure_apply_physical_camera_exposure", True)
        post.set_editor_property("auto_exposure_apply_physical_camera_exposure", False)
        cap.set_editor_property("post_process_settings", post)
        cap.set_editor_property("post_process_blend_weight", 1.)
        console("Editor.AsyncAssetCompilationFinishAll")
        for angle in (0,35,90,-90,180):
            a = math.radians(angle)
            p = ue.Vector(98*math.cos(a),98*math.sin(a),center+1)
            camera.set_actor_location_and_rotation(p, ue.MathLibrary.find_look_at_rotation(p,ue.Vector(0,0,center)), False, True)
            for step in range(4):
                cap.capture_scene()
            path = f"{role}_{angle}.png"
            render.export_render_target(world, target, str(folder), path)
            ue.log("PINEVEIL rendered " + path)
        render.release_render_target2d(target)
    finally:
        for obj in reversed(spawned):
            actors.destroy_actor(obj)
        system.remove_object_to_edit(model)


if __name__ == "__main__":
    console("r.MotionBlurQuality 0")
    console("r.SkinCache.CompileShaders 1")
    for role in ("ranger", "father", "mother"):
        render_person(role)
