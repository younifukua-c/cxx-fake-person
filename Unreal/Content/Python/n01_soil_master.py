"""Opt-in cultivated surface for the existing outdoor asset pass. Never edits a level."""
import json
import os
from pathlib import Path

import daily_masters as masters
from daily_space import STANDARD


CACHE = Path("E:/temp/Pineveil/LivingEstate/scan-index/originals")
INDEX = Path(__file__).resolve().parents[3] / "docs/estate-scan-index.json"
SCAN = "farm_soil"
ROOT = "/Game/Pineveil/Outdoors"
MATERIAL = ROOT + "/M_CultivatedSoil"
GROUND = STANDARD["surfaces"]["Earth"]
PINS = {"diff": "MP_BASE_COLOR", "rough": "MP_ROUGHNESS", "nor_gl": "MP_NORMAL"}
SAMPLERS = {"diff": "COLOR", "rough": "MASKS", "nor_gl": "NORMAL"}


def sources(cache=CACHE):
    """Select one registered set. Never use web derivatives, other scans or partial downloads."""
    rows = json.loads(INDEX.read_text(encoding="utf-8"))
    row, = [r for r in rows if r["id"] == SCAN]
    if row["slot"] != "soil" or row["source"] != "https://polyhaven.com/a/" + SCAN:
        raise ValueError("Unexpected cultivated ground source")
    files = {}
    for channel, name in masters.MAPS.items():
        origin = row["files"][name]
        path = Path(cache) / f"{SCAN}_{channel}_8k.jpg"
        if origin["url"].rsplit("/", 1)[-1] != path.name:
            raise ValueError("Unexpected source channel " + path.name)
        files[channel] = path, origin
    return files


def headers(cache=CACHE):
    """Office-safe spot check only. Does not certify content or authorize imports."""
    sizes = {}
    for channel, (path, record) in sources(cache).items():
        with path.open("rb") as file:
            size = masters.jpeg_size(file)
            file.seek(-2, 2)
            if size != (8192, 8192) or file.tell()+2 != record["size"] or file.read(2) != b"\xff\xd9":
                raise ValueError("Invalid master header, size or end marker " + path.name)
        sizes[channel] = size, record["size"]
    return sizes


def _maps(ue, cache, create):
    from daily_surfaces import _owned, _texture

    # Validate all files and all occupied destinations before the first import.
    originals = {key: (file, masters.verify(file, row)) for key, (file, row) in sources(cache).items()}
    for file, digest in originals.values():
        existing = _owned(f"{masters.LIBRARY}/{file.stem}", ue.Texture2D, digest)
        if not create and existing is None:
            raise RuntimeError("Missing saved master " + file.stem)
    textures, report = {}, {}
    for key, (file, digest) in originals.items():
        # _texture reuses a verified package and checks compression, sRGB and green convention.
        tex = _texture(file, key, digest, masters.LIBRARY)
        if create:
            ue.SystemLibrary.execute_console_command(None, "Editor.AsyncAssetCompilationFinishAll")
        size = (tex.blueprint_get_size_x(), tex.blueprint_get_size_y())
        prop = tex.get_editor_property
        cap, bias = prop("max_texture_size"), prop("lod_bias")
        gen = str(prop("mip_gen_settings"))
        if (size != (8192, 8192) or 0 < cap < 8192 or bias != 0 or prop("never_stream")
                or "NOMIPMAPS" in gen.upper().replace("_", "")):
            raise RuntimeError(f"Check source dimensions and streaming policy for {file.stem}")
        textures[key] = tex
        report[key] = dict(path=tex.get_path_name(), sha256=digest, dimensions=size, maxSize=cap,
                           lodBias=bias, group=str(prop("lod_group")), mipGeneration=gen)
    return textures, report


