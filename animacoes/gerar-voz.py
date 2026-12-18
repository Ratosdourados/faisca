"""Gera as falas (edge-tts), monta a faixa de voz e grava o tempo de cada palavra dentro do HTML.

Uso: python animacoes/gerar-voz.py animacoes/lego-pelo-dia-de-hoje.html
Lê o roteiro (const LINES) do próprio HTML, para os dois nunca ficarem diferentes.
Saídas: <nome>.voz.wav e o bloco /*VOICE*/.../*END*/ do HTML preenchido.
"""
import asyncio, json, re, subprocess, sys, os, tempfile
import numpy as np
import edge_tts

SR = 48000
VOZES = {  # quem fala -> (voz, velocidade, tom)
    'J': ('pt-BR-AntonioNeural', '-10%', '-6Hz'),       # Jesus: grave e calmo
    'D': ('pt-BR-FranciscaNeural', '+4%', '+38Hz'),     # dino: agudo e fofo
}
INTRO, OUTRO = 1.8, 5.5

html_path = sys.argv[1]
html = open(html_path, encoding='utf-8').read()
block = re.search(r'const LINES = \[(.*?)\n\];', html, re.S).group(1)
LINES = [list(m) for m in re.findall(r"\['(\w)','(\w+)','(\w+)',\s*\"(.*?)\"\]", block)]
assert LINES, 'roteiro não encontrado'

norm = lambda s: re.sub(r'[^\wà-ú]', '', s.lower())


async def tts(text, voice, rate, pitch, out):
    com = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary='WordBoundary')
    words = []
    with open(out, 'wb') as f:
        async for ch in com.stream():
            if ch['type'] == 'audio':
                f.write(ch['data'])
            elif ch['type'] == 'WordBoundary':
                words.append({'t': ch['text'], 's': ch['offset'] / 1e7, 'e': (ch['offset'] + ch['duration']) / 1e7})
    return words


def decode(mp3):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def align(tokens, bounds):
    """Liga cada palavra do roteiro (com * e pontuação) ao tempo que o TTS devolveu."""
    out, j = [], 0
    for tok in tokens:
        n = norm(tok.replace('*', ''))
        hit = None
        for k in range(j, min(j + 4, len(bounds))):
            if norm(bounds[k]['t']) == n or (n and norm(bounds[k]['t']).startswith(n)):
                hit = k
                break
        if hit is not None:
            out.append([bounds[hit]['s'], bounds[hit]['e']])
            j = hit + 1
        else:
            out.append(None)
    # palavras sem par: interpola entre vizinhas
    for i, v in enumerate(out):
        if v is None:
            prev = next((out[k][1] for k in range(i - 1, -1, -1) if out[k]), 0.0)
            nxt = next((out[k][0] for k in range(i + 1, len(out)) if out[k]), prev + 0.35)
            out[i] = [prev, max(prev + 0.15, nxt)]
    return out


async def main():
    tmp = tempfile.mkdtemp()
    clips, data = [], []
    for i, (who, scene, shot, text) in enumerate(LINES):
        voice, rate, pitch = VOZES[who]
        mp3 = os.path.join(tmp, f'{i:02d}.mp3')
        bounds = await tts(text.replace('*', ''), voice, rate, pitch, mp3)
        audio = decode(mp3)
        # corta o silêncio do começo e do fim que o TTS deixa
        idx = np.nonzero(np.abs(audio) > 0.01)[0]
        a0 = max(0, idx[0] - int(0.03 * SR)) if len(idx) else 0
        a1 = min(len(audio), idx[-1] + int(0.12 * SR)) if len(idx) else len(audio)
        clip = audio[a0:a1]
        off = a0 / SR
        tokens = text.split()
        times = align(tokens, bounds)
        times = [[max(0, s - off), max(0.05, e - off)] for s, e in times]
        clips.append(clip)
        data.append({'who': who, 'scene': scene, 'tokens': tokens, 'times': times, 'dur': len(clip) / SR})
        print(f'{i:2d} {who} {len(clip)/SR:5.2f}s  {text[:60]}')

    t = INTRO
    lines = []
    for i, d in enumerate(data):
        if i and LINES[i - 1][1] != d['scene']:
            t += 0.6
        start = t
        words = []
        for k, (tok, (s, e)) in enumerate(zip(d['tokens'], d['times'])):
            nxt = d['times'][k + 1][0] if k + 1 < len(d['times']) else d['dur']
            words.append([tok, round(start + s, 3), round(start + max(e, min(nxt, s + 0.9)), 3)])
        lines.append({'start': round(start, 3), 'end': round(start + d['dur'], 3), 'words': words})
        t = start + d['dur'] + {6: 1.2, 7: 1.3, 8: 2.0, 9: 1.4, 10: 1.0}.get(i, 0.5)  # respiro nas lembranças
    loop = round(lines[-1]['end'] + 0.9 + OUTRO, 3)

    track = np.zeros(int(loop * SR) + SR, dtype=np.float32)
    for L, clip in zip(lines, clips):
        s = int(L['start'] * SR)
        track[s:s + len(clip)] += clip
    track = track[:int(loop * SR)]
    # nível: fala ativa em torno de -18 dBFS de RMS
    act = track[np.abs(track) > 0.02]
    g = 10 ** (-18 / 20) / max(1e-6, np.sqrt(np.mean(act ** 2)))
    track = np.clip(track * g, -0.98, 0.98)
    base = html_path[:-5]
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', base + '.voz.wav'], input=track.astype(np.float32).tobytes(), check=True)

    voice_json = json.dumps({'loop': loop, 'lines': lines}, ensure_ascii=False)
    new = re.sub(r'/\*VOICE\*/.*?/\*END\*/', lambda m: '/*VOICE*/' + voice_json + '/*END*/', html, flags=re.S)
    assert new != html or '/*VOICE*/' + voice_json in html, 'marcador /*VOICE*/ não encontrado'
    open(html_path, 'w', encoding='utf-8').write(new)
    print(f'duração total {loop:.2f}s -> {base}.voz.wav')


asyncio.run(main())
