"""Bar-aligned field pieces. The browser can sequence any of the four movements."""

from foley import cry
from score import CHORD, Mix, call, impact, rhythm, rolls, sustain


def phrase(m, voice, t, notes, v, pan):
    for n, d in notes:
        if n:
            m.note(
                voice,
                t,
                n,
                d + 0.067,
                v * (0.89 + 0.21 * m.rng.random()),
                pan,
                rise=min(0.123, d * 0.25),
                tail=min(0.31, d * 0.32),
            )
        t += d


def pluck(m, t, seq, level, step=0.375, offset=0):
    for i, n in enumerate(seq):
        if n:
            m.note(
                "harp",
                t + step * i,
                n + offset,
                2.69,
                level * (0.81 + 0.34 * m.rng.random()),
                -0.48 + 0.093 * i,
            )


def camp():
    m = Mix(48)
    for i, ch in enumerate("DDbgdcgADbga"):
        t = i * 4
        sustain(m, t, ch, 4, 0.64, 0.67)
        if i % 3 == 0:
            m.hit("bronze", t, 0.24, 0.28, 0.74, 5.2, 0.7)
            m.wind(t, 7.72, 0.125, 155, 1250, 0.43)
        r, f, x, y, z = CHORD[ch]
        pluck(
            m,
            t + 0.012,
            [r + 12, f + 12, x + 12, 0, y + 12, z + 12, y + 12, 0, x + 12],
            0.68,
            0.434,
        )
        if i % 2 == 0:
            m.hit("bass", t, 0.57, 0.22, 0.93)
            m.hit("hand", t + 2.75, 0.24, -0.19, 0.94)
        if i in (5, 6, 7, 8):
            for k in range(2):
                rhythm(m, t + 2 * k, ch, 0.35, 2)
    phrase(
        m,
        "flute",
        0.9,
        [
            (69, 2.25),
            (72, 0.7),
            (74, 2.45),
            (76, 0.5),
            (77, 0.75),
            (76, 0.45),
            (74, 2.4),
            (69, 1.5),
        ],
        0.31,
        -0.27,
    )
    phrase(
        m,
        "oboe",
        9,
        [(65, 1.65), (62, 0.66), (60, 1.79), (58, 1.2), (60, 0.83), (62, 3.34)],
        0.26,
        0.19,
    )
    for t, n, d in [
        (16, 50, 2.83),
        (19, 57, 1.06),
        (20, 55, 2.4),
        (22.5, 52, 1.41),
        (24, 46, 2.52),
        (27, 53, 1.08),
        (28, 52, 1.93),
        (30, 49, 2.02),
        (32, 50, 3.69),
    ]:
        call(m, t, n, d, 0.41)
    phrase(
        m,
        "flute",
        32.6,
        [
            (74, 3.4),
            (77, 1.5),
            (79, 0.5),
            (77, 1.5),
            (74, 0.5),
            (72, 2),
            (70, 0.5),
            (69, 2.48),
            (73, 2.5),
        ],
        0.32,
        -0.29,
    )
    pluck(m, 44, [57, 61, 64, 69, 76], 0.34, 0.72)
    m.output("vale", 0.123, True, rate="128k")


def drums():
    m = Mix(16)
    for i in range(8):
        t = i * 2
        impact(m, t, 1.02 if i % 4 == 0 else 0.74)
        for pos, name, level in [
            (0.375, "ghost", 0.24),
            (0.744, "frame", 0.81),
            (0.767, "low", 0.65),
            (1, "hand", 0.45),
            (1.245, "high", 0.48),
            (1.5, "muted", 0.85),
            (1.53, "snare", 0.22),
        ]:
            if i in (2, 5) and pos > 1:
                continue
            m.hit(
                name,
                t + pos,
                level,
                [0.03, -0.34, 0.41, -0.21][int(pos * 8) % 4],
                0.79 + 0.14 * m.rng.random(),
            )
        if i % 2 == 1:
            m.hit("frame", t + 1.75, 0.82, -0.23, 0.73)
            m.hit("low", t + 1.8, 0.45, 0.34, 1.07)
    rolls(m, 8, 0.78, 1.81)
    rolls(m, 16, 0.84, 1.213)
    m.output("drums", 0.123, True, rate="112k")


