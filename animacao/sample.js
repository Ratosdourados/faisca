// Dados de exemplo (só para abrir no Remotion Studio e para as prévias de estilo).
export const SAMPLE_THEME = {
  bg1: '#0b1220', bg2: '#16243d', ink: '#f3efe6', accent: '#e9c46a', accent2: '#5b8def',
  font: '"Segoe UI", sans-serif', headFont: '"Segoe UI", sans-serif', uppercase: false, light: false, captionPos: 'bottom', captions: true,
};

const words = (text, from, to) => {
  const w = text.split(' ');
  const step = (to - from) / w.length;
  return [{ start: from, end: to, words: w.map((t, i) => ({ t, s: Math.round(from + i * step), e: Math.round(from + (i + 1) * step) })) }];
};

export const SAMPLE = {
  fps: 30, width: 1920, height: 1080, theme: SAMPLE_THEME,
  scenes: [
    { frames: 120, image: null, captions: words('O mistério que atravessou dois mil anos', 4, 110), visual: { type: 'titulo', kicker: 'Capítulo 1', headline: 'O segredo do Mar da Galileia', icon: '🌊', items: [], number: '', quoteAuthor: '' } },
    { frames: 150, image: null, captions: words('Três coisas que os pescadores sabiam', 4, 140), visual: { type: 'lista', kicker: '', headline: 'O que os pescadores sabiam', icon: '', items: [{ label: 'Tempestades repentinas', value: 'ventos que descem das colinas', icon: '🌪️' }, { label: 'Barcos de madeira', value: 'achados em 1986', icon: '⛵' }, { label: 'Peixe de São Pedro', value: 'até hoje no cardápio', icon: '🐟' }], number: '', quoteAuthor: '' } },
    { frames: 120, image: null, captions: words('O lago fica abaixo do nível do mar', 4, 110), visual: { type: 'numero', kicker: '', headline: 'metros abaixo do nível do mar', icon: '', items: [], number: '-212', quoteAuthor: '' } },
    { frames: 150, image: null, captions: words('Uma linha do tempo de descobertas', 4, 140), visual: { type: 'linha_do_tempo', kicker: '', headline: 'Descobertas no lago', icon: '', items: [{ label: 'Barco antigo', value: '1986', icon: '' }, { label: 'Sinagoga de Magdala', value: '2009', icon: '' }, { label: 'Novas escavações', value: '2021', icon: '' }], number: '', quoteAuthor: '' } },
    { frames: 120, image: null, captions: words('Fé e ciência olhando o mesmo lugar', 4, 110), visual: { type: 'conceito', kicker: '', headline: 'Fé e ciência no mesmo lugar', icon: '🌊', items: [{ label: '', value: '', icon: '📜' }, { label: '', value: '', icon: '🔬' }, { label: '', value: '', icon: '⛵' }, { label: '', value: '', icon: '🐟' }], number: '', quoteAuthor: '' } },
  ],
};

export const SAMPLE_THUMB = { text: 'O segredo do lago', icon: '🌊', image: null, theme: SAMPLE_THEME };
