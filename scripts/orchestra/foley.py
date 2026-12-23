from studio import Mix


def horse(m, t, v):
    m.sample("neigh", t, v, -0.33, 0.965, 0.515, 2.06, 0.47, top=9700, bottom=160)


def hooves(m, t, v):
    m.sample("hooves", t, v, 0.14, 1.14, 0.19, 2.33, 0.21, release=0.23)
    m.sample("herd", t + 0.16, v * 0.56, -0.23, 0.845, 10.69, 2.2, 0.27, top=5500)
    m.sample("hooves", t + 0.34, v * 0.53, 0.41, 0.98, 2.88, 1.9, 0.19)


def cry(m, t, v, variant=0):
    # The crowd's response sits deeper in the valley than the voices at the front.
    m.sample(
        "charge",
        t + 0.073,
        v * 0.56,
        0.08,
        0.864,
        0.35 if not variant else 2.1,
        2.45,
        0.66,
        0.058,
        0.97,
        4400,
        120,
    )
    m.sample(
        "charge",
        t + 0.31,
        v * 0.4,
        -0.39,
        0.79,
        4.8,
        2.17,
        0.65,
        0.065,
        0.94,
        3050,
        160,
    )
    shouts = [("cry4", 0.656), ("cry1", 1.26), ("cry5", 0.37), ("cry7", 0.63)]
    for i, (key, at) in enumerate(shouts):
        p = [1.066, 0.842, 0.95, 0.773][i] * (1 if not variant else 0.893)
        m.sample(
            key,
            t + 0.08 * ((i + variant) % 4),
            v * [0.44, 0.37, 0.24, 0.2][i],
            [-0.31, 0.32, 0.65, -0.55][i],
            p,
            at,
            [1.28, 1.96, 1.75, 2.23][(i + variant) % 4],
            0.57,
            0.05,
            0.74,
            5800,
            130,
        )


def metal(m, t, v, variant=0):
    m.sample(
        "swing", t, v * 0.38, 0.06, 0.87, 0.03 if not variant else 0.46, 0.31, 0.18
    )
    m.sample(
        "clang",
        t + 0.116,
        v * 0.75,
        -0.24,
        0.97 if not variant else 0.804,
        0.626 if not variant else 6.45,
        1.21,
        0.37,
    )
    m.sample(
        "clash",
        t + 0.142,
        v * 0.68,
        0.14,
        1.034 if not variant else 0.85,
        0,
        0.91,
        0.32,
    )
    m.sample("strike", t + 0.151, v * 0.77, 0.02, 0.64, 2.438, 1.02, 0.23, top=3600)
    m.sample("duel", t + 0.294, v * 0.37, 0.41, 0.98, 0.441, 0.68, 0.34)


def row(m, t, v):
    m.sample("shaft", t, v * 0.59, 0.31, 0.715, 0.192, 0.88, 0.29)
    for i in range(8):
        pan = (i - 3.5) * 0.21
        at = t + i * 0.052 + m.rng.random() * 0.03
        m.sample(
            "hit",
            at,
            v * (0.72 + 0.23 * m.rng.random()),
            pan,
            0.53 + 0.21 * m.rng.random(),
            0.242,
            0.55,
            0.33,
            top=7500,
        )
        m.sample("duel", at + 0.03, v * 0.33, -pan, 0.73 + i * 0.037, 0, 0.6, 0.43)
    m.hit("frame", t + 0.058, v * 1.2, -0.12, 0.82)


def bow(m, t, v):
    for i in range(16):
        dt = (i / 16) ** 1.58 * 0.224
        pan = (-1 if i % 2 else 1) * m.rng.random() * 0.74
        speed = 0.73 + 0.46 * m.rng.random()
        m.sample(
            "release" if i % 2 else "loose",
            t + dt,
            v * 0.53,
            pan,
            speed,
            0.036 if i % 2 else 0.072,
            0.44,
            0.36,
        )
    m.sample("arrow", t + 0.031, v * 0.82, 0.11, 0.78, 0.239, 0.54, 0.39)
    m.sample("shaft", t + 0.042, v * 0.52, 0.17, 1.05, 2.16, 0.85, 0.22)


def air(m, t, v):
    m.wind(t, 0.789, v * 0.71, 249, 2420, -0.14)
    for i in range(5):
        m.sample(
            "flyby",
            t + i * 0.104,
            v * (0.5 + 0.4 * m.rng.random()),
            0.71 - i * 0.345,
            0.62 + 0.44 * m.rng.random(),
            0.033,
            0.61,
            0.19,
            top=11200,
        )


