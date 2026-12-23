// Integração com o Claude: roteiro + pacote de publicação, sugestões de
// ângulos a partir de vídeos virais, e "aprender estilo" a partir de frames.
import Anthropic from '@anthropic-ai/sdk';
import * as store from './store.js';
import { STYLE_SCHEMA, SHOT_TYPES, MOVES, TRANSITIONS } from './styles.js';
import * as claudeCode from './claudecode.js';

// De onde vem a IA: 'api' (chave da Anthropic), 'max' (assinatura Claude via
// Claude Code neste PC) ou 'auto' (chave se houver; senão a assinatura).
export async function provider() {
  const c = store.config();
  const key = c.anthropicKey || process.env.ANTHROPIC_API_KEY;
  const mode = c.aiProvider || 'auto';
  if (mode === 'api') return key ? 'api' : null;
  if (mode === 'max') return (await claudeCode.status()).loggedIn ? 'max' : null;
  if (key) return 'api';
  return (await claudeCode.status()).loggedIn ? 'max' : null;
}

// Modelos que aceitam o fallback automático do servidor em caso de recusa.
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-opus-5', 'claude-fable-5-2', 'claude-fable-5-1', 'claude-sonnet-5-5']);

function client() {
  const key = store.config().anthropicKey || process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('Configure a chave da API da Anthropic em Configurações.');
  return new Anthropic({ apiKey: key });
}

async function callJSON({ system, content, schema, maxTokens = 32000, effort = 'medium', onProgress }) {
  const model = store.config().model || 'claude-opus-5-5';
  const via = await provider();
  if (via === 'max') return claudeCode.callJSON({ system, content, schema, effort, model, onProgress });
  if (!via && (store.config().aiProvider || 'auto') !== 'api') {
    const st = await claudeCode.status();
    if (st.installed && !st.loggedIn) throw new Error('Faça login no Claude Code para usar sua assinatura: abra o PowerShell e rode "claude auth login". Ou cole uma chave da API em Configurações.');
  }
  const c = client();
  const params = {
    model,
    max_tokens: maxTokens,
    thinking: { type: 'adaptive' },
    output_config: { effort, format: { type: 'json_schema', schema } },
    system,
    messages: [{ role: 'user', content }],
  };
  let msg;
  try {
    if (FALLBACK_MODELS.has(model)) {
      try {
        msg = await c.beta.messages
          .stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
          .finalMessage();
      } catch (err) {
        // Se a conta/plataforma não aceitar o fallback automático, repete sem ele.
        if (!(err instanceof Anthropic.BadRequestError)) throw err;
        msg = await c.messages.stream(params).finalMessage();
      }
    } else {
      msg = await c.messages.stream(params).finalMessage();
    }
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error('Chave da Anthropic inválida. Confira em Configurações.');
    if (err instanceof Anthropic.RateLimitError) throw new Error('Limite de uso da API da Anthropic atingido. Tente novamente em instantes.');
    if (err instanceof Anthropic.APIError) throw new Error(`Erro da API da Anthropic (${err.status}): ${err.message}`);
    throw err;
  }
  if (msg.stop_reason === 'refusal') {
    throw new Error('A IA recusou este pedido' + (msg.stop_details?.explanation ? `: ${msg.stop_details.explanation}` : '.'));
  }
  if (msg.stop_reason === 'max_tokens') throw new Error('A resposta da IA foi cortada (muito longa). Reduza a duração do vídeo.');
  const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('A IA devolveu um formato inesperado. Tente de novo.');
  }
}

const PACKAGE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'altTitles', 'description', 'tags', 'thumbnailText', 'thumbnailQuery', 'scenes'],
  properties: {
    title: { type: 'string', description: 'Título final, até 90 caracteres, no idioma do canal' },
    altTitles: { type: 'array', items: { type: 'string' }, description: '3 títulos alternativos para teste A/B' },
    description: { type: 'string', description: 'Descrição do vídeo para o YouTube com parágrafo de abertura forte, tópicos, CTA e 3 hashtags no final' },
    tags: { type: 'array', items: { type: 'string' }, description: '12 a 20 tags relevantes' },
    thumbnailText: { type: 'string', description: 'Texto da thumbnail: 2 a 4 palavras de impacto' },
    thumbnailQuery: { type: 'string', description: 'Busca em inglês para uma foto de fundo da thumbnail' },
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['narration', 'onScreen', 'imageQuery', 'visual'],
        properties: {
          narration: { type: 'string', description: 'Texto narrado desta cena (25 a 60 palavras; 12 a 30 em vídeo vertical curto), sem marcações' },
          onScreen: { type: 'string', description: 'Título curto da cena (até 6 palavras)' },
          imageQuery: { type: 'string', description: 'Busca em inglês (2-4 palavras concretas) para a imagem de fundo' },
          visual: {
            type: 'object',
            additionalProperties: false,
            required: ['type', 'kicker', 'headline', 'icon', 'items', 'number', 'quoteAuthor'],
            description: 'Animação mostrada enquanto esta cena é narrada',
            properties: {
              type: { type: 'string', enum: ['titulo', 'lista', 'numero', 'linha_do_tempo', 'comparacao', 'citacao', 'conceito', 'grafico', 'imagem'] },
              kicker: { type: 'string', description: 'Rótulo curto acima do título (ex.: "Capítulo 2", "O mistério"), ou ""' },
              headline: { type: 'string', description: 'Texto principal na tela, até 8 palavras (em "citacao", a frase citada, até 25 palavras)' },
              icon: { type: 'string', description: 'Um único emoji que ilustra a ideia central da cena' },
              items: {
                type: 'array',
                description: 'lista: 2-5 itens; linha_do_tempo: 2-5 marcos (value = ano/data); comparacao: exatamente 2 lados; grafico: 2-6 barras (value = número); conceito: 2-5 emojis satélites; outros: []',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['label', 'value', 'icon'],
                  properties: {
                    label: { type: 'string', description: 'Texto curto (até 5 palavras)' },
                    value: { type: 'string', description: 'Detalhe curto, data ou número; "" se não houver' },
                    icon: { type: 'string', description: 'Um emoji, ou ""' },
                  },
                },
              },
              number: { type: 'string', description: 'Só em "numero": o número de destaque com unidade (ex.: "2.000", "73%", "R$ 5 mil"); senão ""' },
              quoteAuthor: { type: 'string', description: 'Só em "citacao": quem disse; senão ""' },
            },
          },
        },
      },
    },
  },
};

const PLATFORM_NAMES = { youtube: 'YouTube (vídeo longo horizontal)', shorts: 'YouTube Shorts', instagram: 'Instagram Reels', facebook: 'Facebook Reels', tiktok: 'TikTok' };

