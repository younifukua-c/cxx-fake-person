"""Import one household source take into a new editor-only Animation Sequence.

All bone transforms are parent local, in UE cm. Root, helper bones and
garment attachments inherit the Table reference skeleton. Float curves
keep furniture and prop targets in the clip's reference frame.
"""
import json
import math
from pathlib import Path
import shlex
import sys


SOURCE = "9106952c0a25c597bae2e66e8741916238254fc3f5083f4b66f58f3799846d8f"
OUTPUT = "/Game/Developers/Pineveil/Actions"
LIMBS = ("UpperArm", "Elbow", "Hand", "Index", "Middle", "Ring",
         "Little", "Thumb", "Thigh", "Shin", "Ankle", "Boot")
BONES = ("Motion", "Body", "Hips", "Chest", "Head",
         *(part+"_"+side for side in ("R", "L") for part in LIMBS))
MARKERS = {"chair": ("chair", "weight"),
           "meal": ("chair", "weight", "dish", "dishRotation", "tip", "shaft", "handle",
                    "shaftRadius", "handleRadius", "lift"),
           "bed": ("recline",),
           "wash": ("tap", "water", "flow", "scrub")}
MARKERS["dine"] = MARKERS["meal"] + ("grip",)
SCALARS = ("weight", "recline", "lift", "shaftRadius", "handleRadius", "grip", "flow", "scrub")


def marker_curves(frames, name):
    """Each coordinate is keyed alongside the pose. Preserve quaternion continuity."""
    curves = {}
    for marker in MARKERS[name]:
        axes = "XYZW" if marker == "dishRotation" else "XYZ"
        if marker in SCALARS:
            axes = [""]
        samples = []
        for row in frames:
            raw = row["marks"][marker]
            values = [raw] if len(axes) == 1 else raw
            if len(values) != len(axes) or not all(map(math.isfinite, values)):
                raise ValueError("Invalid source marker "+marker)
            if marker == "dishRotation":
                if abs(math.hypot(*values)-1) > .00001:
                    raise ValueError("Invalid dish orientation")
                if samples and sum(x*y for x, y in zip(samples[-1], values)) < 0:
                    values = [-x for x in values]
            samples.append(values)
        for i, suffix in enumerate(axes):
            curves["PV_"+marker+suffix] = [s[i] for s in samples]
    return curves


def check_phases(clip, name):
    """Only fixture motion is keyed here. Hygiene and needs stay in ManorSession."""
    order = {"bed": ("landed", "rise"), "chair": ("landed", "rise"),
             "wash": ("arrive", "open", "close", "exit"),
             "dine": ("landed", "grasp", "lift", "eat", "returned", "placed", "release", "rise")}
    frames = clip["frames"]
    ticks = [0, *(clip[k] for k in order.get(name, ())), len(frames)-1]
    if any(type(i) is not int or i >= j for i, j in zip(ticks, ticks[1:])):
        raise ValueError("Incomplete take or phases out of order")
    for i, row in enumerate(frames):
        marks = row["marks"]
        if name == "wash":
            if marks["flow"] != int(clip["open"] <= i < clip["close"]) or not 0 <= marks["scrub"] <= marks["flow"]:
                raise ValueError(f"Water timing at {i}")
            if any(marks[k] != frames[0]["marks"][k] for k in ("tap", "water")):
                raise ValueError(f"Moving fixture at {i}")
        elif name == "dine":
            if clip["grasp"] <= i <= clip["release"] and marks["grip"] != 1:
                raise ValueError(f"Missing utensil grip at {i}")
            if i <= clip["lift"] or i >= clip["placed"]:
                if marks["dish"] != frames[0]["marks"]["dish"]:
                    raise ValueError(f"Unsupported bowl at {i}")
            if i <= clip["grasp"] or i >= clip["release"]:
                if any(marks[k] != frames[0]["marks"][k] for k in ("tip", "shaft", "handle")):
                    raise ValueError(f"Unsupported spoon at {i}")


