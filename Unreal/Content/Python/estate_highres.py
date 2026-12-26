"""Rebuild only the meshes containing mixed opaque and translucent surfaces."""
import json
import os
from pathlib import Path
import unreal as ue

root = Path(os.environ["UE_PINEVEIL_OUTPUT"])
meshes = json.loads((root / "meshes.json").read_text())
for name in ("Mill_creek", "Architecture"):
    mesh = ue.load_asset(meshes[name])
    settings = mesh.get_editor_property("nanite_settings")
    print("PINEVEIL before", name, settings.get_editor_property("enabled"))
    if settings.get_editor_property("enabled"):
        # Nanite's auto fallback aggressively simplifies the posts and rushes
        # in the combined valley mesh, and cannot render a translucent river.
        settings.set_editor_property("enabled", False)
        mesh.set_editor_property("nanite_settings", settings)
        if not ue.EditorAssetLibrary.save_loaded_asset(mesh, False):
            raise RuntimeError("Unable to save " + name)
    print("PINEVEIL after", name, mesh.get_editor_property("nanite_settings").get_editor_property("enabled"))
