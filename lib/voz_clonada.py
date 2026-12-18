"""Voz clonada (Chatterbox Multilingual, Resemble AI, licença MIT) para o Faísca.

Fica aberto enquanto o Faísca produz um vídeo: carrega o modelo uma vez e atende
um pedido por linha (JSON) na entrada:
  {"id": 1, "text": "...", "ref": "voz.wav", "out": "fala.wav", "lang": "pt", "exp": 0.5, "cfg": 0.5}
Responde uma linha JSON na saída: {"id": 1, "ok": true} ou {"id": 1, "error": "..."}.
O Faísca fecha o processo depois de alguns minutos parado (devolve ~3 GB de RAM).

Instalação (VPS: /opt/faisca/.venv-voz; PC: usa o venv da voz do Ultron):
  pip install torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cpu
  pip install chatterbox-tts==0.1.7
  pip install --no-deps git+https://github.com/resemble-ai/chatterbox.git@ab55923c27757c90cfcc407baa57dc25a7d25217
(o pacote do PyPI só tem o modelo v2; o v3 está no GitHub.)

Sem placa de vídeo ele é lento (dezenas de segundos por frase): bom para vídeo, não para conversa.
"""
from __future__ import annotations

import json
import os
import re
import sys
import wave

import numpy as np


def log(msg: str) -> None:
    print(msg, file=sys.stderr, flush=True)


def frases(texto: str, limite: int = 220) -> list[str]:
    partes = re.split(r"(?<=[.!?…])\s+", " ".join(texto.split()))
    out: list[str] = []
    for p in partes:
        while len(p) > limite:  # frase longa: corta numa vírgula ou espaço
            corte = max(p.rfind(", ", 0, limite), p.rfind("; ", 0, limite))
            if corte < limite // 3:
                corte = p.rfind(" ", 0, limite)
            if corte <= 0:
                corte = limite
            out.append(p[: corte + 1].strip())
            p = p[corte + 1 :].strip()
        if p.strip():
            out.append(p.strip())
    return out


def salvar(audio: np.ndarray, sr: int, caminho: str) -> None:
    pcm = (np.clip(audio, -1, 1) * 32767).astype("<i2")
    with wave.open(caminho, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def main() -> None:
    import torch
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS

    usa_gpu = torch.cuda.is_available() and torch.cuda.get_device_capability(0) >= (5, 0)
    dispositivo = "cuda" if usa_gpu else "cpu"
    if dispositivo == "cpu":
        torch.set_num_threads(int(os.environ.get("FAISCA_CLONE_THREADS") or os.cpu_count() or 2))
    # v3 = a mesma versão já testada na voz do Ultron
    modelo = ChatterboxMultilingualTTS.from_pretrained(device=dispositivo, t3_model=os.environ.get("FAISCA_CLONE_MODEL", "v3"))
    sr = modelo.sr
    atual = (None, None)
    print(json.dumps({"ready": True, "device": dispositivo}), flush=True)

    for linha in sys.stdin:
        if not linha.strip():
            continue
        pedido = json.loads(linha)
        try:
            ref, exp = pedido["ref"], float(pedido.get("exp", 0.5))
            if atual != (ref, exp):
                modelo.prepare_conditionals(ref, exaggeration=exp)
                atual = (ref, exp)
            pausa = np.zeros(int(sr * 0.3), np.float32)
            blocos: list[np.ndarray] = []
            for f in frases(pedido["text"]):
                wav = modelo.generate(f, language_id=pedido.get("lang", "pt"), exaggeration=exp,
                                      cfg_weight=float(pedido.get("cfg", 0.5)), temperature=0.8)
                blocos += [wav.squeeze(0).numpy().astype(np.float32), pausa]
            if not blocos:
                raise ValueError("texto vazio")
            salvar(np.concatenate(blocos[:-1]), sr, pedido["out"])
            print(json.dumps({"id": pedido.get("id"), "ok": True}), flush=True)
        except Exception as exc:  # noqa: BLE001
            print(json.dumps({"id": pedido.get("id"), "error": str(exc)[:500]}), flush=True)


if __name__ == "__main__":
    main()