def tracks(path, name):
    """Resolve exactly one take. Keep the short arc across quaternion sign flips."""
    data = json.loads(Path(path).read_text(encoding="utf-8-sig"))
    if (data.get("hash") != SOURCE or data.get("role") != "father"
            or data.get("units") != "cm" or data.get("fps") != 60
            or name not in MARKERS):
        raise ValueError("Expected a father Table source in UE centimetres at 60 Hz")
    clip = data["clips"][name]
    return local_tracks(clip, name, BONES)


def local_tracks(clip, name, names):
    frames = clip["frames"]
    keys = {bone: [] for bone in names}
    check_phases(clip, name)
    for i, frame in enumerate(frames):
        if frame["bones"].keys() != keys.keys():
            raise ValueError(f"Wrong skeleton at {i}")
        for bone, samples in keys.items():
            row = frame["bones"][bone]
            q = row[3:]
            if len(row) != 7 or not all(map(math.isfinite, row)) or abs(math.hypot(*q)-1) > .00001:
                raise ValueError(f"Invalid local transform at {bone} {i}")
            if samples and sum(x*y for x, y in zip(samples[-1][3:], q)) < 0:
                row = row[:3]+[-x for x in q]
            samples.append(row)
    return keys, marker_curves(frames, name)


def write_keys(ue, sequence, keys, curves):
    """The native AnimSequenceFactory initializes an empty data model."""
    controller = sequence.get_editor_property("controller")
    count = len(next(iter(keys.values())))
    controller.open_bracket("Pineveil household source", False)
    try:
        controller.set_frame_rate(ue.FrameRate(60, 1), False)
        controller.set_number_of_frames(ue.FrameNumber(count-1), False)
        for bone, samples in keys.items():
            positions = [ue.Vector(*s[:3]) for s in samples]
            rotations = [ue.Quat(*s[3:]) for s in samples]
            scales = [ue.Vector(1, 1, 1)]*count
            if not controller.add_bone_curve(bone, False):
                raise RuntimeError("Failed to add "+bone)
            if not controller.set_bone_track_keys(bone, positions, rotations, scales, False):
                raise RuntimeError("Failed to key "+bone)
        api = ue.AnimationLibrary
        times = [i/60 for i in range(count)]
        for name, values in curves.items():
            api.add_curve(sequence, name)
            # Scalars are clip constants. Sample these on the source, not the blended pose.
            if isinstance(values, float):
                api.add_float_curve_keys(sequence, name, [0.0], [values])
            else:
                api.add_float_curve_keys(sequence, name, times, values)
    finally:
        controller.close_bracket(False)


def read_back(ue, sequence, keys, curves):
    count = len(next(iter(keys.values())))
    data = sequence.get_editor_property("data_model_interface")
    if count < 2 or data.get_number_of_keys() != count or not abs(sequence.get_play_length()-(count-1)/60) < .0001:
        raise RuntimeError("Wrong number of frames or frame rate")
    names = ue.AnimationLibrary.get_animation_curve_names(sequence, ue.RawCurveTrackTypes.RCT_FLOAT)
    for actual, expected in ((data.get_bone_track_names(), keys), (names, curves)):
        if sorted(str(name).casefold() for name in actual) != sorted(name.casefold() for name in expected):
            raise RuntimeError("Unexpected animation tracks or curves")
    for name, samples in curves.items():
        times, values = ue.AnimationLibrary.get_float_keys(sequence, name)
        expected = 1 if isinstance(samples, float) else count
        if isinstance(samples, float):
            samples = [samples]
        if len(samples) != expected or len(values) != expected or len(times) != expected or any(
                not (abs(times[i]-i/60) < .00001 and abs(values[i]-samples[i]) < .0001) for i in range(expected)):
            raise RuntimeError("UE changed the frame or value of "+name)
    api = ue.AnimPoseExtensions
    options = ue.AnimPoseEvaluationOptions()
    options.should_retarget = False
    for i in range(count):
        pose = api.get_anim_pose_at_frame(sequence, i, options)
        for bone, samples in keys.items():
            actual = api.get_bone_pose(pose, bone, ue.AnimPoseSpaces.LOCAL)
            p, q, s = actual.translation, actual.rotation, actual.scale3d
            src = samples[i]
            dot = sum(x*y for x, y in zip((q.x, q.y, q.z, q.w), src[3:]))
            if not (math.dist(src[:3], (p.x, p.y, p.z)) < .01 and abs(abs(dot)-1) < .00001
                    and math.dist((1, 1, 1), (s.x, s.y, s.z)) < .0001):
                raise RuntimeError(f"Unexpected {bone} key {i} in {sequence.get_path_name()}")


