"""Trilha de um vídeo de "estilo de animação": junta as falas nos tempos certos,
compõe uma música de fundo em código (piano + pad + baixo, com reverb) e mixa.

Uso: python trilha.py PLANO.json
PLANO.json = {"loop": seg, "mood": "calmo", "clips": [{"file": "voice_0.wav", "at": 1.2}, ...], "out": "mix.wav"}
A música fica 15 dB abaixo da fala e abaixa um pouco mais enquanto alguém fala.
"""
import json, subprocess, sys
import numpy as np

SR = 48000
plan = json.load(open(sys.argv[1], encoding='utf-8'))
LOOP = float(plan['loop'])
N = int(LOOP * SR)
t = np.arange(N) / SR

midi = lambda m: 440 * 2 ** ((m - 69) / 12)
# clima -> (bpm, acordes [(fundamental, notas)], acorde final, padrão do arpejo)
A, F, C, G = (57, [57, 60, 64]), (53, [53, 57, 60]), (48, [55, 60, 64]), (55, [55, 59, 62])
Dm, Em, E, Bb, Gm, Am2 = (50, [50, 53, 57]), (52, [52, 55, 59]), (52, [52, 56, 59]), (46, [53, 58, 62]), (55, [55, 58, 62]), (45, [57, 60, 64])
MOODS = {
    'calmo':       (66, [A, F, C, G], (48, [52, 55, 60]), [0, 1, 2, 3, 2, 1, 2, 3]),
    'alegre':      (96, [C, G, A, F], (48, [52, 55, 60]), [0, 2, 1, 2, 3, 2, 1, 2]),
    'emocionante': (72, [F, G, Em, A], (53, [53, 57, 60]), [0, 1, 2, 3, 2, 1, 2, 3]),
    'tenso':       (84, [Am2, Am2, Dm, E], (45, [57, 60, 64]), [0, 0, 1, 0, 2, 0, 1, 0]),
    'misterioso':  (60, [Dm, Bb, Gm, (57, [57, 61, 64])], (50, [50, 53, 57]), [0, 2, 1, 3, 2, 0, 3, 1]),
    'épico':       (80, [A, F, C, G], (45, [57, 60, 64]), [0, 1, 2, 3, 2, 3, 2, 1]),
}
bpm, CHORDS, END_CHORD, patt = MOODS.get(plan.get('mood'), MOODS['calmo'])
beat = 60 / bpm
bar = 4 * beat


def tone(f, dur, harm=(1, .45, .18, .08), decay=1.4, attack=.006):
    n = int(dur * SR); x = np.arange(n) / SR
    s = sum(a * np.sin(2 * np.pi * f * (k + 1) * x) * np.exp(-x * (k + 1) * .5) for k, a in enumerate(harm))
    return (s * np.minimum(1, x / attack) * np.exp(-x / decay)).astype(np.float32)


def place(buf, sig, at):
    i = int(at * SR)
    if i >= len(buf): return
    j = min(len(buf), i + len(sig)); buf[i:j] += sig[:j - i]


piano = np.zeros(N, np.float32); pad = np.zeros(N, np.float32); bass = np.zeros(N, np.float32)
epic = plan.get('mood') == 'épico'
for b in range(int(np.ceil(LOOP / bar)) + 1):
    t0 = b * bar
    final = t0 >= LOOP - max(4.0, bar * 1.2)
    root, notes = END_CHORD if final else CHORDS[b % len(CHORDS)]
    for m in notes + [notes[0] + 12]:
        for det in (-0.12, 0.0, 0.11):
            f = midi(m) * 2 ** (det / 12)
            n = int((bar + 1.6) * SR); x = np.arange(n) / SR
            env = np.minimum(1, x / 1.1) * np.minimum(1, np.maximum(0, (bar + 1.6 - x) / 1.6))
            s = (np.sin(2 * np.pi * f * x) + .25 * np.sin(4 * np.pi * f * x) + .08 * np.sin(6 * np.pi * f * x)) * env
            place(pad, (s * (.06 if epic else .045)).astype(np.float32), t0)
    place(bass, tone(midi(root - 12), bar + 1, harm=(1, .3, .05), decay=2.2, attack=.03) * .5, t0)
    if epic or plan.get('mood') == 'tenso':  # pulso no baixo
        for k in range(4): place(bass, tone(midi(root - 12), beat, harm=(1, .4), decay=.3, attack=.01) * .35, t0 + k * beat)
    if final:
        for k, m in enumerate(notes + [notes[0] + 12, notes[1] + 12]):
            place(piano, tone(midi(m), 6, decay=2.6) * .26, t0 + k * .18)
        break
    up = 12 if (b // 4) % 2 else 0  # a cada 4 compassos sobe uma oitava (dá movimento)
    arp = notes + [notes[0] + 12]
    for k, idx in enumerate(patt):
        place(piano, tone(midi(arp[idx] + up), 2.2, decay=1.3) * (.2 if k % 4 == 0 else .13), t0 + k * beat / 2)


def reverb(x, seed):
    r = np.random.default_rng(seed)
    n = int(2.8 * SR); ir = r.standard_normal(n).astype(np.float32) * np.exp(-np.arange(n) / SR / .75)
    ir[:int(.02 * SR)] = 0; ir /= np.sqrt(np.sum(ir ** 2))
    m = len(x) + n
    return np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[:len(x)].astype(np.float32)


dry = piano + pad + bass * .9
lvl = np.interp(t, [0, 2.0, LOOP - 3.0, LOOP - .3, LOOP], [0, 1, 1, .35, 0]).astype(np.float32)
music = np.stack([(dry * .75 + reverb(dry, 1) * .55) * lvl, (dry * .75 + reverb(dry, 2) * .55) * lvl], 1)


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


voice = np.zeros(N, np.float32)
for c in plan['clips']:
    place(voice, read(c['file']), float(c['at']))
act = voice[np.abs(voice) > .02]
if len(act):
    voice *= 10 ** (-18 / 20) / np.sqrt(np.mean(act ** 2))
    voice = np.clip(voice, -.98, .98)
    v_rms = 10 ** (-18 / 20)
else:
    v_rms = .1
m_rms = np.sqrt(np.mean(music[lvl > .5] ** 2)) or 1
music *= (v_rms * 10 ** (-15 / 20)) / m_rms
# abaixa a música ~4 dB enquanto alguém fala (envelope suave)
env = np.convolve((np.abs(voice) > .02).astype(np.float32), np.ones(int(.25 * SR), np.float32) / int(.25 * SR), 'same')
duck = 1 - .37 * np.clip(env * 4, 0, 1)
music *= duck[:, None]
mix = music + voice[:, None]
mix *= min(1.0, .89 / (np.max(np.abs(mix)) or 1))
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', plan['out']],
               input=np.ascontiguousarray(mix, dtype=np.float32).tobytes(), check=True)
print('ok', plan['out'])