// Com vídeos no fundo, a imagem troca várias vezes por cena: uma busca para cada trecho.
const PACKAGE_SCHEMA_MEDIA = structuredClone(PACKAGE_SCHEMA);
{
  const s = PACKAGE_SCHEMA_MEDIA.properties.scenes.items;
  s.required = [...s.required, 'mediaQueries'];
  s.properties.mediaQueries = { type: 'array', items: { type: 'string' }, description: 'Buscas em inglês num banco de vídeos, na ordem da fala: uma a cada ~6 segundos de narração (2 a 4 por cena), com 2-3 palavras concretas do que se vê (ex.: "stormy sea", "man praying", "old book pages")' };
}
const refLine = (r) => (r?.title ? `Vídeo de referência que viralizou (inspiração): "${r.title}"${r.views != null ? ` — ${Number(r.views).toLocaleString('pt-BR')} views` : ''}${r.channelTitle ? `, canal ${r.channelTitle}` : ''}.` : '');

export async function writeVideoPackage({ topic, brief, reference, molde, story, anim, media }) {
  if (anim) return writeStyledPackage({ topic, brief, reference, molde, story, anim });
  if (story) return writeStoryPackage({ topic, brief, reference, molde, story });
  const minutes = Math.max(0.25, Number(molde.durationMin) || 5);
  const words = Math.round(minutes * 150);
  const vertical = molde.format === '9:16';
  const platforms = (molde.platforms || []).map((p) => PLATFORM_NAMES[p] || p);
  const sceneWords = vertical ? '12-30' : '25-60';
  const system = `Você é roteirista e estrategista de conteúdo para ${platforms.join(', ') || 'YouTube'}. Escreve roteiros narrados que prendem a atenção do início ao fim, em linguagem falada natural, prontos para locução por voz sintética.
Regras:
- Idioma de TODO o conteúdo (narração, título, descrição, tags, thumbnail): ${molde.language || 'português do Brasil'}.
${vertical
    ? '- Vídeo vertical curto: o gancho é a PRIMEIRA frase (até 2 segundos), sem apresentação nem "neste vídeo". Frases curtas, ritmo rápido, uma ideia por cena, final que faz querer rever ou comentar. Descrição curta com 3-5 hashtags.'
    : '- Gancho forte nos primeiros 15 segundos, ritmo constante, loops abertos e um fechamento que convide a assistir mais.'}
- Se o formato tem personagens e um mundo (contexto base), a história acontece NESSE mundo, com esses personagens agindo de acordo com o que foi descrito. Mantenha a continuidade: nomes, personalidades e regras do mundo não mudam.
- O prompt do vídeo (quando houver) é a instrução principal do dono do canal para ESTE vídeo: siga-o.
- Narração sem emojis, sem indicações de cena, sem "[música]" — só o que será falado.
- Conteúdo original: use a referência apenas como inspiração de tema e formato, nunca copie texto.
- Não invente fatos verificáveis específicos (números, datas, citações) quando não tiver certeza; prefira formulações gerais.

Direção de arte (campo "visual" de cada cena): o vídeo é uma animação explicativa, então escolha a animação que melhor mostra o que está sendo dito:
- titulo: abertura, virada de capítulo ou frase de impacto (use "kicker" como "Capítulo 1", "A virada"...).
- lista: quando a narração enumera coisas (motivos, sinais, passos).
- numero: só quando houver um número real e marcante na fala.
- linha_do_tempo: quando a fala percorre datas ou etapas em ordem.
- comparacao: dois lados em contraste (antes x depois, mito x verdade, A x B).
- citacao: frase de alguém real ou de um texto (só se tiver certeza da autoria).
- conceito: ideia abstrata ilustrada por um emoji central com emojis ao redor.
- grafico: comparação de quantidades com números reais.
- imagem: quando uma foto real de um lugar/objeto concreto ajuda (o imageQuery deve buscar essa foto).
Varie bastante (nunca o mesmo tipo duas vezes seguidas, e use pelo menos 5 tipos diferentes no vídeo). Textos na tela são curtos e complementam a fala, não a repetem palavra por palavra. Os emojis devem ser escolhas visuais claras e respeitosas com o tema.`;

  const chars = (molde.characters || []).filter((c) => c.name);
  const content = `Formato do canal:
- Nome do canal: ${molde.channelName || molde.name}
${molde.niche ? `- Tema geral: ${molde.niche}\n` : ''}- Público: ${molde.audience || 'geral'}
- Tom de voz: ${molde.tone || 'envolvente e direto'}
- Onde vai ser postado: ${platforms.join(', ') || 'YouTube'} (${vertical ? 'vertical 9:16' : 'horizontal 16:9'})
- Duração-alvo: cerca de ${minutes < 1 ? `${Math.round(minutes * 60)} segundos` : `${minutes} minuto(s)`} ≈ ${words} palavras de narração no total
- Chamada para ação / produto a divulgar: ${molde.cta || (vertical ? 'pedir para seguir o perfil' : 'pedir para se inscrever no canal')}
- Instruções extras do dono do canal: ${molde.extra || 'nenhuma'}
${chars.length ? `\nPersonagens:\n${chars.map((c) => `- ${c.name}${c.about ? `: ${c.about}` : ''}`).join('\n')}\n` : ''}${molde.baseContext ? `\nContexto base (o mundo e as condições em que tudo acontece):\n${molde.baseContext}\n` : ''}
Tema do vídeo: ${topic}
${brief && brief.trim() !== topic ? `\nPrompt do vídeo (o que deve acontecer neste vídeo):\n${brief}\n` : ''}${refLine(reference)}
${media && media !== 'photo' ? '\nO fundo deste vídeo são VÍDEOS reais de banco de imagens que trocam a cada ~6 segundos: preencha "mediaQueries" de cada cena com o que deve aparecer em cada trecho. Prefira coisas comuns em bancos de vídeo (natureza, pessoas, objetos, lugares) que combinem com a fala; varie as buscas entre as cenas. Descreva coisas visíveis, nunca ideias abstratas ("angry face" traz bolinhas de emoji), e nada moderno numa história antiga. Para oração use "prayer" ("praying" traz louva-a-deus).\n' : ''}
Escreva o pacote completo: roteiro dividido em cenas (cada cena ${sceneWords} palavras, somando ~${words} palavras), título, 3 títulos alternativos, descrição, tags, texto da thumbnail e busca de imagem da thumbnail.`;

  const pkg = await callJSON({ system, content, schema: media && media !== 'photo' ? PACKAGE_SCHEMA_MEDIA : PACKAGE_SCHEMA, maxTokens: 64000 });
  pkg.scenes = (pkg.scenes || []).filter((s) => s.narration && s.narration.trim());
  if (!pkg.scenes.length) throw new Error('A IA não gerou cenas. Tente de novo.');
  return pkg;
}

