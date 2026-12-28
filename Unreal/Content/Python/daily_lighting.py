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
    from daily_fixtures import mount
    fixtures = len(mount(actors, tagged["dining"]))
    sky = tagged.get("AutumnSky")
    source = None
    if sky:
        sky_light = sky.get_component_by_class(ue.SkyLightComponent)
        sky_light.set_intensity(lighting["skyIntensity"])
        source = sky_light.get_editor_property("cubemap").get_path_name()
    return dict(key="Cloudbreak", keyLux=lighting["keyLux"], shadowedFixtures=fixtures, environment=source)
