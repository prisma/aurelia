"""Offline sampled orchestra. Run with uv from this directory, see docs/sound.md."""

import json
import os
import subprocess
from functools import lru_cache
from math import gcd
from pathlib import Path
from urllib.parse import quote

import numpy as np
import soundfile as sf
from scipy import signal

BASE = Path(__file__).resolve().parent
CACHE = Path(os.environ.get("AURELIA_SAMPLES", BASE.parents[1] / "output" / "samples"))
OUT = BASE.parents[1] / "public" / "audio"
INSTRUMENTS = json.loads((BASE / "instruments.json").read_text())
RECORDINGS = json.loads((BASE / "foley.json").read_text())
RATE = 32000
SEED = 0x5A83
HALL = 2.85
FILES = {}
for name, path in INSTRUMENTS.items():
    url = "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/master/" + quote(path)
    FILES[name] = (CACHE / "orchestra" / (name + ".wav"), url)
for name, source in RECORDINGS.items():
    FILES[name] = (CACHE / "recordings" / (name + ".mp3"), source["clip"])


def fetch(name):
    path, url = FILES[name]
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        temp = path.with_suffix(".part")
        subprocess.run(
            ["curl", "-fsSL", "--max-time", "100", "--retry", "2", url, "-o", temp],
            check=True,
        )
        temp.replace(path)
    return path


def hp(x, hz):
    return signal.sosfilt(
        signal.butter(2, hz, fs=RATE, btype="highpass", output="sos"), x, axis=0
    ).astype("f")


def lp(x, hz):
    return signal.sosfilt(
        signal.butter(2, hz, fs=RATE, output="sos"), x, axis=0
    ).astype("f")