def field(piece):
    # The battle theme rises in pitch as the march turns into a counterpoint between
    # the horns and upper strings. The night movement leaves open spaces for field cues.
    title, chords = [
        ("advance", "dDdbggcAddcbggAa"),
        ("bronze", "ddbbccAaddggbcAa"),
        ("embers", "ggdbfcAabbggdcAa"),
        ("river", "DDescgbADbgedbAa"),
    ][piece]
    m = Mix(32, 123 + piece)
    for i, ch in enumerate(chords):
        t = i * 2
        r, f, x, y, z = CHORD[ch]
        swell = 1 if i in (0, 4, 8, 12) else 0.84
        sustain(m, t, ch, 2, 0.78 * swell, [0.53, 0.83, 0.94, 0.63][piece])
        if piece == 0:
            rhythm(m, t, ch, 0.78 + 0.3 * (i > 6), [2, 1, 1, 2, 1, 1, 0, 1][i % 8])
            if i % 2 == 0:
                impact(m, t, 0.69)
            m.hit("hand", t + 0.73, 0.47, -0.3, 0.95)
            m.hit("high", t + 1.515, 0.52, 0.243, 0.87)
        if piece == 1:
            rhythm(m, t, ch, 1.07, i % 2)
            impact(m, t, 0.81, i in (0, 8))
            m.hit("kettle", t + 0.76, 0.42, -0.17, 0.814)
            m.hit("frame", t + 1.48, 0.77, 0.36, 0.78)
            m.hit("low", t + 1.523, 0.58, -0.26, 0.72)
            m.hit("ghost", t + 1.734, 0.32, -0.48, 0.92)
        if piece == 2:
            pluck(m, t, [r + 12, f + 12, z, 0, x + 12, 0, y + 12, 0], 0.48, 0.25)
            rhythm(m, t, ch, 0.65, 1 if i < 8 else 0)
            if i % 2 == 0:
                m.hit("bass", t, 0.92, 0.13, 0.85)
                m.hit("wash", t, 0.18, -0.45, 0.74)
        if piece == 3:
            if i % 4 == 0:
                m.wind(t, 8, 0.141, 140, 1240, 0.31)
            pluck(
                m,
                t,
                [r + 12, x + 12, y + 12, 0] if i % 2 == 0 else [z + 12, x + 12, 0, y],
                0.58,
                0.5,
            )
            if i % 3 == 0:
                m.hit("bronze", t + 0.007, 0.28, 0.42, 0.68)
            if i >= 12:
                rhythm(m, t, ch, 0.44, 2)
            if i % 4 == 2:
                m.hit("bass", t, 0.72, 0.24, 0.83)
    if piece == 0:
        calls = [
            (0, 50, 2.6),
            (3, 57, 1.1),
            (4, 53, 2.13),
            (6, 58, 1.92),
            (8, 55, 2.45),
            (11, 50, 0.98),
            (12, 52, 1.43),
            (13.5, 55, 0.65),
            (14, 57, 1.45),
            (24, 46, 2.02),
            (26, 50, 2),
            (28, 52, 1.5),
            (29.5, 49, 0.55),
            (30, 57, 1.93),
        ]
        for t, n, d in calls:
            call(m, t, n, d, 0.67, t in (0, 14, 30))
        phrase(
            m,
            "oboe",
            16,
            [
                (62, 1.5),
                (65, 0.5),
                (69, 1.6),
                (65, 0.4),
                (67, 1.7),
                (64, 0.4),
                (65, 1),
                (62, 2.5),
            ],
            0.47,
            -0.21,
        )
        rolls(m, 16, 0.67, 1.5)
    if piece == 1:
        for i, (base, seq) in enumerate(
            [
                (50, [50, 57, 53, 58, 55, 52, 49, 57]),
                (57, [62, 57, 58, 55, 53, 55, 52, 49]),
            ]
        ):
            for j, n in enumerate(seq):
                t = 16 * i + 2 * j
                call(m, t, n, 1.5 if j % 2 == 0 else 2.13, 0.89, j % 4 in (0, 1))
                if j % 2 == 0:
                    call(m, t + 1.5, base, 0.56, 0.69)
        rolls(m, 16, 0.86, 1.42)
        rolls(m, 32, 0.89, 1.98)
    if piece == 2:
        phrase(
            m,
            "viol",
            0,
            [
                (70, 2.4),
                (69, 0.65),
                (67, 0.95),
                (65, 2),
                (62, 1),
                (65, 1),
                (69, 2.5),
                (67, 1.5),
                (64, 2),
                (61, 1.97),
            ],
            0.69,
            -0.32,
        )
        phrase(
            m,
            "oboe",
            0.54,
            [
                (62, 3),
                (57, 1.47),
                (58, 1.69),
                (62, 1.5),
                (65, 1),
                (64, 1),
                (60, 1.7),
                (57, 1.65),
            ],
            0.4,
            0.35,
        )
        phrase(
            m,
            "flute",
            16,
            [
                (77, 1.5),
                (76, 0.5),
                (74, 1.62),
                (77, 0.38),
                (79, 2),
                (81, 1.64),
                (79, 0.36),
                (77, 1),
                (74, 1),
                (76, 2),
                (73, 2.7),
            ],
            0.38,
            -0.23,
        )
        for t, n in [(16, 53), (20, 50), (24, 57), (26, 55), (28, 52)]:
            call(m, t, n, 2.05, 0.6)
        impact(m, 16, 0.66, True)
    if piece == 3:
        phrase(
            m,
            "cello",
            1,
            [
                (50, 2),
                (57, 1.1),
                (60, 0.8),
                (58, 2.22),
                (55, 1.2),
                (50, 2.1),
                (52, 1.5),
                (53, 1.23),
                (50, 1.8),
            ],
            0.64,
            0.32,
        )
        phrase(
            m,
            "flute",
            14.5,
            [
                (69, 1.6),
                (74, 2.3),
                (77, 0.62),
                (76, 1),
                (74, 1.86),
                (75, 2.12),
                (74, 2.01),
                (70, 1.5),
                (69, 3.7),
            ],
            0.36,
            -0.31,
        )
        call(m, 28, 52, 2, 0.41)
        call(m, 30, 49, 2.12, 0.44)
    m.output(title, [0.148, 0.158, 0.139, 0.122][piece], True, rate="144k")


