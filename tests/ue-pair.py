"""Run the two-person assembly gate against local packages and simulated editor components."""
from pathlib import Path
from runpy import run_path
from types import SimpleNamespace as Obj
import unittest
from unittest.mock import patch


env = run_path(str(Path(__file__).with_name("ue-subject.py")))
catalog, binding, ue = (env[k] for k in ("catalog", "binding", "ue"))


class Pair(unittest.TestCase):
    def test_contact_measurement_keeps_only_available_hair_hints(self):
        mat = Obj(get_path_name=lambda: "/Body/Head.M")
        face = Obj(get_material_slot_names=lambda: ["Hair","Unused"], get_num_materials=lambda: 2,
                   get_material=lambda i: None if i else mat)
        editor = Obj(get_scalar_parameter_names=lambda _: ["HairWhiteAmount","Seed","Exposure","ShowBakedGroomTextures"])
        with patch.object(ue,"MaterialEditingLibrary",editor,create=True):
            slots = binding.pigment_slots(face)
        self.assertEqual(slots[0]["scalars"],["HairWhiteAmount","Seed","ShowBakedGroomTextures"])
        self.assertEqual(slots[1],dict(index=1, slot="Unused", material=None, scalars=[]))

    def test_contact_measurement_keeps_empty_and_unresolved_texture_inputs(self):
        from subject_skin import surface_inputs, skin_report
        class Instance:
            pass

        class Texture:
            def get_path_name(self):
                return "/Body/Normal"

        tex = Texture()
        tex.blueprint_get_size_x = lambda: 2048
        tex.blueprint_get_size_y = lambda: 1024
        tex.get_editor_property = {"srgb": False, "compression_settings":"TC_NORMALMAP"}.__getitem__
        editor = Obj(get_texture_parameter_names=lambda _: ["Normal","MicroNormal","Unrelated"],
                     get_material_instance_texture_parameter_value=lambda _, k: tex if k=="Normal" else None,
                     get_static_switch_parameter_names=lambda _: ["Use VT","Extra"],
                     get_material_instance_static_switch_parameter_value=lambda _, k: False)
        api = Obj(MaterialInstanceConstant=Instance, Texture2D=Texture, MaterialEditingLibrary=editor,
                  EditorAssetLibrary=Obj(load_asset=lambda _: Obj(get_path_name=lambda: "/Other.Subject")))
        record = surface_inputs(api, Instance())
        self.assertEqual(record["textures"][0]["size"],[2048,1024])
        self.assertFalse(record["textures"][0]["srgb"])
        self.assertEqual(record["textures"][1],dict(pin="MicroNormal", path=None))
        self.assertEqual(record["global_switch_hints"],{"Use VT":False})
        self.assertEqual(surface_inputs(api,None)["status"],"not_constant_instance")
        with self.assertRaisesRegex(RuntimeError,"Missing original"):
            skin_report(api,"/Body",{},None,None)

    def test_face_reference_never_subtracts_two_component_origins(self):
        from subject_skin import face_reference
        points = {"neck_01": 110, "head": 123}
        face = Obj(get_num_bones=lambda: 2,get_bone_name=lambda i: list(points)[i],
                   get_skeletal_mesh_asset=lambda: "Face")
        reader = Obj(get_reference_pose_bone_transform=lambda _, bone, world:
                     Obj(translation=Obj(x=0,y=0,z=points[bone])))
        api = Obj(get_editor_subsystem=lambda _: reader,SkeletalMeshEditorSubsystem=object)
        body = {"reference_cm":{"neck_to_head":12}}
        result = face_reference(api,face,body)
        self.assertEqual(result["face_spans_cm"],{"neck_to_head":13})
        self.assertEqual(result["body_neck_to_head_cm"],12)
        self.assertIn("facial_l_eye",result["missing"])
        points["head"] = float('nan')
        with self.assertRaisesRegex(ValueError,"Invalid Face"):
            face_reference(api,face,body)

    def test_equal_joint_origins_do_not_hide_wrong_bind_axes_or_scale(self):
        rotation = Obj(x=0, y=0, z=0, w=-1)
        unity = Obj(x=1, y=1, z=1)
        transform = Obj(translation=Obj(x=0, y=0, z=0), rotation=rotation, scale3d=unity)
        calf = Obj(**vars(transform))
        reader = Obj(get_reference_pose_bone_transform=lambda _, name, component:
                     calf if name == "calf_l" and component else transform)
        api = Obj(SkeletalMeshEditorSubsystem=object, get_editor_subsystem=lambda _: reader)
        origins = dict.fromkeys(binding.BODY, (0,0,0))
        axes = dict.fromkeys(binding.BODY, (0,0,0,1))
        def check():
            return binding.joint_fit(api, None, "trousers", {"status":"read"}, origins, axes)

        self.assertEqual(check()["status"], "aligned")  # q == -q
        calf.rotation = Obj(x=0, y=0, z=.5**.5, w=.5**.5)
        report = check()
        self.assertEqual(report["status"], "check_fit")
        self.assertAlmostEqual(report["delta_deg"]["calf_l"], 90)
        self.assertEqual(report["delta_deg"]["calf_r"], 0)
        calf.rotation = rotation
        with patch.dict(axes, calf_l=(0,0,0,float("nan"))), self.assertRaisesRegex(ValueError, "body rotation"):
            check()
        calf.scale3d = Obj(x=1, y=1, z=1.06)
        with self.assertRaisesRegex(ValueError, "unscaled"):
            check()

    def test_separate_hand_skin_and_footwear_surfaces(self):
        vertices, joints = [], {}
        for side, x, width, depth, floor in (("l",20,8,17,0), ("r",-20,9,16,.5)):
            for part, offset in {"hand":(0,0,100), "middle_01":(0,7,100), "index_01":(3,7,100),
                                 "pinky_01":(-3,7,100), "foot":(0,0,8), "ball":(0,10,3)}.items():
                joints[part+"_"+side] = (x+offset[0], *offset[1:])
            for part, dx, y, z in (("hand",-width/2,3,100), ("hand",width/2,3,100),
                                   ("thumb_03",10,4,100), ("middle_03",0,depth,100),
                                   ("foot",0,-4,floor), ("ball",1,11,floor+.04), ("ball",0,12,floor+1)):
                vertices.append((part+"_"+side, Obj(x=x+dx,y=y,z=z)))
        mesh = Obj(get_path_name=lambda: "/Game/Study")
        queries = Obj(get_has_vertex_id_gaps=lambda _: False, get_vertex_count=lambda _: len(vertices),
                      get_vertex_position=lambda _,i: (vertices[i][1], True))
        weights = Obj(get_all_bones_info=lambda _: (None, [Obj(index=i, name=v[0]) for i,v in enumerate(vertices)]),
                      get_largest_vertex_bone_weight=lambda _,i: (None, Obj(bone_index=i, weight=1), True))
        api = Obj(DynamicMesh=Obj, GeometryScriptCopyMeshFromAssetOptions=Obj, GeometryScriptMeshReadLOD=Obj,
                  GeometryScript_AssetUtils=Obj(copy_mesh_from_skeletal_mesh=lambda *args: (args[1],True)),
                  GeometryScriptOutcomePins=Obj(SUCCESS=True), GeometryScript_MeshQueries=queries,
                  GeometryScript_BoneWeights=weights)
        result = binding.contact_surfaces(api, mesh, joints)
        for side, width, length in (("l",8,17), ("r",9,16)):
            hand = result["hands"][side]
            self.assertEqual((hand["palm_width"], hand["knuckle_span"], hand["wrist_to_tip"]), (width,6,length))
            self.assertEqual(result["feet"][side]["patch_along"], [-4,11])
            self.assertEqual(result["feet"][side]["surface_along"], [-4,12])
            self.assertEqual(result["feet"][side]["patch_samples"], 2)
        self.assertEqual(result["feet"]["r"]["ankle_to_floor"], 7.5)
        vertices[:] = [v for v in vertices if v[0] != "middle_03_r"]
        with self.assertRaisesRegex(ValueError, "finger surface on r"):
            binding.contact_surfaces(api, mesh, joints)
        vertices[:] = [(name, Obj(x=p.x,y=p.y,z=p.z-2)) for name,p in vertices if name in ("foot_l","ball_l")]
        shoe = binding.contact_surfaces(api, mesh, joints, footwear=True)
        self.assertEqual(set(shoe["feet"]), {"l"})
        self.assertEqual(shoe["feet"]["l"]["ankle_to_floor"], 10)
        self.assertEqual(result["feet"]["l"]["ankle_to_floor"], 8)
        with self.assertRaisesRegex(RuntimeError, "GeometryScripting"):
            binding.contact_surfaces(Obj(), mesh, joints)

    def test_renamed_parent_body_is_not_a_new_person(self):
        parent = catalog.authoring_record("father")
        child = catalog.authoring_record("keeper")
        child["body_dna_sha256"] = parent["body_dna_sha256"]
        with self.assertRaisesRegex(ValueError, "Duplicate body_dna_sha256"):
            catalog.distinct_subjects({"father": parent, "keeper": child})
        child["body_dna_sha256"] = "placeholder"
        with self.assertRaisesRegex(ValueError, "Invalid registered body DNA"):
            catalog.distinct_subjects({"keeper": child})

    def test_select_both_or_stop_before_resolving_any_actor(self):
        self.assertEqual(binding.selection('"-PineveilPair"'), (catalog.PAIR, True))
        for suffix in (" -PineveilRole=father", "=false", " -PineveilPair"):
            with self.assertRaises(ValueError):
                binding.selection("-PineveilPair" + suffix)
        with self.assertRaises(ValueError):
            binding.bindings(["father"], True)
        with patch.object(binding, "assemble", return_value={"existing": False}) as build:
            with self.assertRaisesRegex(RuntimeError, "MH_ZhouYe"):
                binding.bindings(catalog.PAIR, True)
            build.assert_called_once_with("keeper", "Optimized", True)

    def test_project_sources_expose_only_header_facts(self):
        rows = catalog.local_sources(env["CONTENT"], catalog.PAIR)
        self.assertEqual([r["id"] for r in rows], ["zhou", "dad"])
        self.assertNotEqual(rows[0]["hair_source"], rows[1]["hair_source"])
        for row in rows:
            self.assertNotIn("actor", row)
            if row["source_present"]:
                for key in ("source_reference", "hair_reference", "bHasFaceDNABlendshapes",
                            "bHasHighResolutionTextures"):
                    self.assertTrue(row[key], row["role"] + " " + key)

    def test_mesh_reference_units_and_direction_are_measured(self):
        points = dict.fromkeys(binding.BODY, [0, 0, 0])
        for side, sign in (("l", -1), ("r", 1)):
            points.update({"foot_"+side: [9*sign, 0, 7], "ball_"+side: [9*sign, -10, 2],
                           "thigh_"+side: [9*sign, 0, 89], "calf_"+side: [9*sign, 0, 47],
                           "lowerarm_"+side: [19*sign, 0, 114], "hand_"+side: [19*sign, 0, 89],
                           "clavicle_"+side: [6*sign, 0, 148], "upperarm_"+side: [19*sign, 0, 144]})
        points.update(pelvis=[0, 0, 85], neck_01=[0, 0, 150], head=[0, 0, 162])
        sizes = binding.proportions(points)
        self.assertEqual(sizes["shoulder_pivots"], 38)
        self.assertEqual(sizes["shoulder_drop"], 4)
        self.assertEqual(sizes["forward_yaw_deg"], -90)
        self.assertEqual(sizes["arms"], {"l": 55, "r": 55})
        self.assertEqual(sizes["legs"], {"l": 82, "r": 82})
        self.assertEqual(sizes["segments"]["r"], dict(upper_arm=30, forearm=25, thigh=42, shin=40))
        points["hand_l"] = [-19, 0, 90]
        self.assertEqual(binding.proportions(points)["arms"], {"l": 54, "r": 55})
        with self.assertRaisesRegex(RuntimeError, "Degenerate"):
            binding.proportions(dict(points, calf_r=points["foot_r"]))
        points["foot_l"] = [float("nan"), 0, 0]
        with self.assertRaises(RuntimeError):
            binding.proportions(points)

    def test_wrong_hair_rejected_even_with_an_existing_binding(self):
        class Groom:
            def get_editor_property(self, key):
                return {"groom_asset": "own", "binding_asset": anchor}[key]
        obj = Groom()
        anchor = Obj(get_editor_property=lambda key: "other")
        api = Obj(get_data=lambda h: h, get_object_for_blueprint=lambda d, bp: obj,
                  get_variable_name=lambda d: "Hair")
        system = Obj(k2_gather_subobject_data_for_blueprint=lambda bp: [obj])
        with patch.multiple(ue, create=True, SubobjectDataSubsystem=object, GroomComponent=Groom,
                            get_engine_subsystem=lambda _: system, SubobjectDataBlueprintFunctionLibrary=api):
            with self.assertRaisesRegex(RuntimeError, "Mismatched groom"):
                binding.components(None)

    def test_only_real_separate_components_and_project_sequences_can_bind(self):
        def actor(role, path, *, measure=False):
            root = catalog.folder(role)
            part = dict(skeleton="base", materials=["fitted"], MaxBoneInfluences=8, skin=dict(status="read"),
                        fit=dict(status="aligned", delta_cm={"joint":0}, delta_deg={"joint":0}))
            return dict(**catalog.authoring_record(role), actor=root+"/BP.BP_C",
                        body_mesh=root+"/Body", face_mesh=root+"/Face",
                        default_garment=False, skin="read", body_skeleton="base",
                        grooms={"Hair": dict(binding=root+"/Bind", target=root+"/Face", asset=root+"/Hair")},
                        parts={k: dict(part, mesh=root+"/"+k) for k in ("Jacket", "Denim")} |
                              {"Boots": dict(part, mesh=root+"/Boots", skin=dict(status="read", regions={"l": 5, "r": 6}))})

        def assembly(role, *args):
            return dict(existing=True, actors=["BP"], body={}, shape=[int(role == "keeper")])

        class Clip:
            def __init__(self, name):
                self.name = name

            def get_editor_property(self, key):
                return Obj(get_path_name=lambda: "base")

            def get_play_length(self):
                return 1

            def get_path_name(self):
                return self.name

        with patch.object(binding, "assemble", assembly), patch.object(binding, "inspect_actor", actor), \
                patch.object(ue, "AnimSequence", Clip, create=True), \
                patch.object(ue.EditorAssetLibrary, "load_asset", Clip), \
                patch.dict(catalog.CAST, {r: dict(catalog.CAST[r]) for r in catalog.PAIR}):
            with self.assertRaisesRegex(RuntimeError, "unverified trousers"):
                binding.bindings(catalog.PAIR, True)
            for key in catalog.PAIR:
                catalog.CAST[key].update(outfit_components=dict(outerwear="Jacket", trousers="Denim", footwear="Boots"),
                                         game_motion={p: "/Game/Motion/"+p for p in binding.PHASES})
            catalog.CAST["keeper"].pop("body_dna_sha256", None)
            with self.assertRaisesRegex(RuntimeError, "DNA registration for keeper"):
                binding.bindings(catalog.PAIR, True)
            catalog.CAST["keeper"]["body_dna_sha256"] = "b" * 64
            report = binding.bindings(catalog.PAIR, True)
            self.assertEqual(report["scope"], "pair")
            self.assertNotEqual(*(row["actor"] for row in report["subjects"].values()))
            row = report["subjects"]["keeper"]
            with patch.dict(catalog.CAST["keeper"]["game_motion"], start="/Game/Developers/Test/Start"):
                self.assertIn("missing project motion start", binding.game_parts(row)["issues"])
            self.assertEqual(row["game"]["clothing"]["footwear"], ["Boots"])
            with patch.dict(row["parts"]["Boots"]["fit"], delta_deg={}):
                self.assertIn("unverified footwear", binding.game_parts(row)["issues"])
            with patch.dict(row["parts"], Extra=dict(row["parts"]["Boots"],mesh="Extra")), \
                    patch.dict(catalog.CAST["keeper"]["outfit_components"], footwear=["Boots", "Extra"]):
                self.assertIn("unverified footwear", binding.game_parts(row)["issues"])
                with patch.dict(row["parts"]["Boots"], skin=dict(status="read", regions={"l": 2})), \
                        patch.dict(row["parts"]["Extra"], skin=dict(status="read", regions={"r": 2})):
                    self.assertEqual(binding.game_parts(row)["issues"], [])
            with patch.dict(row["parts"]["Boots"]["skin"], regions={"l": 9}):
                self.assertIn("unverified footwear", binding.game_parts(row)["issues"])
            denim = row["parts"]["Denim"]
            with patch.dict(denim, fit={}):
                self.assertIn("unverified trousers", binding.game_parts(row)["issues"])
            with patch.dict(denim, mesh=row["parts"]["Jacket"]["mesh"]):
                self.assertIn("outerwear and trousers share one mesh", binding.game_parts(row)["issues"])
            with patch.dict(denim, skin=dict(status="source_unavailable")):
                self.assertIn("unverified trousers", binding.game_parts(row)["issues"])
            row["grooms"]["Hair"]["target"] = report["subjects"]["father"]["face_mesh"]
            row["parts"]["Jacket"]["MaxBoneInfluences"] = 1
            row["parts"]["Denim"]["skeleton"] = "Table"
            row["default_garment"] = True
            catalog.CAST["keeper"]["game_motion"]["walk"] = binding.LOCOMOTION + binding.PHASES["walk"]
            issues = binding.game_parts(row)["issues"]
            for reason in ("missing Hair binding to this Face", "default study garment", "unverified trousers",
                           "unverified outerwear", "missing project motion walk"):
                self.assertIn(reason, issues)

    def test_garments_must_deform_on_both_sides_without_writing_to_the_mesh(self):
        for item, bones in [("outerwear", ["upperarm", "lowerarm"]), ("trousers", ["thigh", "calf"])]:
            samples = [{bone+"_"+side: .8, "spine_01": .2} for bone in bones for side in ("l", "r")]
            reader = Obj(set_skeletal_mesh=lambda _: True, get_num_vertices=lambda: len(samples),
                         get_vertex_weights=lambda i: samples[i])
            with patch.object(ue, "SkinWeightModifier", lambda: reader, create=True):
                self.assertEqual(binding.skin_stats("mesh", item)["blended"], 4)
                samples.pop()
                with self.assertRaisesRegex(RuntimeError, item):
                    binding.skin_stats("mesh", item)

    def test_a_rigid_sole_moves_with_its_own_foot(self):
        samples = [{"foot_l": 1}, {"ball_l": 1}, {"foot_r": 1}]
        reader = Obj(set_skeletal_mesh=lambda _: True, get_num_vertices=lambda: len(samples),
                     get_vertex_weights=lambda i: samples[i])
        with patch.object(ue, "SkinWeightModifier", lambda: reader, create=True):
            self.assertEqual(binding.skin_stats("pair", "footwear")["regions"], {"l": 2, "r": 1})


if __name__ == "__main__":
    unittest.main()