const ANGLES_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['insights', 'ideas'],
  properties: {
    insights: { type: 'string', description: 'Por que esses vídeos explodiram: padrões de título, tema e promessa (3-5 frases)' },
    ideas: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'angle'],
        properties: {
          title: { type: 'string' },
          angle: { type: 'string', description: 'Ângulo/abordagem em 1-2 frases' },
        },
      },
    },
  },
};

export async function suggestAngles({ videos, niche, language }) {
  const list = videos
    .slice(0, 25)
    .map((v, i) => `${i + 1}. "${v.title}" — ${v.views} views, ${v.outlier.toFixed(1)}x a média do canal (${v.channelTitle})`)
    .join('\n');
  return callJSON({
    system: 'Você é um estrategista de conteúdo do YouTube especializado em identificar padrões de vídeos virais e transformá-los em ideias originais.',
    content: `Nicho: ${niche}\nIdioma das ideias: ${language || 'português do Brasil'}\n\nVídeos que performaram muito acima da média:\n${list}\n\nExplique os padrões e proponha 10 ideias de vídeos ORIGINAIS (não cópias) com títulos fortes para um canal novo deste nicho.`,
    schema: ANGLES_SCHEMA,
    maxTokens: 16000,
  });
}

export async function learnStyle(framesJpegBase64, hint) {
  const content = [
    ...framesJpegBase64.map((data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })),
    {
      type: 'text',
      text: `Estes são quadros de um vídeo de referência. Descreva o estilo de edição dele como parâmetros para o nosso renderizador: paleta de cores, fonte mais parecida dentre as disponíveis, posição e tamanho das legendas, caixa atrás da legenda, filtro de cor, granulação, vinheta, movimento de câmera e quantas palavras aparecem por legenda. ${hint ? `Nome sugerido: ${hint}.` : ''}`,
    },
  ];
  return callJSON({
    system: 'Você é um editor de vídeo que traduz a estética de um vídeo em parâmetros técnicos de um template.',
    content,
    schema: STYLE_SCHEMA,
    maxTokens: 8000,
  });
}

// =====================================================================
// Histórias animadas: personagens, cenários, câmera e referências
// =====================================================================
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', additionalProperties: false, required, properties });
const str = (description) => ({ type: 'string', description });
const strs = (description) => ({ type: 'array', items: { type: 'string' }, description });
// enum sem itens repetidos (o Claude Code recusa schema com duplicatas)
const en = (list, description) => ({ type: 'string', enum: [...new Set(list)], description });
const ACTIONS = ['idle', 'walk', 'run', 'talk', 'point', 'jump', 'sit', 'fall', 'cower', 'celebrate'];
const AMBIENT = ['none', 'rain', 'snow', 'dust', 'fireflies', 'fog', 'embers', 'stars'];
const LOOK_SCHEMA = obj({
  silhouette: en(['solid', 'flat', 'outlined'], 'solid = silhueta escura com luz de recorte; flat = formas chapadas coloridas; outlined = chapado com contorno grosso'),
  outline: str('#RRGGBB do contorno'),
  grade: en(['none', 'warm', 'cool', 'teal_orange', 'noir', 'sepia', 'vivid'], 'correção de cor geral'),
  grain: { type: 'boolean' }, letterbox: { type: 'boolean', description: 'faixas pretas de cinema' }, vignette: { type: 'boolean' }, depthBlur: { type: 'boolean', description: 'fundo desfocado (profundidade)' },
  cameraEnergy: { type: 'number', description: '0 = câmera quase parada, 1 = movimentos amplos e rápidos' },
});
const CAMERA_SCHEMA = obj({
  shotTypes: { type: 'array', items: en(SHOT_TYPES), description: 'enquadramentos mais usados, do mais comum ao menos' },
  moves: { type: 'array', items: en(MOVES), description: 'movimentos de câmera mais usados, do mais comum ao menos' },
  transitions: { type: 'array', items: en(TRANSITIONS), description: 'transições entre cenas, da mais comum à menos' },
  notes: str('Como a câmera se comporta: ritmo dos cortes, quando aproxima, como acompanha os personagens (3-6 frases)'),
});
const PALETTE_SCHEMA = obj({ bg1: str('#RRGGBB fundo escuro principal'), bg2: str('#RRGGBB fundo secundário'), text: str('#RRGGBB texto'), accent: str('#RRGGBB destaque'), accent2: str('#RRGGBB segundo destaque') });
const CAPTIONS_SCHEMA = obj({ present: { type: 'boolean' }, position: en(['bottom', 'center', 'top']), uppercase: { type: 'boolean' }, wordsPerCaption: { type: 'integer', description: '1 a 8' }, font: en(['arialbd', 'impact', 'consola', 'comicbd', 'georgiab', 'segoeuib', 'verdanab', 'trebucbd']) });

const REF_SCHEMA = obj({
  summary: str('Do que o vídeo trata e por que prende (2-4 frases)'),
  language: str('código do idioma falado no vídeo, ex.: pt-BR, en, es'),
  characters: { type: 'array', description: 'personagens que aparecem ou são citados na história (vazio se não houver)', items: obj({ name: str('nome, ou um apelido descritivo se não for dito'), role: str('papel na história (protagonista, vilão, narrador…)'), appearance: str('aparência/silhueta: corpo, roupa, cabelo, acessórios, cores'), personality: str('personalidade e jeito de falar'), isMain: { type: 'boolean' } }) },
  settings: { type: 'array', description: 'cenários onde a história se passa', items: obj({ name: str('nome curto'), description: str('o que se vê: lugar, época, luz, clima, objetos, profundidade') }) },
  script: obj({ hook: str('como o vídeo abre (o gancho) e quanto tempo leva'), structure: str('estrutura em atos/blocos'), narration: str('quem narra e como (1ª pessoa, narrador onisciente, diálogos…)'), sentenceStyle: str('tamanho e ritmo das frases, vocabulário'), beats: strs('sequência de acontecimentos, resumida (5-12 itens)') }),
  camera: CAMERA_SCHEMA,
  animation: obj({ technique: str('técnica de animação (2D chapado, silhueta, recorte, 3D…)'), characterLook: str('como os personagens são desenhados'), motionNotes: str('como os personagens se movem: fluidez, poses, exageros'), detailNotes: str('nível de detalhe dos cenários: camadas, luz, partículas') }),
  look: LOOK_SCHEMA,
  palette: PALETTE_SCHEMA,
  captions: CAPTIONS_SCHEMA,
});

