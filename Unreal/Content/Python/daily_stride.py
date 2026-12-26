"""Use planted-foot distance to sample the calibrated approach take."""
from bisect import bisect_right
import math


class Stride:
    def __init__(self, calibration):
        self.calibration = calibration
        self.previous = None
        self.distance = 0

    def sample(self, frame):
        travel = frame["travelCm"]
        previous, self.previous = self.previous, travel
        if frame["phase"] != "walk" or frame["holder"] or previous is None or travel < previous:
            self.distance = 0
            return None
        self.distance += travel-previous
        if self.distance < .001:
            return None
        return self.at(self.distance)

    def at(self, travel):
        c = self.calibration
        distances = c["distances"]
        first = c["first"]
        begin = distances[c["loop"]-first]
        if travel >= begin:
            travel = begin + (travel-begin) % (distances[-1]-begin)
        i = min(len(distances)-2, max(0, bisect_right(distances, travel)-1))
        fraction = (travel-distances[i])/(distances[i+1]-distances[i])
        start = first+i
        end = min(start+1, c["end"])
        return (start+fraction*(end-start))/c["fps"]


def camera_step(center, target, dt):
    # Avoid reapplying a stationary camera transform. A long frame should
    # not cut directly to the target as the driver resumes.
    if math.dist(center, target) < .015:
        return target
    weight = -math.expm1(-6*min(dt, .25))
    return tuple(a+(b-a)*weight for a, b in zip(center, target))
