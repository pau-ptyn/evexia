/** The general bodies, for days, page pictures and the loading screen. */
import { curve, place, type Point } from '../paths'
import { box, dumbbell, type Body, type Shape } from './rig'

const STONE: Point[] = [[-7, 1], [-7.5, -4], [-3, -6.4], [1.5, -4.4], [6, -6], [9.5, -3], [9, 2], [4, 4.6], [0, 3], [-4, 4.4]]
/** The stone weight of a Greek long jumper. */
const stone = (x: number, y: number): Shape => ['stone', place(curve(STONE, true, 3), x, y, 0.85)]

export const BASIC = {
  push: { hip: [-3, 79], shoulder: [25, 69], head: [38, 64.5], turn: 25, near: { foot: [[-47, 91], [-44, 98.4], 0], hand: [[27, 96], 0, 4] }, far: { foot: [[-43, 91], [-40, 98.4], 0], hand: [[31, 95.4], 0, 4] }, hair: 'short' },
  pushNarrow: { hip: [-6, 53], shoulder: [9, 28], head: [15.5, 16], turn: 14, near: { foot: [[-26, 93], [-18, 97.5], 0], hand: [[27, 51], 1, 4] }, far: { foot: [[-21, 93], [-13, 97.5], 0], hand: [[31, 51], 1, 4] }, hair: 'short', behind: [box(20, 38, 54)] },
  press: { view: 'front', hip: [0, 51], shoulder: [0, 24], head: [0, 10], near: { foot: [[-8, 94], [-12, 98], 0], hand: [[-15, -3], [-20, 12]] }, far: { foot: [[8, 94], [12, 98], 0], hand: [[15, -3], [20, 12]] }, hair: 'short', fists: true, over: [dumbbell(-15, -5), dumbbell(15, -5)] },
  pull: { hip: [-11, 58], shoulder: [11, 41], head: [22, 33], turn: 28, near: { foot: [[-5, 94], [3, 97.6]], hand: [[7, 60], [-3, 49]] }, far: { foot: [[-1, 93.6], [7, 97.2]], hand: [[11, 60], [1, 49]] }, hair: 'short', fists: true, between: [dumbbell(12, 62)], over: [dumbbell(8, 62)] },
  squat: { hip: [-15, 72], shoulder: [-1, 48], head: [5, 35], turn: 4, near: { foot: [[-3, 94], [5, 97.6]], hand: [[27, 47], 1] }, far: { foot: [[1, 93.6], [9, 97.2]], hand: [[29, 45], 1] }, hair: 'bun' },
  hinge: { hip: [-12, 54], shoulder: [14, 44], head: [27, 39], turn: 24, near: { foot: [[-4, 94], [4, 97.6]], hand: [[13, 73], 1, 90] }, far: { foot: [[0, 93.6], [8, 97.2]], hand: [[17, 72], 1, 90] }, hair: 'short', fists: true, between: [dumbbell(18, 76)], over: [dumbbell(14, 77)] },
  lunge: { hip: [-1, 66], shoulder: [0, 38], head: [1.5, 24], near: { foot: [[18, 94], [26, 97.6]], hand: [[8, 60], [-5, 52]] }, far: { foot: [[-29, 91], [-26, 98.2]], hand: [[8, 58], [-2, 51]] }, hair: 'short' },
  core: { hip: [-4, 82], shoulder: [24, 77], head: [37, 74], turn: 30, near: { foot: [[-47, 91.5], [-44, 98.4], 0], hand: [[38, 96], [24, 95], 0] }, far: { foot: [[-43, 91.5], [-40, 98.4], 0], hand: [[41, 95.4], [28, 94.4], 0] }, hair: 'bun' },
  coreNarrow: { hip: [6, 92], shoulder: [-15, 82], head: [-25, 73], turn: -50, bend: 4, near: { foot: [[33, 93], [40, 97.6]], hand: [[-24, 78], [-11, 70]] }, far: { foot: [[36, 92.6], [43, 97.2]], hand: [[-22, 77], [-8, 70]] }, hair: 'bun' },
  walk: { hip: [0, 51], shoulder: [2, 23], head: [4, 9], near: { foot: [[14, 93], [22, 94]], hand: [[-12, 42], [-7, 35]] }, far: { foot: [[-16, 90], [-10, 96.5]], hand: [[15, 38], [5, 37]] }, hair: 'bun' },
  stretch: { view: 'front', hip: [0, 53], shoulder: [7, 27], head: [13, 14], turn: 20, near: { foot: [[-15, 93], [-20, 97.4], 0], hand: [[21, -2], [4, 4]] }, far: { foot: [[15, 93], [20, 97.4], 0], hand: [[10, 49], [21, 42]] }, hair: 'bun' },
  rest: { hip: [-10, 92], shoulder: [-7, 64], head: [-1, 51], turn: 8, bend: 3, near: { foot: [[17, 94], [25, 97.6]], hand: [[16, 78], [2, 80]] }, far: { foot: [[21, 93.6], [29, 97.2]], hand: [[19, 77], [6, 79]] }, hair: 'bun' },
  restLean: { hip: [0, 92], shoulder: [-13, 67], head: [-15, 53], turn: -14, near: { foot: [[27, 94], [35, 97.6]], hand: [[-21, 94], -1, 170] }, far: { foot: [[21, 93.6], [29, 97.2]], hand: [[-17, 93.6], -1, 170] }, hair: 'short' },
  /** The long jumper of the logo, for the loading screen. */
  jump: { hip: [-20, 73], shoulder: [-12, 46.5], head: [-6, 33.5], turn: 6, near: { foot: [[-1, 94], [7, 97.6]], hand: [[14.5, 44], 1] }, far: { foot: [[5, 93.6], [13, 97.2]], hand: [[17, 38.5], 1] }, hair: 'short', fists: true, between: [stone(22, 37.5)], over: [stone(18.5, 43.5)] },
} as const satisfies Record<string, Body>