export async function analyzeReference({ meta, transcript, rhythm, frames }) {
  const content = [];
  frames.forEach((f) => {
    content.push({ type: 'text', text: `Plano ${f.shot} (${f.shotLen}s) — quadro do ${f.part} (t=${f.at}s):` });
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: f.data } });
  });
  content.push({ type: 'text', text: `Vídeo: "${meta.title}" — ${meta.channel} (${meta.platform || 'web'}, ${meta.duration ? Math.round(meta.duration) + ' s' : 'duração ?'}${meta.views != null ? `, ${meta.views} views` : ''}).
Ritmo medido (detecção de cortes nos primeiros ${rhythm.analyzedSec} s): ${rhythm.cuts} cortes, ${rhythm.cutsPerMinute} cortes/min, plano médio de ${rhythm.avgShotSec} s (mais curto ${rhythm.shortestShotSec} s, mais longo ${rhythm.longestShotSec} s).
Cada plano tem 2 quadros (início e fim): compare-os para dizer o movimento de câmera (aproximação, panorâmica, tremida, parada) e o movimento dos personagens.
${transcript ? `Legenda/transcrição (pode ter erros):\n${transcript.slice(0, 9000)}` : 'Sem legenda disponível: deduza o roteiro pelas imagens e pelo título.'}

Analise com precisão de editor: mudanças de câmera, roteiro e principalmente as animações (técnica, silhuetas, fluidez, detalhamento dos cenários). Identifique os personagens e cenários para que possam ser trocados pelos do dono do canal numa versão nova.` });
  return callJSON({ system: 'Você é diretor de animação e editor. Disseca vídeos de referência para que outro estúdio replique fielmente a linguagem visual (câmera, ritmo, animação, roteiro) com personagens e cenários próprios.', content, schema: REF_SCHEMA, maxTokens: 16000, effort: 'high' });
}

const FORMAT_SCHEMA = obj({
  name: str('nome curto para o formato'),
  styleName: str('nome curto do estilo de edição'),
  scriptGuide: str('Guia de roteiro para replicar as referências: gancho, estrutura, narrador, ritmo das frases, como termina (6-12 frases, instruções diretas)'),
  animationGuide: str('Guia de animação e câmera: técnica, silhuetas, fluidez, enquadramentos, quando cortar, detalhamento (6-12 frases)'),
  baseContext: str('Mundo comum às referências, se houver (época, lugar, regras); senão ""'),
  avgShotSec: { type: 'number', description: 'duração média do plano em segundos (use a medida real)' },
  look: LOOK_SCHEMA, camera: CAMERA_SCHEMA, palette: PALETTE_SCHEMA, captions: CAPTIONS_SCHEMA,
  characters: { type: 'array', description: 'personagens recorrentes sugeridos (até 6)', items: obj({ name: str(''), about: str('papel + personalidade'), appearance: str('aparência para desenhar a silhueta') }) },
  settings: { type: 'array', description: 'cenários recorrentes sugeridos (até 6)', items: obj({ name: str(''), description: str('o que se vê, para desenhar') }) },
});
export async function synthesizeFormat({ analyses, name, language }) {
  return callJSON({
    system: 'Você é diretor de animação. Junta as análises de vídeos de referência num formato replicável: um estilo de edição fiel e um guia de roteiro.',
    content: `Análises de ${analyses.length} vídeos de referência (JSON):\n${JSON.stringify(analyses.map((a) => ({ titulo: a.meta?.title, ritmo: a.rhythm, ...a.analysis })), null, 1).slice(0, 60000)}\n\n${name ? `Nome desejado: ${name}\n` : ''}Idioma em que os vídeos novos serão escritos: ${language || 'português do Brasil'}.\nO que for comum às referências vira regra; onde divergirem, escolha o que mais aparece. Use o ritmo de cortes medido.`,
    schema: FORMAT_SCHEMA, maxTokens: 16000, effort: 'high',
  });
}

const SKELETON = `Esqueleto fixo (caixa local 200x400, pés em y=400). Cada parte é um fragmento SVG desenhado nas coordenadas LOCAIS da parte, com o pivô em (0,0):
- head: pivô no pescoço; a cabeça fica acima (y negativo), ~70 px de altura, centro em (0,-40).
- torso: pivô no pescoço; desce até o quadril em y≈140 (largura ~50-70).
- armL / armR: pivô no ombro; o braço pende para baixo (+y) ~120 px, com mão no fim.
- legL / legR: pivô no quadril; a perna desce ~150 px até o pé (sapato apontando para +x = frente).
Personagem de perfil olhando para +x (direita). Use só <path>, <rect>, <circle>, <ellipse>, <polygon> com fill (sem <text>, sem imagens, sem gradientes com id). Silhueta reconhecível: chapéus, cabelo, roupas, acessórios e proporções dizem quem é.`;
const CHARACTER_SCHEMA = obj({ color: str('#RRGGBB cor principal do personagem'), parts: obj({ head: str('SVG'), torso: str('SVG'), armL: str('SVG'), armR: str('SVG'), legL: str('SVG'), legR: str('SVG') }) });
export async function drawCharacter({ name, about, appearance, look }) {
  return callJSON({
    system: 'Você é ilustrador de animação 2D e desenha personagens articulados em SVG para um rig de animação.',
    content: `Desenhe o personagem "${name}".\nQuem é: ${about || '—'}\nAparência: ${appearance || 'deduza do papel'}\nEstilo: ${look?.silhouette === 'solid' ? 'silhueta escura quase preta (a luz de recorte é aplicada pelo motor), mas com detalhes de forma marcantes' : look?.silhouette === 'outlined' ? 'chapado colorido com contorno grosso' : 'chapado colorido, sombras em tons da mesma cor'}.\n\n${SKELETON}`,
    schema: CHARACTER_SCHEMA, maxTokens: 12000,
  });
}

