"""Optional animation-only carry layer for the existing Dusk Table skeleton.

This asset is sampled by stride frame or held pose, never played from start
to finish. The cup sections on this same rig must be visible while carrying.
It is not an MH clip. No mesh, actor, existing take or level is edited.
"""
import math
import unreal as ue

BASE = "/Game/Pineveil/Preview/Table_9106952c0a25/Table/SkeletalMeshes/"
OUTPUT = "/Game/Pineveil/Preview/Actions/Table_Carry"
MID_STEP, REST, GRIP = 19, 72, 115
# Dusk samples the first step at 6 and the loop through frame 34.73.
STRIDE = range(6, 36)
FINGERS = ("Thumb_R", "Index_R", "Middle_R", "Ring_R", "Little_R")
ARM = ("UpperArm_R", "Elbow_R", "Hand_R")
CUP = "EnamelCup"
CHAIN = (*ARM, *FINGERS, CUP)
SAMPLES = (*STRIDE, GRIP)
# Table only. Calibrated against its enamel loop and all five finger surfaces.
# Angles turn around the upright mug axis in UE, not each joint's arbitrary local Z.
WRAP = dict(zip(FINGERS, (-49.8, -17., -17., -13., -1.4)))
TABLE_SCALE = .88


def carry_rotations(local, walk, held, target, step):
    """Counter-rotate only the wrist while the loaded arm swings."""
    # Transfer the elbow's variation, not the near-straight empty-hand pose.
    elbow = held["Elbow_R"] * step["Elbow_R"].inversed() * walk["Elbow_R"]
    pose = dict(UpperArm_R=ue.MathLibrary.quat_slerp(held["UpperArm_R"], walk["UpperArm_R"], .15),
                Elbow_R=ue.MathLibrary.quat_slerp(held["Elbow_R"], elbow, .12))
    # Steer the loaded shoulder towards the held wrist in body space. Leave
    # part of the sway in the hand and never stretch or translate a limb.
    shoulder = local["UpperArm_R"].translation
    wrist, _ = hand_in_chest(local, {**pose, "Hand_R": held["Hand_R"]})
    goal = walk["ChestInBody"].inversed().rotate_vector(target-walk["ChestOffset"])
    steer = ue.MathLibrary.quat_find_between_vectors(wrist-shoulder, goal-shoulder)
    arm = pose["UpperArm_R"]
    pose["UpperArm_R"] = ue.MathLibrary.quat_slerp(arm, steer * arm, .45)
    # Express the grip in the yaw-corrected body frame. Counter-rotate the
    # wrist alone so gait and the free arm retain the original performance.
    aim = held["ChestInBody"] * held["UpperArm_R"] * held["Elbow_R"] * held["Hand_R"]
    parent = walk["ChestInBody"] * pose["UpperArm_R"] * pose["Elbow_R"]
    pose["Hand_R"] = parent.inversed() * aim
    return pose


def hand_in_chest(local, turns):
    pos, rot = local[ARM[0]].translation, turns[ARM[0]]
    for bone in ARM[1:]:
        pos = pos + rot.rotate_vector(local[bone].translation)
        rot = rot * turns[bone]
    return pos, rot


def around(axis, degrees):
    half = math.radians(degrees) / 2
    s = math.sin(half)
    return ue.Quat(axis.x*s, axis.y*s, axis.z*s, math.cos(half))


def grip_fit(rest, local, held):
    """Derive the socket in the actual import basis, including the cup's baked turn."""
    pos, rot = hand_in_chest(local, held)
    inverse = held[CUP].inversed()
    wrist = inverse.rotate_vector(pos - local[CUP].translation)
    up = rest["CupInWorld"].inversed().rotate_vector(ue.Vector(0, 0, 1))
    axial = wrist.dot(up)
    radial = wrist - up * axial
    radius = math.sqrt(radial.dot(radial))
    if abs(radius*TABLE_SCALE - 10.41) > .08 or abs(axial*TABLE_SCALE - 3.83) > .08:
        raise RuntimeError("Unexpected Table wrist scale, hierarchy or axis")
    radial = radial * (1/radius)
    # Measured displacement in scene cm, radial, tangential and axial. Bring
    # the four fingertips clear of the wall and oppose them with the thumb.
    delta = radial * .296 - up.cross(radial) * 1.981 + up * .5
    wrap = inverse * rot
    axis = wrap.inversed().rotate_vector(up)
    fingers = {name: around(axis, angle) * held[name] for name, angle in WRAP.items()}
    return wrist + delta * (1/TABLE_SCALE), around(up, 3.75) * wrap, fingers


