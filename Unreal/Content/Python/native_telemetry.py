"""Inspect actual tagged actors. Called only by the development world probe."""
import unreal as ue


def xyz(v):
    return [v.x, v.y, v.z]


def capture(actors,tagged):
    lights, objects = {}, {}
    names = {a:t for t,a in tagged.items()}
    for actor in actors:
        tag = names.get(actor,actor.get_name())
        yaw=actor.get_actor_rotation().yaw
        pos=xyz(actor.get_actor_location())
        data=dict(origin=pos, yaw=yaw)
        if isinstance(actor,ue.PointLight):
            lamp=actor.get_component_by_class(ue.PointLightComponent)
            color=lamp.get_editor_property("light_color")
            lights[tag]=dict(data, intensity=lamp.get_editor_property("intensity"),
                             units=str(lamp.get_editor_property("intensity_units")),
                             radius=lamp.get_editor_property("attenuation_radius"),
                             emitter=lamp.get_editor_property("source_radius"),
                             rgb=[color.r,color.g,color.b],
                             shadows=lamp.get_editor_property("cast_shadows"))
        elif isinstance(actor,(ue.StaticMeshActor,ue.SkeletalMeshActor)):
            center, extent=actor.get_actor_bounds(False)
            objects[tag]=dict(data,center=xyz(center),extent=xyz(extent))
            if isinstance(actor,ue.SkeletalMeshActor):
                skeleton=actor.skeletal_mesh_component
                bones=[skeleton.get_bone_name(i) for i in range(skeleton.get_num_bones())]
                objects[tag]["bones"]={str(name):xyz(skeleton.get_socket_location(name)) for name in bones}
    return dict(lights=lights,objects=objects)


def verify_mount(actors, tagged, before):
    from daily_fixtures import hook, mount, settings
    table = tagged["dining"]
    fixtures = mount(actors, table)
    after = capture(actors, tagged)["lights"]
    names = {actor: name for name,actor in tagged.items()}
    pendant = fixtures["Dining pendant"]
    key = names.get(pendant, pendant.get_name())
    for tag, lamp in after.items():
        for prop, value in lamp.items():
            if prop == "shadows" or (tag == key and prop in ("origin","emitter")):
                continue
            if value != before["lights"][tag][prop]:
                raise ValueError((tag, prop, "photometric drift"))
    shadow = [names.get(a,a.get_name()) for a in fixtures.values()]
    if not all(after[tag]["shadows"] for tag in shadow):
        raise ValueError("Unshadowed interior fixture")
    baseline = before["objects"]["dining"]
    dest = after[key]["origin"]
    moved = ue.Transform(location=ue.Vector(2150,2750,30), rotation=ue.Rotator(yaw=90))
    rotated = xyz(hook(table, moved))
    x, y, z = [v-o for v,o in zip(dest,baseline["origin"])]
    expected = [2150-y,2750+x,30+z]
    if max(abs(a-b) for a,b in zip(expected,rotated)) > .01:
        raise ValueError(("mount drift",rotated,expected))
    if abs(after[key]["emitter"]-settings().getfloat("PendantRadiusCm")) > .01:
        raise ValueError("wrong emitter")
    return dict(count=len(shadow), pendant=key, transformed=rotated, lights=after)
def bind_fittings(contract, tagged):
    """Bind the actual assembled meshes before the shared household simulation."""
    import ctypes
    parts = {}
    for tag in ("dining","dining_east","sofa","Farmhouse_kitchen","Store_shelves","Water_closet"):
        transform = tagged[tag].static_mesh_component.get_world_transform()
        origin = ue.MathLibrary.transform_location(transform, ue.Vector())
        axis = ue.MathLibrary.transform_location(transform, ue.Vector(1,0,0)) - origin
        if abs(origin.z)>.1 or abs(axis.z)>.001:
            raise ValueError(f"Non-planar installation {tag}")
        parts[tag] = [origin.x,origin.y,axis.x,axis.y]
    data = (ctypes.c_float*24)(*(n for frame in parts.values() for n in frame))
    contract.SceneMount.argtypes = (ctypes.POINTER(ctypes.c_float),)
    if not contract.SceneMount(data):
        raise ValueError("Invalid fitted mesh axis")
    return parts