const SETTING_SCHEMA = obj({
  sky: { type: 'array', items: str('#RRGGBB'), description: '2 cores do céu/fundo (topo, horizonte)' },
  light: str('#RRGGBB da luz principal (luz de recorte nos personagens)'),
  ambient: en(AMBIENT, 'partículas no ar'),
  groundY: { type: 'number', description: 'altura do chão onde os personagens pisam (0-1080, normalmente 860-960)' },
  layers: { type: 'array', description: '4 a 6 camadas, da mais distante à mais próxima', items: obj({ depth: { type: 'number', description: '0 = fundo distante, 1 = primeiro plano' }, svg: str('fragmento SVG (<g>…</g>) no canvas 1920x1080') }) },
});
export async function drawSetting({ name, description, palette, look }) {
  return callJSON({
    system: 'Você é cenógrafo de animação 2D e desenha cenários detalhados em SVG, em camadas para efeito de profundidade (parallax).',
    content: `Desenhe o cenário "${name}": ${description || ''}\nCanvas 1920x1080. Desenhe cada camada um pouco mais larga que o canvas (de x=-200 a x=2120) porque a câmera se move. Camadas: céu/fundo distante (montanhas, prédios, astros), meio (estruturas, árvores), chão/plano dos personagens, e primeiro plano (objetos que passam na frente, nas bordas, sem cobrir o centro). Muitos detalhes: janelas, texturas com formas, luz, sombras em tons da paleta. ${look?.silhouette === 'solid' ? 'Primeiro plano e meio em silhueta escura contra um céu luminoso.' : ''}${palette ? ` Paleta base: ${Object.values(palette).join(', ')}.` : ''}\nUse só <g>, <path>, <rect>, <circle>, <ellipse>, <polygon>, <polyline>, <line> com fill/stroke/opacity (sem <text>, sem imagens, sem ids/gradientes).`,
    schema: SETTING_SCHEMA, maxTokens: 32000,
  });
}

// --------- Roteiro de história (cenas com elenco, cenário e planos) ---------
function storySchema(castNames, settingNames) {
  const scene = obj({
    speaker: en(['narrador', ...castNames], 'quem fala esta cena (a voz vem do personagem)'),
    narration: str('Texto falado nesta cena, sem marcações'),
    onScreen: str('Título curto da cena (até 6 palavras)'),
    imageQuery: str('"" (não usado)'),
    story: obj({
      setting: en(settingNames, 'cenário da cena'),
      cast: { type: 'array', description: 'personagens em cena (0-4)', items: obj({ who: en(castNames.length ? castNames : ['—']), x: { type: 'number', description: 'posição horizontal 0-1' }, facing: en(['left', 'right']), action: en(ACTIONS), speaking: { type: 'boolean' }, enter: en(['none', 'left', 'right']), exit: en(['none', 'left', 'right']) }) },
      shots: { type: 'array', description: 'planos de câmera em ordem; o primeiro com at=0', items: obj({ at: { type: 'number', description: 'início do plano como fração da cena (0-1)' }, type: en(SHOT_TYPES), move: en(MOVES), focus: { type: 'integer', description: 'índice do personagem em foco no cast, ou -1' } }) },
      transitionIn: en(TRANSITIONS),
      ambient: en(AMBIENT),
    }),
  });
  return obj({
    title: str('Título final, até 90 caracteres'), altTitles: strs('3 títulos alternativos'), description: str('Descrição para postar, com 3-5 hashtags'), tags: strs('12 a 20 tags'),
    thumbnailText: str('2 a 4 palavras de impacto'), thumbnailQuery: str('busca em inglês para a thumbnail'),
    thumbnailScene: { type: 'integer', description: 'índice da cena mais forte para a thumbnail' },
    scenes: { type: 'array', items: scene },
  });
}

function storyBrief({ topic, brief, reference, molde, story }) {
  const minutes = Math.max(0.25, Number(molde.durationMin) || 5);
  const words = Math.round(minutes * 150);
  const vertical = molde.format === '9:16';
  const shotSec = story.avgShotSec || 3.5;
  const cast = story.cast || [];
  const settings = story.settings || [];
  const castNames = cast.map((c) => c.name);
  const settingNames = settings.length ? settings.map((s) => s.name) : ['genérico'];
  const lang = story.keepLanguage ? `o MESMO idioma do vídeo de referência (${story.keepLanguage})` : molde.language || 'português do Brasil';
  const system = `Você é roteirista e diretor de animação de histórias narradas para ${(molde.platforms || []).map((p) => PLATFORM_NAMES[p] || p).join(', ') || 'YouTube'}. Escreve a história E dirige cada cena: quem fala, quem está em cena fazendo o quê, onde, e os planos de câmera.
Regras:
- Idioma de todo o texto: ${lang}.
- ${vertical ? 'Vídeo vertical curto: gancho na primeira frase, frases curtas, final que faz rever.' : 'Gancho forte nos primeiros 15 segundos e ritmo constante.'}
- Os personagens principais são SEMPRE os do elenco abaixo; mantenha nomes, personalidades e regras do mundo. Use "speaker" = nome do personagem quando ele fala (diálogo em 1ª pessoa) e "narrador" para narração.
- Cada cena dura cerca de ${vertical ? '4-8' : '6-14'} segundos de fala (≈2,5 palavras por segundo). Divida a cena em planos com duração média de ${shotSec.toFixed(1)} s (o número de planos ≈ duração da cena ÷ ${shotSec.toFixed(1)}).
- Direção de câmera fiel ao formato: enquadramentos preferidos ${(story.camera?.shotTypes || []).join(', ') || 'variados'}; movimentos ${(story.camera?.moves || []).join(', ') || 'variados'}; transições ${(story.camera?.transitions || []).join(', ') || 'corte seco'}. Close no personagem que fala em momentos emocionais; plano geral (establishing/wide) ao chegar num cenário novo; ação → movimento (walk/run/jump) e câmera acompanhando.
- Ações dos personagens coerentes com a fala (quem fala → talk ou point; medo → cower; vitória → celebrate). Posições x entre 0.15 e 0.85, sem sobrepor.
- Conteúdo original: a referência é só inspiração de estrutura e linguagem; nunca copie falas.
${story.scriptGuide ? `\nGuia de roteiro do formato (siga):\n${story.scriptGuide}` : ''}${story.animationGuide ? `\nGuia de animação/câmera do formato (siga):\n${story.animationGuide}` : ''}`;
  const content = `Canal: ${molde.channelName || molde.name}
Duração-alvo: ${minutes < 1 ? Math.round(minutes * 60) + ' segundos' : minutes + ' minuto(s)'} ≈ ${words} palavras no total.
${molde.cta ? `Chamada para ação: ${molde.cta}\n` : ''}${molde.extra ? `Instruções extras: ${molde.extra}\n` : ''}
Elenco (personagens principais desta história):
${cast.length ? cast.map((c) => `- ${c.name}: ${c.about || ''}`).join('\n') : '- (sem personagens: só narrador)'}

Cenários disponíveis:
${settings.length ? settings.map((s) => `- ${s.name}: ${s.about || ''}`).join('\n') : '- genérico'}
${molde.baseContext ? `\nContexto base do mundo:\n${molde.baseContext}\n` : ''}
Tema do vídeo: ${topic}
${brief && brief.trim() !== topic ? `\nPrompt do vídeo (instrução principal):\n${brief}\n` : ''}${reference ? `\nVídeo de referência: "${reference.title}"${reference.analysis ? `\nAnálise da referência: ${JSON.stringify({ resumo: reference.analysis.summary, roteiro: reference.analysis.script })}` : ''}${story.characterMap?.length ? `\nTroca de personagens da referência pelos nossos: ${story.characterMap.map((m) => `${m.from} → ${m.to}`).join('; ')}` : ''}\nFaça a NOSSA versão: mesma linguagem e estrutura, com nosso elenco e cenários.` : ''}`;
  return { system, content, schema: storySchema(castNames, settingNames) };
}

