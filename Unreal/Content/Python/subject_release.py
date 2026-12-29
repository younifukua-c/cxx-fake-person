"""Create or re-read one reviewed native sequence. Never copy a study package."""
import hashlib
from pathlib import Path
import re
import shlex
import subprocess
import sys

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(HERE))
from daily_motion import option, read_back, save_sequence
from subject_catalog import CAST, folder as actor_folder, garment_source, require_family, role_arg
from subject_motion import FITTED, check_bind, check_footwear, load_motion
from subject_reach import read_motion
from subject_sizing import sized_items


PROJECT = HERE.parents[1]/"Pineveil.uproject"
SCRIPTS = ("subject_release", "subject_motion", "subject_reach", "daily_motion", "subject_catalog",
           "subject_binding", "assemble_subject", "check_household", "subject_wardrobe", "subject_sizing",
           "subject_fit", "subject_lod", "subject_skin", "subject_takes")


def committed(revision, paths, assets=()):
    # This runs only at the publishing workstation. A partial checkout is not approval.
    git = ["git", "--no-optional-locks", "-C", str(REPO)]
    if (not re.fullmatch("[0-9a-f]{40}", revision)
            or subprocess.check_output([*git, "rev-parse", "HEAD"], timeout=10).decode().strip() != revision):
        raise ValueError("Release revision mismatch")
    names = [p.relative_to(REPO).as_posix() for p in paths]
    # Mesh bytes are checked by garment_source, not by a second Git/LFS diff.
    required = names + [p.relative_to(REPO).as_posix() for p in assets]
    found = subprocess.check_output([*git, "ls-tree", "-r", "--name-only", "-z",
                                     "HEAD", "--", *required], timeout=10)
    if set(found.decode().split("\0")[:-1]) != set(required):
        raise ValueError("Missing committed release input")
    subprocess.run([*git, "diff", "--quiet", "--no-ext-diff", "--no-textconv",
                    "HEAD", "--", *names], check=True, timeout=10)


def approved_source(role, action, revision):
    spec = CAST[role]
    grant = spec.get("motion_approvals", {}).get(action, {})
    digest = grant.get("source_sha256", "")
    if (action not in ("chair_layered", "reach") or grant.get("release") != "Steam-Win64"
            or not re.fullmatch("[a-f0-9]{64}", digest)
            or not re.fullmatch("[a-f0-9]{64}", spec.get("body_dna_sha256", ""))
            or grant.get("body_dna_sha256") != spec["body_dna_sha256"]):
        raise ValueError("Missing explicit native release for this body and source")
    asset = spec["asset"]
    if not re.fullmatch("MH_[A-Za-z0-9_]+", asset):
        raise ValueError("Invalid character identifier")
    suffix = action if action == "chair_layered" else "reach_"+digest[:12]
    name = f"AS_{asset}_{suffix}"
    folder = "/Game/Pineveil/Actions/"+asset
    if spec.get("game_motion", {}).get(action) != folder+"/"+name:
        raise ValueError("Register the exact project animation package")
    source = HERE.parents[1]/"MotionSources"/(name+".json")
    registry = REPO/"docs/ASSET_REGISTRY.md"
    garments = []
    for category in FITTED["chair_layered"]:
        item = spec.get(category+"_source", {})
        filename = item.get("file", "")
        if item.get("status") != "approved" or not re.fullmatch(r"[A-Za-z0-9_]+\.glb", filename):
            raise ValueError("Unapproved garment "+category)
        garments.append(HERE.parents[1]/"WardrobeSources"/filename)
    committed(revision, [source, registry, PROJECT, REPO/"src/stories"/(role+".json"),
                         HERE/"household.json", HERE/"garments.json",
                         *(HERE/(name+".py") for name in SCRIPTS)], garments)
    if hashlib.sha256(source.read_bytes()).hexdigest() != digest:
        raise ValueError("Motion changed after approval")
    evidence = [grant.get(key, "") for key in ("rights_ref", "fit_ref")]
    if (not all(re.fullmatch("[A-Za-z0-9_-]{6,96}", ref) for ref in evidence)
            or evidence[0] == evidence[1]
            or not any(all(token in line.split() for token in (asset, action, digest, *evidence))
                       for line in registry.read_text(encoding="utf-8").splitlines())):
        raise ValueError("Missing linked licensing and fit review in the asset registry")
    return source, name, folder, grant


