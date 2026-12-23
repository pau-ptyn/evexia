import { BASIC } from './bodies/basic'
import { EXERCISES } from './bodies'
import { drawJumper } from './bodies/jumper'
import { drawBody, type Cloth } from './bodies/rig'
import { cached, line } from './paths'
import { lay, type Laid } from './stitch'

export type { Cloth }
export const POSES = ['push', 'press', 'pull', 'squat', 'hinge', 'lunge', 'core', 'walk', 'stretch', 'rest'] as const
export type Pose = (typeof POSES)[number]
export type Hair = 'short' | 'bun'

const PREFIX = 'exercise:'
/** Narrow versions keep long poses readable in a small day of the week. An exercise has its own body. */
export type PoseShape = keyof typeof BASIC | 'jump' | `exercise:${string}`
const isExercise = (name: string): name is `exercise:${string}` => name.startsWith(PREFIX)

/** The body of one exercise by its id, or the general pose when there is no drawing for it. */
export const exerciseShape = (id: string | undefined, pose: Pose): PoseShape => (id && Object.hasOwn(EXERCISES, id) ? `exercise:${id}` : pose)

export interface Part extends Laid {
  cloth: Cloth
}

const built = cached((name: PoseShape) => (name === 'jump' ? drawJumper() : drawBody(isExercise(name) ? EXERCISES[name.slice(PREFIX.length)] : BASIC[name])))

/** Shape and size of one pose. Feet stand near y = 98. */
export const poseShape = (name: PoseShape) => built(name)

/** The pose with its threads. gap is the distance between threads, so a small person does not get too many. */
export const stitchedPose = cached((name: PoseShape, gap: number): Part[] =>
  poseShape(name).parts.map(([cloth, points, degrees], i) => ({ cloth, ...lay(points, degrees, gap, 13, i + 3) })),
)

export const eyeShape = (name: PoseShape) => poseShape(name).eyes.map((eye) => line(eye)).join('')

/** Where half a person is painted: the middle, or just past the face of someone upright, so the face stays clear. */
export function halfWay(name: PoseShape) {
  const { box, head } = poseShape(name)
  const middle = (box.left + box.right) / 2
  // A standing person keeps the whole face, but never so much that today looks finished.
  const face = head[0] + 9
  const upright = box.bottom - box.top > box.right - box.left
  return upright && face > middle && face < box.left + (box.right - box.left) * 0.72 ? face : middle
}

