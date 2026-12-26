"""Build the dining level once, keeping the preview and artist maps intact."""
from pathlib import Path

import unreal as ue
import daily_surfaces
import daily_furniture


SOURCE = "/Game/Pineveil/Preview/Walk"
DAILY = "/Game/Pineveil/Daily/Dining"
REST_TIME = 2.40
CUP_SLOTS = range(8, 12)


def _exists():
    # Also protect a level that the asset registry has not indexed yet.
    filename = Path(__file__).resolve().parents[1] / (DAILY.removeprefix("/Game/") + ".umap")
    return filename.exists() or ue.EditorAssetLibrary.does_asset_exist(DAILY)


def _actor(actors, tag):
    matches = [a for a in actors if a.actor_has_tag(tag)]
    if len(matches) != 1 or not matches[0].actor_has_tag("Pineveil"):
        raise RuntimeError(f"Expected one Pineveil actor tagged {tag}, found {len(matches)}")
    return matches[0]


def _verify_slots(part):
    names = [part.get_material(i).get_name() for i in CUP_SLOTS]
    if names != [f"DadSurface{i}" for i in CUP_SLOTS]:
        raise RuntimeError(f"Unexpected enamel cup materials at slots 8..11: {names}")
    print("DAILY cup materials", names)


def build():
    """Create Dining or check the two role tags without changing an existing map."""
    editor = ue.get_editor_subsystem(ue.EditorActorSubsystem)
    api = ue.EditorLoadingAndSavingUtils
    existing = _exists()
    armchair, chair_issue = None, None
    if not existing:
        try:
            armchair = daily_furniture.prepare()
        except Exception as error:
            # Keep the gameplay test usable even if a candidate is rejected.
            # Never let it pass the asset review silently.
            chair_issue = str(error)
            ue.log_warning("Daily armchair quarantined: " + chair_issue)
    ue.SystemLibrary.execute_console_command(None, "Editor.AsyncAssetCompilationFinishAll")
    path = DAILY if existing else SOURCE
    world = api.load_map(path)
    if not world:
        raise RuntimeError("Failed to open " + path)
    actors = editor.get_all_level_actors()
    father = _actor(actors, "Father_Table")
    if existing:
        if _actor(actors, "Table_Cup") == father:
            raise RuntimeError("The cup and father must be distinct actors")
        print("DAILY verified existing map", DAILY)
        return daily_surfaces.bind(actors)

    if any(a.actor_has_tag("Table_Cup") for a in actors):
        raise RuntimeError("Preview already contains Table_Cup")
    body = father.skeletal_mesh_component
    _verify_slots(body)
    clip = body.get_editor_property("animation_data").get_editor_property("anim_to_play")
    if not clip or clip.get_play_length() <= REST_TIME:
        raise RuntimeError("Missing table animation or resting pose")

    body.set_mobility(ue.ComponentMobility.MOVABLE)
    body.override_animation_data(clip, False, False, REST_TIME, 1.0)
    # DuplicateActor traverses editor-only selection state that is missing in
    # a commandlet. Spawn a fresh component and assign the verified skin.
    cup = editor.spawn_actor_from_class(ue.SkeletalMeshActor, father.get_actor_location(),
                                        father.get_actor_rotation())
    if not cup or cup == father:
        raise RuntimeError("Failed to duplicate Father_Table")
    cup.set_actor_label("Table_Cup")
    cup.set_editor_property("tags", ["Pineveil", "Table_Cup"])
    part = cup.skeletal_mesh_component
    part.set_mobility(ue.ComponentMobility.MOVABLE)
    part.set_skeletal_mesh_asset(body.get_skeletal_mesh_asset())
    cup.set_actor_transform(father.get_actor_transform(), False, True)
    part.set_animation_mode(ue.AnimationMode.ANIMATION_SINGLE_NODE)
    part.override_animation_data(clip, False, False, REST_TIME, 1.0)
    _verify_slots(part)
    cup.set_actor_hidden_in_game(True)
    binding = daily_surfaces.bind(actors)
    if binding["slots"] != sum(map(len, daily_surfaces.TARGETS.values())):
        raise RuntimeError("Incomplete daily surface bindings")
    if armchair:
        binding["chair"] = daily_furniture.install(editor, _actor(actors, "fireside"), armchair)
    else:
        binding["chair"] = {"rejected": chair_issue}
    if _exists() or not api.save_map(world, DAILY):
        raise RuntimeError("Could not create a new level at " + DAILY)
    print("DAILY created", DAILY, clip.get_path_name(), REST_TIME)
    return binding
