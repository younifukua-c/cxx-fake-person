"""Recover the creek reflection and gravel verge on the original estate meshes."""
import json
import math
import os
import struct
from pathlib import Path

import unreal as ue

root = Path(os.environ["UE_PINEVEIL_OUTPUT"])
folder = "/Game/Pineveil/Manor"
assets = ue.EditorAssetLibrary
edit = ue.MaterialEditingLibrary
tools = ue.AssetToolsHelpers.get_asset_tools()
spec = json.loads((root / "meshes.json").read_text())
with (root / "Estate.glb").open("rb") as src:
    src.seek(12)
    length, kind = struct.unpack("<I4s", src.read(8))
    doc = json.loads(src.read(length))
    binary = length + 28


def draw_material(name, water=False):
    path = folder + "/Surfaces"
    m = (ue.load_asset(path + "/" + name) if assets.does_asset_exist(path + "/" + name)
         else tools.create_asset(name, path, ue.Material, ue.MaterialFactoryNew()))
    edit.delete_all_material_expressions(m)
    m.set_editor_property("two_sided", True)
    m.set_editor_property("blend_mode", ue.BlendMode.BLEND_TRANSLUCENT if water else ue.BlendMode.BLEND_MASKED)
    if water:
        m.set_editor_property("shading_model", ue.MaterialShadingModel.MSM_UNLIT)
    return m


def node(m, kind, **params):
    expression = edit.create_material_expression(m, getattr(ue, "MaterialExpression" + kind))
    for key, value in params.items():
        expression.set_editor_property(key, value)
    return expression


def sample(m, image, normal=False):
    obj = ue.load_asset(folder + "/Geometry/Estate/Textures/PineSurface" + str(image))
    sampler = ue.MaterialSamplerType.SAMPLERTYPE_NORMAL if normal else ue.MaterialSamplerType.SAMPLERTYPE_COLOR
    return node(m, "TextureSample", texture=obj, sampler_type=sampler)


def wire(src, prop):
    if not edit.connect_material_property(src, "", getattr(ue.MaterialProperty, "MP_" + prop)):
        raise RuntimeError(prop)


def function(m, title, body, size=1, **inputs):
    expr = node(m, "Custom", description=title, code=body,
                output_type=getattr(ue.CustomMaterialOutputType, "CMOT_FLOAT" + str(size)))
    for name, source in inputs.items():
        edit.add_custom_input(expr, name)
        if not edit.connect_material_expressions(source, "", expr, name):
            raise RuntimeError("Custom input " + name)
    return expr


def bake(m):
    edit.layout_material_expressions(m)
    edit.recompile_material(m)
    if not assets.save_loaded_asset(m, False):
        raise RuntimeError(m.get_name())
    return m


def creek():
    m = draw_material("M_CreekSky", True)
    sky = """
        float2 q = float2(Tex.x*412., (1.-Tex.y)*38.);
        float2 ripple = Waves.xy + float2(.21*sin(q.y*.53+q.x*.061),.14*sin(q.y*.67-q.x*.073));
        float wave = saturate(.41 + ripple.y*.95 + .38*ripple.x);
        float shadow = smoothstep(62.,130.,abs(q.x-3100.+ripple.x*17.));
        float light = .65+.34*sin(q.x*.016+q.y*.05+ripple.x*3.);
        float2 a = (q-float2(2448,935)+ripple*60.)/float2(33.,56.);
        float2 b = (q-float2(3014,773)+ripple*48.)/float2(34.,48.);
        float2 c = (q-float2(3186,943)+ripple*48.)/float2(34.,48.);
        float glow = exp(-dot(a,a))+exp(-dot(b,b))+exp(-dot(c,c));
        float3 water = float3(.013,.066,.064)+float3(.062,.128,.169)*light*wave;
        water += float3(.21,.32,.39)*pow(wave,7.)*light;
        return water*(.32+.68*shadow)+float3(1.,.45,.12)*glow*(.05+.87*wave*wave);
    """
    uv, normal = node(m, "TextureCoordinate"), sample(m, 45, True)
    wire(function(m, "Reflected pines, sky and bridge lanterns", sky, 3, Tex=uv, Waves=normal), "EMISSIVE_COLOR")
    wire(function(m, "Wave opacity", "return saturate(.79+.19*Waves.y);", Waves=normal), "OPACITY")
    return bake(m)


