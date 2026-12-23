/** One body for every exercise, by the id in backend/data/exercises/exercises.json. */
import { ARMS } from './arms'
import { BACK } from './back'
import { CHEST } from './chest'
import { CORE } from './core'
import { HIPS } from './hips'
import { LUNGES } from './lunges'
import { PUSHUPS } from './pushups'
import { SQUATS } from './squats'
import { STRETCHES } from './stretches'
import type { Body } from './rig'

export const EXERCISES: Record<string, Body> = { ...ARMS, ...BACK, ...CHEST, ...CORE, ...HIPS, ...LUNGES, ...PUSHUPS, ...SQUATS, ...STRETCHES }
