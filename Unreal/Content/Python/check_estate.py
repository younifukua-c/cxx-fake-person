"""Read the saved map in a fresh process and capture actual game camera views."""
import os
import json
from pathlib import Path
import unreal as ue

root = Path(os.environ["UE_PINEVEIL_OUTPUT"])
api = ue.EditorLoadingAndSavingUtils
ue.SystemLibrary.execute_console_command(None, "r.Nanite 0")
world = api.load_map("/Game/Pineveil/Manor/Manor")
if not world:
    raise RuntimeError("Missing manor")
actors = ue.get_editor_subsystem(ue.EditorActorSubsystem)
objects = actors.get_all_level_actors()
by_name = {a.get_actor_label(): a for a in objects}
for tag in ["Hearth", "Kitchen", "Threshold", "Visitor", "GateLeft", "GateRight", "Well", "Entry_porch",
            "sofa", "dining", "desk", "DairyCow", "Father_WalkAndDrink"] + ["Plot_" + str(i) for i in range(12)]:
    if tag not in by_name:
        raise RuntimeError("Missing " + tag)
meshes = [a for a in objects if isinstance(a, ue.StaticMeshActor)]
if len(meshes) != len(json.loads((root / "meshes.json").read_text())) or any(not a.static_mesh_component.static_mesh for a in meshes):
    raise RuntimeError("Unbound geometry")
print("PINEVEIL reopened", len(meshes), "meshes")
for name in ("Mill_creek", "Architecture"):
    if name in by_name:
        asset = by_name[name].static_mesh_component.static_mesh
        print("PINEVEIL source", name, asset.get_num_triangles(0),
              [s.get_editor_property("material_interface").get_name() for s in
               asset.get_editor_property("static_materials")
               if s.get_editor_property("material_interface").get_name().startswith("M_")])
render = ue.RenderingLibrary
ue.SystemLibrary.execute_console_command(world, "Editor.AsyncAssetCompilationFinishAll")
ue.SystemLibrary.execute_console_command(world, "r.MotionBlurQuality 0")
target = render.create_render_target2d(world, 1600, 900, ue.TextureRenderTargetFormat.RTF_RGBA8)
camera = actors.spawn_actor_from_class(ue.SceneCapture2D, ue.Vector(), ue.Rotator(), transient=True)
try:
    cap = camera.get_component_by_class(ue.SceneCaptureComponent2D)
    cap.set_editor_property("capture_every_frame", False)
    cap.set_editor_property("capture_on_movement", False)
    cap.set_editor_property("always_persist_rendering_state", True)
    cap.set_editor_property("texture_target", target)
    cap.set_editor_property("projection_type", ue.CameraProjectionMode.ORTHOGRAPHIC)
    cap.set_editor_property("capture_source", ue.SceneCaptureSource.SCS_FINAL_COLOR_LDR)
    post = cap.get_editor_property("post_process_settings")
    for key, value in [("auto_exposure_method", ue.AutoExposureMethod.AEM_MANUAL),
                       ("auto_exposure_bias", .45), ("auto_exposure_apply_physical_camera_exposure", False)]:
        post.set_editor_property("override_" + key, True)
        post.set_editor_property(key, value)
    cap.set_editor_property("post_process_settings", post)
    cap.set_editor_property("post_process_blend_weight", 1.0)
    views = ("Manor", "Hearth", "Kitchen", "Threshold", "Visitor", "PaddockView", "Creek", "Trail", "Orchard", "Father")
    if os.getenv("UE_PINEVEIL_VIEWS"):
        views = os.environ["UE_PINEVEIL_VIEWS"].split(",")
    for name in views:
        shot = next(a for a in objects if isinstance(a, ue.CameraActor) and a.get_actor_label() == name)
        lens = shot.get_component_by_class(ue.CameraComponent)
        cap.set_editor_property("ortho_width", lens.get_editor_property("ortho_width"))
        camera.set_actor_location_and_rotation(shot.get_actor_location(), shot.get_actor_rotation(), False, True)
        for step in range(6):
            cap.capture_scene()
            if step == 0:
                ue.SystemLibrary.execute_console_command(world, "Editor.AsyncAssetCompilationFinishAll")
        render.export_render_target(world, target, str(root), name + ".png")
        print("PINEVEIL captured", name)
finally:
    render.release_render_target2d(target)
    actors.destroy_actor(camera)
