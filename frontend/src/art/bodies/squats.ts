/** Squats, leg machines and calf raises, all seen from the side. */
import { beam, bench, box, disc, dumbbell, type Body, type Foot, type Shape } from './rig'
import type { Point } from '../paths'

/** A foot flat on the floor. */
const flat = (x: number, knee?: Foot[2]): Foot => [[x, 94.8], [x + 8, 96.8], knee]
/** On the toes, with the heel high. `ground` is what the toes stand on. */
const tiptoe = (x: number, ground: number, knee?: Foot[2]): Foot => [[x, ground - 8], [x + 4.7, ground - 1.5], knee]
const pad = (a: Point, b: Point, thick = 5): Shape => ['block', beam(a, b, thick)]
const bar = (a: Point, b: Point, thick = 2.4): Shape => ['iron', beam(a, b, thick)]

export const SQUATS: Record<string, Body> = {
  // Stops halfway: the hips stay well above the knees.
  'half-squat': { hip: [-9.5, 56.5], shoulder: [3.5, 31.8], head: [10, 19], turn: 4, near: { foot: flat(0), hand: [[21, 38], [8, 46.5]] }, far: { foot: flat(4), hand: [[23, 37], [11, 45.5]] }, hair: 'short' },
  // The thighs are level with the floor.
  'bodyweight-squat': { hip: [-14, 74], shoulder: [3, 51.5], head: [11.5, 39.5], turn: 6, near: { foot: flat(0), hand: [[32, 49], 1] }, far: { foot: flat(4), hand: [[34.5, 47.5], 1] }, hair: 'bun' },
  // The dumbbell stands on its end against the chest.
  'goblet-squat': { hip: [-13, 75], shoulder: [0, 50], head: [6, 37], turn: 2, near: { foot: flat(0), hand: [[10.5, 54], [1.5, 65], -40] }, far: { foot: flat(4), hand: [[13, 53.5], [4.5, 64.5], -40] }, hair: 'short', fists: true, between: [dumbbell(13, 54, 90)] },
  'dumbbell-squat': { hip: [-14, 70], shoulder: [1.5, 46.5], head: [9, 34], turn: 2, near: { foot: flat(0), hand: [[1.5, 75.5], 0, 90] }, far: { foot: flat(4), hand: [[7, 75], 0, 90] }, hair: 'bun', fists: true, between: [dumbbell(9, 79)], over: [dumbbell(2, 79.5)] },
  // The plate hides the hand. The bar lies on the back of the shoulders, below the neck.
  'barbell-squat': {
    hip: [-12.5, 73.5], shoulder: [5, 51], head: [14, 39.5], turn: 4, near: { foot: flat(0), hand: [[1, 49.5], [-2, 64], -80] }, far: { foot: flat(4), hand: [[4, 48.5], [1, 63], -80] }, hair: 'short', fists: true,
    behind: [bar([30, 14], [30, 98], 3), bar([20, 98], [40, 98], 3), bar([22, 26], [30, 26]), bar([22, 21], [22, 27]), bar([4, 64], [30, 64], 3)],
    over: [['iron', disc(-1, 50, 8.6)], ['block', disc(-1, 50, 2.2)]],
  },
  // The feet push a sled that slides up along a sloped rail.
  'leg-press': {
    hip: [-14, 80], shoulder: [-34, 60], head: [-41, 47.5], turn: -22,
    near: { foot: [[4, 46], [-0.1, 39.1]], hand: [[-11, 77], 1, 20] }, far: { foot: [[6, 47.5], [1.9, 40.6]], hand: [[-8, 76], 1, 20] }, hair: 'short', fists: true,
    behind: [bar([6, 74], [41, 39], 3), bar([8, 72], [8, 98], 3), bar([40, 40], [40, 98], 3), bar([-40, 98], [42, 98]), bar([-30, 72], [-30, 98], 3), pad([-46, 58], [-15, 89], 5), pad([-17, 90], [0, 86], 5), ['iron', disc(25, 47, 8)], pad([-1, 35], [22, 58], 4)],
  },
  // The lever turns beside the knee and carries the pad on the shins.
  'leg-extension': {
    hip: [-14, 60], shoulder: [-18, 32.5], head: [-16, 18],
    near: { foot: [[31, 55], [34.9, 48]], hand: [[-9, 59], 1, 60] }, far: { foot: [[33, 54], [36.9, 47]], hand: [[-6, 59], 1, 60] }, hair: 'bun', fists: true,
    behind: [bar([-20, 68], [-20, 98], 3), bar([4, 68], [4, 98], 3), bar([-32, 98], [16, 98]), pad([-24, 66], [-30, 26]), pad([-25, 68], [7, 68])],
    over: [bar([8, 70], [25, 65]), bar([24, 66], [27, 50]), ['iron', disc(8, 70, 3)], ['block', disc(27, 50, 4)]],
  },
  'dumbbell-calf-raise': { hip: [0, 39], shoulder: [0, 11], head: [2, -3.5], near: { foot: tiptoe(0, 92, 0), hand: [[1, 40], 0, 90] }, far: { foot: tiptoe(4, 92, 0), hand: [[7, 39], 0, 90] }, hair: 'bun', fists: true, behind: [box(-0.5, 24, 92)], between: [dumbbell(9, 43)], over: [dumbbell(2, 44)] },
  // The pads rest on the shoulders and the hands hold the arms of the machine.
  'standing-calf-raise': {
    hip: [0, 39], shoulder: [0, 11], head: [2, -4], near: { foot: tiptoe(0, 92, 0), hand: [[15, 9], 1, -60] }, far: { foot: tiptoe(4, 92, 0), hand: [[19, 9], 1, -60] }, hair: 'short', fists: true,
    behind: [box(-0.5, 22, 92), bar([34, -10], [34, 98], 4), bar([14, 98], [44, 98]), ['block', beam([34, 62], [34, 92], 12)], bar([4, 6], [34, 6], 3)],
    over: [pad([-7, 6], [6, 6], 4.4)],
  },
  'seated-calf-raise': {
    hip: [-16, 66], shoulder: [-13, 38], head: [-10, 23.5], turn: 4, near: { foot: tiptoe(5, 92, [7, 62]), hand: [[10, 50.5], [-3, 50]] }, far: { foot: tiptoe(9, 92, [10, 61.5]), hand: [[13, 50], [0, 49.5]] }, hair: 'bun', fists: true,
    behind: [...bench(-29, -4, 72), box(4.5, 34, 92), bar([30, 56], [30, 92], 3)],
    over: [bar([3, 54], [32, 54]), pad([-1, 55.5], [10, 55.5], 6), ['iron', disc(30, 54, 7)]],
  },
}
