"""Calibration between the campaign's projected walk plane and the imported UE study, in cm."""
import json
import math
from pathlib import Path

STANDARD = json.loads(Path(__file__).with_name("daily_standard.json").read_text(encoding="utf-8"))

DEPTH = 2320 / math.hypot(2320, 4500)
UP = math.sqrt(1 - DEPTH * DEPTH)
UNIT = STANDARD["camera"]["unitCm"]
WIDTH, HEIGHT = STANDARD["camera"]["logicalSize"]
TABLE_HEADING = -1.49
SOURCE_HEADING = 2.64
# Resting Motion bone after applying the imported scale. Table.json.end is
# the navigation anchor, before the clip's final planted foot adjustment.
SOURCE_STAND = (772.0415563583374, 582.5604306553531)
SOURCE_CUP = (740.0, 598.4)
STAND = (801, 437)


def rotate(x, y, angle):
    cs, sn = math.cos(angle), math.sin(angle)
    return cs*x-sn*y, sn*x+cs*y


def elevation(x, y, zone):
    if x < 1335 or x > 1630 or y < 740 or y > 920:
        return -21 if zone == 'yard' else 0
    t = min(1, max(0, (y+.21*(x-1470)-828)/47))
    return -21*t*t*(3-2*t)


def project(x, y, z):
    return x / UNIT, (DEPTH*y - UP*z) / UNIT


def position(x, y, z=0):
    return x*UNIT, (y+UP*z)*UNIT/DEPTH, z*UNIT


# The old interaction anchor includes a wide buffer for a tucked-in chair.
# After the near chair is moved aside in the study, calibrate that *walkable*
# patch to the measured distance to the rim. Apply the same transform in
# reverse for pointer input. Do not change the rule system's range checks.
def _table_offset():
    cup_x, cup_y, _ = position(819, 280, 108)
    dx, dy = rotate(SOURCE_CUP[0]-SOURCE_STAND[0], SOURCE_CUP[1]-SOURCE_STAND[1],
                    TABLE_HEADING-SOURCE_HEADING)
    u, v = project(cup_x-dx, cup_y-dy, 0)
    return u-STAND[0], v-STAND[1]


OFFSET = _table_offset()


def _weight(dx, dy):
    r = min(1, math.hypot(dx, dy)/162)
    return (1-r)**2 * (1+2*r)


def to_stage(x, y):
    w = _weight(x-STAND[0], y-STAND[1])
    return x+w*OFFSET[0], y+w*OFFSET[1]


def to_rules(u, v):
    x, y = u, v
    for _ in range(20):
        a, b = to_stage(x, y)
        x += u-a
        y += v-b
        if abs(u-a)+abs(v-b) < 1e-6:
            break
    return x, y


def pose(frame, motion, walk_sample=None):
    # Strip baked translation and yaw. Keep the body pose, including transfer
    # of weight, and drive location from the actual household simulation.
    drinking = frame['phase'] == 'drink'
    time = frame['time'] if frame['phase'] != 'idle' else 2.4
    if frame['phase'] == 'walk' and walk_sample is not None:
        time = walk_sample
    if not drinking and frame['holder']:
        time = 3.82
    index = min(len(motion)-1, max(0, time*30))
    a, b = motion[int(index)], motion[math.ceil(index)]
    f = index-int(index)
    tx, ty = (a[i]+f*(b[i]-a[i]) for i in (0, 1))
    heading = a[2]+f*((b[2]-a[2]+180)%360-180)
    yaw = frame['heading'] - (SOURCE_HEADING if drinking else math.radians(heading))
    dx, dy = rotate(tx, ty, yaw)
    x, y = to_stage(frame['x'], frame['y'])
    cx, cy, cz = position(x, y, elevation(x, y, frame['zone']))
    return time, (cx-dx, cy-dy, cz), math.degrees(yaw)


def camera_pose(cx, cy, scale):
    # Same orthographic field width and direction as the existing daily lens.
    return position(cx, cy, 5000*DEPTH), WIDTH*UNIT/scale