async function writeStoryPackage(args) {
  const { system, content, schema } = storyBrief(args);
  const pkg = await callJSON({ system, content, schema, maxTokens: 64000 });
  pkg.scenes = (pkg.scenes || []).filter((s) => s.narration && s.narration.trim());
  if (!pkg.scenes.length) throw new Error('A IA não gerou cenas. Tente de novo.');
  return pkg;
}

// Refazer um vídeo pronto a partir de um pedido de ajuste do dono do canal.
export async function revisePackage({ pkg, feedback, molde, story, topic, anim }) {
  const base = anim ? styledBrief({ topic, brief: '', molde, story, anim }) : story ? storyBrief({ topic, brief: '', molde, story }) : null;
  const schema = base ? base.schema : PACKAGE_SCHEMA;
  const out = await callJSON({
    system: (base ? base.system : 'Você é roteirista de vídeos narrados.') + '\n\nAgora você está REVISANDO um vídeo já feito: aplique exatamente o pedido de ajuste e mantenha o que não foi criticado.',
    content: `${base ? base.content + '\n\n' : ''}Pacote atual do vídeo (JSON):\n${JSON.stringify({ ...pkg, scenes: pkg.scenes.map(({ audio, duration, image, ...s }) => s) }).slice(0, 80000)}\n\nPedido de ajuste do dono do canal:\n${feedback}\n\nDevolva o pacote completo revisado.`,
    schema, maxTokens: 64000,
  });
  out.scenes = (out.scenes || []).filter((s) => s.narration && s.narration.trim());
  if (!out.scenes.length) throw new Error('A revisão voltou sem cenas. Tente de novo.');
  if (anim) out.kind = 'estilo';
  return out;
}

// Ajustar o estilo de um formato (prévia de aprovação) com um prompt.
const ADJUST_SCHEMA = obj({ look: LOOK_SCHEMA, camera: CAMERA_SCHEMA, palette: PALETTE_SCHEMA, avgShotSec: { type: 'number' }, animationGuide: str('guia de animação/câmera atualizado'), explanation: str('o que mudou, em 1-2 frases') });
export async function adjustStyle({ style, guide, feedback }) {
  return callJSON({
    system: 'Você é diretor de animação ajustando os parâmetros de um estilo de edição conforme o pedido do cliente.',
    content: `Estilo atual: ${JSON.stringify({ look: style.look, camera: style.camera, palette: { bg1: style.bgColors?.[0], bg2: style.bgColors?.[1], text: style.textColor, accent: style.accentColor, accent2: style.accent2 }, avgShotSec: style.look?.avgShotSec })}\nGuia de animação atual: ${guide || '—'}\n\nPedido do cliente: ${feedback}`,
    schema: ADJUST_SCHEMA, maxTokens: 8000,
  });
}

// --------- Estilos de animação (12 modelos): roteiro e a animação em HTML ---------
export const MOODS = ['calmo', 'alegre', 'emocionante', 'tenso', 'misterioso', 'épico'];
export const VOICE_TYPES = ['grave', 'media', 'aguda', 'crianca'];
const STYLED_SCHEMA = obj({
  title: str('Título final, até 90 caracteres'), altTitles: strs('3 títulos alternativos'), description: str('Descrição para postar, com 3-5 hashtags'), tags: strs('12 a 20 tags'),
  thumbnailText: str('2 a 4 palavras de impacto'), thumbnailQuery: str('"" (não usado)'),
  thumbnailScene: { type: 'integer', description: 'índice da cena mais forte para a thumbnail' },
  mood: en(MOODS, 'clima da trilha sonora'),
  characters: { type: 'array', description: 'todos os personagens que aparecem (1-5)', items: obj({ name: str('nome curto'), look: str('aparência para desenhar: corpo, cores, roupa, traços marcantes (1-2 frases)'), voice: en(VOICE_TYPES, 'tipo de voz') }) },
  settings: { type: 'array', description: 'cenários (1-4), reaproveite entre cenas', items: obj({ name: str('nome curto'), look: str('como é o lugar: elementos, cores, hora do dia, clima (1-2 frases)') }) },
  scenes: { type: 'array', items: obj({
    speaker: str('nome do personagem que fala (igual a characters.name) ou "narrador"'),
    setting: str('nome do cenário (igual a settings.name)'),
    action: str('o que se VÊ nesta cena: quem está em cena, o que faz, e o plano de câmera (1-2 frases)'),
    narration: str('o que é falado nesta cena, sem marcações'),
    onScreen: str('título curto da cena (até 6 palavras)'),
    imageQuery: str('"" (não usado)'),
  }) },
});

function styledBrief({ topic, brief, reference, molde, story, anim }) {
  const minutes = Math.max(0.25, Number(molde.durationMin) || 1);
  const words = Math.round(minutes * 140);
  const vertical = molde.format === '9:16';
  const cast = story?.cast || [];
  const lang = story?.keepLanguage ? `o MESMO idioma do vídeo de referência (${story.keepLanguage})` : molde.language || 'português do Brasil';
  const system = `Você é roteirista e diretor de animação de histórias curtas para ${(molde.platforms || []).map((p) => PLATFORM_NAMES[p] || p).join(', ') || 'YouTube'}. A animação será feita no estilo "${anim.name}" (${anim.about}).
Regras:
- Idioma de todo o texto: ${lang}.
- ${vertical ? 'Vídeo vertical curto: gancho na primeira frase, falas curtas, final que emociona ou faz rever.' : 'Gancho forte nos primeiros 15 segundos e ritmo constante.'}
- História com personagens que conversam (diálogo em 1ª pessoa) e, se precisar, um narrador. Cada cena é UMA fala de UM personagem (ou do narrador), com 6 a 25 palavras.
- Poucos personagens (2-3 de preferência) e poucos cenários (1-3), para a animação caber no estilo. Tudo tem que ser fácil de construir no estilo "${anim.name}".
- "action" descreve só o que se vê: posição, gesto, expressão, câmera (close em quem fala nas falas emocionais, plano geral ao chegar num cenário novo).
- Conteúdo original: a referência é só inspiração de estrutura e linguagem; nunca copie falas.
${story?.scriptGuide ? `\nGuia de roteiro do formato (siga):\n${story.scriptGuide}` : ''}`;
  const content = `Canal: ${molde.channelName || molde.name}
Duração-alvo: ${minutes < 1 ? Math.round(minutes * 60) + ' segundos' : minutes + ' minuto(s)'} ≈ ${words} palavras faladas no total.
${molde.cta ? `Chamada para ação: ${molde.cta}\n` : ''}${molde.extra ? `Instruções extras: ${molde.extra}\n` : ''}${cast.length ? `\nPersonagens fixos do canal (use estes, com estes nomes):\n${cast.map((c) => `- ${c.name}: ${c.about || ''}`).join('\n')}\n` : ''}${molde.baseContext ? `\nContexto base do mundo:\n${molde.baseContext}\n` : ''}
Tema do vídeo: ${topic}
${brief && brief.trim() !== topic ? `\nPrompt do vídeo (instrução principal):\n${brief}\n` : ''}${reference ? `\nVídeo de referência: "${reference.title}"${reference.analysis ? `\nAnálise da referência: ${JSON.stringify({ resumo: reference.analysis.summary, roteiro: reference.analysis.script })}` : ''}\nFaça a NOSSA versão: mesma estrutura, falas novas.` : ''}`;
  return { system, content, schema: STYLED_SCHEMA };
}

