"""Aurelia, original cues for the title, review, lobby and field.
Pitch is MIDI note number, time is in seconds. The pulse is 120 beats per minute.
"""

import sys

import foley
from studio import Mix

# Root, fifth and upper voicing. The open seconds above a low D recur throughout.
CHORD = {
    "d": (38, 45, 53, 57, 62),
    "D": (38, 45, 50, 57, 64),
    "b": (34, 41, 53, 58, 62),
    "g": (31, 38, 50, 58, 65),
    "a": (33, 40, 52, 57, 61),
    "A": (33, 40, 50, 57, 64),
    "f": (41, 48, 53, 57, 60),
    "c": (36, 43, 52, 55, 62),
    "e": (39, 46, 51, 55, 62),
    "s": (38, 45, 55, 57, 64),
    "M": (38, 45, 54, 57, 62),
}


def sustain(m, t, chord, d, v, strings=1):
    root, fifth, mid, third, top = CHORD[chord]
    m.note("bass", t, root, d + 0.23, v * 0.83, 0.27, rise=0.17)
    m.note("cello", t + 0.018, root + 12, d + 0.3, v * 0.49, 0.43, -3)
    m.note("cello", t + 0.063, fifth, d + 0.16, v * 0.36, 0.12, 4, 0.15)
    m.note("viol", t + 0.04, mid + 12, d + 0.31, v * 0.32 * strings, -0.55, 1, 0.29)
    m.note("viol", t + 0.077, top + 12, d + 0.19, v * 0.23 * strings, -0.29, -5, 0.21)
    m.note("viol", t + 0.103, third, d + 0.21, v * 0.24 * strings, 0.08, 5, 0.16)


def call(m, t, n, d, v, bright=False):
    m.note("horn" if bright else "darkhorn", t, n, d, v, -0.18, 0, 0.031)
    m.note("horn", t + 0.024, n, d * 0.98, v * 0.48, 0.25, 7, 0.062)
    m.note("trombone", t + 0.016, n - 12, d * 0.93, v * 0.54, 0.34, -3, 0.05)
    if bright:
        m.note("fanfare", t + 0.047, n + 12, d * 0.97, v * 0.38, -0.24, -5, 0.056)
        m.note("viol", t + 0.08, n + 12, d, v * 0.3, -0.44, 1, 0.12)


def impact(m, t, v, crash=False):
    m.hit("boom", t, v * 1.8, -0.12, 0.93)
    m.hit("bass", t + 0.036, v * 1.22, 0.13, 1.165)
    m.hit("kettle", t - 0.012, v * 0.61, -0.37, 0.818)
    m.hit("frame", t + 0.013, v * 0.88, 0.26, 0.787)
    if crash:
        m.hit("crash", t, v * 0.37, -0.29, 0.84)
        m.hit("gong", t + 0.047, v * 0.48, 0.34, 0.755, 4.75, 0.58)


def rhythm(m, t, chord, v, pattern=0):
    root, fifth, mid, third, top = CHORD[chord]
    parts = (
        (root, fifth, root, mid, root, fifth, third, fifth),
        (root, root, None, fifth, root, mid, fifth, None),
        (root, None, fifth, root, None, root, None, fifth),
    )
    for i, n in enumerate(parts[pattern % 3]):
        if n is None:
            continue
        level = (
            v
            * [1, 0.39, 0.57, 0.74, 0.52, 0.42, 0.81, 0.43][i]
            * (0.86 + 0.3 * m.rng.random())
        )
        at = t + i * 0.25
        m.note("spic", at, n, 0.38, level, 0.235, 3 if i % 2 else -1)
        if i in (0, 3, 6):
            m.note("spic", at + 0.014, n + 12, 0.375, level * 0.68, -0.12, 7)
        if pattern == 0 or i % 2:
            m.note(
                "ost",
                at + 0.016,
                [mid, top, third, mid][i % 4] + 12,
                0.31,
                level * 0.52,
                -0.47,
                -2,
            )