def project_path(path):
    return (isinstance(path, str) and re.fullmatch(r"/Game/(?:\w+/)*\w+(?:\.\w+)?", path)
            and not any(x in path.casefold() for x in ("/preview/", "/developers/", "defaultgarment")))


def check_actor(role, subject, grant):
    spec = CAST[role]
    require_family({role: subject})
    outfit = subject["wardrobe_items"]
    categories = set(FITTED["chair_layered"])
    if (subject["role"] != role or subject["default_garment"]
            or any(not project_path(subject[k]) or not subject[k].startswith(actor_folder(role)+"/")
                   or subject[k] != grant[k] for k in ("actor", "body_mesh", "face_mesh"))
            or not project_path(subject["body_skeleton"])
            or set(outfit) != categories or outfit != grant["wardrobe_items"] or outfit != spec.get("wardrobe_items")
            or set(subject["game"]["clothing"]) != categories or set(grant["clothing_meshes"]) != categories
            or set(grant["clothing_sha256"]) != categories
            or subject["body_skeleton"] != grant["skeleton"]):
        raise ValueError("Recheck the assembled actor, body and outfit")
    fitted = sized_items(subject["measurements"], subject["body_dna_sha256"], outfit)
    expected = {}
    for item in fitted.values():
        expected.setdefault(item["pipeline"], []).append(item["wardrobe_item"])
    if subject["requested_items"] != expected or not all(project_path(item) for group in expected.values() for item in group):
        raise ValueError("Wrong sized wardrobe bindings")
    check_footwear(subject, "chair_layered")
    for category in FITTED["chair_layered"]:
        part = subject["game"]["clothing"][category]
        path = subject["parts"][part if isinstance(part, str) else part[0]]["mesh"]
        if not project_path(path) or path != grant["clothing_meshes"][category]:
            raise ValueError("Unapproved component mesh: "+category)
        if spec[category+"_source"].get("status") != "approved":
            raise ValueError("Study garment "+category)
        if garment_source(role, category)["sha256"] != grant["clothing_sha256"][category]:
            raise ValueError("Unreviewed clothing change: "+category)


def selection(command):
    args = [a.strip('"') for a in shlex.split(command, posix=False)]
    role = role_arg(command)
    action = option(args, "-PineveilDaily=")
    create = "-PineveilCreateApproved" in args
    if (not role or "-PineveilCreateDaily" in args or any(a.startswith("-PineveilMotion=") for a in args)
            or args.count("-PineveilCreateApproved")+args.count("-PineveilCheckOnly") != 1):
        raise ValueError("Use a single role and one release mode")
    return role, action, create, option(args, "-PineveilRevision=")


def release(ue):
    role, action, create, revision = selection(ue.SystemLibrary.get_command_line())
    if Path(ue.Paths.convert_relative_path_to_full(ue.Paths.get_project_file_path())).resolve() != PROJECT:
        raise ValueError("Different Unreal project")
    source, name, folder, grant = approved_source(role, action, revision)
    from subject_binding import bindings
    row = bindings((role,), measure=True)["subjects"][role]
    check_actor(role, row, grant)
    reader = load_motion if action == "chair_layered" else read_motion
    actual, ref, keys, curves = reader(source, role)
    if actual != name or hashlib.sha256(source.read_bytes()).hexdigest() != grant["source_sha256"]:
        raise ValueError("Unexpected motion source")
    if action == "reach" and not any(k.startswith("PV_objectInHand_") for k in curves):
        raise ValueError("Missing wrist-relative object transforms")
    lib = ue.EditorAssetLibrary
    body = lib.load_asset(row["body_mesh"])
    skeleton = body.get_editor_property("skeleton")
    if body.get_path_name() != row["body_mesh"] or skeleton.get_path_name() != row["body_skeleton"]:
        raise ValueError("Unexpected skeleton")
    check_bind(ue.get_editor_subsystem(ue.SkeletalMeshEditorSubsystem), body, ref)
    package = folder+"/"+name
    if create:
        save_sequence(ue, folder, name, skeleton, keys, curves)
        return  # A fresh read-only run is required for the Cook receipt.
    clip = lib.load_asset(package)
    if (not isinstance(clip, ue.AnimSequence) or clip.get_path_name() != package+"."+name
            or clip.get_editor_property("skeleton") != skeleton):
        raise ValueError("Missing project animation or incorrect target")
    read_back(ue, clip, keys, curves)
    ue.log(f"PINEVEIL verified action {package} {grant['source_sha256']} {revision} {PROJECT.name}")


if __name__ == "__main__":
    import unreal
    release(unreal)
