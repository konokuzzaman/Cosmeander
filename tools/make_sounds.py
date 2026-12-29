"""Makes the animal calls, heavy footsteps, deep rumble, crickets and cicadas of Cosmeander from nothing but numbers.
No recording is used. Run from the project folder: python tools/make_sounds.py  (needs numpy, scipy and ffmpeg)."""
import subprocess, sys, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 32000; R = np.random.default_rng(2026); OUT = sys.argv[1] if len(sys.argv) > 1 else 'public/wild/sound'
T = lambda s: np.arange(int(s * SR)) / SR
noise = lambda s: R.standard_normal(int(s * SR))
lp = lambda x, f: sosfilt(butter(2, f, 'low', fs=SR, output='sos'), x)
hp = lambda x, f: sosfilt(butter(2, f, 'high', fs=SR, output='sos'), x)
bp = lambda x, a, b: sosfilt(butter(2, [a, b], 'band', fs=SR, output='sos'), x)
norm = lambda x: x / max(np.abs(x).max(), 1e-9)
def far(x, secs, mix, dark):  # the open land answers
    t = T(secs); h = lp(R.standard_normal(len(t)) * np.exp(-t * 5 / secs), dark); h /= np.sqrt((h ** 2).sum()); return x * (1 - mix) + fftconvolve(x, h)[:len(x)] * mix
def throat(pitch, rough, formants, air):  # a buzzing source, shaped by the hollow of a big throat
    n = len(pitch); s = n / SR; wob = 1 + rough * lp(R.standard_normal(n), 28) * 6; ph = np.cumsum(pitch * wob) / SR
    src = 2 * (ph % 1) - 1 + .5 * (2 * ((ph * .5) % 1) - 1) * rough * 3; src += air * R.standard_normal(n); return sum(g * norm(bp(src, f * .72, f * 1.35)) for f, g in formants), s
def bend(points, s): t = T(s); return np.interp(t, [p[0] * s for p in points], [p[1] for p in points])
def brachio():  # long, low and hollow
    s = 5.2; x, _ = throat(bend([(0, 62), (.25, 88), (.6, 80), (1, 54)], s), .10, [(130, 1), (260, .7), (520, .3), (900, .1)], .25)
    return far(x * bend([(0, 0), (.12, .8), (.45, 1), (.75, .55), (1, 0)], s) ** 1.3, 2.2, .45, 1500), -17.4
def trex():  # a deep growl that opens into a roar
    s = 4.2; x, _ = throat(bend([(0, 38), (.3, 74), (.55, 92), (1, 34)], s), .34, [(90, 1), (210, .9), (480, .65), (1050, .4), (2100, .16)], .8)
    grit = .5 + .5 * np.sin(2 * np.pi * np.cumsum(bend([(0, 19), (.5, 31), (1, 16)], s)) / SR); return far(np.tanh(x * 1.4) * (.45 + .55 * grit) * bend([(0, 0), (.1, .35), (.34, .7), (.5, 1), (.72, .5), (1, 0)], s) ** 1.6, 1.8, .35, 2200), -22.5
def mammoth():  # a trumpet through a long trunk
    s = 3.; x, _ = throat(bend([(0, 210), (.18, 360), (.4, 430), (.62, 400), (1, 230)], s), .06, [(430, 1), (860, .75), (1500, .5), (2600, .25)], .45)
    low, _ = throat(bend([(0, 70), (.5, 96), (1, 60)], s), .2, [(140, 1), (300, .5)], .3); return far((np.tanh(x * 1.5) * bend([(0, 0), (.08, .7), (.4, 1), (.7, .6), (.85, .1), (1, 0)], s) + low * .20 * bend([(0, 0), (.3, .5), (.8, 1), (1, 0)], s)), 1.8, .35, 2600), -21.
def step():  # tonnes on soft ground
    t = T(1.95); body = np.sin(2 * np.pi * np.cumsum(34 + 46 * np.exp(-t * 22)) / SR) * np.exp(-t * 6.5); soil = lp(noise(1.95), 380) * np.exp(-t * 11); twigs = bp(noise(1.95), 900, 4200) * np.exp(-t * 30) * (R.random(len(t)) < .04) * 6
    return far(norm(body) + .55 * norm(soil) + .12 * norm(twigs), 1.1, .25, 700) * np.minimum(1, (1.95 - t) * 6), -25.
def loop(x, k):  # the end melts into the beginning
    n = int(k * SR); u = np.linspace(0, np.pi / 2, n); y = x[:-n].copy(); y[:n] = x[:n] * np.sin(u) + x[-n:] * np.cos(u); return y
def rumble():  # deep, uneven, never the same
    s = 14.6; x = norm(lp(noise(s), 48)) + .6 * norm(bp(noise(s), 40, 120)) + .16 * norm(bp(noise(s), 120, 420)); return loop(x * (.7 + .3 * norm(lp(noise(s), .8))), 2.), -21.8
def crickets():  # a few insects, each with its own tone and rhythm
    s = 13.5; o = np.zeros(int(s * SR))
    for _ in range(9):
        f = R.uniform(3900, 5100); per = R.uniform(.52, .95); loud = R.uniform(.12, 1) ** 1.6; t0 = R.uniform(0, per)
        while t0 < s - .3:
            for k in range(3):
                n = int(.019 * SR); i = int((t0 + k * .034) * SR); q = np.arange(n) / SR; o[i:i + n] += loud * np.sin(2 * np.pi * f * q * (1 - .012 * q / .019)) * np.hanning(n)
            t0 += per * R.uniform(.96, 1.05)
    o = far(o, .7, .3, 6000) + .012 * norm(bp(noise(s), 2500, 7000)); return loop(o, 2.), -28.
def cicadas():  # many insects far and near: a dry buzz that swells and sinks
    s = 25.; t = T(s); o = np.zeros(len(t))
    for _ in range(14):
        f = R.uniform(4200, 7200); beat = R.uniform(95, 170); loud = R.uniform(.15, 1) ** 1.7; slow = .5 + .5 * np.sin(2 * np.pi * (t * R.uniform(.05, .16) + R.random())); saw = (t * beat * (1 + .01 * np.sin(2 * np.pi * .7 * t + R.random() * 6))) % 1
        o += loud * (.25 + .75 * slow ** 1.5) * np.exp(-saw * R.uniform(3, 6)) * norm(bp(noise(s), f * .9, f * 1.1))
    return loop(far(o, .9, .35, 6500) + .03 * norm(bp(noise(s), 1500, 5000)), 2.), -24.
for name, make in dict(brachio=brachio, trex=trex, mammoth=mammoth, step=step, rumble=rumble, crickets=crickets, cicadas=cicadas).items():
    x, level = make(); x = hp(x, 22); x = x / np.sqrt((x ** 2).mean()) * 10 ** (level / 20); top = 10 ** (-6 / 20); x = np.tanh(x / top) * top
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '64k', '-metadata', 'comment=Made by tools/make_sounds.py for Cosmeander. No recording used.', f'{OUT}/{name}.mp3'], input=x.astype(np.float32).tobytes(), check=True); print(name, round(len(x) / SR, 2), 's')