def read_frame(clip, frame):
    api = ue.AnimPoseExtensions
    options = ue.AnimPoseEvaluationOptions()
    options.should_retarget = False
    sample = api.get_anim_pose_at_frame(clip, frame, options)
    local = {key: api.get_bone_pose(sample, key, ue.AnimPoseSpaces.LOCAL) for key in CHAIN}
    turns = {key: transform.rotation for key, transform in local.items()}
    chest = api.get_bone_pose(sample, "Chest", ue.AnimPoseSpaces.WORLD)
    body = api.get_bone_pose(sample, "Body", ue.AnimPoseSpaces.WORLD)
    turns["ChestInBody"] = body.rotation.inversed() * chest.rotation
    turns["ChestOffset"] = body.rotation.inversed().rotate_vector(chest.translation-body.translation)
    turns["CupInWorld"] = chest.rotation * turns[CUP]
    return local, turns


def tracks(clip, strides=STRIDE):
    model = clip.get_editor_property("data_model_interface")
    count = model.get_number_of_keys()
    names = {str(n).lower() for n in model.get_bone_track_names()}
    if count != 271 or abs(clip.get_play_length() - 9) > .001:
        raise RuntimeError("Unexpected take length")
    if any(k.lower() not in names for k in (*CHAIN, "Chest", "Body")):
        raise RuntimeError("Expected the original Table animation tracks")
    result = {name: ([], [], []) for name in CHAIN}
    held_local, held = read_frame(clip, GRIP)
    _, step = read_frame(clip, MID_STEP)
    _, rest = read_frame(clip, REST)
    offset, wrap, fingers = grip_fit(rest, held_local, held)
    target = held["ChestOffset"] + held["ChestInBody"].rotate_vector(hand_in_chest(held_local, held)[0])
    for frame in range(count):
        local, turns = read_frame(clip, frame)
        mug = local[CUP].translation
        if frame in strides:
            turns = carry_rotations(local, turns, held, target, step)
        if frame in strides or frame == GRIP:
            turns.update(fingers)
            pos, rot = hand_in_chest(local, turns)
            turns[CUP] = rot * wrap.inversed()
            mug = pos - turns[CUP].rotate_vector(offset)
        for key, (positions, rotations, scales) in result.items():
            positions.append(mug if key == CUP else local[key].translation)
            rotations.append(turns[key])
            scales.append(local[key].scale3d)
    return result


def apply(variant, keys, samples=SAMPLES):
    controller = variant.get_editor_property("controller")
    controller.open_bracket("Carry enamel cup", False)
    try:
        for key, values in keys.items():
            if not controller.set_bone_track_keys(key, *values, False):
                raise RuntimeError("Cannot update " + key)
    finally:
        controller.close_bracket(False)
    for frame in samples:
        local, turns = read_frame(variant, frame)
        error = local[CUP].translation - keys[CUP][0][frame]
        if not error.dot(error) <= .005**2:
            raise RuntimeError(f"Unverified cup position at {frame}")
        for bone in CHAIN:
            q, target = turns[bone], keys[bone][1][frame]
            dot = abs(q.x*target.x + q.y*target.y + q.z*target.z + q.w*target.w)
            if not math.isfinite(dot) or abs(1-dot) > .00001:
                raise RuntimeError(f"Unverified {bone} key at {frame}")


def generate(builder, samples, output, write_flag):
    lib = ue.EditorAssetLibrary
    source = lib.load_asset(BASE + "Table_Anim")
    skeleton = lib.load_asset(BASE + "Table_Skeleton")
    if not skeleton or not isinstance(source, ue.AnimSequence) or source.get_editor_property("skeleton") != skeleton:
        raise RuntimeError("Expected the Dusk source take")
    keys = builder(source)
    if write_flag not in ue.SystemLibrary.get_command_line().split():
        ue.log(f"PINEVEIL check {output} {len(keys)} tracks, {len(samples)} samples, no writes")
        return
    if lib.does_asset_exist(output):
        raise RuntimeError("Preserving " + output)
    dest, name = output.rsplit("/", 1)
    variant = ue.AssetToolsHelpers.get_asset_tools().duplicate_asset(name, dest, source)
    if not variant or variant == source or variant.get_path_name().split(".")[0] != output:
        raise RuntimeError("Expected separate carry sequence")
    apply(variant, keys, samples)
    if not lib.save_loaded_asset(variant, only_if_is_dirty=False):
        raise RuntimeError("Could not save " + output)
    ue.log("PINEVEIL carry " + variant.get_path_name())


if __name__ == "__main__":
    generate(tracks, SAMPLES, OUTPUT, "-PineveilCreateCarry")
