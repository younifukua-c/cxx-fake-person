"""Uncooked game only. One household owns the state, UE owns the view and input."""
import atexit
import json
import math
import os
from pathlib import Path
import subprocess
import time

import unreal as ue
import daily_space as space
import daily_surfaces
import daily_lighting
from daily_stride import Stride, camera_step


ROOT = Path(os.environ["UE_DAILY_ROOT"])
KEYS = ("Escape", "LeftMouseButton", "RightMouseButton", "MouseScrollUp", "MouseScrollDown",
        "Home", "R", "K", "L")


def move_part(actor, frame, motion, sample=None):
    t, location, yaw = space.pose(frame, motion, sample)
    actor.set_actor_location_and_rotation(ue.Vector(*location), ue.Rotator(yaw=yaw), False, True)
    actor.skeletal_mesh_component.set_position(t, False)


class Session:
    def __init__(self, world, controller, actors, tagged, mode, output, input_key):
        self.world, self.pc, self.output = world, controller, output
        self.motion = json.loads((output / "motion.json").read_text())
        self.stride = Stride(json.loads((output / "stride.json").read_text()))
        self.last_transform = None
        self.last_aim = None
        self.last_tick = None
        self.captures = json.loads((ROOT / "docs/visual-baseline-e9fe625.json").read_text())["captures"]
        self.captures["daily"]["frame"] = space.STANDARD["camera"]["daily"]
        self.evidence = None
        self.follow = False
        self.last_click = None
        self.in_hand = None
        self.keys = {k: input_key(k) for k in KEYS}
        masters = os.environ.get("UE_DAILY_MASTERS", "")
        started = time.perf_counter()
        self.materials = daily_surfaces.bind(actors, masters.split(",") if masters else ())
        if self.materials["slots"] != sum(map(len, daily_surfaces.TARGETS.values())):
            raise RuntimeError("Incomplete PBR binding " + str(self.materials))
        if masters:
            async_textures = ue.SystemLibrary.get_console_variable_int_value("Editor.AsyncTextureCompilation")
            if async_textures != 0:
                raise RuntimeError("8K textures must finish compiling before interaction")
            ue.SystemLibrary.execute_console_command(world, "Editor.AsyncAssetCompilationFinishAll")
            self.materials["preload"] = dict(asyncTextures=async_textures,
                                             seconds=time.perf_counter()-started)
            ue.log("Pineveil daily materials ready")
        self.father, self.cup = tagged["Father_Table"], tagged["Table_Cup"]
        for actor in (self.father, self.cup):
            actor.skeletal_mesh_component.stop()
            actor.skeletal_mesh_component.set_collision_enabled(ue.CollisionEnabled.NO_COLLISION)
        # Both proxies use the same imported skin. Only the free cup is visible
        # on the table. Never display a second cup on the hand during approach.
        part = self.cup.skeletal_mesh_component
        for index in range(part.get_num_materials()):
            part.show_material_section(index, index, 8 <= index < 12, 0)
        rest = dict(x=space.STAND[0], y=space.STAND[1], zone="hall",
                    heading=space.TABLE_HEADING, time=2.4, phase="drink", holder=None)
        move_part(self.cup, rest, self.motion)
        chair = tagged["dining_near"]
        chair.get_component_by_class(ue.StaticMeshComponent).set_mobility(ue.ComponentMobility.MOVABLE)
        chair.set_actor_location(chair.get_actor_location() + ue.Vector(-63, 30, 0), False, True)
        # A camera cut removes the wall from view, not from the light path.
        self.front = tagged["FarmhouseFront"]
        self.sill = tagged["Cutaway_sill"]
        self.front.get_component_by_class(ue.StaticMeshComponent).set_cast_hidden_shadow(True)
        self.cut = None
        self.camera = tagged["Manor"]
        self.lens = self.camera.get_component_by_class(ue.CameraComponent)
        # Match the captured horizontal field. UE's default maintained vertical
        # axis otherwise expands the game view by 16/9 relative to SceneCapture.
        width, height = space.STANDARD["viewport"]
        self.lens.set_aspect_ratio(width/height)
        self.lens.set_constraint_aspect_ratio(True)
        post = self.lens.get_editor_property("post_process_settings")
        if post.get_editor_property("auto_exposure_method") != ue.AutoExposureMethod.AEM_MANUAL:
            raise RuntimeError("The study requires manual exposure")
        bias = post.get_editor_property("auto_exposure_bias")
        if abs(bias-space.STANDARD["camera"]["manualExposureBias"]) > 1e-5:
            raise RuntimeError("Camera exposure has changed from the approved study")
        self.lights = daily_lighting.setup(actors, tagged)
        self.camera.root_component.set_mobility(ue.ComponentMobility.MOVABLE)
        self.preset("daily")
        if controller:
            controller.set_view_target_with_blend(self.camera, 0.0)
            controller.show_mouse_cursor = True
            pawn = controller.get_controlled_pawn()
            if pawn:
                pawn.set_actor_hidden_in_game(True)
                pawn.disable_input(controller)
        self.errors = (output / "rules.log").open("wb")
        self.process = subprocess.Popen([os.environ["UE_DAILY_NODE"], str(ROOT / "tools/ue-daily-session.mjs")],
                                        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=self.errors,
                                        cwd=str(ROOT), creationflags=subprocess.CREATE_NO_WINDOW)
        atexit.register(self.close)
        try:
            self.frame = self.request(op="tick", dt=0)
            self.sync()
            if mode == "check":
                from daily_evidence import Evidence
                self.evidence = Evidence(self)
        except Exception:
            self.close()
            raise

    def request(self, **command):
        self.process.stdin.write(json.dumps(command, allow_nan=False).encode() + b"\n")
        self.process.stdin.flush()
        raw = self.process.stdout.readline()
        if not raw:
            raise RuntimeError("No state from campaign. See rules.log")
        frame = json.loads(raw)
        if frame["issue"]:
            if self.evidence:
                raise RuntimeError(str((command, frame)))
            ue.log_warning("Daily: " + frame["issue"])
        return frame

    def preset(self, name):
        frame = self.captures[name]["frame"]
        scale = frame["scale"]
        self.follow = False
        self.aim((space.WIDTH/2-frame["x"])/scale, (space.HEIGHT/2-frame["y"])/scale, scale)

    def aim(self, x, y, scale):
        self.cx, self.cy, self.scale = x, y, scale
        if self.last_aim == (x, y, scale):
            return
        self.last_aim = (x, y, scale)
        at, width = space.camera_pose(x, y, scale)
        eye = ue.Vector(*at)
        look = ue.MathLibrary.find_look_at_rotation(eye, ue.Vector(*space.position(x, y)))
        self.camera.set_actor_location_and_rotation(eye, look, False, True)
        self.lens.set_ortho_width(width)

    def sync(self):
        frame = self.frame
        sample = self.stride.sample(frame)
        if frame["phase"] == "walk" and sample is None and not frame["holder"]:
            sample = 2.4
        # Re-posing a stationary skeletal mesh also invalidates its shadow.
        # Keep the simulation ticking even when the pose hasn't changed.
        pose = (frame["x"], frame["y"], frame["heading"], frame["zone"], frame["holder"],
                frame["phase"], frame["time"] if frame["phase"] == "drink" else sample)
        changed = self.last_transform != pose
        if changed:
            move_part(self.father, frame, self.motion, sample)
            self.last_transform = pose
        cut = self.frame["zone"] == "hall"
        if cut != self.cut:
            self.front.set_actor_hidden_in_game(cut)
            self.sill.set_actor_hidden_in_game(not cut)
            self.cut = cut
        held = self.frame["holder"] == self.frame["actor"]
        if held != self.in_hand:
            self.cup.set_actor_hidden_in_game(held)
            for index in range(8, 12):
                self.father.skeletal_mesh_component.show_material_section(index, index, held, 0)
            self.in_hand = held
        return changed

    def point(self, x, y, run=False):
        if math.hypot(x-819, y-272) <= 20:
            self.frame = self.request(op="cup")
        else:
            u, v = space.to_rules(x, y)
            self.frame = self.request(op="move", x=u, y=v, run=run)
        self.follow = True

    def click(self, px, py):
        """Resolve a viewport click. Double-click stays on the first world point as the camera follows."""
        now = time.monotonic()
        last = self.last_click
        self.last_click = None
        if last and now-last[2] < .34 and math.hypot(px-last[0], py-last[1]) < 14:
            self.point(last[3], last[4], True)
            return
        ray = ue.GameplayStatics.deproject_screen_to_world(self.pc, ue.Vector2D(px, py))
        if not ray:
            return
        origin, direction = ray
        p = origin - direction*(origin.z/direction.z)
        x, y = space.project(p.x, p.y, 0)
        if math.hypot(x-819, y-272) > 20:
            self.last_click = px, py, now, x, y
        self.point(x, y)

    def input(self):
        pressed = {k for k, key in self.keys.items() if self.pc.was_input_key_just_pressed(key)}
        if "Escape" in pressed:
            return False
        if "Home" in pressed:
            self.preset("wide")
        if "R" in pressed:
            self.follow = True
            self.scale = self.captures["daily"]["frame"]["scale"]
        for name, op in (("RightMouseButton", "stop"), ("K", "save"), ("L", "load")):
            if name in pressed:
                self.last_click = None
                self.frame = self.request(op=op)
                if op == "load":
                    self.follow = True
        zoom = ("MouseScrollUp" in pressed) - ("MouseScrollDown" in pressed)
        if zoom:
            self.aim(self.cx, self.cy, max(.62, min(2.8, self.scale*1.14**zoom)))
        if "LeftMouseButton" in pressed:
            point = self.pc.get_mouse_position()
            if point:
                self.click(*point)
        return True

    def tick(self, dt):
        if self.evidence:
            if not self.evidence.advance():
                return False
        elif not self.input():
            return False
        start = time.perf_counter()
        # The rules split elapsed time at 90 Hz. Do not slow down the
        # simulation whenever a rendered frame takes more than 100 ms.
        self.frame = self.request(op="tick", dt=min(dt, .25))
        simulated = time.perf_counter()
        changed = self.sync()
        if self.follow:
            x, y = space.to_stage(self.frame["x"], self.frame["y"])
            self.aim(*camera_step((self.cx, self.cy), (x, y-85), dt), self.scale)
        if self.evidence:
            self.last_tick = ((simulated-start)*1000, (time.perf_counter()-simulated)*1000, changed)
        return True

    def report(self):
        return dict(state=self.frame, materials=self.materials, lights=self.lights,
                    evidence=self.evidence.data if self.evidence else None)

    def close(self):
        if self.errors.closed:
            return
        atexit.unregister(self.close)
        self.process.stdin.close()
        try:
            self.process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            self.process.kill()
            self.process.wait()
        self.process.stdout.close()
        self.errors.close()
