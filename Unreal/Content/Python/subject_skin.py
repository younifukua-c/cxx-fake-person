"""Read skin inputs and reference joints from the existing assembly. No asset edits."""
import math
import re


# Inspect both standard and VT variants. A template pin may be inactive in a cooked permutation.
SURFACE = re.compile(r"base.?colou?r|normal|cavity|srmf|scatter|micro|rough|wrinkle|animated|iris|sclera|teeth|gum|lip", re.I)
SWITCH = {"use animated maps", "use delta maps", "use micro skin details", "use baked material",
          "use scalability", "use virtual texture", "use vt", "use scalable normals"}


def surface_inputs(ue, material):
    if not isinstance(material, ue.MaterialInstanceConstant):
        return {"status": "not_constant_instance"}
    editor = ue.MaterialEditingLibrary
    textures = []
    for key in editor.get_texture_parameter_names(material):
        if not SURFACE.search(str(key)):
            continue
        tex = editor.get_material_instance_texture_parameter_value(material, key)
        entry = dict(pin=str(key), path=tex.get_path_name() if tex else None)
        if isinstance(tex, ue.Texture2D):
            entry.update(size=[tex.blueprint_get_size_x(), tex.blueprint_get_size_y()],
                         srgb=tex.get_editor_property("srgb"),
                         compression=str(tex.get_editor_property("compression_settings")))
        textures.append(entry)
    # The library exposes names without layer indices. Keep the global reads as hints only.
    switches = {str(k): editor.get_material_instance_static_switch_parameter_value(material, k)
                for k in editor.get_static_switch_parameter_names(material) if str(k).casefold() in SWITCH}
    return dict(status="template", textures=textures, global_switch_hints=switches)


def face_reference(ue, face, body):
    """Use within-mesh lengths so different Face and Body component origins cannot fake a gap."""
    names = {}
    for i in range(face.get_num_bones()):
        bone = str(face.get_bone_name(i))
        names[bone.casefold()] = bone
    mesh = face.get_skeletal_mesh_asset()
    reader = ue.get_editor_subsystem(ue.SkeletalMeshEditorSubsystem)
    points, missing = {}, []
    for bone in ("neck_01", "head", "facial_c_facialroot", "facial_c_jaw", "facial_l_eye", "facial_r_eye"):
        if bone not in names:
            missing.append(bone)
            continue
        p = reader.get_reference_pose_bone_transform(mesh, names[bone], True).translation
        point = [p.x, p.y, p.z]
        if not all(map(math.isfinite, point)):
            raise ValueError("Invalid Face reference joint " + bone)
        points[bone] = point
    spans = {}
    for key, a, b in (("neck_to_head", "neck_01", "head"), ("eyes", "facial_l_eye", "facial_r_eye"),
                      ("head_to_jaw", "head", "facial_c_jaw")):
        if a in points and b in points:
            spans[key] = math.dist(points[a], points[b])
    return dict(face_joints_cm=points, missing=missing, face_spans_cm=spans,
                body_neck_to_head_cm=body["reference_cm"]["neck_to_head"])


def skin_report(ue, source, parts, body, face):
    model = ue.EditorAssetLibrary.load_asset(source)
    if not model or model.get_path_name().split(".")[0] != source:
        raise RuntimeError("Missing original skin source " + source)
    skin = model.skin_settings.skin
    inputs = dict(u=skin.u, v=skin.v, roughness_multiplier=skin.roughness,
                  face_index=skin.face_texture_index, body_index=skin.body_texture_index)
    eyes = model.eyes_settings
    for side, eye in (("left", eyes.eye_left), ("right", eyes.eye_right)):
        iris = eye.iris
        inputs[side] = dict(pattern=str(iris.iris_pattern), rotation=iris.iris_rotation,
                            primary=[iris.primary_color_u, iris.primary_color_v],
                            secondary=[iris.secondary_color_u, iris.secondary_color_v],
                            blend=iris.color_blend, limbus=iris.limbal_ring_size)
    # Reuse exact paths in parts[component].materials. Do not infer skin from a slot number.
    materials = {}
    for row in (body, face):
        component = parts[row["name"]]
        for i, slot in enumerate(row["materials"]):
            mat = component.get_material(i)
            if not mat or mat.get_path_name() != slot["material"]:
                raise RuntimeError("Changed material during binding review " + slot["slot"])
            if slot["material"] not in materials:
                materials[slot["material"]] = surface_inputs(ue, mat)
    return dict(source=inputs, materials=materials, reference=face_reference(ue, parts[face["name"]], body))