async function writeStyledPackage(args) {
  const { system, content, schema } = styledBrief(args);
  const pkg = await callJSON({ system, content, schema, maxTokens: 32000 });
  pkg.scenes = (pkg.scenes || []).filter((s) => s.narration && s.narration.trim());
  if (!pkg.scenes.length) throw new Error('A IA não gerou cenas. Tente de novo.');
  pkg.kind = 'estilo';
  return pkg;
}

const HTML_SCHEMA = obj({ html: str('o arquivo HTML completo'), notes: str('o que foi construído, em 1-2 frases') });
const CONTRACT = `Contrato técnico (obrigatório, o Faísca grava o vídeo a partir dele):
- UM arquivo HTML. Tudo desenhado em código. Nenhum arquivo de imagem, vídeo, áudio ou fonte. Para 3D use three.js 0.170 por importmap: "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js" e "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/". Para 2D use canvas.
- O Faísca injeta antes do seu código <script>window.FAISCA = {...}</script> com: width, height (tamanho do quadro em px), loop (duração total em s), title, characters [{name, look}], settings [{name, look}], scenes [{start, end, speaker, setting, action, text, words: [[palavra, inicio, fim], ...]}] (tempos em segundos no vídeo inteiro). Leia TUDO daí; não copie os dados para dentro do código.
- Defina window.LOOP = FAISCA.loop e window.renderAt(t): desenha, na hora, o quadro exato do instante t (segundos). Cada quadro é função pura de t: nada de Date.now, performance.now, Math.random sem semente ou estado acumulado entre quadros (o Faísca chama renderAt em qualquer ordem). Use um gerador pseudoaleatório com semente fixa.
- Quando tudo estiver construído (inclusive o import do three.js), faça window.READY = true.
- Um <div id="stage"> de FAISCA.width x FAISCA.height px no canto superior esquerdo (body margin 0, fundo preto, overflow hidden), com o canvas ocupando tudo. WebGL com preserveDrawingBuffer: true e pixelRatio 1.
- Sem a query ?t= na URL, toque sozinho em loop com requestAnimationFrame chamando renderAt. Sem botões, sem áudio.
- NÃO desenhe legendas nem o texto das falas: o Faísca põe as legendas por cima, no terço de baixo. Deixe os rostos fora dos 25% de baixo do quadro.
- Direção: cada cena mostra o cenário dela, os personagens citados em "action" fazendo o que está descrito. Quem fala mexe a boca/mandíbula exatamente enquanto as palavras dele estão sendo ditas (use words), e olha para quem escuta. Troque o plano de câmera a cada 3-4 s (geral, médio, close em quem fala) com movimentos suaves. Antes da primeira cena: plano de abertura do primeiro cenário. Depois da última fala: plano final calmo. Ao mudar de cenário: passagem rápida pelo preto (0,3 s).
- Personagens e cenários iguais em todas as cenas (construa uma vez, no carregamento, e só mude visibilidade/posição).
- Desempenho: o vídeo é gravado com WebGL por software em 1080x1920, então seja leve: no máximo uma luz direcional com sombra (mapa 1024), nada de sombra de luz pontual, junte geometrias iguais (merge/InstancedMesh), até ~250 draw calls, nada de pós-processamento pesado.`;

export async function writeAnimationHtml({ anim, guide, example, exampleIsSameStyle, data, feedback, previous, formatGuide, onProgress }) {
  const system = `Você é diretor de animação e programador gráfico. Escreve animações completas num único arquivo HTML, no estilo pedido, seguindo cada ponto do guia de estilo (inclusive a lista "Avoid"). O guia fala de uma animação curta em loop; aqui a animação conta a história inteira descrita em FAISCA, do começo ao fim.

${CONTRACT}`;
  const content = `Estilo: ${anim.name}. Guia do estilo (siga tudo, menos o que contradiz o contrato técnico):
${guide}
${example ? `\n${exampleIsSameStyle ? 'Exemplo que funciona, NESTE estilo' : 'Exemplo técnico que funciona (outro estilo: aproveite só a técnica de three.js, câmera, boca sincronizada e renderAt)'} — de outro vídeo, que guardava os dados num bloco VOICE próprio e tinha botão de áudio; no seu, use window.FAISCA, sem áudio nem botão:\n<exemplo>\n${example}\n</exemplo>\n` : ''}
Dados deste vídeo (serão injetados como window.FAISCA; aqui só para você planejar):
${JSON.stringify(data)}
${previous ? `\nAnimação atual deste vídeo (ajuste ela em vez de começar do zero):\n<atual>\n${previous}\n</atual>\n` : ''}${formatGuide ? `\nGuia de animação do formato (siga): ${formatGuide}\n` : ''}${feedback ? `\nPedido do dono do canal para esta versão: ${feedback}\n` : ''}
Escreva o HTML completo, com código enxuto: no máximo umas 1.000 linhas, funções reaproveitadas em vez de blocos repetidos, sem comentários longos. A qualidade visual do estilo vem primeiro.`;
  return callJSON({ system, content, schema: HTML_SCHEMA, maxTokens: 64000, effort: 'medium', onProgress });
}

