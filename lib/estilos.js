// Estilos de animação (12 modelos prontos, da skill "animation-styles").
// Um formato com um destes estilos produz o vídeo assim: roteiro com elenco e
// cenários → vozes por personagem → trilha → a IA escreve a animação inteira
// num HTML (three.js ou canvas) no estilo → o HTML vira MP4 quadro a quadro.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';

const DIR = path.join(store.ROOT, 'animacao', 'estilos');

// engine: '3d' = three.js, '2d' = canvas. cores = capa do card na aba Formatos.
export const ANIM_STYLES = [
  { slug: 'claymation', name: 'Claymation', file: '01-claymation.md', engine: '3d', icon: '🧸', colors: ['#c8734a', '#f2c879'], about: 'Massinha em stop-motion num cenário de mesa: formas fofas, marcas de dedo, luz quente.' },
  { slug: 'anime', name: 'Anime', file: '02-anime.md', engine: '2d', icon: '🌸', colors: ['#3a6fd8', '#f7a8c8'], about: 'Anime pintado à mão: traço de pincel, sombra chapada, céu em aquarela.' },
  { slug: '8-bit', name: '8-bit', file: '03-8-bit.md', engine: '2d', icon: '👾', colors: ['#1b1f3b', '#3bd16f'], about: 'Videogame 8-bit: pixels grandes, paleta fixa, movimento em poucos quadros.' },
  { slug: 'flat-vector', name: 'Flat Vector', file: '04-flat-vector.md', engine: '2d', icon: '📐', colors: ['#2ec4b6', '#ff9f1c'], about: 'Vídeo explicativo em vetor: formas limpas, cores chapadas, movimento suave.' },
  { slug: 'comic-book', name: 'Comic Book', file: '05-comic-book.md', engine: '2d', icon: '💥', colors: ['#e63946', '#ffd60a'], about: 'Quadrinho que se mexe: nanquim grosso, retícula, onomatopeias.' },
  { slug: '3d-textured', name: '3D Texturizado', file: '06-3d-textured.md', engine: '3d', icon: '🎞️', colors: ['#264653', '#e9c46a'], about: 'Filme 3D moderno: personagens estilizados, materiais ricos, luz de cinema.' },
  { slug: 'cartoon', name: 'Cartoon', file: '07-cartoon.md', engine: '2d', icon: '🐭', colors: ['#ff595e', '#8ac926'], about: 'Desenho clássico de TV: contorno preto, cores vivas, estica-e-encolhe.' },
  { slug: 'retro-low-poly', name: 'Retro Low-Poly', file: '08-retro-low-poly.md', engine: '3d', icon: '🔺', colors: ['#5f0f40', '#fb8b24'], about: 'Videogame 3D antigo: poucos polígonos, facetas à mostra, neblina.' },
  { slug: 'storybook', name: 'Livro Ilustrado', file: '09-storybook.md', engine: '2d', icon: '📖', colors: ['#a3c4bc', '#f4e9cd'], about: 'Livro infantil em aquarela: manchas de tinta, papel com textura.' },
  { slug: 'lego', name: 'Lego', file: '10-lego.md', engine: '3d', icon: '🧱', colors: ['#d62828', '#fcbf49'], about: 'Tudo feito de peças de montar: bonequinhos, pinos, plástico brilhante.', example: 'exemplo-lego.html' },
  { slug: 'cardboard', name: 'Papelão', file: '11-cardboard.md', engine: '3d', icon: '📦', colors: ['#8d6346', '#e0c097'], about: 'Teatrinho de papelão: recortes com borda ondulada, tinta guache.' },
  { slug: 'paper-cut', name: 'Papel Recortado', file: '12-paper-cut.md', engine: '2d', icon: '✂️', colors: ['#3d5a80', '#ee6c4d'], about: 'Camadas de papel colorido recortado, com sombra entre as folhas.' },
];

const ID = (slug) => `anim-${slug}`;

// Formato de "estilo" (para getStyle/allStyles e o front-end).
export function asStyle(a) {
  return {
    id: ID(a.slug), engine: 'estilo', anim: a.slug, builtin: true, name: `Animação ${a.name}`, about: a.about, icon: a.icon,
    animEngine: a.engine, bgType: 'gradient', bgColors: a.colors, font: 'segoeuib', textColor: '#ffffff', accentColor: '#ffd60a',
    ...(fs.existsSync(path.join(store.ROOT, 'public', 'estilos-anim', a.slug + '.jpg')) ? { preview: `/estilos-anim/${a.slug}` } : {}),
    boxColor: 'none', captionPos: 'bottom', captionSize: 64, uppercase: false, motion: 'none', filter: 'none', grain: false, vignette: false, wordsPerCaption: 3, headline: false,
  };
}
export const ANIM_STYLE_LIST = ANIM_STYLES.map(asStyle);
export const getAnim = (id) => ANIM_STYLES.find((a) => ID(a.slug) === id || a.slug === id) || null;
export const isEstilo = (style) => style?.engine === 'estilo';

// Guia do estilo (o texto da skill) + o exemplo técnico, quando houver.
export function guideOf(a) {
  const guide = fs.readFileSync(path.join(DIR, a.file), 'utf8')
    // a skill fala com quem pede a animação; aqui o roteiro já vem pronto
    .replace(/If I have not described an idea yet, ask me for it first\.?/gi, '')
    .replace(/Make it one HTML file[^\n]*/gi, '');
  const exFile = a.example || (a.engine === '3d' ? 'exemplo-lego.html' : null);
  const example = exFile && fs.existsSync(path.join(DIR, exFile)) ? fs.readFileSync(path.join(DIR, exFile), 'utf8') : null;
  return { guide, example, exampleIsSameStyle: !!a.example };
}
