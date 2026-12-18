"""Gera a fala com edge-tts e salva o tempo de cada palavra (para legendas sincronizadas).

Uso: python edge_words.py VOZ TEXTO.txt SAIDA.mp3 PALAVRAS.json [taxa ex.: +0%] [tom ex.: +0Hz]
"""
import asyncio
import json
import sys

import edge_tts


async def main(voice, txt, out_mp3, out_json, rate="+0%", pitch="+0Hz"):
    text = open(txt, encoding="utf-8").read()
    try:
        com = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary="WordBoundary")
    except TypeError:  # versões antigas não têm o parâmetro boundary
        com = edge_tts.Communicate(text, voice, rate=rate)
    words = []
    with open(out_mp3, "wb") as f:
        async for chunk in com.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                # offset/duration vêm em unidades de 100 ns
                words.append({"t": chunk["text"], "s": chunk["offset"] / 1e7, "e": (chunk["offset"] + chunk["duration"]) / 1e7})
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(words, f, ensure_ascii=False)


if __name__ == "__main__":
    asyncio.run(main(*sys.argv[1:]))
