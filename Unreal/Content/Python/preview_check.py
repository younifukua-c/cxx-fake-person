"""Read the derived level from disk, check the camera and sample actual UE bone transforms."""
import json
import math
import os
from pathlib import Path
import unreal as ue


root = Path(os.environ["UE_PINEVEIL_OUTPUT"])
world = ue.EditorLoadingAndSavingUtils.load_map("/Game/Pineveil/Preview/Walk")
actors = ue.get_editor_subsystem(ue.EditorActorSubsystem)
objects = actors.get_all_level_actors()
start, = [a for a in objects if isinstance(a, ue.PlayerStart)]
if any(a.get_editor_property("auto_activate_for_player") != ue.AutoReceiveInput.DISABLED
       for a in objects if isinstance(a, ue.CameraActor)):
    raise RuntimeError("A fixed camera still takes control")
meshes = [a for a in objects if isinstance(a, ue.StaticMeshActor)]
if len(meshes) < 84 or any(not a.static_mesh_component.static_mesh for a in meshes):
    raise RuntimeError("Unbound geometry")
father, = [a for a in objects if a.get_actor_label() == "Father_Table"]
part = father.skeletal_mesh_component
spec = json.loads((root / "Table.json").read_text())
family = "/Game/Pineveil/Preview/Table_" + (root / "Table.verified").read_text().strip()[:12]
assets = [ue.load_asset(path) for path in ue.EditorAssetLibrary.list_assets(family)]
clip, = [a for a in assets if isinstance(a, ue.AnimSequence)]
surface_count = part.get_num_materials()
if surface_count < 1 or any(not part.get_material(i) for i in range(surface_count)):
    raise RuntimeError("Missing material on the actor")
print("PREVIEW surfaces", surface_count, clip.get_path_name(), clip.get_play_length())
render = ue.RenderingLibrary
ue.SystemLibrary.execute_console_command(world, "Editor.AsyncAssetCompilationFinishAll")
target = render.create_render_target2d(world, 1440, 810, ue.TextureRenderTargetFormat.RTF_RGBA8)
camera = actors.spawn_actor_from_class(ue.SceneCapture2D, ue.Vector(), ue.Rotator(), transient=True)
samples = []
try:
    cap = camera.get_component_by_class(ue.SceneCaptureComponent2D)
    cap.set_editor_property("capture_every_frame", False)
    cap.set_editor_property("capture_on_movement", False)
    cap.set_editor_property("always_persist_rendering_state", True)
    cap.set_editor_property("texture_target", target)
    cap.set_editor_property("capture_source", ue.SceneCaptureSource.SCS_FINAL_COLOR_LDR)
    post = cap.get_editor_property("post_process_settings")
    for key, value in [("auto_exposure_method", ue.AutoExposureMethod.AEM_MANUAL),
                       ("auto_exposure_bias", .45), ("auto_exposure_apply_physical_camera_exposure", False)]:
        post.set_editor_property("override_" + key, True)
        post.set_editor_property(key, value)
    cap.set_editor_property("post_process_settings", post)
    cap.set_editor_property("post_process_blend_weight", 1.0)
    camera.set_actor_location_and_rotation(start.get_actor_location(), start.get_actor_rotation(), False, True)
    for index in range(6):
        cap.capture_scene()
        if index == 0:
            ue.SystemLibrary.execute_console_command(world, "Editor.AsyncAssetCompilationFinishAll")
    render.export_render_target(world, target, str(root), "Spawn.png")
    eye, view = start.get_actor_location(), start.get_actor_rotation()
    for t in (0.0, 2.8, 5.35, 7.4, 8.8):
        camera.set_actor_location_and_rotation(eye, view, False, True)
        cap.set_editor_property("fov_angle", 90.0)
        # SetPosition changes only the proxy clock. The commandlet has no game
        # tick, so force a zero-time evaluation and bone refresh for this frame.
        part.set_position(t, False)
        part.override_animation_data(clip, False, False, t, 1.0)
        # Re-register this mesh between samples. Without a world tick the skin
        # cache would otherwise reuse the first render proxy for all frames.
        part.set_visibility(False)
        cap.capture_scene()
        part.set_visibility(True)
        for index in range(6):
            cap.capture_scene()
        cup = part.get_socket_location("EnamelCup")
        wrist = part.get_socket_location("Hand_R")
        samples.append([t, [cup.x, cup.y, cup.z], [wrist.x, wrist.y, wrist.z]])
        print("PREVIEW contact", samples[-1])
        render.export_render_target(world, target, str(root), "Seat_" + str(round(t*100)) + ".png")
        if t == 5.35:
            near = ue.Vector(624, 720, 165)
            look = ue.MathLibrary.find_look_at_rotation(near, ue.Vector(770, 604, 111))
            camera.set_actor_location_and_rotation(near, look, False, True)
            cap.set_editor_property("fov_angle", 55.0)
            for index in range(6):
                cap.capture_scene()
            render.export_render_target(world, target, str(root), "Profile.png")
    (root / "Seat.json").write_text(json.dumps(samples, indent=2))
    for sample in (samples[0], samples[1], samples[-1]):
        if math.dist(sample[1], spec["tableCm"]) > 1.5:
            raise RuntimeError("Table contact failed after import: " + str(sample))
    if samples[2][1][2] - spec["tableCm"][2] < 30:
        raise RuntimeError("Cup did not lift after import: " + str(samples[2]))
finally:
    render.release_render_target2d(target)
    actors.destroy_actor(camera)
print("PREVIEW reopened", len(meshes), "meshes", start.get_actor_location(), start.get_actor_rotation())
