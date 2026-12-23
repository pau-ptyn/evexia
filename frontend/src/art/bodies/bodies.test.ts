import exercises from '../../../../backend/data/exercises/exercises.json'
import { expect, test } from 'vitest'
import { exerciseShape, poseShape, type Pose } from '../poses'
import { ARM, LEG, type Body } from './rig'
import { BASIC } from './basic'
import { EXERCISES } from './index'

const far = ([ax, ay]: readonly [number, number], [bx, by]: readonly [number, number]) => Math.hypot(ax - bx, ay - by)
const ids = exercises.exercises.map((e) => e.id)

test('every exercise has its own body, and there are no others', () => {
  expect(Object.keys(EXERCISES).sort()).toEqual([...ids].sort())
})

test('an unknown exercise uses the general pose', () => {
  expect(exerciseShape('toString', 'squat')).toBe('squat')
  expect(exerciseShape(undefined, 'push')).toBe('push')
})

test.each(Object.entries({ ...BASIC, ...EXERCISES } as Record<string, Body>))('%s has the size of a person', (_, body) => {
  // In the front view the limbs start beside the middle of the body.
  const spare = body.view === 'front' ? 10 : 2.5
  for (const { foot, hand } of [body.near, body.far]) {
    expect(far(body.hip, foot[0])).toBeLessThanOrEqual(LEG[0] + LEG[1] + spare)
    expect(far(body.shoulder, hand[0])).toBeLessThanOrEqual(ARM[0] + ARM[1] + spare)
  }
  expect(far(body.hip, body.shoulder)).toBeLessThan(31)
  expect(far(body.shoulder, body.head)).toBeLessThan(18)
})

test.each(exercises.exercises.map((e) => [e.id, e.pose as Pose]))('%s fits a small picture', (id, pose) => {
  const { left, right, top, bottom } = poseShape(exerciseShape(id, pose)).box
  expect(right - left).toBeLessThan(135)
  expect(bottom - top).toBeLessThan(130)
  expect(bottom).toBeLessThan(101)
})
