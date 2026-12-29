"""Assemble an independent UE level, leaving the approved Dusk package untouched."""
import os
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from n01_assembly import (ue, api, editor, plan, fit, STANDARD, LEVEL, DAILY, asset,
                          spawn, vec, frame, block, report)
from n01_fittings import furnish
from n01_yard import SITE, hardscape, soil_finishes, surfaces
from n01_coop import install
from daily_fixtures import settings


def profiles():
    if not api.load_map(STANDARD["approved"]["map"]):
        raise RuntimeError("Cannot open Dusk")
    values = {}
    for a in editor.get_all_level_actors():
        light = a.get_component_by_class(ue.PointLightComponent)
        if light:
            for name in [a.get_name(),a.get_actor_label(),*map(str,a.tags)]:
                values[name] = (light.get_light_color(),light.get_editor_property("intensity"),
                                light.get_editor_property("attenuation_radius"),light.get_editor_property("source_radius"))
    return values


def lighting(profiles):
    spec = STANDARD["lighting"]
    sky = spawn(ue.SkyLight,"ambient","Sky",(9000,5200,3700)).get_component_by_class(ue.SkyLightComponent)
    sky.set_mobility(ue.ComponentMobility.MOVABLE)
    sky.set_editor_property("source_type",ue.SkyLightSourceType.SLS_SPECIFIED_CUBEMAP)
    sky.set_editor_property("lower_hemisphere_is_black",False)
    sky.set_cubemap(asset(DAILY+"Sky/"+spec["sky"]+"_1k"))
    sky.set_intensity(spec["skyIntensity"])
    sun = spawn(ue.DirectionalLight,"sun","Sun",(8000,8000,7900))
    key = sun.get_component_by_class(ue.DirectionalLightComponent)
    key.set_mobility(ue.ComponentMobility.MOVABLE)
    sun.set_actor_rotation(ue.Rotator(pitch=-31,yaw=-62),False)
    key.set_intensity(spec["keyLux"])
    key.set_editor_property("light_source_angle",spec["keyAngleDegrees"])
    table = next(row for row in fit["items"] if row[0]=="dining")
    for (code,_,a,b,c,d,_),index in zip(plan["zones"],fit["lightZones"],strict=True):
        x,y = ((a+c)/2,(b+d)/2)
        ceiling = plan["heights"]["ceiling"]
        height = ceiling-410
        if code=="08":
            x,y = table[3:5]
            height = settings().getfloat("PendantHeightCm")*10
        lamp = "light"+code
        block(lamp+"stem","Trim",(x,y,(ceiling+height+90)/2),(24,24,ceiling-height-90),13,False)
        block(lamp+"shade","Trim",(x,y,height+74),(285,285,42),302,False)
        profile = settings()["LegacyPendant"] if index=="pendant" else "Practical_"+index
        rgb,power,radius,source = profiles[profile]
        actor = spawn(ue.PointLight,lamp,"Lamp",(x,y,height))
        actor.set_editor_property("tags",[*actor.tags,"Profile."+profile])
        light = actor.get_component_by_class(ue.PointLightComponent)
        light.set_mobility(ue.ComponentMobility.MOVABLE)
        light.set_light_color(rgb)
        light.set_intensity_units(ue.LightUnits.CANDELAS)
        light.set_intensity(power)
        light.set_source_radius(settings().getfloat("PendantRadiusCm") if index=="pendant" else source)
        light.set_attenuation_radius(radius)
        light.set_cast_shadows(True)


def camera():
    p = (9590,39500,19200)
    a = spawn(ue.CameraActor,"daily","View",p)
    a.set_actor_rotation(ue.MathLibrary.find_look_at_rotation(vec(p),vec((9590,4610,820))),False)
    lens = a.get_component_by_class(ue.CameraComponent)
    lens.set_projection_mode(ue.CameraProjectionMode.ORTHOGRAPHIC)
    lens.set_ortho_width(1440)
    lens.set_aspect_ratio(16/9)
    post = lens.get_editor_property("post_process_settings")
    for k,v in (("auto_exposure_method",ue.AutoExposureMethod.AEM_MANUAL),
                ("auto_exposure_bias",STANDARD["camera"]["manualExposureBias"]),
                ("auto_exposure_apply_physical_camera_exposure",False)):
        post.set_editor_property("override_"+k,True)
        post.set_editor_property(k,v)
    lens.set_editor_property("post_process_settings",post)
    a.set_editor_property("auto_activate_for_player",ue.AutoReceiveInput.PLAYER0)
    x,y,u,v = plan["porch"]
    spawn(ue.PlayerStart,"arrival","Entry",((x+u)/2,(y+v)/2,1000),-90)