export async function fixAnimationHtml({ anim, html, problems }) {
  return callJSON({
    system: `Você conserta animações HTML que o Faísca não conseguiu gravar. Mantenha o estilo "${anim.name}" e tudo o que funciona; corrija só os problemas.\n\n${CONTRACT}`,
    content: `Problemas encontrados ao abrir e gravar a animação:\n${problems.join('\n')}\n\nHTML atual:\n<atual>\n${html}\n</atual>\n\nDevolva o HTML completo corrigido.`,
    schema: HTML_SCHEMA, maxTokens: 64000, effort: 'high',
  });
}

// =====================================================================
// 3 títulos e 3 thumbnails modelados no vídeo de referência
// =====================================================================
const IDEAS_SCHEMA = obj({
  pattern: str('O que faz o título e a capa da referência funcionarem, em 1-2 frases simples'),
  titles: strs('Exatamente 3 títulos, até 90 caracteres'),
  thumbs: { type: 'array', description: 'Exatamente 3 ideias de capa, diferentes entre si', items: obj({ idea: str('a composição, em 1 frase'), text: str('texto da capa: 1 a 5 palavras, diferente do texto da capa de referência'), photoQuery: str('busca em inglês, 2-3 palavras concretas e comuns em bancos de foto (ex.: "stormy sea", "old bible"), da foto principal') }) },
});
const jpg = (data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } });

export async function ideasFromReference({ p, molde, ref, refThumb }) {
  const script = (p.pkg?.scenes || []).map((s) => s.narration).join(' ').slice(0, 5000);
  const content = [
    ...(refThumb ? [jpg(refThumb)] : []),
    { type: 'text', text: `${ref?.title ? `Vídeo de referência: "${ref.title}"${ref.channelTitle ? ` (canal ${ref.channelTitle})` : ''}.` : 'Sem vídeo de referência: use os padrões que mais funcionam neste nicho.'}${refThumb ? ' A imagem anexa é a capa dele.' : ''}

NOSSO vídeo (${molde?.format === '9:16' ? 'vertical curto' : 'horizontal longo'}), canal "${molde?.channelName || molde?.name || ''}":
Título provisório: ${p.pkg?.title || p.title}
Roteiro: ${script}

Escreva 3 títulos e 3 ideias de capa para o NOSSO vídeo, modelados na referência.` },
  ];
  return callJSON({
    system: `Você é especialista em títulos e thumbnails do YouTube. Modela o que funcionou num vídeo de referência para um vídeo novo.
- Títulos: use a mesma estrutura, gatilho, tamanho e pontuação do título da referência, trocando o assunto pelo do NOSSO vídeo. Os 3 têm que ser diferentes entre si: o 1º bem próximo da estrutura da referência, o 2º com o mesmo gatilho dito de outro jeito, o 3º com um ângulo novo no mesmo tom. Nunca copie a frase da referência nem prometa algo que o roteiro não entrega.
- Capas: mesma lógica da capa da referência (posição do assunto, tamanho e lugar do texto, cores, contraste, elementos de destaque), com outro conteúdo.
- Idioma: ${p.lang?.language || molde?.language || 'português do Brasil'}.`,
    content, schema: IDEAS_SCHEMA, maxTokens: 8000,
  });
}

const THUMBS_SCHEMA = obj({ thumbs: { type: 'array', description: 'Exatamente 3 capas, na ordem das ideias', items: obj({ html: str('conteúdo do <body>: um <style> e os elementos') }) } });
export async function drawThumbs({ ideas, refThumb, images, W, H, language, problems, previous, shots = [] }) {
  const first = refThumb ? 1 : 0;
  const content = [
    ...(refThumb ? [jpg(refThumb)] : []),
    ...images.map((i) => jpg(i.data)),
    ...shots.map(jpg),
    { type: 'text', text: `${refThumb ? 'A 1ª imagem é a capa da REFERÊNCIA (modelo de composição; não pode aparecer na nossa).\n' : ''}Imagens que você pode usar, nesta ordem: ${images.map((i, k) => `IMG${k + 1} (a ${k + 1 + first}ª imagem anexa: ${i.about})`).join('; ')}.

Ideias aprovadas:
${ideas.map((t, k) => `${k + 1}. ${t.idea} Texto: "${t.text}"`).join('\n')}
${previous ? `\nVersão atual:\n${previous.map((h, k) => `<capa${k + 1}>\n${h}\n</capa${k + 1}>`).join('\n')}\nAs ${shots.length} últimas imagens anexas são as capas como ficaram de verdade. Olhe cada uma com olho crítico, comparando com a referência: assunto pequeno, cortado ou irreconhecível? foto que não tem a ver com o tema? área vazia sobrando? texto cobrindo rosto ou pequeno? Corrija o que estiver ruim (pode trocar de foto ou de composição) e devolva as 3 capas completas.\n${problems.length ? `Problemas medidos:\n${problems.join('\n')}\n` : ''}` : ''}
Monte as 3 capas.` },
  ];
  return callJSON({
    system: `Você é designer de thumbnails do YouTube. Monta cada capa em HTML e CSS, ${W}x${H} px.
- Modele na capa da referência: onde fica o assunto, tamanho e posição do texto, paleta, contraste, contornos, setas, círculos e faixas. Conteúdo e fotos são os nossos.
- Fotos: <img src="IMG1"> (ou IMG2…), com object-fit: cover e object-position para enquadrar o assunto. Pode recortar, dar zoom, espelhar e aplicar filter. Olhe a foto antes: rosto e assunto principal nunca ficam cobertos pelo texto. Se a foto tiver uma legenda gravada nela, enquadre de modo que a legenda não apareça.
- O assunto principal é grande e ocupa a maior parte da capa; a composição preenche o quadro inteiro, sem faixas vazias em cima, embaixo ou dos lados. Só corte cabeça ou rosto se for um close proposital.
- Personagens aparecem sempre vestidos: se num quadro alguém está sem camisa, use outro quadro ou enquadre só o rosto.
- Foto que não tem a ver com o tema não entra: é melhor repetir uma boa com outro enquadramento.
- Texto enorme, legível no celular (letra com pelo menos ${Math.round(Math.min(W, H) * 0.12)} px), com contorno ou sombra forte, no idioma ${language}. No máximo 5 palavras. Margem de 40 px das bordas${H > W ? ', longe dos 20% de baixo e dos 10% de cima' : ' e nada importante no canto inferior direito (o YouTube põe a duração ali)'}.
- Fontes disponíveis: "Anton", "Bebas Neue", "Bangers", "Archivo Black".
- Tudo com position:absolute dentro de <div class="capa"> (${W}x${H}, overflow hidden). Sem script, sem arquivos externos, sem emojis. As 3 capas bem diferentes entre si, com fotos diferentes quando houver.`,
    content, schema: THUMBS_SCHEMA, maxTokens: 32000, effort: 'medium',
  });
}
