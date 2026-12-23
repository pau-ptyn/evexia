export type Exercise = 'squat' | 'push_up'
/** One of MediaPipe's 33 body points. x and y go from 0 to 1 across the picture. */
export type Point = { x: number; y: number; z: number; visibility: number }
export type Hint = 'whole_body' | 'step_back' | 'turn_side' | 'go_lower' | null
export type RepState = { reps: number; phase: 'unknown' | 'up' | 'down'; depth: number; hint: Hint }
