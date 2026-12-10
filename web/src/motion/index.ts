// The public surface of the motion language. Import from here, never from the
// files beside it, so the folder can be reorganised without touching pages.
//
//   import { Reveal, Stagger, PageEnter, useMotionAllowed } from '../motion/index.js';
//   import '../motion/motion.css';   // once, in the app or site entry
//
// docs/MOTION.md is the rules. The bench is /motion.

export { Reveal } from './reveal.js';
export type { RevealProps, RevealTag } from './reveal.js';

export { Stagger, staggerChildren } from './stagger.js';
export type { StaggerProps } from './stagger.js';

export { PageEnter } from './page-enter.js';
export type { PageEnterProps } from './page-enter.js';

export { captureRects, playRects, useFlip } from './flip.js';
export { captureNow, registerCapture } from './capture-registry.js';
export type { FlipOptions, Rect } from './flip.js';

export { Count } from './count.js';
export type { CountProps } from './count.js';

export {
  MOTION_ATTR,
  MOTION_REDUCED,
  REDUCED_QUERY,
  frameLog,
  isOnScreen,
  motionAllowed,
  readDistance,
  readDuration,
  readEasing,
  rise,
  useIsomorphicLayoutEffect,
  useMotionAllowed,
} from './use-motion.js';
export type { FrameLog, RiseOptions } from './use-motion.js';
