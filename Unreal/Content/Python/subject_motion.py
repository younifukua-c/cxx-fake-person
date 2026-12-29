"""Attach local body tracks only to the matching assembled household mesh."""
import json
import math
from pathlib import Path
import shlex
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from daily_motion import OUTPUT, SOURCE, local_tracks, option, publish
from subject_catalog import CAST, garment_source, role_arg


CHAIR = ("pelvis", *(f"spine_{i:02}" for i in range(1, 6)), "neck_01", "neck_02", "head",
         *(part+"_"+side for side in ("l", "r")
           for part in ("upperarm", "lowerarm", "hand", "thigh", "calf", "foot")))
CAPTURE = "8584982a0b88708a69351d616fcabb951f0d10357f6fe955b27e6684e2dad002"
FITTED = {"chair_boots": ("footwear",), "chair_dressed": ("footwear", "trousers"),
          "chair_layered": ("footwear", "trousers", "outerwear")}


def motion_source(role, action="chair"):
    if action not in ("chair", *FITTED) or action not in CAST[role].get("review_motion", {}):
        raise ValueError("Missing fitted action for this role")
    name = "AS_"+CAST[role]["asset"]+"_"+action+".json"
    return Path(__file__).resolve().parents[2]/"MotionSources"/name


def check_reference(reference):
    for bone, ref in reference.items():
        if (len(ref) != 7 or any(type(x) not in (int, float) or not math.isfinite(x) for x in ref)
                or abs(math.hypot(*ref[3:])-1) > .00001):
            raise ValueError("Invalid reference "+bone)


def load_motion(path, role):
    data = json.loads(Path(path).read_text(encoding="utf-8-sig"))
    spec = CAST[role]
    if (data.get("schema") != 1 or data.get("role") != role or data.get("hash") != SOURCE
            or data.get("capture") != CAPTURE or data.get("fps") != 60 or data.get("units") != "cm"
            or not spec.get("body_dna_sha256") or data.get("body") != spec["body_dna_sha256"]
            or set(data["reference"]) != set(CHAIR) or set(data["clips"]) != {"chair"}):
        raise ValueError("Expected a chair motion for the selected body")
    worn = {key for group in FITTED.values() for key in group if key in data}
    action = next((key for key, items in FITTED.items() if set(items) == worn), "chair")
    if worn and action == "chair":
        raise ValueError("Unknown fitting combination")
    for category in FITTED.get(action, ()):
        item = garment_source(role, category)
        if not item or data[category] != item:
            raise ValueError("Use the measured "+category)
    name = "AS_"+spec["asset"]+"_"+action
    if spec.get("review_motion", {}).get(action) != OUTPUT+"/"+name:
        raise ValueError("Fitting and motion destinations differ")
    clip = data["clips"]["chair"]
    keys, curves = local_tracks(clip, "chair", CHAIR)
    if any(any(curves["PV_chair"+ax]) for ax in "XYZ"):
        raise ValueError("The current chair must remain stationary")
    check_reference(data["reference"])
    for bone, samples in keys.items():
        ref = data["reference"][bone]
        if bone != "pelvis" and any(math.dist(s[:3], ref[:3]) > .0001 for s in samples):
            raise ValueError("Limb length changed at "+bone)
    return name, data["reference"], keys, curves


def check_bind(reader, mesh, reference):
    """Reject a different body even if it shares the MetaHuman skeleton asset."""
    for bone, row in dict(root=[0, 0, 0, 0, 0, 0, 1], **reference).items():
        tr = reader.get_reference_pose_bone_transform(mesh, bone, False)
        p, q, s = tr.translation, tr.rotation, tr.scale3d
        dot = sum(a*b for a, b in zip(row[3:], (q.x, q.y, q.z, q.w)))
        if not (math.dist(row[:3], (p.x, p.y, p.z)) < .1 and math.isclose(abs(dot), 1, abs_tol=1e-6)
                and math.dist((1, 1, 1), (s.x, s.y, s.z)) < .001):
            raise ValueError("Re-fit required for reference joint "+bone)


def check_footwear(subject, action="chair_boots"):
    """Require the measured pair and each layer used for contact."""
    role = subject["role"]
    for category in FITTED[action]:
        parts = subject["game"]["clothing"].get(category, [])
        # The binding report stores one component name per garment and
        # a list for footwear, which can also be two separate meshes.
        if isinstance(parts, str):
            parts = [parts]
        expected = CAST[role].get(category+"_source", {}).get("file")
        if not expected or len(parts) != 1 or parts[0] not in subject["parts"]:
            raise ValueError("Need the assembled "+category)
        part = subject["parts"][parts[0]]
        if (part.get("fit", {}).get("status") != "aligned" or part["skin"]["status"] != "read"
                or part["mesh"].rsplit(".", 1)[-1] != Path(expected).stem):
            raise ValueError("Check mesh, joints and weights for "+category)


def attach(ue):
    from subject_binding import bindings
    command = ue.SystemLibrary.get_command_line()
    args = shlex.split(command, posix=False)
    role = role_arg(command)
    action = option(args, "-PineveilDaily=")
    if not role:
        raise ValueError("Select a role")
    name, reference, keys, curves = load_motion(motion_source(role, action), role)
    if name != "AS_"+CAST[role]["asset"]+"_"+action:
        raise ValueError("Wrong motion variant")
    subject = bindings((role,))["subjects"][role]
    if action in FITTED:
        check_footwear(subject, action)
    elif subject["game"]["clothing"].get("footwear"):
        raise ValueError("The bare-foot take does not account for shoes")
    mesh = ue.EditorAssetLibrary.load_asset(subject["body_mesh"])
    skeleton = mesh.get_editor_property("skeleton")
    if not skeleton or skeleton.get_path_name() != subject["body_skeleton"]:
        raise RuntimeError("Missing body skeleton")
    check_bind(ue.get_editor_subsystem(ue.SkeletalMeshEditorSubsystem), mesh, reference)
    publish(ue, args, name, skeleton, keys, curves)


if __name__ == "__main__":
    try:
        import unreal
    except ModuleNotFoundError as error:
        if error.name != "unreal":
            raise
        asset, _, tracks, markers = load_motion(sys.argv[1], sys.argv[2])
        print(asset, len(tracks), "tracks,", len(markers), "curves,", len(tracks["pelvis"]), "keys")
    else:
        attach(unreal)
