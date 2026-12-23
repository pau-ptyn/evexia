import { beam, disc, dumbbell, type Body, type Shape } from './rig'

/** A padded bench with square ends and feet. */
const flat: Shape[] = [
  ['iron', beam([-27, 72], [-27, 98.6], 2.8)],
  ['iron', beam([8, 72], [8, 98.6], 2.8)],
  ['iron', beam([-32, 97.4], [-22, 97.4], 2.6)],
  ['iron', beam([3, 97.4], [13, 97.4], 2.6)],
  ['block', beam([-44, 70.2], [15, 70.2], 5)],
]

/** The near side of a loaded bar, seen from its end. */
const plate = (x: number, y: number): Shape[] => [['iron', disc(x, y, 10.5)], ['stone', disc(x, y, 3.4)], ['iron', disc(x, y, 1.5)]]

/** Two posts at the head of the bench, with the hook where the bar rests. */
const rack = (x: number, top: number): Shape[] => [
  ['iron', beam([x, top], [x, 98.6], 3)],
  ['iron', beam([x - 9, 97.4], [x + 10, 97.4], 2.6)],
  ['iron', beam([x, top + 9], [x + 6, top + 9], 2.4)],
  ['iron', beam([x + 5.4, top + 5.6], [x + 5.4, top + 10], 2)],
]

/** A bench with a seat and a sloped back. */
const slope: Shape[] = [
  ['iron', beam([-6, 82], [-6, 98.6], 2.8)],
  ['iron', beam([-21, 60], [-6, 92], 2.4)],
  ['iron', beam([-24, 97.4], [16, 97.4], 2.6)],
  ['block', beam([-32, 48.5], [0.5, 75.8], 4.8)],
  ['block', beam([-2, 81.4], [19, 78], 4.8)],
]

/** Weights and post behind the back, then the seat. */
const machine: Shape[] = [
  ['iron', beam([-31, 5], [-31, 98.6], 3)],
  ['iron', beam([-47, 5], [-47, 98.6], 2.4)],
  ['iron', beam([-48, 6], [-30, 6], 3)],
  ['iron', beam([-39, 6], [-39, 66], 1.2)],
  ...[66, 72, 78, 84, 90].map((y): Shape => ['stone', beam([-45, y], [-33, y], 4.8)]),
  ['iron', beam([-49, 97.4], [4, 97.4], 2.6)],
  ['iron', beam([-31, 56], [-22, 56], 2.6)],
  ['iron', beam([-10, 80], [-10, 98], 3)],
  ['block', beam([-22, 34], [-20.4, 72], 5)],
  ['block', beam([-21, 78], [6, 78], 4.8)],
]
/** The arm of the machine: over the head and down to the handle. */
const lever = (x: number): Shape[] => [
  ['iron', beam([-31, 12], [x + 1, 12], 2.8)],
  ['iron', beam([x, 11], [x, 52], 2.8)],
]

// Both dumbbells are drawn behind the near arm, so its fist closes around the handle.
export const CHEST: Record<string, Body> = {
  // The low point: the upper arms rest on the floor and point partly at us, the lower arms stand up.
  'dumbbell-floor-press': {
    hip: [6, 91], shoulder: [-22, 91], head: [-36.5, 90.5], turn: -88,
    near: { foot: [[31, 94], [39, 97.6]], hand: [[-11, 80], [-11, 94]] }, far: { foot: [[36, 93.4], [44, 97]], hand: [[-7.4, 78], [-7, 92]] },
    hair: 'short', fists: true, between: [dumbbell(-7.4, 75), dumbbell(-11, 78)],
  },
  'machine-chest-press': {
    hip: [-11, 69], shoulder: [-13, 41], head: [-11, 26.5], turn: 2,
    near: { foot: [[13, 94], [21, 97.6], [11.5, 71]], hand: [[14.6, 47], [1, 50]] }, far: { foot: [[18, 93.4], [26, 97], [15, 70]], hand: [[18, 45], [4, 47.5]] },
    hair: 'bun', fists: true, behind: machine, between: [...lever(21), ...lever(17)],
  },
  'dumbbell-bench-press': {
    hip: [8, 61], shoulder: [-20, 61], head: [-34.5, 60.5], turn: -88,
    near: { foot: [[28, 94], [36, 97.6]], hand: [[-18, 33], 0] }, far: { foot: [[34, 93.4], [42, 97]], hand: [[-14.4, 31.8], 0] },
    hair: 'bun', fists: true, behind: flat, between: [dumbbell(-14.4, 28.4), dumbbell(-18, 31.2)],
  },
  'incline-dumbbell-press': {
    hip: [6, 72.5], shoulder: [-15.4, 54.5], head: [-26, 44.6], turn: -48,
    near: { foot: [[31, 94], [39, 97.6]], hand: [[-12.5, 26.6], 0] }, far: { foot: [[36, 93.4], [44, 97]], hand: [[-9, 25.6], 0] },
    hair: 'short', fists: true, behind: slope, between: [dumbbell(-9, 22), dumbbell(-12.4, 24.8)],
  },
  'barbell-bench-press': {
    hip: [8, 61], shoulder: [-20, 61], head: [-34.5, 60.5], turn: -88,
    near: { foot: [[28, 94], [36, 97.6]], hand: [[-17, 32.4], 0] }, far: { foot: [[34, 93.4], [42, 97]], hand: [[-13, 32.6], 0] },
    hair: 'short', fists: true, behind: [...rack(-39, 22), ...flat], over: plate(-16.6, 30),
  },
}