def option(args, prefix):
    found = [a.removeprefix(prefix).strip('"') for a in args if a.startswith(prefix)]
    if len(found) != 1 or not found[0]:
        raise ValueError("Specify exactly one "+prefix)
    return found[0]


def import_source(ue):
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from table_carry import BASE
    args = shlex.split(ue.SystemLibrary.get_command_line(), posix=False)
    name = option(args, "-PineveilDaily=")
    keys, curves = tracks(option(args, "-PineveilMotion="), name)
    lib = ue.EditorAssetLibrary
    source = lib.load_asset(BASE+"Table_Anim")
    skeleton = lib.load_asset(BASE+"Table_Skeleton")
    if not skeleton or not isinstance(source, ue.AnimSequence) or source.get_editor_property("skeleton") != skeleton:
        raise RuntimeError("Missing Dusk source skeleton or mismatched animation")
    model = source.get_editor_property("data_model_interface")
    names = {str(n).lower() for n in model.get_bone_track_names()}
    if any(k.lower() not in names for k in keys) or SOURCE[:12] not in BASE:
        raise RuntimeError("Table source tracks do not match the captured rig")
    publish(ue, args, "AS_Table_"+name, skeleton, keys, curves)


def publish(ue, args, asset_name, skeleton, keys, curves):
    if "-PineveilCreateApproved" in args:
        raise ValueError("Use subject_release.py for approved sources")
    if "-PineveilCreateDaily" not in args:
        ue.log(f"PINEVEIL {asset_name} {len(next(iter(keys.values())))} samples, no writes")
        return
    if "-PineveilCheckOnly" in args:
        raise ValueError("Cannot create a take in check mode")
    save_sequence(ue, OUTPUT, asset_name, skeleton, keys, curves)


def save_sequence(ue, folder, asset_name, skeleton, keys, curves):
    """Same verified writer for preview and explicitly approved source imports."""
    lib = ue.EditorAssetLibrary
    path = folder+"/"+asset_name
    if lib.does_asset_exist(path):
        raise RuntimeError("Preserving "+path)
    factory = ue.AnimSequenceFactory()
    factory.set_editor_property("target_skeleton", skeleton)
    tool = ue.AssetToolsHelpers.get_asset_tools()
    sequence = tool.create_asset(asset_name, folder, ue.AnimSequence, factory)
    if (not sequence or sequence.get_path_name() != path+"."+asset_name
            or sequence.get_editor_property("skeleton") != skeleton):
        raise RuntimeError("Could not create "+path)
    write_keys(ue, sequence, keys, curves)
    read_back(ue, sequence, keys, curves)
    if not lib.save_loaded_asset(sequence, only_if_is_dirty=False):
        raise RuntimeError("Could not save "+path)
    ue.log("PINEVEIL animation source "+path)


if __name__ == "__main__":
    try:
        import unreal
    except ModuleNotFoundError as error:
        if error.name != "unreal":
            raise
        sources = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))["clips"]
        if not sources:
            raise ValueError("Expected at least one source")
        for take in sources:
            channels, curves = tracks(sys.argv[1], take)
            print(take, len(channels), "bones,", len(curves), "curves,", len(channels["Motion"]), "keys")
    else:
        import_source(unreal)