def rain_finish():
    path = "/Game/Pineveil/Outdoors/M_Litter"
    if not ue.EditorAssetLibrary.does_asset_exist(path):
        if os.environ.get("PINEVEIL_REQUIRE_SOIL")=="1":
            raise RuntimeError("N01 requires verified M_Litter before saving")
        ue.log_warning("N01 remains dry. Build and verify the outdoor material before N01Build.")
        return 0
    wet = asset(path)
    if "SurfaceWetness" not in map(str,ue.MaterialEditingLibrary.get_scalar_parameter_names(wet)):
        raise ValueError("N01 soil material missing SurfaceWetness")
    count = 0
    for face in soil_finishes(plan):
        part = block(*face,solid=False).static_mesh_component
        part.set_material(0,wet)
        # The controller swaps visibility only after validating the entire footprint.
        part.set_visibility(False)
        count += 1
    return count


def install_crops():
    kit = SITE.get("cropKit")
    if not kit:
        return None
    path = kit["prefab"]
    if not path.startswith("/Game/Pineveil/") or not kit["id"]:
        raise ValueError("Expected an approved native garden assembly")
    kind = ue.EditorAssetLibrary.load_blueprint_class(path)
    if not kind:
        raise LookupError(path)
    l,t,r,b,z = surfaces(plan)["garden"]
    x,y = kit["offsetMm"]
    actor = spawn(kind,kit["id"],"Crops",(l+x,t+y,z),kit["yaw"])
    actor.set_editor_property("tags",[*actor.tags,kind.get_path_name()])
    centre,extent = actor.get_actor_bounds(False)
    a,c = centre-extent,centre+extent
    if not (l<=a.x*10<c.x*10<=r and t<=a.y*10<c.y*10<=b):
        raise ValueError("Garden assembly outside yard")
    return kit["id"]


def build():
    sources = profiles()
    world = api.new_blank_map(False)
    if not world:
        raise RuntimeError("Could not create map")
    X,Y,_ = plan["shell"]
    ground = plan["heights"]["ground"]
    block("floor","Floor",(X/2,Y/2,ground/2),(X,Y,-ground),200)
    for surface in hardscape(plan):
        block(*surface)
    finishes = rain_finish()
    # The porch post axes are also the dimension references on S-01.
    x,y,u,v = plan["porch"]
    for i,a in enumerate(plan["posts"]):
        block("porchPost"+str(i),"Post",(a,v-165,1350),(170,170,2760),302)
    beam = block("porchBeam","Joinery",((x+u)/2,v-165,2720),(u-x,210,245),302)
    # Use the actual roof as the shared cutaway root. Keep both world transforms.
    beam.set_editor_property("tags",[*beam.tags,"Role.Canopy"])
    roof = block("porchRoof","Canopy",((x+u)/2,(v+y)/2,2900),(u-x+340,v-y+190,128),14)
    keep = ue.AttachmentRule.KEEP_WORLD
    beam.attach_to_actor(roof,"",keep,keep,keep,False)
    for actor in (beam, roof):
        actor.static_mesh_component.set_cast_hidden_shadow(True)
    for row in plan["walls"]:
        frame(*row)
    furnish()
    coop = install()
    crops = install_crops()
    lighting(sources)
    camera()
    count = len(editor.get_all_level_actors())
    if not api.save_map(world,LEVEL):
        raise RuntimeError("Save failed")
    return dict(actors=count,source=STANDARD["approved"]["map"],coop=coop,soilFinishes=finishes,
                expectedSoilFinishes=sum(1 for _ in soil_finishes(plan)),crops=crops)


report(build)
