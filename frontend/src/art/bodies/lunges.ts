/** Lunges, steps and walks. */
import { beam, box, dumbbell, type Body, type Shape } from './rig'

/** A treadmill: the belt, the post with its screen, and a rail to hold. */
const treadmill: Shape[] = [
  ['iron', beam([41, 95], [47, 40], 3)],
  ['iron', beam([45, 55], [24, 57], 2.4)],
  ['block', beam([38, 43], [51, 35], 4.6)],
  ['block', beam([-38, 95.6], [48, 95.6], 5.4)],
]

/** A low bench for the back foot. */
const lowBench: Shape[] = [
  ['iron', beam([-48, 80], [-48, 98.6], 2.6)],
  ['iron', beam([-26, 80], [-26, 98.6], 2.6)],
  ['block', beam([-54, 80.3], [-20, 80.3], 4.6)],
]

export const LUNGES: Record<string, Body> = {
  'walking-lunge': { hip: [-3, 69], shoulder: [-1, 41], head: [1, 27], near: { foot: [[20, 94], [28, 97]], hand: [[-5, 62], [-12, 51]] }, far: { foot: [[-30, 89.5], [-26.5, 97.5]], hand: [[16, 45], [5, 55]] }, hair: 'short', fists: true },
  'step-up': { hip: [0, 34], shoulder: [2, 6], head: [4, -8], near: { foot: [[21, 54], [29, 57]], hand: [[-3, 27], [-9, 16]] }, far: { foot: [[1, 77.5], [9, 80.5], 0], hand: [[19, 9], [7, 20]] }, hair: 'bun', fists: true, behind: [box(-16, 22, 81.4)] },
  'dumbbell-lunge': { hip: [-3, 69], shoulder: [-2, 41], head: [0, 27], near: { foot: [[20, 94], [28, 97]], hand: [[-5, 69], 1, 90] }, far: { foot: [[-30, 89.5], [-26.5, 97.5]], hand: [[8, 67], 1, 90] }, hair: 'bun', fists: true, between: [dumbbell(9, 70)], over: [dumbbell(-5, 72)] },
  'dumbbell-split-squat': { hip: [-4, 67], shoulder: [0, 39.5], head: [3, 25.5], near: { foot: [[18, 94], [26, 97]], hand: [[-1, 68], 1, 90] }, far: { foot: [[-28, 69], [-29, 77]], hand: [[6, 67], 1, 90] }, hair: 'bun', fists: true, behind: lowBench, between: [dumbbell(7, 70)], over: [dumbbell(-1, 71)] },
  'outdoor-walk': { hip: [0, 51], shoulder: [2.5, 23], head: [5, 9], near: { foot: [[17, 92.5], [25, 92.5], 0], hand: [[-1, 45], [-9, 33.5]] }, far: { foot: [[-18, 89], [-12.5, 96]], hand: [[19, 28], [8, 37]] }, hair: 'bun', fists: true },
  'treadmill-walk': { hip: [-3, 47], shoulder: [-1, 19], head: [1.5, 5], near: { foot: [[-20, 85.5], [-15, 92]], hand: [[14, 26], [3, 34]] }, far: { foot: [[13, 89], [21, 89], 0], hand: [[-5, 42], [-12, 30]] }, hair: 'short', fists: true, behind: treadmill },
  'warm-up-march': { hip: [0, 51], shoulder: [0, 23], head: [1.5, 9], near: { foot: [[17, 71], [25, 74]], hand: [[-4, 45], [-11, 33.5]] }, far: { foot: [[0, 94], [8, 97], 0], hand: [[17, 26], [5, 37]] }, hair: 'short', fists: true },
}
