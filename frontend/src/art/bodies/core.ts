/** Exercises for the belly, all on the floor. */
import type { Body } from './rig'

export const CORE: Record<string, Body> = {
  // The far arm and the near leg reach out, so the face stays free.
  'dead-bug': { hip: [8, 91.5], shoulder: [-20, 91], head: [-34.5, 90.5], turn: -88, near: { foot: [[52, 85], [56, 76], 0], hand: [[-18, 62], 0] }, far: { foot: [[32, 67], [36, 58], [11, 68.5]], hand: [[-44, 77], 0] }, hair: 'short' },
  plank: { hip: [-4, 82.5], shoulder: [24, 79], head: [37.8, 77], turn: 66, near: { foot: [[-48, 90.5], [-45, 98.4], 0], hand: [[38.5, 96], [24.5, 94.6], 0] }, far: { foot: [[-44, 90.5], [-41, 98.4], 0], hand: [[42, 95.4], [28.5, 94], 0] }, hair: 'bun' },
  crunch: { hip: [6, 91.5], shoulder: [-20, 83.5], head: [-31, 74.5], turn: -55, bend: 3, near: { foot: [[33, 94], [41, 97.6]], hand: [[-27, 77], [-14, 74], 190] }, far: { foot: [[37, 93.6], [45, 97.2]], hand: [[-24, 74], [-12, 69]] }, hair: 'bun' },
  // Seen from the front: the chest is towards us, near is the side on the floor.
  'side-plank': { view: 'front', hip: [4.6, 77.5], shoulder: [-22, 71], head: [-35.5, 66], turn: -71, near: { foot: [[47, 93.6], [51, 97], 0], hand: [[-37, 96.4], [-25, 94.6], 180] }, far: { foot: [[48.4, 89.4], [53, 92.6], 0], hand: [[-13, 34], 0] }, hair: 'bun' },
  // The hips are off the floor, the shoulders and arms stay down.
  'reverse-crunch': { hip: [5.5, 81.5], shoulder: [-20, 91], head: [-34.5, 91], turn: -88, bend: 2, near: { foot: [[18, 50], [25, 43], [-1, 59]], hand: [[8, 96], [-6, 95], 0] }, far: { foot: [[22, 49], [29, 42], [3, 58]], hand: [[11.4, 95.4], [-2, 94.4], 0] }, hair: 'short' },
  // The near elbow meets the far knee.
  'cross-body-crunch': { hip: [7, 91.5], shoulder: [-16, 79], head: [-24, 67.5], turn: -38, bend: 3, near: { foot: [[34, 94], [42, 97.6]], hand: [[-17, 71.5], [-2, 72], 195] }, far: { foot: [[21, 66], [28, 60], [1, 70]], hand: [[-25, 70], [-30, 82]] }, hair: 'short' },
}