def victory():
    # Return the horn call in D major. Let the crowd answer once, then make
    # space for the muted brass and harp while the commanders see their losses.
    m = Mix(35, 311)
    for i, c in enumerate("DbcaMDgAMDgbDcaM"):
        t = i * 2
        v = 1.08 if i < 5 else 0.52 if i < 14 else 0.77
        sustain(m, t, c, 2 if i < 15 else 3.46, v)
        if i < 5:
            rhythm(m, t, c, 0.78, 1)
            impact(m, t, 0.96, i in (0, 4))
            m.hit("ghost", t + 0.724, 0.38, 0.32, 0.94)
            m.hit("frame", t + 1.49, 0.66, 0.27, 1.08)
        else:
            root, fifth, mid, third, top = CHORD[c]
            pluck(
                m,
                t,
                [root + 12, fifth + 12, mid + 12, third + 12, top + 12],
                0.58,
                0.375,
            )
            if i in (8, 12, 15):
                m.hit("bass", t, 0.83, 0.3, 0.9)
    for t, n, d in [
        (0, 50, 0.64),
        (0.5, 57, 0.58),
        (1, 62, 1.17),
        (2, 65, 1.5),
        (3.5, 62, 0.71),
        (4, 60, 1.82),
        (5.5, 55, 0.74),
        (6, 57, 1.41),
        (7.22, 61, 0.79),
        (8, 62, 2.51),
    ]:
        call(m, t, n, d, 1.05, True)
    rolls(m, 8, 0.95, 1.5)
    cry(m, 0.86, 1.11)
    phrase(
        m,
        "flute",
        11,
        [
            (74, 1),
            (70, 1.3),
            (67, 0.68),
            (69, 2.34),
            (73, 0.7),
            (74, 2.34),
            (76, 0.66),
            (74, 2.1),
        ],
        0.38,
        -0.24,
    )
    phrase(
        m,
        "cello",
        18,
        [
            (50, 1.61),
            (57, 0.47),
            (58, 1.44),
            (62, 0.78),
            (65, 1.9),
            (62, 1.5),
            (57, 0.4),
            (55, 1.9),
        ],
        0.59,
        0.31,
    )
    for t, n, d in [(26, 55, 1.7), (28, 57, 1.88), (30, 62, 3.1)]:
        call(m, t, n, d, 0.59)
    m.hit("bronze", 30, 0.59, -0.14, 0.82, 4.35)
    m.output("victory", 0.126, fade=2.4, rate="128k")


def defeat():
    # The same interval as the opening, falling instead of rising.
    m = Mix(35, 143)
    m.wind(0, 12, 0.19, 75, 1440, 0.3)
    m.hit("muted", 0.03, 1.48, -0.02, 0.72)
    m.hit("gong", 0.11, 0.54, -0.35, 0.71, 6.22, 0.71)
    for i, c in enumerate("dbgcDgad"):
        t = i * 4
        sustain(m, t, c, 4, 0.51, 0.69 if i < 6 else 0.47)
        if i > 0:
            r, f, x, y, z = CHORD[c]
            pluck(m, t + 0.3, [r + 12, f + 12, x + 12, y + 12, z + 12], 0.28, 0.71)
        if i in (1, 4, 7):
            m.hit("bass", t, 0.71, 0.24, 0.76)
    call(m, 0.11, 57, 1.96, 0.69)
    call(m, 2, 50, 3.06, 0.64)
    phrase(
        m,
        "cello",
        0.55,
        [
            (62, 2.3),
            (60, 1.17),
            (58, 2.71),
            (57, 1.31),
            (55, 2.7),
            (53, 0.97),
            (55, 2.31),
            (50, 3.98),
        ],
        0.77,
        0.24,
    )
    phrase(
        m,
        "oboe",
        13.1,
        [
            (67, 2.4),
            (65, 0.79),
            (64, 2.41),
            (62, 0.94),
            (58, 2.54),
            (57, 1.59),
            (61, 2.8),
            (62, 3.36),
        ],
        0.44,
        -0.28,
    )
    call(m, 25.66, 57, 2.47, 0.47)
    call(m, 28, 50, 3.53, 0.41)
    m.wind(26, 8.21, 0.14, 100, 1590, -0.36)
    m.output("defeat", 0.099, fade=2.1, rate="128k")


if __name__ == "__main__":
    camp()
    drums()
    for i in range(4):
        field(i)
    victory()
    defeat()
