"""Editor preview of an actor-side reach. No level, socket or object writes."""
import hashlib
import json
import math
from pathlib import Path
import shlex
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from daily_motion import option, publish
from subject_catalog import CAST, role_arg
from subject_motion import check_bind, check_reference


def hand_offsets(sockets):
    """Object frame relative to each participating wrist, in cm and quaternion XYZW."""
    offsets = {}
    for side, socket in sockets.items():
        pos, rot = socket["at"], socket["rotation"]
        if (len(pos) != 3 or len(rot) != 4
                or any(type(v) not in (int, float) or not math.isfinite(v) for v in (*pos, *rot))
                or abs(math.hypot(*rot)-1) > .00001):
            raise ValueError("Invalid object transform for hand_"+side)
        for key, value in zip(("X","Y","Z","QX","QY","QZ","QW"), (*pos, *rot), strict=True):
            offsets[f"PV_objectInHand_{side}_{key}"] = float(value)
    return offsets


def read_motion(filename, role):
    source = Path(filename).read_bytes()
    data = json.loads(source)
    body = CAST[role].get("body_dna_sha256")
    if (not body or data.get("schema") != 1 or data.get("status") != "ready"
            or data["clip"]["body"] != body):
        raise ValueError("Need a reachable take for this exact body")
    clip = data["clip"]
    hands = data["sides"]
    if (clip["units"] != "cm" or clip["fps"] != 60 or clip["mode"] != data["mode"]
            or not isinstance(hands, list) or len(set(hands)) != len(hands)
            or set(clip["sockets"]) != set(hands) or not set(hands) <= {"l", "r"}
            or (clip["mode"], len(hands)) not in (("walls", 2), ("handle", 1))):
        raise ValueError("Incompatible body, clock or grasp")
    tracks = {"pelvis", *(f"spine_{i:02}" for i in range(1,6))}
    if "state" in data:
        state = data["state"]
        if state["identity"] != CAST[role]["asset"] or state["body"]["dna"] != body:
            raise ValueError("Wrong identity or stale body")
        tracks.update(("neck_01", "neck_02", "head"))
    tracks.update(part+"_"+s for s in ("l","r") for part in ("upperarm","lowerarm","hand"))
    tracks.update(part+"_01_"+s for s in hands for part in ("thumb","index","middle","ring","pinky"))
    reference = data["reference"]
    if set(reference) != tracks:
        raise ValueError("Unexpected channels")
    check_reference(reference)
    keys = {bone: [] for bone in reference}
    frames, steps = clip["frames"], clip["ticks"]
    order = [steps[k] for k in ("engage","hold","raised","lower","placed","release","end")]
    if (any(type(t) is not int for t in order) or order != sorted(set(order))
            or order[0] <= 0 or order[-1] != len(frames)-1 or frames[0] != frames[-1]):
        raise ValueError("Missing grip phases or unclosed take")
    curves = {name: [] for name in ("PV_grip","PV_attached","PV_cupX","PV_cupY","PV_cupZ","PV_cupYawRad")}
    for i, frame in enumerate(frames):
        if set(frame["bones"]) != tracks:
            raise ValueError("Unexpected bone tracks at frame "+str(i))
        attached = steps["hold"] <= i < steps["placed"]
        if (attached != frame["held"] or not 0 <= frame["pressure"] <= 1
                or (attached and frame["pressure"] != 1)
                or (not attached and frame["at"] != frames[0]["at"])):
            raise ValueError("Object moved without contact")
        values = [frame["pressure"], int(attached), *frame["at"], clip["yaw"]]
        for name, value in zip(curves, values, strict=True):
            if not math.isfinite(value):
                raise ValueError("Invalid marker "+name)
            curves[name].append(value)
        for bone, samples in keys.items():
            row = frame["bones"][bone]
            if (len(row) != 7 or not all(map(math.isfinite,row)) or abs(math.hypot(*row[3:])-1) > .00001
                    or bone != "pelvis" and math.dist(row[:3], reference[bone][:3]) > .0001):
                raise ValueError("Invalid parent-local key at "+bone)
            if samples and sum(a*b for a,b in zip(samples[-1][3:],row[3:])) < 0:
                row = row[:3]+[-x for x in row[3:]]
            samples.append(row)
    name = "AS_"+CAST[role]["asset"]+"_reach_"+hashlib.sha256(source).hexdigest()[:12]
    # Keep one transform per wrist on this sequence, never on the shared skeleton.
    curves.update(hand_offsets(clip["sockets"]))
    return name, reference, keys, curves


def attach(ue):
    from subject_binding import bindings
    command = ue.SystemLibrary.get_command_line()
    args = shlex.split(command, posix=False)
    role = role_arg(command)
    if not role:
        raise ValueError("Choose -PineveilRole")
    name, reference, keys, curves = read_motion(option(args, "-PineveilMotion="), role)
    subject = bindings((role,))["subjects"][role]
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
        asset, _, tracks, markers = read_motion(sys.argv[1], sys.argv[2])
        print(asset, len(tracks), "tracks,", len(markers), "curves,", len(tracks["pelvis"]), "keys")
    else:
        attach(unreal)
