"""Editor-only import readback. Never include these stills in the gameplay benchmark."""
import unreal as ue

import daily_control
import daily_map


def verify(output, input_key, render_images):
    world = ue.EditorLoadingAndSavingUtils.load_map(daily_map.DAILY)
    editor = ue.get_editor_subsystem(ue.EditorActorSubsystem)
    actors = editor.get_all_level_actors()
    tagged = {str(t): a for a in actors for t in a.get_editor_property("tags") if str(t) != "Pineveil"}
    render = ue.RenderingLibrary
    session = daily_control.Session(world, None, actors, tagged, "surfaces", output, input_key)
    target, actor = None, None
    try:
        if not render_images:
            return session.report()
        ue.SystemLibrary.execute_console_command(world, "Editor.AsyncAssetCompilationFinishAll")
        target = render.create_render_target2d(world, 1600, 900, ue.TextureRenderTargetFormat.RTF_RGBA8)
        actor = editor.spawn_actor_from_class(ue.SceneCapture2D, ue.Vector(), ue.Rotator(), transient=True)
        cap = actor.get_component_by_class(ue.SceneCaptureComponent2D)
        for name, value in (
            ("capture_every_frame", False), ("capture_on_movement", False),
            ("always_persist_rendering_state", True), ("texture_target", target),
            ("projection_type", ue.CameraProjectionMode.ORTHOGRAPHIC),
            ("capture_source", ue.SceneCaptureSource.SCS_FINAL_COLOR_LDR),
            ("post_process_settings", session.lens.get_editor_property("post_process_settings")),
            ("post_process_blend_weight", 1.0),
        ):
            cap.set_editor_property(name, value)
        for view in session.captures:
            session.preset(view)
            cap.set_editor_property("ortho_width", session.lens.get_editor_property("ortho_width"))
            actor.set_actor_transform(session.camera.get_actor_transform(), False, True)
            for i in range(6):
                cap.capture_scene()
                if not i:
                    ue.SystemLibrary.execute_console_command(world, "Editor.AsyncAssetCompilationFinishAll")
            render.export_render_target(world, target, str(output), "editor-" + view + ".png")
        return session.report()
    finally:
        session.close()
        if target:
            render.release_render_target2d(target)
        if actor:
            editor.destroy_actor(actor)
