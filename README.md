# ⚡ Faísca Studio

Estúdio local para canais do YouTube: encontra vídeos que viralizaram em qualquer nicho e produz o vídeo inteiro no automático (roteiro, voz, edição, thumbnail, título, descrição e tags), com upload, agendamento e painel de métricas.

Tudo roda **no seu PC**. As chaves ficam em `data/db.json` e o login do YouTube acontece numa janela do próprio Google (o app nunca vê sua senha).

## Como iniciar

Dê dois cliques em **`Iniciar Faisca.bat`**, ou rode:

```powershell
npm install
npm start
```

O app abre em http://127.0.0.1:4777.

Requisitos: Node.js 20+ e ffmpeg no PATH (já instalados nesta máquina).

## Módulos

A interface segue o layout do app de referência: tema escuro monocromático, fonte Geist, botões em pílula, quatro abas no topo e o botão "Mudar tema".

| Aba | O que faz | Como funciona |
|---|---|---|
| **Formatos** | Um formato por estilo de vídeo, e os vídeos de referência de cada canal | Escolha um canal ou perfil nos chips do topo. Embaixo dos formatos ficam os **vídeos de referência daquele canal**: cole links e clique em **Analisar**. A análise mostra os cortes, o ritmo, o roteiro, a câmera, as animações e os **personagens encontrados**. Em **Fazer nossa versão** você troca os personagens deles pelos seus, escolhe o cenário e decide se traduz ou não. **+ Novo formato** recebe 3 links de referência e cria um estilo de edição, os personagens, os cenários e uma prévia de 10 s. O formato só vale depois que você **aprova a prévia** (movimento, troca de câmera, silhueta e detalhe das cenas). Se não gostar, peça um ajuste com prompt. |
| **Formatos › Estilos para YouTube** | 18 estilos de edição para vídeos narrados de qualquer duração (bons para 10 min ou mais) | Os estilos antigos do Faísca, com nomes que dizem como o vídeo fica (ex.: "Documentário: fotos deslizando devagar e legenda clássica embaixo"). Cada card mostra uma imagem real do estilo, e ao clicar aparece a prévia em movimento. Você escolhe o nome, a duração e a voz, e o formato é criado. 9 estilos usam fotos do Pixabay ou do Pexels (sem chave, o fundo vira um degradê); os outros 9 usam fundo liso ou degradê. |
| **Formatos › Estilos de animação** | 12 modelos prontos: Claymation, Anime, 8-bit, Flat Vector, Comic Book, 3D Texturizado, Cartoon, Retro Low-Poly, Livro Ilustrado, Lego, Papelão e Papel Recortado | Clique num estilo e o formato é criado. Depois é só escrever o prompt da história. A IA escreve o roteiro com personagens e cenários, cada personagem ganha uma voz (edge-tts), a música é composta para o clima da história (`lib/trilha.py`) e a IA escreve a animação inteira num HTML naquele estilo (three.js ou canvas, com os guias de `animacao/estilos/`). O Faísca confere se a animação abre e desenha (se der erro, pede para a IA consertar), grava quadro a quadro no Edge e junta com o som. Leva de 20 a 40 min por vídeo. |
| **Personagens** | Elenco e cenários salvos | Personagens desenhados pela IA em silhueta articulada, com a **voz padrão** de cada um e a marca "principal". Os principais entram por padrão nas histórias. Também guarda os cenários. Ao produzir, você escolhe o elenco e o cenário de cada vídeo. |
| **Upload › Produção** | Fila de produção | Cada vídeo tem formato, resolução, thumbnail e estilo. As etapas aparecem com porcentagem. Ao terminar, o vídeo vai para **Esperando sua aprovação**: aprove (ele entra na fila de upload) ou escreva um prompt para **remodelar**, e ele é refeito. |
| **Upload › Fila de Upload** | Vídeos prontos com data e hora programadas | Os botões são Trocar thumb, Abrir no Explorer, Editar SEO, Tirar da fila e Upload. O contador "●●○○○○ 2/6 hoje · zera em Xh" mostra o limite diário. |
| **Upload › Agendados** | O que já está no YouTube aguardando a hora | Mostra o status e o link para o vídeo. |
| **Painel** | Receita e métricas de todos os canais | O topo mostra a receita total de 28 e 7 dias (AdSense · Kiwify · Parcerias · Por fora). Os períodos são 7/28/30/90/365 dias, mês ou datas. Cada canal mostra visualizações, tempo de exibição, inscritos e receita, com gráfico e comparação com o período anterior. Também mostra as vendas da Kiwify (total/30/7/período) e as parcerias e vendas por fora. |

## Supervisor de similaridade

```
npm run supervisor            # testes sem chaves (grátis)
npm run supervisor -- --live  # usa as chaves salvas no app (YouTube/Claude/Kiwify reais)
```