def _samples(ue, mat, scan):
    """Prove the three live outputs have distinct, correctly routed maps and one XY projection."""
    edit = ue.MaterialEditingLibrary
    def inputs(item):
        return [i for i in edit.get_inputs_for_material_expression(mat, item) if i]

    found, shared = {}, None
    for key, prop in PINS.items():
        todo = [edit.get_material_property_input_node(mat, getattr(ue.MaterialProperty, prop))]
        visited, samples = set(), []
        while todo:
            node = todo.pop()
            if not node or node.get_path_name() in visited:
                continue
            visited.add(node.get_path_name())
            if isinstance(node, ue.MaterialExpressionTextureSample):
                samples.append(node)
            else:
                todo.extend(inputs(node))
        if len(samples) != 1:
            raise RuntimeError("Expected one texture on " + prop)
        sample = samples[0]
        expected = f"{masters.LIBRARY}/{scan}_{key}_8k"
        sampler = getattr(ue.MaterialSamplerType, "SAMPLERTYPE_" + SAMPLERS[key])
        if (not sample.get_path_name().startswith(mat.get_path_name() + ":")
                or sample.get_editor_property("sampler_type") != sampler
                or sample.get_editor_property("texture").get_path_name().split(".")[0] != expected):
            raise RuntimeError("Wrong material input for " + prop)
        coords, = inputs(sample)
        code = f"return WorldCm.xy / {GROUND['projectionCm']}.0;"
        if (not isinstance(coords, ue.MaterialExpressionCustom) or coords.get_editor_property("code") != code
                or (shared is not None and shared != coords)):
            raise RuntimeError("Ground projection mismatch on " + prop)
        world, = inputs(coords)
        if not isinstance(world, ue.MaterialExpressionWorldPosition):
            raise RuntimeError("Expected world coordinates")
        shared, found[key] = coords, sample
    return found


def cultivated_soil(film_graph, verify_maps, cache=CACHE):
    """Call explicitly from outdoor_assets after soil(), with its existing graph and package checks."""
    mode = os.environ.get("PINEVEIL_OUTDOOR_MODE")
    if mode not in ("Assets", "Check"):
        raise RuntimeError("Use the outdoor asset pass")
    import unreal as ue
    from daily_surfaces import _owned, _save

    if "-run=pythonscript" not in ue.SystemLibrary.get_command_line().lower().split():
        raise RuntimeError("Isolated commandlet required")
    create = mode == "Assets"
    dry = ue.load_asset(masters.LIBRARY + "/M_Earth_0")
    base_stamp = "PBR1:Earth_0:rain-film-1"
    base = _owned(ROOT + "/M_Litter", ue.Material, base_stamp)
    if not base or not dry:
        raise RuntimeError("Verified outdoor master required")
    channels = tuple(getattr(ue.MaterialProperty, p) for p in PINS.values())
    film_graph(base, dry, channels)
    _samples(ue, base, GROUND["scan"])
    textures, report = _maps(ue, cache, create)
    stamp = base_stamp + ":" + SCAN + ":" + ":".join(report[k]["sha256"] for k in PINS)
    mat = _owned(MATERIAL, ue.Material, stamp)
    new = mat is None
    if new:
        if not create:
            raise RuntimeError("Missing saved cultivated material")
        tools = ue.AssetToolsHelpers.get_asset_tools()
        mat = tools.duplicate_asset(MATERIAL.rsplit("/", 1)[1], ROOT, base)
        if not mat or mat.get_path_name().split(".")[0] != MATERIAL:
            raise RuntimeError("Could not isolate the cultivated surface")
        for key, sample in _samples(ue, mat, GROUND["scan"]).items():
            sample.set_editor_property("texture", textures[key])
    _samples(ue, mat, SCAN)
    graph = film_graph(mat, dry, channels)
    if new:
        _save(mat, stamp)
    verify_maps(mat, textures.values())
    return dict(material=MATERIAL, projectionCm=GROUND["projectionCm"], textures=report,
                graph=graph, residentMips=None, rendered=False)
