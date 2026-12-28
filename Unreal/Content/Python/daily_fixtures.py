"""Bind the light once at assembly. Moving a table during play never drags the ceiling."""
from configparser import ConfigParser
from pathlib import Path
import unreal as ue
from daily_space import STANDARD


def settings():
    ini = ConfigParser(strict=False, interpolation=None)
    ini.read(Path(__file__).resolve().parents[2] / "Config" / "DefaultGame.ini", encoding="utf-8-sig")
    return ini[STANDARD["lighting"]["fixtureSection"]]


def hook(table, transform=None):
    part = table.get_component_by_class(ue.StaticMeshComponent)
    if part.does_socket_exist("DiningHook"):
        if transform is None:
            return part.get_socket_location("DiningHook")
        offset = part.get_socket_transform("DiningHook", ue.RelativeTransformSpace.RTS_COMPONENT).translation
    else:
        box = part.get_editor_property("static_mesh").get_bounding_box()
        offset = (box.min + box.max) * .5
        offset.z = settings().getfloat("PendantHeightCm")
    return ue.MathLibrary.transform_location(transform or part.get_world_transform(), offset)


def mount(actors, table):
    profile = settings()
    names = set(profile["Interior"].split(","))
    roles = {"Dining pendant": profile["LegacyPendant"], "Window return": profile["LegacyReturn"]}
    names.update(roles)
    found = {}
    for actor in actors:
        if not isinstance(actor, ue.PointLight):
            continue
        selected = names.intersection(map(str, actor.tags))
        if not actor.tags and actor.get_world().get_name() == "Dusk":
            selected.update(role for role, key in roles.items() if actor.get_name() == key)
        if not selected:
            continue
        if len(selected) != 1 or selected.intersection(found):
            raise RuntimeError(f"Ambiguous room light {selected}")
        found[selected.pop()] = actor
    if names.difference(found):
        raise RuntimeError(f"Unbound room lights {names.difference(found)}")
    lamp = found["Dining pendant"]
    lamp.set_actor_location(hook(table), False, True)
    lamp.get_component_by_class(ue.PointLightComponent).set_source_radius(profile.getfloat("PendantRadiusCm"))
    for actor in found.values():
        actor.get_component_by_class(ue.PointLightComponent).set_cast_shadows(True)
    return found
