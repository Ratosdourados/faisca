import { AbsoluteFill, Sequence, Series } from 'remotion';
import { ThemeCtx } from './anim.js';
import { Background } from './Background.jsx';
import { Scene } from './Scene.jsx';
import { Captions } from './Captions.jsx';
import { StoryScene, TAIL_TRANSITIONS, TRANS_LEN } from './Story.jsx';

// O fundo fica fora das cenas: ele continua se movendo nos cortes, o que
// deixa a troca de cena fluida. Cada cena cuida da própria entrada e saída.
// Cenas com `story` usam o motor cinematográfico (Story.jsx); a cena anterior
// a uma transição (fade/whip/zoom/iris) continua viva por baixo da seguinte
// por alguns quadros, sem mudar a duração total (o áudio segue sincronizado).
export const Video = ({ scenes, theme }) => {
  const hasStory = scenes.some((s) => s.story);
  if (!hasStory) {
    return (
      <ThemeCtx.Provider value={theme}>
        <AbsoluteFill style={{ background: theme.bg1, fontFamily: theme.font, color: theme.ink }}>
          <Background />
          <Series>
            {scenes.map((s, i) => (
              <Series.Sequence key={i} name={`Cena ${i + 1}`} durationInFrames={s.frames}>
                <Scene scene={s} index={i} />
                {theme.captions !== false && s.captions?.length ? <Captions chunks={s.captions} /> : null}
              </Series.Sequence>
            ))}
          </Series>
        </AbsoluteFill>
      </ThemeCtx.Provider>
    );
  }
  const allStory = scenes.every((s) => s.story);
  let acc = 0;
  const starts = scenes.map((s) => { const a = acc; acc += s.frames; return a; });
  return (
    <ThemeCtx.Provider value={theme}>
      <AbsoluteFill style={{ background: allStory ? '#000' : theme.bg1, fontFamily: theme.font, color: theme.ink }}>
        {allStory ? null : <Background />}
        {scenes.map((s, i) => {
          const next = scenes[i + 1];
          const nextIn = s.story && next?.story ? next.story.transitionIn : null;
          const tail = nextIn && TAIL_TRANSITIONS.includes(nextIn) ? TRANS_LEN[nextIn] : 0;
          return (
            <Sequence key={i} name={`Cena ${i + 1}`} from={starts[i]} durationInFrames={s.frames + tail}>
              {s.story ? <StoryScene scene={s} index={i} frames={s.frames} nextIn={nextIn} /> : <Scene scene={s} index={i} />}
            </Sequence>
          );
        })}
        {theme.captions !== false
          ? scenes.map((s, i) => (s.captions?.length ? (
            <Sequence key={`c${i}`} name={`Legenda ${i + 1}`} from={starts[i]} durationInFrames={s.frames}>
              <Captions chunks={s.captions} />
            </Sequence>
          ) : null))
          : null}
      </AbsoluteFill>
    </ThemeCtx.Provider>
  );
};