def march(m, t, v):
    for i in range(3):
        m.sample(
            "march",
            t + i * 0.083,
            v * [1, 0.65, 0.62][i],
            (i - 1) * 0.365,
            [1, 0.94, 1.085][i],
            i * 1.39,
            2.25,
            0.29,
            0.02,
            0.22,
            5100,
        )
    m.sample("shaft", t + 0.01, 0.3 * v, 0.193, 0.95, 0.204, 1.08, 0.18)


def unsheathe(m, t, v):
    m.sample("draw", t, v * 0.63, -0.26, 1.032, 1.177, 0.813, 0.46)
    m.sample("draw", t + 0.11, v * 0.47, 0.44, 0.88, 2.65, 1.26, 0.34)
    m.sample("clash", t + 0.125, v * 0.69, 0.21, 0.83, 0, 1.14, 0.45)


def impact(m, t, v):
    for at, p, ratio in [(0, 0.21, 0.75), (0.187, -0.18, 1)]:
        m.sample("strike", t + at, v * ratio, p, 0.72, 6.93, 0.77, 0.21, top=3600)
        m.sample("hit", t + at + 0.011, v * 0.74 * ratio, p, 0.79, 0.26, 0.54, 0.32)
        m.hit("muted", t + at, v * 0.91 * ratio, -p, 0.77, 0.91, 0.23)


def scuffle(m, t, v):
    for i in range(7):
        k = t + i * 0.296 + m.rng.random() * 0.19
        side = 0.3 + 0.59 * m.rng.random()
        side *= 1 if i % 2 else -1
        m.sample("duel", k, v * 0.61, side, 0.65 + 0.44 * m.rng.random(), 0, 0.64, 0.33)
        m.sample(
            "strike",
            k + 0.089,
            v * 0.75,
            side,
            0.75 + 0.52 * m.rng.random(),
            [2.475, 6.89, 11.87][i % 3],
            0.67,
            0.48,
            top=7600,
        )
        if i % 2 == 1:
            m.sample(
                "effort",
                k - 0.094,
                v * 0.31,
                -side,
                0.94,
                [0, 3.135, 9.06][i % 3],
                0.5,
                0.32,
                top=5100,
                bottom=103,
            )


def horn_call(m, t, v, high=False):
    for i, (n, d) in enumerate(
        [(50, 0.39), (57, 1.05)] if not high else [(57, 0.36), (62, 1.16)]
    ):
        pos = t + i * 0.275
        m.note("horn", pos, n, d, v, -0.08, 2, 0.038)
        m.note("fanfare", pos + 0.027, n + 12, d, v * 0.52, 0.29, -3, 0.023)
        m.note("trombone", pos + 0.042, n - 12, d, v * 0.51, -0.17, -1, 0.036)
    m.hit("frame", t + 0.014, v * 0.73, -0.05, 0.93)
    m.hit("bass", t + 0.288, v * 1.07, -0.06, 1.09)


def write_samples():
    for key, layer, duration, level in [
        ("whinny", horse, 2.62, 0.124),
        ("gallop", hooves, 2.77, 0.156),
        ("shout", cry, 3.2, 0.147),
        ("charge", lambda m, t, v: cry(m, t, v, 1), 3.2, 0.147),
        ("steel", metal, 1.76, 0.111),
        ("iron", lambda m, t, v: metal(m, t, v, 1), 1.76, 0.114),
        ("draw", unsheathe, 1.96, 0.119),
        ("shafts", row, 1.79, 0.115),
        ("loose", bow, 1.4, 0.11),
        ("arrows", air, 1.48, 0.126),
        ("march", march, 2.7, 0.143),
        ("impact", impact, 1.41, 0.133),
        ("struggle", scuffle, 3, 0.108),
        ("command", horn_call, 2.27, 0.163),
        ("triumph", lambda m, t, v: horn_call(m, t, v, True), 2.3, 0.162),
    ]:
        m = Mix(duration)
        layer(m, 0, 1)
        m.output(key, level, fade=0.3, rate="112k")
    for idx, (name, start) in enumerate(
        [("effort", 1.12), ("grunts", 3.741), ("effort", 9.05), ("grunts", 8.914)]
    ):
        m = Mix(1.05)
        m.sample(
            name,
            0,
            1,
            0.05,
            [0.86, 0.94, 0.99, 0.846][idx],
            start,
            0.685,
            0.33,
            top=6350,
            bottom=114,
        )
        m.output("effort" + str(idx), 0.094, fade=0.29, rate="96k")


if __name__ == "__main__":
    write_samples()