O supervisor sobe duas cópias isoladas do app, sem tocar nos seus dados: uma com dados de demonstração e outra limpa. Ele verifica cada função do app original, executando de verdade: API, renderização com ffmpeg e interface no navegador Edge. Também compara as telas com as capturas oficiais do original (paleta, tom, cor, layout e SSIM) e confere os tokens de design. Por fim, gera uma nota de 0 a 100: 60% funções e 40% aparência.

O relatório fica em `supervisor/report/index.html`. Com o app aberto, ele também está em http://127.0.0.1:4777/supervisor/.
## Chaves (aba Configurações)

| Chave | Para quê | Custo |
|---|---|---|
| Anthropic API | Roteiros, ideias e aprender estilo | Pago por uso, centavos por vídeo (Sonnet/Haiku são mais baratos que o Opus) |
| YouTube Data API v3 | Números de Meus links | Grátis (10.000 unidades/dia) |
| OAuth Client ID/Secret do Google | Upload e painel | Grátis |
| Pixabay *(opcional)* | Fotos de fundo dos estilos com fotos | Grátis. Crie a conta em pixabay.com, abra https://pixabay.com/api/docs/ e copie a chave que aparece em `key`. Cole em Configurações › Fotos de fundo e clique em Testar |
| Pexels *(opcional)* | Fotos de fundo (alternativa) | Grátis, mas a emissão de chaves novas está pausada desde dez/2026 |
| ElevenLabs / OpenAI *(opcional)* | Vozes premium | Pago |
| Kiwify *(opcional)* | Vendas por produto no Painel | Client ID, Client Secret e Account ID em Kiwify › Apps › API |
| Meta (Facebook/Instagram) e TikTok | Postar de verdade nos perfis | Grátis. Passo a passo em [docs/conectar-redes.md](docs/conectar-redes.md). Cole as chaves em Configurações › Redes sociais e clique em ⋯ › Conectar de verdade no perfil |

### Criar as credenciais do Google
1. Em https://console.cloud.google.com, crie um projeto.
2. Ative a **YouTube Data API v3** e a **YouTube Analytics API**.
3. Em *Credenciais*, crie uma **Chave de API** (para os números de Meus links).
4. Configure a *Tela de consentimento OAuth* (tipo Externo) e adicione seu e-mail como usuário de teste.
5. Crie um **ID do cliente OAuth** do tipo **App para computador** e cole o Client ID e o Secret no app.
6. Na aba Painel, clique em **+ Conectar canal**. Repita para cada canal.

> Projetos novos do Google ficam em modo de teste: o login vale por 7 dias e os vídeos enviados podem ficar privados até o projeto passar pela verificação de uso da API do YouTube. Para postar como público, peça a auditoria em https://support.google.com/youtube/contact/yt_api_form.

## Vozes
- **Windows (padrão)**: offline e grátis, usa as vozes instaladas no Windows.
- **edge-tts**: vozes neurais grátis e muito mais naturais. Rode `pip install edge-tts` e reinicie o app.
- **ElevenLabs / OpenAI**: cole a chave e as vozes aparecem no formato.

## Boas práticas
- Os vídeos sobem marcados como **conteúdo sintético/alterado**, como o YouTube exige para narração e imagens geradas.
- Use vídeos de referência como **inspiração**: o roteiro é escrito do zero. O YouTube desmonetiza conteúdo repetitivo ou “reaproveitado”, então revise os roteiros e mantenha qualidade.

## Estrutura
```
server.js        API local (Express), só escuta em 127.0.0.1
lib/youtube.js   OAuth, upload resumível, métricas
lib/ai.js        Claude: roteiro + pacote SEO, ideias, aprender estilo
lib/tts.js       locução (Windows SAPI, edge-tts, ElevenLabs, OpenAI)
lib/render.js    edição com ffmpeg (cenas, movimento, filtros, legendas, thumbnail)
lib/styles.js    estilos de edição
lib/jobs.js      fila de produção, horários e cota de upload
lib/kiwify.js    vendas da Kiwify
lib/refs.js      baixa e mede vídeos de referência (yt-dlp + ffmpeg: cortes, quadros, legenda)
lib/story.js     histórias animadas: elenco, cenários e voz por personagem
lib/estilos-youtube.js  os 18 estilos de edição para vídeos narrados (prévias em public/estilos-youtube/)
lib/estilos.js   os 12 estilos de animação (modelos prontos)
lib/estilo-video.js  produção nesses estilos: vozes, trilha, animação em HTML, gravação
lib/trilha.py    música de fundo composta em código + mixagem com as vozes
lib/social.js    login e postagem no Instagram, Facebook e TikTok
animacao/        motor de animação (Remotion): personagens, câmera, cenários
animacao/estilos/ guias dos 12 estilos e um exemplo que funciona (Lego)
supervisor/      supervisor de similaridade (npm run supervisor)
public/          interface
data/            banco local, vídeos gerados (não compartilhe esta pasta)
```