def norm(x):
    # Normalize against the loudest 40 ms window, keeping transients intact.
    peak = np.max(abs(x))
    n = int(RATE * 0.04)
    rms = (
        np.sqrt((x[: len(x) // n * n].reshape(-1, n) ** 2).mean(axis=1)).max()
        if len(x) >= n
        else peak
    )
    return x / max(peak * 0.115, rms, 1e-5)


@lru_cache(maxsize=128)
def read(name):
    path = fetch(name)
    data, rate = sf.read(path, always_2d=True, dtype="float32")
    common = gcd(RATE, rate)
    x = signal.resample_poly(data.mean(axis=1), RATE // common, rate // common)
    x = hp(x, 26)
    if name in INSTRUMENTS:
        first = np.argmax(np.abs(x) > 0.009 * np.max(np.abs(x)))
        x = x[max(0, first - int(0.007 * RATE)) :]
    return x


def transpose(x, pitch):
    if abs(pitch - 1) < 0.0001:
        return x
    # Clips are band limited before resampling if the pitch shift is unusually large.
    if pitch > 1.12:
        x = lp(x, 14700 / pitch)
    return np.interp(np.arange(0, len(x) - 1, pitch), np.arange(len(x)), x).astype("f")


def envelope(x, attack, release):
    a, b = [min(len(x), int(t * RATE)) for t in (attack, release)]
    if a:
        x[:a] *= np.linspace(0, 1, a, dtype="f")
    if b:
        x[-b:] *= np.linspace(1, 0, b, dtype="f") ** 1.35


def note_number(name):
    # VSCO uses middle C = C3 except in the harp library.
    family, note = name.split("-")
    return (
        12 * (int(note[-1]) + (1 if family == "harp" else 2))
        + "C D EF G A B".index(note[0])
        + int("#" in note)
    )


@lru_cache(maxsize=160)
def keyed(instrument, note, cents):
    keys = [k for k in INSTRUMENTS if k.startswith(instrument + "-")]
    best = min(keys, key=lambda key: abs(note_number(key) - note))
    x = read(best)
    return norm(transpose(x, 2 ** ((note - note_number(best) + cents / 100) / 12)))


def reverb(seconds):
    seed = np.random.default_rng(SEED)
    t = np.arange(int(seconds * RATE)) / RATE
    ir = seed.normal(0, 1, len(t)) * np.exp(-6.4 * t / seconds) * (1 - np.exp(-t * 75))
    ir[t < 0.026] = 0
    ir = hp(lp(ir, 6600), 140)
    for dt, v in [(0.037, 6), (0.061, -4), (0.093, 4), (0.132, -3)]:
        ir[int(dt * RATE)] += v
    ir /= np.linalg.norm(ir)
    return ir


ROOM = reverb(HALL)
PERC = {
    "boom": "bdrum3_fff_1",
    "bass": "bdrum_ff_1",
    "muted": "bdrum_muted_ff_1",
    "hand": "EthnicLargeHand_hit_ff_1",
    "frame": "EthnicLargeSticks_hit_f_1",
    "low": "tenor_f_1",
    "high": "tenorH_f_1",
    "snare": "snare3_f_1",
    "ghost": "snare3_ppp_1",
    "wash": "susp_hit_woodmall_mp",
    "swell": "susp_hit_woodmall_roll_cresc",
    "crash": "crash_hit_ff_loose",
    "gong": "gong_hit_f",
    "bronze": "gong_hit_pp",
    "rumble": "bdrum_roll_short_2",
    "roll": "Timpani1_Roll_v3_rr1_Sum",
    "kettle": "Timpani1_Hit_v3_rr1_Sum",
    "kettle2": "Timpani3_Hit_v3_rr1_Sum",
    "kettle3": "Timpani5_Hit_v4_rr1_Sum",
}


class Mix:
    def __init__(self, length, seed=53):
        self.length = length
        self.rng = np.random.default_rng(seed)
        self.n = round(RATE * length)
        self.stereo = np.zeros((self.n + 4 * RATE, 2), dtype="f")
        self.send = np.zeros_like(self.stereo)

    def put(
        self, src, at, gain, pan=0, wet=0.34, attack=0.002, release=0.105, length=None
    ):
        start = int(at * RATE)
        if start >= len(self.stereo):
            return
        end = min(
            len(src),
            int(length * RATE) if length else len(src),
            len(self.stereo) - start,
        )
        x = src[:end].copy()
        envelope(x, attack, release)
        if start < 0:
            x = x[-start:]
            start = 0
        if not len(x):
            return
        pan = min(0.98, max(-0.98, pan))
        for ch, level in enumerate((1 - pan, 1 + pan)):
            y = x * (np.sqrt(level) * gain)
            self.stereo[start : start + len(x), ch] += y
            self.send[start : start + len(x), ch] += y * wet

    def sample(
        self,
        name,
        at,
        gain=1,
        pan=0,
        pitch=1,
        begin=0,
        length=2,
        wet=0.3,
        attack=0.004,
        release=0.13,
        top=14500,
        bottom=35,
    ):
        raw = read(name)
        sig = raw[round(begin * RATE) : int((begin + length * pitch + 0.001) * RATE)]
        sig = transpose(sig, pitch)
        if top < 14000:
            sig = lp(sig, top)
        self.put(norm(hp(sig, bottom)), at, gain, pan, wet, attack, release, length)

    def hit(self, name, at, gain=1, pan=0, pitch=1, length=3, wet=0.36):
        self.sample(
            PERC[name], at, gain, pan, pitch, 0, length, wet, 0.001, 0.17, bottom=24
        )

    def note(
        self, section, t, n, length, volume=1, pan=0, cents=0, rise=None, tail=None
    ):
        short = section in ("ost", "spic", "harp")
        start = t + (self.rng.random() - 0.5) * 0.016
        sig = keyed(section, n, cents)
        fadein = rise if rise is not None else (0.003 if short else 0.067)
        fadeout = (
            tail if tail is not None else min(0.254, length * (0.48 if short else 0.36))
        )
        self.put(
            sig, start, volume, pan, 0.30 if short else 0.43, fadein, fadeout, length
        )

    def wind(self, at, duration, gain, lo, hi, pan=0):
        n = int(RATE * duration)
        t = np.arange(n) / n
        noise = self.rng.normal(0, 1, n)
        x = hp(lp(noise, hi), lo)
        self.put(norm(x) * np.sin(t * np.pi) ** 1.25, at, gain, pan, 0.43)

    def render(self, loop=False):
        for ch in [0, 1]:
            # Discrete stereo reflections for the open valley.
            ir = ROOM if not ch else np.roll(ROOM, 367)
            wet = signal.oaconvolve(
                self.send[:, ch] * 0.76 + self.send[:, 1 - ch] * 0.24, ir
            )
            self.stereo[:, ch] += wet[: len(self.stereo)]
        if loop:
            n = min(self.n, 4 * RATE)
            self.stereo[:n] += self.stereo[self.n : self.n + n]
        return self.stereo[: self.n]

    def output(self, name, level=0.144, loop=False, fade=0.25, rate="144k", force=1):
        x = self.render(loop)
        # Match RMS levels before rounding off the loudest brass and drum transients.
        gain = level / (np.mean(x * x) ** 0.5 + 1e-7)
        x = x * gain * force
        x = 0.9 * np.tanh(x / 0.9)
        if not loop:
            envelope(x.reshape(-1), 0.005, fade * 2)
        else:
            envelope(x.reshape(-1), 0.002, 0.002)
        OUT.mkdir(parents=True, exist_ok=True)
        dest = OUT / (name + ".mp3")
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-f",
                "f32le",
                "-ac",
                "2",
                "-ar",
                str(RATE),
                "-i",
                "pipe:0",
                "-codec:a",
                "libmp3lame",
                "-b:a",
                rate,
                "-map_metadata",
                "-1",
                dest,
            ],
            input=x.astype("<f4").tobytes(),
            check=True,
        )
        print(
            name,
            np.round(np.max(np.abs(x)), 3),
            np.round(np.sqrt(np.mean(x * x)), 3),
            flush=True,
        )
