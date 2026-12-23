export type RepExercise = 'squat' | 'push_up'
/** Held still, so the time counts and not reps. */
export type HoldExercise = 'plank' | 'side_plank'
export type Exercise = RepExercise | HoldExercise
/** One of MediaPipe's 33 body points. x and y go from 0 to 1 across the picture. */
export type Point = { x: number; y: number; z: number; visibility: number }
export type Hint = 'whole_body' | 'step_back' | 'turn_side' | 'go_lower' | 'phone_tilted' | null
export type HoldHint = 'whole_body' | 'turn_side' | 'get_down' | 'knees_up' | 'straight' | 'hold_still' | null
export type HoldState = { ms: number; holding: boolean; hint: HoldHint }
export type RepState = { reps: number; phase: 'unknown' | 'up' | 'down'; depth: number; hint: Hint }