def rolls(m, at, v, duration):
    # A slow cymbal and timpani swell below a measured accelerando.
    m.hit("swell", at - duration, v * 0.36, -0.27, 2.06 / duration, duration + 0.66)
    m.hit("rumble", at - duration, v * 0.47, 0.22, 1.44 / duration, duration + 0.24)
    for i in range(12):
        k = (i / 12) ** 0.76
        m.hit(
            "low" if i % 2 else "high",
            at - duration * (1 - k),
            v * (0.07 + 0.38 * k),
            (-0.35 + 0.7 * k),
            0.82 + 0.053 * k,
            0.75,
        )


def vanguard():
    # Each opponent enters on a downbeat. Shorter reviews pick up at bar 2 or 3.
    m = Mix(6, 41)
    for i, c in enumerate("bga"):
        t = 2 * i
        impact(m, t, 1, i == 2)
        sustain(m, t, c, 2, 0.81)
        rhythm(m, t, c, 0.92, 1)
        call(m, t, [53, 55, 57][i], 1.65, 0.8, i == 2)
        m.hit("frame", t + 0.752, 0.75, -0.25)
        m.wind(t + 0.21, 1.64, 0.39, 130, 2430, 0.31 - i * 0.24)
    foley.hooves(m, 0.04, 0.74)
    foley.row(m, 2.4, 1.22)
    foley.march(m, 3.84, 0.76)
    rolls(m, 5.96, 1.1, 1.67)
    m.output("vanguard", 0.157, fade=0.11, rate="160k")


def review():
    m = Mix(21, 24)
    m.wind(0, 6, 0.25, 72, 840)
    for t, c, d, v in [
        (0, "D", 4, 0.78),
        (4, "b", 2, 0.74),
        (6, "g", 2, 0.74),
        (8, "d", 2, 1.06),
        (10, "c", 2, 0.88),
        (12, "A", 2, 0.47),
        (14, "b", 2, 1.08),
        (16, "c", 2, 1.14),
        (18, "D", 2.21, 1.26),
    ]:
        sustain(m, t, c, d, v)
    for t, c, v, i in [
        (0, "D", 1, 1),
        (2, "D", 0.74, 2),
        (4, "b", 0.92, 1),
        (6, "g", 1.14, 1),
        (8, "d", 1.24, 0),
        (10, "c", 1.25, 0),
        (12, "A", 0.43, 2),
        (14, "b", 1.26, 0),
        (16, "c", 1.34, 0),
    ]:
        rhythm(m, t, c, v, i)
    for t, n, d, v, brass in [
        (0, 50, 1.54, 0.97, False),
        (1.48, 57, 0.59, 0.68, False),
        (2, 62, 0.94, 0.54, False),
        (4, 53, 1.71, 0.73, False),
        (5.49, 50, 0.58, 0.53, False),
        (6, 55, 1.78, 0.74, False),
        (8, 50, 1.54, 1.03, True),
        (9.5, 53, 0.61, 0.91, True),
        (10, 55, 1.01, 1, True),
        (11, 60, 1.22, 1.12, True),
        (12, 57, 1.48, 0.81, False),
        (14, 58, 1.73, 1.19, True),
        (15.5, 57, 0.6, 0.91, True),
        (16, 55, 0.91, 0.95, True),
        (16.75, 52, 0.77, 0.95, True),
        (17.415, 57, 0.66, 1.04, True),
        (18, 62, 2.1, 1.27, True),
    ]:
        call(m, t, n, d, v, brass)
    for i, n in enumerate([62, 65, 69, 74, 76, 81]):
        m.note("harp", 2 + i * 0.143, n, 1.73, 0.84, -0.45 + i * 0.127)
    for t, v in [
        (0, 1.22),
        (2, 0.61),
        (4, 1.19),
        (5.5, 0.97),
        (7, 1.12),
        (8, 1.07),
        (10, 1.11),
        (11.5, 0.79),
        (14, 1.24),
        (16, 0.9),
        (16.75, 0.88),
        (17.5, 0.83),
        (18, 1.58),
    ]:
        impact(m, t, v, t in (0, 8, 14, 18))
    for t in [
        1.25,
        3.75,
        5.25,
        6.5,
        8.75,
        9.5,
        10.75,
        12,
        14.75,
        15.5,
        16.5,
        17.25,
        18.81,
    ]:
        m.hit("hand", t, 0.85, 0.37, 0.89)
        m.hit("low", t + 0.044, 0.66, -0.22, 0.74)
    rolls(m, 8, 0.93, 1.44)
    rolls(m, 12, 1.24, 1.96)
    rolls(m, 18, 1.02, 1.77)
    m.note("viol", 18.05, 81, 2, 0.31, -0.43)
    # Foley is mixed separately around the five field cuts. Keep the shots synchronized
    # even if the local client joins after the flyover has begun.
    foley.hooves(m, 0, 1.17)
    foley.horse(m, 0.45, 2.7)
    m.sample("shaft", 2.025, 1.34, 0.21, 0.916, 0.21, 0.84)
    foley.bow(m, 3.018, 2.19)
    foley.air(m, 3.14, 2.01)
    foley.row(m, 4.23, 1.61)
    foley.unsheathe(m, 5.45, 1.37)
    foley.metal(m, 5.872, 1.73)
    foley.cry(m, 5.83, 1.18)
    foley.impact(m, 7.68, 1.55)
    foley.cry(m, 7.85, 1.85, 1)
    m.wind(8.4, 3.2, 0.45, 70, 1730, 0.24)
    m.wind(11.67, 2.31, 0.91, 56, 570, -0.18)
    m.wind(12.22, 1.42, 0.65, 240, 3210, 0.16)
    m.hit("bronze", 11.96, 0.6, 0.1, 0.686)
    foley.unsheathe(m, 14.36, 1.05)
    foley.row(m, 14.85, 0.9)
    foley.cry(m, 15.08, 1.95)
    m.wind(16.46, 2.39, 0.71, 99, 1930, -0.16)
    m.output("overture", 0.175, fade=1.2, rate="176k")


