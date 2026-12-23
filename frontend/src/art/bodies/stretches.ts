/** Slow stretches that are held for a time. */
import { curve } from '../paths'
import { beam, type Body, type Shape } from './rig'

/** The hand that lies on top of the straight arm and pulls it in. */
const holdingHand: Shape = ['skin', curve([[8.6, 35.4], [6, 35.6], [3.6, 32.4], [2.6, 27.6], [3.4, 24.8], [5.4, 25], [6.8, 27.6], [9.4, 28.6], [9, 30.8], [8.8, 33]], true, 3)]

export const STRETCHES: Record<string, Body> = {
  // The arm on the left lies straight across the chest, the other hand pulls it in.
  'shoulder-stretch': { view: 'front', hip: [0, 51], shoulder: [0, 24], head: [0, 10], near: { foot: [[-9, 94], [-13, 98], 0], hand: [[20, 30.5], 0] }, far: { foot: [[9, 94], [13, 98], 0], hand: [[7, 34.5], [17, 40.5], -100] }, hair: 'bun', over: [holdingHand] },
  // The legs look at us and the upper body is turned to the right.
  'middle-back-stretch': { hip: [0, 51], shoulder: [1, 23], head: [3, 9], near: { foot: [[-9, 94], [-13, 97.2], 0], hand: [[-4, 46], [-14, 34], 10] }, far: { foot: [[9, 94], [13, 97.2], 0], hand: [[7, 46], [17, 35], 170] }, hair: 'bun' },
  'childs-pose': { hip: [-19, 81], shoulder: [7, 85], head: [20, 90], turn: 72, bend: 7, near: { foot: [[-21, 93.5], [-29, 96]], hand: [[35, 95.4], 0, 4] }, far: { foot: [[-18, 93], [-26, 95.6]], hand: [[37, 94.6], 0, 4] }, hair: 'bun' },
  'hip-flexor-stretch': { hip: [-1, 73], shoulder: [-1, 45], head: [1, 31], near: { foot: [[-35, 93], [-43, 95.5], [-13, 93.5]], hand: [[17, 66], 1, 20] }, far: { foot: [[22, 94], [30, 97]], hand: [[21, 65], 1, 20] }, hair: 'short' },
  'calf-stretch': { hip: [-6, 59], shoulder: [10, 36], head: [19, 25], turn: 4, near: { foot: [[-33, 94.5], [-25, 96.5], 0], hand: [[37, 30], 1, -85] }, far: { foot: [[9, 94], [17, 97]], hand: [[37, 25], 1, -85] }, hair: 'short', behind: [['block', beam([42.5, -4], [42.5, 98.6], 6)]] },
  'hamstring-stretch': { hip: [-20, 91], shoulder: [-5, 67.5], head: [4, 57], turn: 25, near: { foot: [[25, 92], [28, 84], 0], hand: [[20, 82.5], 1] }, far: { foot: [[8, 93.5], [16, 96], [2, 73.5]], hand: [[23, 81.5], 1] }, hair: 'bun' },
}
