import { Composition, Still } from 'remotion';
import { Video } from './Video.jsx';
import { Thumb } from './Thumb.jsx';
import { SAMPLE, SAMPLE_THUMB } from './sample.js';
import { STORY_SAMPLE } from './storySample.js';

const meta = ({ props }) => ({
  durationInFrames: Math.max(1, props.scenes.reduce((a, s) => a + s.frames, 0)),
  width: props.width,
  height: props.height,
  fps: props.fps,
});

export const Root = () => (
  <>
    <Composition
      id="Faisca"
      component={Video}
      fps={30}
      width={1920}
      height={1080}
      durationInFrames={300}
      defaultProps={SAMPLE}
      calculateMetadata={meta}
    />
    {/* Só para abrir a amostra do modo "story" no Studio; renderização usa "Faisca". */}
    <Composition
      id="Historia"
      component={Video}
      fps={30}
      width={1920}
      height={1080}
      durationInFrames={450}
      defaultProps={STORY_SAMPLE}
      calculateMetadata={meta}
    />
    <Still id="Thumb" component={Thumb} width={1280} height={720} defaultProps={SAMPLE_THUMB} />
  </>
);
