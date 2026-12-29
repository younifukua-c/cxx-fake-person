"""Editor-side garment selection. No inventory, resizing, fabric simulation or save IO."""
import json
import math
from pathlib import Path

PATTERNS = json.loads(Path(__file__).with_name("garments.json").read_text(encoding="utf8"))
GIRTHS = frozenset(("Chest", "Waist", "Hip", "Neck", "Bicep", "Forearm", "Thigh", "Calf"))


def number(value, field, low=0, high=math.inf):
    if type(value) not in (int, float) or not math.isfinite(value) or not low <= value <= high:
        raise ValueError(f"Invalid {field}: {value}")
    return value


def garment(selection):
    pattern = PATTERNS.get(selection.get("pattern"))
    if not pattern or selection.get("size") not in pattern["sizes"]:
        raise ValueError("Unknown garment or fixed size")
    return pattern, pattern["sizes"][selection["size"]]


def check_fit(body, selections):
    """Evaluate the chosen sizes from skin outwards without changing body or garments."""
    layers = {}
    for choice in selections:
        pattern, size = garment(choice)
        key = (pattern["layer"], pattern["category"])
        if key in layers:
            raise ValueError("Duplicate clothing layer " + key[1])
        layers[key] = pattern, size
    thickness = {}
    for (layer, category), (pattern, size) in sorted(layers.items()):
        if not size["fit_cm"]:
            raise ValueError("Missing fit measurements for " + category)
        for zone, (lo, hi) in size["fit_cm"].items():
            value = number(body.get(zone), zone)
            # Parallel offset of a closed section. A linear span is not a circumference.
            if zone in GIRTHS and zone in pattern["coverage"]:
                under = sum(mm for level, mm in thickness.get(zone, {}).items() if level < layer)
                value += math.tau * under / 10
            if not number(lo, zone) <= value <= number(hi, zone):
                raise ValueError(f"{category} {zone} {value:.2f} cm outside [{lo}, {hi}]")
        material = pattern["material"]
        number(material["insulation_clo"], "insulation")
        number(material["air_permeability_l_m2_s_at_100pa"], "permeability")
        for zone in pattern["coverage"]:
            levels = thickness.setdefault(zone, {})
            if layer in levels:
                raise ValueError("Conflicting clothing at " + zone)
            levels[layer] = number(material["thickness_mm"], "thickness")
    return layers


def air_dry_until(item, minute, humidity, *, temperature_c=20, wind_m_s=0,
                  surface_exposed=1, lining_exposed=1):
    """One rain-free interval at the material. Exposure is the ventilated fraction of each face."""
    elapsed = number(minute, "minute") - number(item["condition_minute"], "condition minute")
    if elapsed < 0:
        raise ValueError("Cannot dry a garment backwards")
    pattern, _ = garment(item)
    half_life = pattern["material"]["air_dry_half_life_min_at_50pct_rh"]
    # Game estimates relative to the existing 20 C still-air calibration.
    # The world supplies local airflow and area after folds, layers and body
    # contact. No wardrobe/placement flags or stored drying timer.
    temperature = number(temperature_c, "air temperature", -80, 80)
    wind = number(wind_m_s, "air speed")
    rate = (1 - number(humidity, "humidity", 0, 1)) / .5
    rate *= 2 ** ((temperature - 20) / 15) * (1 + .5 * math.sqrt(wind))
    result = dict(item, condition_minute=minute)
    for part, fraction in (("surface", surface_exposed), ("lining", lining_exposed)):
        exposure = number(fraction, part + " exposure", 0, 1)
        minutes = number(half_life[part], "half life")
        if not minutes:
            raise ValueError("Expected positive drying half life")
        result[part] = number(item[part], part, 0, 1) * 2 ** (-elapsed * exposure * rate / minutes)
    return result


def review_worn(body, items):
    """Read an already selected set of item instances, never persist a derived mass."""
    result = {}
    for item in items:
        key = item["id"]
        if not isinstance(key, str) or not key or key in result:
            raise ValueError("Expected one entry per garment instance")
        pattern, size = garment(item)
        capacity = {p: number(size["water_capacity_g"][p], p) for p in ("surface", "lining")}
        water = sum(number(item[p], p, 0, 1) * grams for p, grams in capacity.items())
        saturation = water / sum(capacity.values()) if any(capacity.values()) else 0
        material = pattern["material"]
        retained = number(material["saturated_insulation_ratio"], "wet insulation ratio", 0, 1)
        insulation = material["insulation_clo"] * (1 - saturation * (1 - retained))
        result[key] = dict(pattern=item["pattern"], size=item["size"], layer=pattern["layer"],
                           durability=number(item["durability"], "durability", 0, 1),
                           mass_g=number(size["dry_mass_g"], "dry mass") + water,
                           insulation_clo=insulation)
    check_fit(body, result.values())
    return result


def insulation_margin_clo(worn, required_clo):
    """Signed game estimate. The caller supplies demand for the current air and activity."""
    return math.fsum(row["insulation_clo"] for row in worn.values()) - number(required_clo, "clothing demand")


def sized_items(body, digest, choices):
    """Resolve only reviewed native bindings for this body and this exact size."""
    if any(not isinstance(v, dict) or set(v) != {"pattern", "size"} for v in choices.values()):
        raise ValueError("Assembly requires a pattern and a fixed size per category")
    for category, choice in choices.items():
        if category != garment(choice)[0]["category"]:
            raise ValueError("Wrong garment category " + category)
    layers = check_fit(body, choices.values())
    resolved = {}
    for (_, category), (pattern, size) in sorted(layers.items()):
        binding = size["bindings"].get(digest)
        if size["status"] != "approved" or not digest or not binding:
            raise ValueError("Unverified size or body binding for " + category)
        if binding["pipeline"] not in ("Outfits", "SkeletalMesh"):
            raise ValueError("Unsupported garment pipeline")
        # UE can retain an unfitted item or auto-select a different source.
        # Require the recorded editor result for this body, not a guessed override.
        if binding["pipeline"] == "Outfits" and binding.get("verified_source_size") != choices[category]["size"]:
            raise ValueError("Unverified Chaos Outfit source size for " + category)
        resolved[category] = binding
    return resolved
