import { bench, box, type Body } from './rig'

// Every body is at the low point, with bent arms. We look from the side and a little from above,
// so hands that are far apart also stand at different heights in the picture.
// Elbows that go out to the sides come towards us: those arms look shorter and have an exact elbow.
export const PUSHUPS: Record<string, Body> = {
  'push-up': { hip: [-2, 85], shoulder: [26, 81], head: [39.5, 78], turn: 25, near: { foot: [[-47, 91], [-44, 98.4], 0], hand: [[23, 96], [14, 86], 4] }, far: { foot: [[-43, 90.4], [-40, 97.8], 0], hand: [[33, 93], [28, 84], 4] }, hair: 'short' },
  'wide-push-up': { hip: [-2, 83.5], shoulder: [26, 78.5], head: [39.5, 75], turn: 20, near: { foot: [[-47, 90.6], [-44, 98], 0], hand: [[32, 98], [20.5, 90.5], 4] }, far: { foot: [[-43, 88.6], [-40, 96], 0], hand: [[49, 88.5], [39, 79], 4] }, hair: 'bun' },
  // Elbows stay at the ribs and point back; the hands are side by side under the chest.
  'close-push-up': { hip: [-1, 85], shoulder: [27, 81.5], head: [40.5, 79], turn: 28, near: { foot: [[-46, 91], [-43, 98.4], 0], hand: [[18, 96], [12, 82], 4] }, far: { foot: [[-43, 90.6], [-40, 98], 0], hand: [[20.5, 95.4], [14.5, 81], 4] }, hair: 'bun' },
  'raised-feet-push-up': { hip: [0.6, 77], shoulder: [27.4, 82], head: [41, 83], turn: 32, near: { foot: [[-43, 68], [-40, 75.4], 0], hand: [[24, 96.4], [14.5, 87], 4] }, far: { foot: [[-39.5, 67.4], [-36.5, 74.8], 0], hand: [[33, 94], [28, 86], 4] }, hair: 'short', behind: bench(-60, -26, 75.6) },
  'incline-push-up': { hip: [-4.5, 65.5], shoulder: [18.5, 49], head: [30, 41], turn: 5, near: { foot: [[-42, 91.4], [-36, 98], 0], hand: [[25, 58.6], [11.5, 59.5], 4] }, far: { foot: [[-38, 91], [-32, 97.6], 0], hand: [[34, 58.2], [26.5, 53], 4] }, hair: 'short', behind: bench(20, 60, 60) },
  'close-incline-push-up': { hip: [-6, 57], shoulder: [11, 35], head: [19, 23.5], near: { foot: [[-33, 92.6], [-26, 98], 0], hand: [[16, 48.4], [2, 47.8], 4] }, far: { foot: [[-29, 92.2], [-22, 97.6], 0], hand: [[18, 48], [4, 46.6], 4] }, hair: 'bun', behind: [box(13.5, 44, 50)] },
}
