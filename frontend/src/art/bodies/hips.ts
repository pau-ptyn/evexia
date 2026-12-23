import { bone, type Point } from '../paths'
import { beam, disc, dumbbell, type Body, type Shape } from './rig'

/** A round pad of a machine. */
const roller = (x: number, y: number, r = 4.4): Shape[] => [['block', disc(x, y, r)], ['iron', disc(x, y, 1.3)]]
/** A barbell from the side: the plate with the end of the bar. */
const barbell = (x: number, y: number, r = 11): Shape[] => [['iron', disc(x, y, r)], ['stone', disc(x, y, r * 0.62)], ['iron', disc(x, y, 2)]]
/** The near thigh once more, to hide hands that are between the legs. */
const thigh = (hip: Point, knee: Point): Shape => ['hose', bone(hip, knee, [[0.02, 4.8, 5.6], [0.12, 5.7, 6.2], [0.28, 6, 5.8], [0.6, 4.7, 4.2], [0.86, 3.6, 3.1], [1, 3.3, 2.8]])]

export const HIPS: Record<string, Body> = {
  'glute-bridge': {
    hip: [-8.5, 78], shoulder: [-34, 91], head: [-47.5, 91.4], turn: -84,
    near: { foot: [[15, 94], [23, 97.6]], hand: [[-6, 96.8], 0, 2] },
    far: { foot: [[19, 93.6], [27, 97.2]], hand: [[-5.2, 96], 0, 2] },
    hair: 'short',
  },
  // The far foot pushes, the near leg goes on in one line with the back.
  'single-leg-bridge': {
    hip: [-8.5, 78], shoulder: [-34, 91], head: [-47.5, 91.4], turn: -84,
    near: { foot: [[32, 57], [28.5, 49], 0], hand: [[-6, 96.8], 0, 2] },
    far: { foot: [[17, 93.8], [25, 97.4]], hand: [[-5.2, 96], 0, 2] },
    hair: 'short',
  },
  // The sole of the lifted foot looks at the ceiling.
  'glute-kickback': {
    hip: [-13.5, 70], shoulder: [14, 66], head: [27.5, 61], turn: 30,
    near: { foot: [[-36, 45.6], [-44, 45], [-37, 68]], hand: [[15, 95.4], 0, 4] },
    far: { foot: [[-34, 91.5], [-31.5, 97.6], [-12, 94.6]], hand: [[20, 95], 0, 4] },
    hair: 'bun',
  },
  'romanian-deadlift': {
    hip: [-15, 54], shoulder: [10, 42], head: [22.5, 35.5], turn: 18,
    near: { foot: [[-4, 94], [4, 97.6]], hand: [[9, 71], 0, 90] },
    far: { foot: [[0, 93.6], [8, 97.2]], hand: [[12, 71], 0, 90] },
    hair: 'short', fists: true, over: barbell(9.5, 74),
  },
  'stiff-leg-dumbbell-deadlift': {
    hip: [-12, 50.5], shoulder: [15.5, 49], head: [29.5, 46], turn: 38,
    near: { foot: [[-4, 94], [4, 97.6]], hand: [[10, 78], 0, 90] },
    far: { foot: [[0, 93.6], [8, 97.2]], hand: [[22.6, 76], 0, 90] },
    hair: 'bun', fists: true, between: [dumbbell(24, 79.4)], over: [dumbbell(10, 82)],
  },
  // The arms go back between the legs to the rope.
  'cable-pull-through': {
    hip: [-12, 54], shoulder: [13, 43], head: [25.5, 36.5], turn: 18,
    near: { foot: [[-4, 94], [4, 97.6], [2, 73]], hand: [[-7, 64], 0] },
    far: { foot: [[1, 93.6], [9, 97.2]], hand: [[-5, 64], 0] },
    hair: 'short', fists: true,
    behind: [
      ['iron', beam([-48, 38], [-48, 97], 4)],
      ['block', beam([-56, 97], [-36, 97], 3.4)],
      ['iron', disc(-43, 87, 4.4)],
    ],
    over: [thigh([-12, 54], [2, 73])],
    band: 'M-43 83 L-13 66',
  },
  // The roller is behind the ankles, the small pad holds the thighs down.
  'seated-leg-curl': {
    hip: [-10, 66], shoulder: [-17, 39], head: [-15, 24.8], turn: 4,
    near: { foot: [[20.5, 85.4], [28.5, 87.4], [13.4, 64]], hand: [[7, 48], 1] },
    far: { foot: [[23.5, 85], [31.5, 87], [16, 63.6]], hand: [[9.5, 47.6], 1] },
    hair: 'bun', fists: true,
    behind: [
      ['iron', beam([-8, 76], [-8, 97], 3)],
      ['iron', beam([-26, 97], [20, 97], 3)],
      ['block', beam([-19, 75], [-27, 34], 5)],
      ['block', beam([-19, 75.5], [10, 75.5], 5)],
      ['iron', beam([12, 66], [14, 87], 2.4)],
    ],
    over: [...roller(14, 87), ['iron', beam([9, 57], [10, 46], 2)], ['block', beam([1, 59], [13, 58], 4.6)]],
  },
  // The roller lies on the back of the ankles and moves towards the seat.
  'lying-leg-curl': {
    hip: [-8, 66], shoulder: [20, 65], head: [34, 65], turn: 66,
    near: { foot: [[-40, 47.5], [-48, 51], [-31.4, 68]], hand: [[33, 82], [21, 80]] },
    far: { foot: [[-37, 47], [-45, 50.5], [-29, 67.6]], hand: [[36, 82], [24, 80]] },
    hair: 'short', fists: true,
    behind: [['iron', beam([-19, 75], [-19, 97], 3)], ['iron', beam([28, 75], [28, 97], 3)], ['iron', beam([-27, 97], [36, 97], 3)], ['iron', beam([36, 76], [36, 87], 2)], ['block', beam([-27, 75.4], [41, 75.4], 5)], ['iron', beam([-27, 75], [-33, 45], 2.4)]],
    over: roller(-32.8, 47),
  },
}
