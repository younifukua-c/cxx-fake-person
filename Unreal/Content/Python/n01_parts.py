"""Extract beds from their original groups without replacing the Dusk derivatives."""
import unreal as ue
from furniture_parts import publish, FOLDER, OUTPUT, SOURCE
from fit_bedrooms import fit, SPECS
import json


def bed(key, mesh):
    return fit(key, mesh, detached=True)


def inspect():
    report = {}
    for name in ('Farmhouse_kitchen','Water_closet','Washstand','Washroom','ParlourTV',
                 'Main_bedroom','Second_bedroom','Store_shelves','Office','North_kitchen','Lodge',
                 'Hearth_room','Scullery','stool','Butcher_block','Woven_rug','East_wall','Bedroom_side'):
        mesh = ue.load_asset(SOURCE + name)
        b = mesh.get_bounding_box()
        report[name] = dict(bounds=[[p.x,p.y,p.z] for p in (b.min,b.max)],
                            slots=[str(s.material_slot_name) for s in mesh.static_materials])
    (OUTPUT/'fittings.json').write_text(json.dumps(report))


inspect()
publish([(key,spec[0],'N01_'+key,bed) for key,spec in SPECS.items()
         if not ue.EditorAssetLibrary.does_asset_exist(FOLDER+'/N01_'+key)])
