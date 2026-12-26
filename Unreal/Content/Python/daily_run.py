"""Explicit entry point for the uncooked interaction study. Never save the source level."""
import json
import os
from pathlib import Path
import sys
import traceback

import unreal as ue

sys.path.insert(0, str(Path(__file__).parent))
from daily_space import STANDARD

output = Path(os.environ["UE_PINEVEIL_OUTPUT"])
mode = os.environ["UE_DAILY_MODE"]
level = "/Game/Pineveil/Preview/Walk" if mode == "probe" else STANDARD["approved"]["map"]
world_path = level + "." + level.rsplit("/", 1)[-1]


def finish(ok, **data):
    result = dict(mode=mode, ok=ok, **data)
    (output / "result.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print("PINEVEIL DAILY", mode, ok)


def input_key(name):
    key = ue.Key()
    key.import_text(name)
    if key.export_text() != name:
        raise RuntimeError("Input key not available: " + name)
    return key


def start_game():
    world = ue.find_object(None, world_path)
    if world is None:
        raise RuntimeError("Missing active game world " + world_path)
    controller = ue.GameplayStatics.get_player_controller(world, 0)
    if not controller:
        raise RuntimeError("Player controller missing")
    actors = ue.GameplayStatics.get_all_actors_of_class(world, ue.Actor)
    tagged = {str(t): a for a in actors for t in a.tags if str(t) != "Pineveil"}
    if mode == "probe":
        part = tagged["Father_Table"].skeletal_mesh_component
        keys = [input_key(name).export_text() for name in ("LeftMouseButton", "Home", "F5")]
        finish(True, world=world.get_path_name(), actors=len(actors), tags=sorted(tagged),
               keys=keys, motion=part.does_socket_exist("Motion"), cup=part.does_socket_exist("EnamelCup"))
        return
    import daily_control
    runtime = daily_control.Session(world, controller, actors, tagged, mode, output, input_key)
    ue.EditorPythonScripting.set_keep_python_script_alive(True)

    def tick(dt):
        try:
            if runtime.tick(dt):
                return True
            finish(True, **runtime.report())
        except Exception:
            finish(False, error=traceback.format_exc())
            ue.log_error(traceback.format_exc())
        runtime.close()
        ue.EditorPythonScripting.set_keep_python_script_alive(False)
        return False

    ue.register_ticker_callback(tick)


try:
    if mode == "maps":
        import daily_surfaces
        assets = daily_surfaces.build_masters(os.environ["UE_DAILY_MASTERS"].split(","))
        (output / "imports.json").write_text(json.dumps(assets, indent=2))
        finish(True, materials=assets)
    elif mode == "sky":
        import daily_sky
        finish(True, sky=daily_sky.build())
    elif mode in ("surfaces", "assemble"):
        import daily_map
        import daily_surfaces
        materials = daily_surfaces.build()
        ue.SystemLibrary.execute_console_command(None, "Editor.AsyncAssetCompilationFinishAll")
        level = daily_map.build()
        (output / "imports.json").write_text(json.dumps(dict(materials=materials, level=level), indent=2))
        from daily_preflight import verify
        finish(True, level=level, preflight=verify(output, input_key, mode == "surfaces"))
    else:
        start_game()
except Exception:
    finish(False, error=traceback.format_exc())
    raise
