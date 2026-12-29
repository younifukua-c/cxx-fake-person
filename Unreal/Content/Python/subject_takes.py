"""MetaHuman editor sources. No project motion, gameplay or speech is inferred here."""
from subject_catalog import OPTIONAL


FPS = 60
LOCOMOTION = OPTIONAL + "Animation/UEFNAnimPreset/Locomotion/AS_MH_Neutral_"
PHASES = {"idle": "Stand_Idle_Loop", "start": "Walk_Start_F_Rfoot",
          "walk": "Walk_Loop_F", "stop": "Walk_Stop_F_Lfoot"}
RUN = ("Run_Start_F_Lfoot", "Run_Loop_F", "Run_Stop_F_Lfoot")
TEMPLATES = OPTIONAL + "Animation/TemplateAnimations/"
PAIRS = {
    "wait": TEMPLATES + "Technical_Loops/Idle/mhc_mh001_fmn_{}_idle",
    "concern": TEMPLATES + "Expression_Loops/FearB/mhc_mh002_fmn_{}_facialloop_fear_m_s001",
}


def performance(name, seconds):
    """Build native section ranges in display frames. End frames are exclusive."""
    def length(path):
        count = round(FPS * seconds(path))
        if count < 1:
            raise ValueError("Missing duration for " + path)
        return count

    if name in PAIRS:
        # Normally the face runs at 60 Hz and body at 30 Hz. Trim the
        # longer tail instead of wrapping the shorter track or drifting.
        paths = [PAIRS[name].format(kind) for kind in ("b", "f")]
        end = min(map(length, paths))
        rows = [dict(component=c, asset=p, start=0, end=end)
                for c, p in zip(("body", "face"), paths)]
    elif name in ("walk", "run"):
        middle = RUN if name == "run" else (PHASES["start"], PHASES["walk"], PHASES["stop"])
        rows, end = [], 0
        for i, clip in enumerate((PHASES["idle"], *middle, PHASES["idle"])):
            path = LOCOMOTION + clip
            frames = length(path)
            if i in (0, 4):
                frames = min(frames, 2*FPS)
            rows.append(dict(component="body", asset=path, start=end, end=end+frames))
            end += frames
    else:
        raise ValueError("Unknown editor take " + name)
    return dict(name=name, fps=FPS, frames=end, sections=rows)
