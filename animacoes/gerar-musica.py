"""Compõe a música de fundo em código (piano + pad + baixo, com reverb) e mixa com a voz.

Uso: python animacoes/gerar-musica.py animacoes/lego-pelo-dia-de-hoje.html
Precisa de <nome>.voz.wav (gerar-voz.py). Saídas: <nome>.musica.wav e <nome>.mix.wav
"""
import json, re, subprocess, sys
import numpy as np

SR = 48000
html_path = sys.argv[1]
base = html_path[:-5]
html = open(html_path, encoding='utf-8').read()
V = json.loads(re.search(r'/\*VOICE\*/(.*?)/\*END\*/', html, re.S).group(1))
LOOP = V['loop']
L = V['lines']
pray0, pray1 = L[7]['start'] - 1.0, L[10]['end'] + 1.0     # trecho da oração (lembranças)
N = int(LOOP * SR)
t = np.arange(N) / SR
rng = np.random.default_rng(3)

midi = lambda m: 440 * 2 ** ((m - 69) / 12)
BPM = 66
beat = 60 / BPM
bar = 4 * beat
# Lá menor, Fá, Dó, Sol (acordes com fundamental, terça, quinta)
CHORDS = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [55, 60, 64]), (55, [55, 59, 62])]
END_CHORD = (48, [52, 55, 60])

def level(x):
    """Dinâmica: entra suave, cresce na oração, fecha no fim do loop (silêncio = emenda sem pulo)."""
    a = np.interp(x, [0, 2.5, pray0, pray0 + 2, pray1 - 1, pray1 + 2, LOOP - 6, LOOP - 3.5, LOOP - 1.2, LOOP],
                     [0, .55, .55, 1.0, 1.0, .6, .62, .8, .25, 0])
    return a

def tone(f, dur, harm=(1, .45, .18, .08), decay=1.4, attack=.006):
    n = int(dur * SR); x = np.arange(n) / SR
    s = sum(a * np.sin(2 * np.pi * f * (k + 1) * x) * np.exp(-x * (k + 1) * .5) for k, a in enumerate(harm))
    env = np.minimum(1, x / attack) * np.exp(-x / decay)
    return (s * env).astype(np.float32)

def place(buf, sig, at):
    i = int(at * SR)
    if i >= len(buf): return
    j = min(len(buf), i + len(sig)); buf[i:j] += sig[:j - i]

piano = np.zeros(N, np.float32); pad = np.zeros(N, np.float32); bass = np.zeros(N, np.float32)
nbars = int(np.ceil(LOOP / bar)) + 1
for b in range(nbars):
    t0 = b * bar
    final = t0 >= LOOP - 6.5
    root, notes = END_CHORD if final else CHORDS[b % 4]
    praying = pray0 <= t0 < pray1
    # pad: notas longas, levemente desafinadas (coro suave)
    for m in notes + [notes[0] + 12]:
        for det in (-0.12, 0.0, 0.11):
            f = midi(m) * 2 ** (det / 12)
            n = int((bar + 1.6) * SR); x = np.arange(n) / SR
            env = np.minimum(1, x / 1.1) * np.minimum(1, np.maximum(0, (bar + 1.6 - x) / 1.6))
            s = (np.sin(2 * np.pi * f * x) + .25 * np.sin(4 * np.pi * f * x) + .08 * np.sin(6 * np.pi * f * x)) * env
            place(pad, (s * .045).astype(np.float32), t0)
    place(bass, tone(midi(root - 12), bar + 1, harm=(1, .3, .05), decay=2.2, attack=.03) * .5, t0)
    if final:
        for k, m in enumerate(notes + [notes[0] + 12, notes[1] + 12]):
            place(piano, tone(midi(m), 6, decay=2.6) * .26, t0 + k * .18)
        break
    # piano: arpejo em colcheias; na oração sobe uma oitava e ganha uma nota de melodia
    patt = [0, 1, 2, 3, 2, 1, 2, 3]
    arp = notes + [notes[0] + 12]
    up = 12 if praying else 0
    for k, idx in enumerate(patt):
        vel = .2 if k % 4 == 0 else .13
        place(piano, tone(midi(arp[idx] + up), 2.2, decay=1.3) * vel, t0 + k * beat / 2)
    if praying:
        mel = [notes[2] + 24, notes[1] + 24, notes[0] + 24][b % 3]
        place(piano, tone(midi(mel), 3.5, decay=2.0) * .17, t0 + beat * 2)

dry = piano + pad + bass * .9
# reverb: impulso de ruído com decaimento, um por canal (estéreo largo)
def reverb(x, seed):
    r = np.random.default_rng(seed)
    n = int(2.8 * SR); ir = r.standard_normal(n).astype(np.float32) * np.exp(-np.arange(n) / SR / .75)
    ir[:int(.02 * SR)] = 0; ir /= np.sqrt(np.sum(ir ** 2))
    m = len(x) + n
    y = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[:len(x)]
    return y.astype(np.float32)
lvl = level(t).astype(np.float32)
wetL, wetR = reverb(dry, 1), reverb(dry, 2)
music = np.stack([(dry * .75 + wetL * .55) * lvl, (dry * .75 + wetR * .55) * lvl], 1)

def write(path, arr):
    ch = arr.shape[1] if arr.ndim == 2 else 1
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', path],
                   input=np.ascontiguousarray(arr, dtype=np.float32).tobytes(), check=True)

def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)

voice = read(base + '.voz.wav')[:N]
voice = np.pad(voice, (0, N - len(voice)))
act = voice[np.abs(voice) > .02]
v_rms = np.sqrt(np.mean(act ** 2))
m_rms = np.sqrt(np.mean(music[lvl > .5] ** 2))
music *= (v_rms * 10 ** (-15 / 20)) / m_rms          # música 15 dB abaixo da fala
write(base + '.musica.wav', music)
mix = music + voice[:, None]
peak = np.max(np.abs(mix))
mix *= min(1.0, .89 / peak)                           # teto em -1 dBFS
write(base + '.mix.wav', mix)
print(f'loop {LOOP:.2f}s  oração {pray0:.1f}-{pray1:.1f}s  -> {base}.mix.wav')
