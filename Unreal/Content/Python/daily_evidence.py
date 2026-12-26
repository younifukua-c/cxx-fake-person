"""Measure rendered game ticks and collect unmodified viewport images in separate intervals."""
import json
import math
import time

import unreal as ue
import daily_space as space


def stats(samples):
    ordered = sorted(samples)
    return dict(n=len(samples), fps=1000*len(samples)/sum(samples),
                p50=ordered[math.ceil(.50*len(samples))-1], p95=ordered[math.ceil(.95*len(samples))-1],
                worst=max(samples), over33=sum(x > 1000/30 for x in samples), intervals=samples)


def xyz(p):
    return p.x, p.y, p.z


def sample_cost(samples, ticks):
    result = stats(samples)
    if ticks:
        result["poseWrites"] = sum(row[2] for row in ticks)
        for key, column in (("rules", 0), ("presentation", 1)):
            values = sorted(row[column] for row in ticks)
            result[key] = dict(mean=sum(values)/len(values), p95=values[math.ceil(.95*len(values))-1])
    return result


class Evidence:
    def __init__(self, session):
        self.game = session
        self.data = dict(camera={}, performance={}, motionPerformance={}, route=[], sockets=[], screenshots=[])
        self.sequence = self.run()

    def advance(self):
        return next(self.sequence, False)

    def flush(self):
        (self.game.output / "evidence.json").write_text(json.dumps(self.data, indent=2))

    def shoot(self, name):
        path = self.game.output / (name+".png")
        if path.exists():
            raise RuntimeError("Refusing to overwrite " + str(path))
        if self.game.materials.get("masters") and name in ("daily", "wide", "well", "gate"):
            # Synchronous diagnostic at the capture boundary, outside timing windows.
            ue.log("Pineveil texture snapshot " + name)
            ue.SystemLibrary.execute_console_command(self.game.world, "ListTextures -CSV")
            ue.log("Pineveil texture snapshot end")
            self.data.setdefault("textureViews", []).append(name)
        ue.SystemLibrary.execute_console_command(self.game.world, "Shot -nosuffix filename=" + path.as_posix())
        self.data["screenshots"].append(name)

    def click(self, name, x, y):
        """Use a pixel in the running viewport, including the play-mode deprojection."""
        game = self.game
        pixel = ue.GameplayStatics.project_world_to_screen(game.pc, ue.Vector(*space.position(x, y)), False)
        width, height = self.data["viewport"]
        if not (0 <= pixel.x < width and 0 <= pixel.y < height):
            raise RuntimeError(f"{name} is outside the current view")
        self.data.setdefault("inputPx", {})[name] = (pixel.x, pixel.y)
        game.click(pixel.x, pixel.y)

    def run(self):
        game = self.game
        if not game.lights["environment"]:
            raise RuntimeError("No environment light bound in the game")
        for _ in range(5):
            yield True
        width, height = game.pc.get_viewport_size()
        self.data["viewport"] = [width, height]
        self.data["screen"] = {name: ue.SystemLibrary.get_console_variable_float_value(name) for name in
                               ("r.ScreenPercentage", "r.SecondaryScreenPercentage.GameViewport",
                                "r.DynamicRes.OperationMode")}
        config = json.loads((game.output.parent / "run.json").read_text())
        self.data["standardId"] = config["standardId"]
        self.data["qualityPreset"] = config["profile"]
        self.data["profile"] = {name: ue.SystemLibrary.get_console_variable_float_value(name)
                                for name in config["nativeProfile"]}
        self.flush()
        if [width, height] != space.STANDARD["viewport"] or tuple(self.data["screen"].values()) != (100, 100, 0):
            raise RuntimeError("Expected fixed native 8K viewport, check evidence.json")
        if config["standardId"] != space.STANDARD["id"] or self.data["profile"] != config["nativeProfile"]:
            raise RuntimeError("Runtime render settings differ from the requested preset, check evidence.json")
        if game.materials.get("masters"):
            # Keep the first view separate from the settled capture and its timings.
            self.shoot("startup")
            for _ in range(8):
                yield True
        for name in ("daily", "wide", "porch", "hearth"):
            game.preset(name)
            for _ in range(24):
                yield True
            if game.pc.get_view_target() != game.camera:
                raise RuntimeError("The game viewport is not using the study camera")
            errors = []
            frame = game.captures[name]["frame"]
            for x, y in ((819, 280), (1020, 674), (1470, 828), (570, 482)):
                pixel = ue.GameplayStatics.project_world_to_screen(game.pc, ue.Vector(*space.position(x, y)), False)
                expected = ((x*frame["scale"]+frame["x"])*width/space.WIDTH,
                            (y*frame["scale"]+frame["y"])*height/space.HEIGHT)
                errors.append(math.dist((pixel.x, pixel.y), expected))
            self.data["camera"][name] = dict(eye=xyz(game.camera.get_actor_location()), errorPx=errors,
                                              center=[game.cx, game.cy], scale=game.scale)
            self.shoot(name)
            for _ in range(8):
                yield True
            if not (game.output / (name+".png")).is_file():
                raise RuntimeError("Unconfirmed viewport capture " + name)
            if name in ("daily", "wide"):
                last = time.perf_counter()
                start = last
                samples, ticks = [], []
                for _ in range(180):
                    yield True
                    now = time.perf_counter()
                    samples.append(1000*(now-last))
                    ticks.append(game.last_tick)
                    last = now
                    # Bound the time spent under VRAM pressure. Never drop
                    # slow frames and always retain the actual sample count.
                    if len(samples) >= 30 and now-start >= 18:
                        break
                self.data["performance"][name] = sample_cost(samples, ticks)
            self.flush()
        game.preset("daily")
        for _ in range(15):
            yield True
        if not game.input():
            raise RuntimeError("Input poll failed")
        game.pc.get_mouse_position()
        initial = game.request(op="save")
        self.data["route"].append(initial)
        self.click("cup", 819, 272)
        seen = set()
        for _ in range(12000):
            yield True
            frame = game.frame
            if frame["id"] != initial["id"] or frame["actor"] != initial["actor"]:
                raise RuntimeError("Actor or cup changed")
            key = frame["phase"], frame["place"], frame["ml"]
            if key not in seen:
                seen.add(key)
                self.data["route"].append(frame)
            if frame["phase"] == "drink":
                part = game.father.skeletal_mesh_component
                cup = part if game.in_hand else game.cup.skeletal_mesh_component
                hand = part.get_socket_location("Hand_R")
                base = cup.get_socket_location("EnamelCup")
                row = dict(t=frame["time"], held=game.in_hand, cup=xyz(base), hand=xyz(hand))
                if game.in_hand:
                    # Measure relative drift in actual cm even as the cup tilts.
                    # InverseTransformDirection ignores the imported asset scale.
                    transform = cup.get_socket_transform("EnamelCup")
                    row["wristInCupCm"] = xyz(transform.inverse_transform_direction(hand-base))
                self.data["sockets"].append(row)
                for t, name in ((2.65, "approach"), (4.9, "drink"), (7.63, "rest")):
                    if frame["time"] >= t and name not in self.data["screenshots"]:
                        self.shoot(name)
            if frame["phase"] == "idle" and frame["place"] == "table" and frame["ml"] == 0:
                break
        else:
            raise RuntimeError("Pickup and release did not complete")
        if not {("drink", "hand", initial["ml"]), ("drink", "hand", 0)} <= seen or frame["water"] <= initial["water"]:
            raise RuntimeError("Incomplete cup transfer or hydration")
        samples = self.data["sockets"]
        target = space.position(819, 280, 108)
        self.data["restErrorCm"] = max(math.dist(row["cup"], target) for row in samples if not row["held"])
        self.data["liftCm"] = max(row["cup"][2] for row in samples) - target[2]
        self.flush()
        # Use the same following camera as a player. Keep it continuous
        # through the doorway, and measure only while actually walking.
        route = json.loads((game.output / "route.json").read_text())
        self.data["crossings"] = []
        self.data["follow"] = []
        for name, zone, (x, y) in route:
            for _ in range(300):
                cx, cy = space.to_stage(game.frame["x"], game.frame["y"])
                if math.dist((cx, cy-85), (game.cx, game.cy)) < .5:
                    break
                yield True
            else:
                raise RuntimeError("Follow camera did not settle at " + name)
            # Force a fresh projected point only after the previous move is complete.
            if not game.follow or game.scale != game.captures["daily"]["frame"]["scale"]:
                raise RuntimeError("Follow camera was interrupted")
            self.data["follow"].append(dict(name=name, center=[game.cx, game.cy], scale=game.scale))
            last = time.perf_counter()
            old_zone = game.frame["zone"]
            self.click(name, x, y)
            samples, ticks = [], []
            slowest = {}
            for _ in range(2400):
                yield True
                now = time.perf_counter()
                samples.append(1000*(now-last))
                ticks.append(game.last_tick)
                last = now
                if game.frame["zone"] != old_zone:
                    old_zone = game.frame["zone"]
                    self.data["crossings"].append(dict(zone=old_zone, x=game.frame["x"], y=game.frame["y"]))
                if samples[-1] > slowest.get("ms", 0):
                    slowest = dict(ms=samples[-1], zone=game.frame["zone"], x=game.frame["x"], y=game.frame["y"])
                if game.frame["phase"] == "idle":
                    break
            self.data["motionPerformance"][name] = dict(**sample_cost(samples, ticks), slowest=slowest)
            frame = game.frame
            if frame["phase"] != "idle" or frame["zone"] != zone or math.hypot(frame["x"]-x, frame["y"]-y) > 1:
                raise RuntimeError("Did not reach " + name + " " + str(frame))
            if (frame["id"], frame["actor"], frame["place"], frame["ml"]) != (initial["id"], initial["actor"], "table", 0):
                raise RuntimeError("Cup or actor changed during walk")
            self.data["route"].append(frame)
            self.flush()
            if name in ("steps", "well", "gate", "yard", "hall"):
                for _ in range(12):
                    yield True
                self.shoot(name)
                for _ in range(8):
                    yield True
        if [entry["zone"] for entry in self.data["crossings"]] != ["yard", "hall"]:
            raise RuntimeError("Missing or repeated doorway transition")
        restored = game.request(op="load")
        if any(restored[k] != initial[k] for k in ("id", "ml", "water", "place", "actor", "x", "y")):
            raise RuntimeError("Isolated checkpoint did not restore")
        game.frame = restored
        self.data["route"].append(restored)
        for _ in range(12):
            yield True
        self.flush()
        if self.data["restErrorCm"] > 1.5 or self.data["liftCm"] < 30:
            raise RuntimeError("Check actual cup bone path in evidence.json")
        # 1672 x 941 in the campaign differs slightly from 16:9. Allow
        # 3 px at 8K (0.625 px on the original 1600-wide calibration).
        if any(max(view["errorPx"]) > space.STANDARD["camera"]["landmarkTolerancePx"] for view in self.data["camera"].values()):
            raise RuntimeError("Game camera projection differs from the recorded web view")
