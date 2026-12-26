"""Dusk study. One outdoor key, indirect bounce and shadowed interior sources."""
import unreal as ue
from daily_space import STANDARD


def setup(actors, tagged):
    lighting = STANDARD["lighting"]
    # Preview/Walk was lit for an unoccluded, full daylight turntable. These
    # two parallel fills ignore walls and duplicate the dynamic indirect pass.
    for name in ("Cloud fill", "Sky bounce"):
        tagged[name].get_component_by_class(ue.DirectionalLightComponent).set_intensity(0)
    key = tagged["Cloudbreak"].get_component_by_class(ue.DirectionalLightComponent)
    key.set_cast_shadows(True)
    key.set_light_source_angle(lighting["keyAngleDegrees"])
    key.set_intensity(lighting["keyLux"])
    key.set_indirect_lighting_intensity(1)
    # Preserve the world-space colour, falloff and intensity of the porch,
    # fire and bedside lights. The old preview pendant was at head level.
    # Lift it clear of the standing character and move it above the actual
    # centre of the dining table, instead of following the camera or actor.
    fixtures = 0
    center = tagged["dining"].get_actor_location()
    for actor in actors:
        if not isinstance(actor, ue.PointLight):
            continue
        p = actor.get_actor_location()
        if p.x > 1710 or p.y > 1880:
            continue
        light = actor.get_component_by_class(ue.PointLightComponent)
        if abs(p.x-702) < .1 and abs(p.y-701) < .1:
            actor.set_actor_location(ue.Vector(center.x, center.y, lighting["pendantHeightCm"]), False, True)
            light.set_source_radius(lighting["pendantRadiusCm"])
        light.set_cast_shadows(True)
        fixtures += 1
    sky = tagged.get("AutumnSky")
    source = None
    if sky:
        sky_light = sky.get_component_by_class(ue.SkyLightComponent)
        sky_light.set_intensity(lighting["skyIntensity"])
        source = sky_light.get_editor_property("cubemap").get_path_name()
    return dict(key="Cloudbreak", keyLux=lighting["keyLux"], shadowedFixtures=fixtures, environment=source)