def title():
    m = Mix(15.6, 18)
    m.wind(0, 6, 0.26, 78, 1240)
    for i, chord in enumerate("DDbgdcAD"):
        t = i * 2
        sustain(m, t, chord, 2, 0.81 if t < 8 else 1.13)
        rhythm(m, t, chord, 1.18 if i > 3 else 0.86, 1 if i < 5 else 0)
        if i < 7:
            impact(m, t, 1.1, t in (0, 10))
        if i < 6:
            m.hit("frame", t + 0.75, 0.78, 0.14, 0.84)
    for i, (t, n, d) in enumerate(
        [
            (0, 50, 2.6),
            (2.5, 57, 1.31),
            (3.75, 58, 1.39),
            (5.25, 53, 0.77),
            (6, 55, 1.67),
            (7.5, 57, 0.55),
            (8, 50, 1.73),
            (9.76, 55, 1.08),
            (10.5, 60, 1.7),
            (12, 57, 1.76),
            (13.56, 62, 1.874),
        ]
    ):
        call(m, t, n, d, 1.16, i >= 7)
    for i in range(3):
        foley.march(m, i * 2.05, 0.84)
    rolls(m, 5.31, 0.88, 1.52)
    foley.unsheathe(m, 5.435, 1.24)
    foley.cry(m, 6.5, 1.28)
    foley.row(m, 8.3, 1.1)
    rolls(m, 9.8, 0.98, 1.71)
    foley.hooves(m, 9.8, 0.93)
    foley.bow(m, 10.965, 1.46)
    foley.air(m, 11.092, 1.21)
    foley.scuffle(m, 12.8, 0.87)
    foley.cry(m, 12.18, 1.62, 1)
    impact(m, 13.55, 1.18, True)
    m.output("prologue", 0.158, fade=1.14, rate="160k")


if __name__ == "__main__":
    if len(sys.argv) < 2 or "vanguard" in sys.argv:
        vanguard()
    if len(sys.argv) < 2 or "review" in sys.argv:
        review()
    if len(sys.argv) < 2 or "title" in sys.argv:
        title()
