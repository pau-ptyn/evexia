/** Bodies for the shoulder presses and the triceps exercises. */
import { beam, disc, dumbbell, type Body, type Shape } from './rig'

/** A tall cable column on the right. The cable leaves the small wheel at (30, -4). */
const column: Shape[] = [
  ['iron', beam([28, 98], [54, 98], 2.6)],
  ['iron', beam([30, -8], [50, -8], 2.6)],
  ['iron', beam([48, -9], [48, 98], 3)],
  ['stone', beam([43, 62], [43, 96], 7)],
  ['iron', disc(30, -5, 3)],
]

/** A seat with a high back pad, seen from the front. */
const seat: Shape[] = [
  ['iron', beam([0, 80], [0, 98], 3)],
  ['iron', beam([-9, 97.4], [9, 97.4], 2.6)],
  ['block', beam([0, 37], [0, 79], 27)],
  ['block', beam([-17, 79.5], [17, 79.5], 5)],
]

/** The frame of the press machine: two posts, a top bar and the weights at the side. */
const frame: Shape[] = [
  ['iron', beam([-35, 14], [-35, 98], 3)],
  ['iron', beam([35, 14], [35, 98], 3)],
  ['iron', beam([-36.5, 14], [47.5, 14], 3)],
  ['iron', beam([46, 14], [46, 98], 3)],
  ['stone', beam([40.5, 64], [40.5, 96], 7)],
]
/** A handle that slides on a post. */
const handle = (side: 1 | -1): Shape[] => [
  ['iron', beam([side * 16, 38.5], [side * 35, 38.5], 2.6)],
  ['stone', beam([side * 35, 33.5], [side * 35, 43.5], 6)],
]

export const ARMS: Record<string, Body> = {
  'dumbbell-shoulder-press': {
    view: 'front', hip: [0, 51], shoulder: [0, 24], head: [0, 9.5],
    near: { foot: [[-8, 94], [-12, 98], 0], hand: [[-22, 14.5], [-22.5, 28.5]] },
    far: { foot: [[8, 94], [12, 98], 0], hand: [[22, 14.5], [22.5, 28.5]] },
    hair: 'bun', fists: true, over: [dumbbell(-22, 12), dumbbell(22, 12)],
  },
  'band-shoulder-press': {
    view: 'front', hip: [0, 51], shoulder: [0, 24], head: [0, 9.5],
    near: { foot: [[-8, 94], [-12, 98], 0], hand: [[-19.5, -4], [-16.5, 9.5]] },
    far: { foot: [[8, 94], [12, 98], 0], hand: [[19.5, -4], [16.5, 9.5]] },
    hair: 'short', fists: true,
    band: 'M-20.5 -7L-21 50Q-20 88 -9 98L9 98Q20 88 21 50L20.5 -7',
  },
  'machine-shoulder-press': {
    // Seated and seen from the front: the thighs point at us, so the knees have exact places.
    view: 'front', hip: [0, 72], shoulder: [0, 45], head: [0, 30.5],
    near: { foot: [[-13, 94], [-17, 98], [-12, 76]], hand: [[-22.5, 41], [-20.5, 54.5]] },
    far: { foot: [[13, 94], [17, 98], [12, 76]], hand: [[22.5, 41], [20.5, 54.5]] },
    hair: 'short', fists: true, behind: [...frame, ...seat], over: [...handle(-1), ...handle(1)],
  },
  'seated-dumbbell-press': {
    view: 'front', hip: [0, 72], shoulder: [0, 45], head: [0, 30.5],
    near: { foot: [[-13, 94], [-17, 98], [-12, 76]], hand: [[-16, 15.5], [-15.5, 29.5]] },
    far: { foot: [[13, 94], [17, 98], [12, 76]], hand: [[16, 15.5], [15.5, 29.5]] },
    hair: 'bun', fists: true, behind: seat, over: [dumbbell(-16, 12.5), dumbbell(16, 12.5)],
  },
  'overhead-triceps-extension': {
    hip: [0, 51], shoulder: [0, 24], head: [6, 10.5],
    near: { foot: [[-2, 94], [6, 97.6], 0], hand: [[-9.5, 17], [1.5, 8.6]] },
    far: { foot: [[3, 93.6], [11, 97.2], 0], hand: [[-9, 14.5], [3.5, 7]] },
    hair: 'short', fists: true, between: [dumbbell(-12, 23, 90)],
  },
  'dumbbell-kickback': {
    // The arm stays level, higher than the hips, so that the weight is seen behind the back.
    hip: [-12, 53.5], shoulder: [13, 41], head: [25.5, 34], turn: 26,
    near: { foot: [[-4, 94], [4, 97.6]], hand: [[-16, 41.5], 0] },
    far: { foot: [[0, 93.6], [8, 97.2]], hand: [[-14, 40], 0] },
    hair: 'bun', fists: true, between: [dumbbell(-16.6, 40.2, 90)], over: [dumbbell(-18.5, 41.5, 90)],
  },
  'triceps-pushdown': {
    hip: [-3, 49.8], shoulder: [1, 22], head: [5, 8], turn: 4,
    near: { foot: [[-4, 94], [4, 97.6]], hand: [[12.5, 42.5], [0, 37.4]] },
    far: { foot: [[1, 93.6], [9, 97.2]], hand: [[16.5, 40.5], [3.5, 36.6]] },
    hair: 'short', fists: true, behind: column,
    over: [['iron', beam([12, 47], [23, 38.5], 2.8)]],
    band: 'M27 -5L17.5 42.5',
  },
  'rope-pushdown': {
    hip: [-3, 49.8], shoulder: [1, 22], head: [5, 8], turn: 8,
    near: { foot: [[-4, 94], [4, 97.6]], hand: [[7, 50.5], 0] },
    far: { foot: [[1, 93.6], [9, 97.2]], hand: [[15.5, 47.5], 0] },
    hair: 'bun', fists: true, behind: column,
    over: [['stone', disc(8.4, 57, 2.2)], ['stone', disc(18, 54, 2.2)]],
    band: 'M27 -5L18.5 32L8.4 57M18.5 32L18 54',
  },
}