def trail_mask(primitive):
    # Recover the path centre and width from the exported grid. The source
    # shader's custom wheel attribute does not exist in the glTF UV channels.
    uv = doc["accessors"][primitive["attributes"]["TEXCOORD_0"]]
    view = doc["bufferViews"][uv["bufferView"]]
    with (root / "Estate.glb").open("rb") as src:
        src.seek(binary + view["byteOffset"])
        values = list(struct.iter_unpack("<ff", src.read(view["byteLength"])))
    paths = []
    for i in range(0, len(values), 17):
        pt = values[i+8]
        w = math.dist(pt, values[i])
        if not paths or math.dist(pt, paths[-1][-1][0]) > .55:
            paths.append([])
        paths[-1].append((pt, w))
    code = ["float d=2.; float2 a,b;"]
    for path in paths:
        for i in range(0, len(path)-1, 11):
            (u,v), w = path[i]
            (s,t), r = path[min(i+11,len(path)-1)]
            code.append(f"a=Tex-float2({u:.6f},{v:.6f}); b=float2({s-u:.6f},{t-v:.6f});"
                        f"d=min(d,length(a-b*saturate(dot(a,b)/dot(b,b)))/{(w+r)*.5:.5f});")
    code.append("return 1.03-d+.09*sin(Tex.x*9.)+.066*sin(Tex.y*39.)+.63*(Grit.r-.17);")
    return "\n".join(code)


def trail(name, primitive):
    m = draw_material("M_Verge_" + name)
    grit = sample(m, 47)
    uv = node(m, "TextureCoordinate")
    wire(function(m, "Moss at the verge", trail_mask(primitive), Tex=uv, Grit=grit), "OPACITY_MASK")
    wire(function(m, "Gravel", """
        float sand = saturate(dot(Grit.rgb,float3(.35,.47,.18)));
        return (.058+.47*sqrt(sand))*float3(1.09,.74,.39);
    """, 3, Grit=grit), "BASE_COLOR")
    wire(function(m, "Gravel ambient", "return float3(.014,.009,.004)*(1.+1.9*Grit.r);",
                  3, Grit=grit), "EMISSIVE_COLOR")
    wire(function(m, "Pebbles", "return normalize(float3(Bump.xy*.48,1.));", 3,
                  Bump=sample(m, 49, True)), "NORMAL")
    wire(node(m, "Constant", r=.72), "ROUGHNESS")
    return bake(m)


def submerged_trout():
    # Only the underwater mesh uses this response. Preserve the original
    # vertex-painted scale pattern and the separate eyes and fins.
    fish = ue.load_asset(spec["Brook_trout"])
    slots = fish.get_editor_property("static_materials")
    for i, slot in enumerate(slots):
        if str(slot.get_editor_property("material_slot_name")) not in ("PineFinish166", "M_SubmergedTrout"):
            continue
        m = draw_material("M_SubmergedTrout")
        m.set_editor_property("blend_mode", ue.BlendMode.BLEND_OPAQUE)
        wire(function(m, "Submerged scales", "return Scales.rgb*float3(.031,.052,.047);",
                      3, Scales=node(m, "VertexColor")), "BASE_COLOR")
        wire(node(m, "Constant", r=.79), "ROUGHNESS")
        wire(node(m, "Constant", r=.06), "SPECULAR")
        fish.set_material(i, bake(m))
        if not assets.save_loaded_asset(fish, False):
            raise RuntimeError("Unable to save trout")
        print("PINEVEIL submerged trout", i)
        return
    raise RuntimeError("Missing brook trout body slot")


submerged_trout()
for part in doc["meshes"]:
    name = part["name"]
    if name not in ("Architecture", "Mill_creek"):
        continue
    mesh = ue.load_asset(spec[name])
    slots = mesh.get_editor_property("static_materials")
    for prim in part["primitives"]:
        finish = doc["materials"][prim["material"]]
        if finish.get("alphaMode") != "BLEND":
            continue
        expected = finish["name"]
        wet = "baseColorTexture" not in finish["pbrMetallicRoughness"]
        target = "M_CreekSky" if wet else "M_Verge_" + name
        matches = [i for i,s in enumerate(slots) if str(s.get_editor_property("material_slot_name")) == expected
                   or s.get_editor_property("material_interface").get_name() in (expected, target)]
        print("PINEVEIL replacing", name, expected, matches)
        if len(matches) != 1:
            raise RuntimeError("Ambiguous material " + expected)
        material = creek() if wet else trail(name, prim)
        if mesh.get_material(matches[0]) != material:
            mesh.set_material(matches[0], material)
    if not assets.save_loaded_asset(mesh, True):
        raise RuntimeError("Unable to save " + name)

if os.getenv("UE_PINEVEIL_VIEWS"):
    import runpy
    runpy.run_path(str(Path(__file__).with_name("check_estate.py")))
