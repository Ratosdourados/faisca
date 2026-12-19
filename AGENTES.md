# Faísca na VPS: guia para os agentes

O Faísca Studio (estúdio de vídeos do dono) roda 24 h na VPS, sem depender do PC.

## Onde fica

| O quê | Onde |
|---|---|
| App (para usar) | `http://127.0.0.1:4777`, de dentro da VPS, **sem senha** |
| App (para o dono, navegador/celular) | `https://srv2267106.hstgr.cloud:8444`, com senha |
| Código | `/opt/faisca/app` (git) |
| Dados (banco, vídeos, formatos, personagens) | `/opt/faisca/data` (`db.json`, `projects/`, `uploads/`) |
| Python (edge-tts, numpy, yt-dlp) | `/opt/faisca/.venv` |
| Serviço | `faisca.service` (roda como `ultron`; a IA sai do Claude Code dele, assinatura Max) |
| Repositório da VPS | `/opt/faisca/faisca.git` (o PC envia e recebe por aqui; o PC leva tudo ao GitHub) |

## Usar pelo app (caminho recomendado)

Tudo o que a tela faz passa por `/api/...`. Os principais:

- `GET /api/moldes`: formatos (moldes). `GET /api/styles`: estilos (para YouTube, animação e os criados).
- `GET /api/characters`, `GET /api/cenarios`: elenco e cenários.
- `POST /api/projects` com `{"moldeId": "...", "items": [{"topic": "tema", "brief": "prompt"}], "start": true}`: cria e põe na fila.
- `GET /api/projects`, `GET /api/projects/:id`: andamento (`status`, `stage`, `stageProgress`, `log`).
- `POST /api/projects/:id/approve` ou `/revise` com `{"feedback": "..."}`: aprovar ou refazer.
- `GET /api/projects/:id/download/video` (ou `thumb`, `seo`): baixar o resultado.
- `GET /api/status`: o que está configurado (sem mostrar chaves).

## Mudar o código

1. Edite em `/opt/faisca/app` (agentes do OpenBot têm leitura e escrita).
2. Teste a sintaxe: `node --check arquivo.js`.
3. Reinicie: `sudo systemctl restart faisca` (permitido ao usuário `openbot`). A fila de vídeos retoma sozinha.
4. Não precisa fazer commit: o `faisca-sync` guarda as mudanças a cada 5 minutos e o PC as leva ao GitHub.
5. Antes de mudança grande, guarde `arquivo.antes-<motivo>`. Mudanças grandes passam pelo Ultron.

## Regras

- **Não abrir, copiar nem repetir chaves ou senhas**: o `config` do `data/db.json`, `data/auth.json`, `/root/faisca-senha.txt`.
- Não postar nada (YouTube, Instagram etc.) sem ordem do dono.
- Antes de algo com custo ou limite (API paga, cota do YouTube de 6 envios por dia), avisar o dono **antes**.
- Antes de mexer no `db.json` à mão, fazer cópia (`db.json.antes-...`). Prefira a API.
- A VPS não tem placa de vídeo e tem 2 núcleos: vídeo de animação (estilos Lego, Claymation etc.) demora mais. Um vídeo por vez.
- A voz do Windows não existe aqui; use vozes edge-tts (ex.: `edge:pt-BR-AntonioNeural`).
- **Vozes clonadas** (Chatterbox, `clone:<id>`, ex.: `clone:ultron`): referências em `data/vozes/`, criadas em Configurações › Vozes clonadas, por `POST /api/clones` (`{name, audio}` em base64) ou pelo Signal do Ultron ("clonar voz Maria" + áudio, "vozes", "fala com a voz da Maria: texto"). Fala avulsa: `POST /api/clones/:id/falar` (`{text}`, devolve m4a). O motor fica em `/opt/faisca/.venv-voz` e usa ~3 GB de RAM enquanto gera. Muito lento: ~20 s de processamento por segundo de fala. Um vídeo de 1 min leva ~20 a 40 min só de voz; 10 min, várias horas (melhor à noite).
