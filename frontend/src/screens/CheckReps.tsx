import { useEffect, useEffectEvent, useRef, useState, type ChangeEvent, type MouseEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useMe, useProfile } from '../api/queries'
import { CameraDrawing, Figure, PaintButton, PaintChoice, PaintPanel, PaintPatch, PALETTE, type PaintButtonProps } from '../art'
import { NewTermsQuestion } from '../components/NewTerms'
import { useWide } from '../components/hooks'
import { ErrorNote, NotReady } from '../components/Problem'
import { Title } from '../components/Title'
import { checkText, isHold, MAX_REPS, MAX_SECONDS, repsText, timeText, useSaveCheck, type NewCheck } from '../lib/checks'
import { uuid } from '../lib/draft'
import { isApp } from '../lib/native'
import { EXERCISE_SAFETY } from '../lib/terms'
import { PoseError, startPose, type PoseErrorCode } from '../pose/camera'
import { createHold } from '../pose/hold'
import { watchLevel } from '../pose/level'
import { createCounter } from '../pose/reps'
import type { Exercise, Hint, HoldHint, Point } from '../pose/types'
import '../styles/check.css'

const EXERCISES: { value: Exercise; label: string; pose: 'squat' | 'push' | 'core'; body: string }[] = [
  { value: 'squat', label: 'Squats', pose: 'squat', body: 'bodyweight-squat' },
  { value: 'push_up', label: 'Push-ups', pose: 'push', body: 'push-up' },
  { value: 'plank', label: 'Plank', pose: 'core', body: 'plank' },
  { value: 'side_plank', label: 'Side plank', pose: 'core', body: 'side-plank' },
]
const nameOf = (exercise: Exercise) => EXERCISES.find((e) => e.value === exercise)!

type AnyHint = Hint | HoldHint
const HINTS: Record<NonNullable<AnyHint>, string> = {
  whole_body: 'Show your whole body',
  step_back: 'Step back a little',
  turn_side: 'Turn your side to the camera',
  go_lower: 'Go a little lower if it feels fine',
  get_down: 'Get into position',
  knees_up: 'Lift your knees, or rest',
  straight: 'Make your body straight',
  hold_still: 'Hold still',
  phone_tilted: 'Stand the phone straight up',
}
const GET_READY: Record<Exercise, string> = {
  squat: 'Keep your whole body in view, from head to feet.',
  push_up: 'Turn your side to the camera and keep your whole body in view. Push-ups are not counted from the front.',
  plank: 'Turn your side to the camera and keep your whole body in view, from head to feet.',
  side_plank: 'Turn your chest to the camera and keep your whole body in view, from head to feet.',
}
/** 65 becomes "1:05" */
const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const COUNTDOWN = 5
/** A hint must last this long, so the words do not jump. */
const HINT_MS = 400
/** The second tap of a double tap must not press the button that came in the same place. */
const DOUBLE_TAP_MS = 400

const SOUND = 'evexia-check-sound'
const wantsSound = () => localStorage.getItem(SOUND) !== 'off'
/** Two notes up when the time runs, two down when it stops, and a short tick for each rep. Pitch in hertz, times in seconds. */
const NOTES = {
  run: [{ pitch: 523, at: 0, long: 0.16 }, { pitch: 784, at: 0.13, long: 0.26 }],
  pause: [{ pitch: 523, at: 0, long: 0.16 }, { pitch: 349, at: 0.13, long: 0.3 }],
  rep: [{ pitch: 880, at: 0, long: 0.07 }],
}
interface Sound { play: (what: keyof typeof NOTES) => void; close: () => void }

/** Call this from a tap: browsers allow sound only then. */
function openSound(): Sound | null {
  if (!wantsSound() || typeof AudioContext === 'undefined') return null
  const audio = new AudioContext()
  audio.resume().catch(() => {})
  return {
    play: (what) => {
      for (const { pitch, at, long } of NOTES[what]) {
        const from = audio.currentTime + at
        const note = audio.createOscillator()
        const volume = audio.createGain()
        note.type = 'sine'
        note.frequency.value = pitch
        // Up and down in small steps, because a hard cut makes a click.
        volume.gain.setValueAtTime(0.0001, from)
        volume.gain.exponentialRampToValueAtTime(0.3, from + 0.015)
        volume.gain.exponentialRampToValueAtTime(0.0001, from + long)
        note.connect(volume)
        volume.connect(audio.destination)
        note.start(from)
        note.stop(from + long)
      }
    },
    close: () => void audio.close().catch(() => {}),
  }
}

type Why = 'left' | 'lost'
/** For a plank, `count` is the seconds that it was held. */
interface Result { count: number; seconds: number; why?: Why }
const WHY: Record<Why, string> = {
  left: 'The camera stopped because you left Evexia.',
  lost: 'The camera stopped by itself.',
}

type Stage =
  | { at: 'choose'; note?: string }
  | { at: 'live'; sound: Sound | null }
  | { at: 'problem'; code: PoseErrorCode }
  | { at: 'result'; result: Result; clientId: string }

/** Counts squats and push-ups, and times planks, with the live camera. The picture stays on the phone and is never kept. */
export function CheckReps() {
  const me = useMe()
  const profile = useProfile()
  const navigate = useNavigate()
  const [exercise, setExercise] = useState<Exercise | null>(null)
  const [stage, setStage] = useState<Stage>({ at: 'choose' })
  const sound = stage.at === 'live' ? stage.sound : null
  useEffect(() => () => sound?.close(), [sound])
  if (!profile.data || !me.data) return <NotReady of={[profile]} />
  const sample = me.data.is_demo
  const choose = () => setStage({ at: 'choose' })
  const start = () => setStage({ at: 'live', sound: openSound() })

  if (!profile.data.access.activity) {
    return (
      <div className="page">
        <Title back="/">Exercise check</Title>
        <PaintPanel className="note inset"><p>The exercise check is not available with your health answers.</p></PaintPanel>
      </div>
    )
  }
  // The sample account saves nothing, so it has nothing to agree to. The stage is kept, so a result waits behind this question.
  if (!me.data.terms_ok && !sample) {
    return (
      <div className="page">
        <Title back="/">Exercise check</Title>
        <NewTermsQuestion onLater={() => navigate('/', { replace: true })} />
      </div>
    )
  }
  if (stage.at === 'choose' || !exercise) {
    return <Choose exercise={exercise} onChoose={setExercise} note={stage.at === 'choose' ? stage.note : undefined} sample={sample} onStart={start} />
  }
  if (stage.at === 'live') {
    return (
      <Live
        exercise={exercise}
        sound={stage.sound}
        onCancel={choose}
        onProblem={(code) => setStage({ at: 'problem', code })}
        onEnd={(result) => setStage(result.why && !result.count ? { at: 'choose', note: WHY[result.why] } : { at: 'result', result, clientId: uuid() })}
      />
    )
  }
  if (stage.at === 'problem') return <CameraProblem code={stage.code} onAgain={start} />
  return <Done exercise={exercise} result={stage.result} clientId={stage.clientId} sample={sample} onAgain={choose} />
}

/** Tells if a tap is really meant for what is there now. The wait starts again when `job` changes. */
function useCalm(job?: string) {
  const since = useRef(Infinity)
  useEffect(() => {
    since.current = performance.now()
  }, [job])
  return () => performance.now() - since.current >= DOUBLE_TAP_MS
}

/** A button that does nothing in the first moment after it came, or after it got another `job`. */
function CalmButton({ onPress, job, ...rest }: Omit<PaintButtonProps, 'onClick'> & { onPress: () => void; job?: string }) {
  const calm = useCalm(job)
  return <PaintButton {...rest} onClick={() => calm() && onPress()} />
}

/** The page heading, where `onBack` can take the tap on the arrow. It returns true when the arrow must not go back. */
function CheckTitle({ children, onBack }: { children: string; onBack: () => boolean }) {
  const press = (e: MouseEvent) => {
    if ((e.target as Element).closest('button') && onBack()) e.stopPropagation()
  }
  return <div onClickCapture={press}><Title back="/">{children}</Title></div>
}

interface ChooseProps {
  exercise: Exercise | null
  onChoose: (exercise: Exercise) => void
  note?: string
  sample: boolean
  onStart: () => void
}

function Choose({ exercise, onChoose, note, sample, onStart }: ChooseProps) {
  const [sound, setSound] = useState(wantsSound)
  const wide = useWide()
  const ready = useRef<HTMLHeadingElement>(null)
  /** On a phone the next part is below the screen. Someone who uses the arrow keys is still choosing, so nothing moves then. */
  const show = useRef(false)
  const pick = (value: Exercise, e: ChangeEvent) => {
    show.current = !wide && (e.nativeEvent as UIEvent).detail > 0 // 0 is a key
    onChoose(value)
  }
  useEffect(() => {
    if (!show.current) return
    show.current = false
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ready.current?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
  }, [exercise])
  const chooseSound = (on: boolean) => {
    localStorage.setItem(SOUND, on ? 'on' : 'off')
    setSound(on)
  }
  return (
    <div className="page">
      <Title back="/">Exercise check</Title>
      {note && <PaintPanel role="status" className="note inset"><p>{note} Nothing was counted.</p></PaintPanel>}
      {sample && <PaintPanel className="note inset"><p>This is a sample account. You can try the check, but it is not saved.</p></PaintPanel>}
      <div className="reps-setup">
        <fieldset className="question">
          <legend>What do you want to check?</legend>
          <div className="choices">
            {EXERCISES.map(({ value, label, pose, body }) => (
              <PaintChoice
                key={value} name="exercise" label={label} checked={exercise === value} onChange={(e) => pick(value, e)}
                drawing={<span className="reps-figure"><Figure pose={pose} exercise={body} size={76} /></span>}
              />
            ))}
          </div>
        </fieldset>
        {!exercise && wide && (
          <div className="reps-empty">
            <Figure pose="squat" mode="outline" size={170} />
            <p className="soft">Choose an exercise to see how to get ready.</p>
          </div>
        )}
        {exercise && (
          <div className="stack">
            <h2 ref={ready} className="reps-ready">Get ready</h2>
            <ol className="reps-steps">
              <li>Put this device on something steady, with the screen facing you.</li>
              <li>Step back about 2 metres.</li>
              <li>{GET_READY[exercise]}</li>
              {isHold(exercise) && <li>The timer runs only while the camera sees you in the position. It pauses when your knees or hips touch the floor, or when you leave the picture.</li>}
            </ol>
            <p><b>The video stays on this device and is not saved.</b> Only the exercise, {isHold(exercise) ? 'your time' : 'reps and time'} and when you did it are saved, when you press Save.</p>
            <p className="soft">This check is new. {isHold(exercise) ? 'The time can be a little wrong.' : 'It can miss one or count one too many.'} It is not a medical check, and it does not check if you move safely.</p>
            <h2>Your safety</h2>
            {EXERCISE_SAFETY.map((text) => <p key={text}>{text}</p>)}
            <PaintChoice
              type="checkbox" label="Sound" checked={sound} onChange={(e) => chooseSound(e.target.checked)}
              help={isHold(exercise) ? 'A soft sound when the time starts and pauses.' : 'A soft tick for each rep.'}
            />
            <div className="reps-start"><CalmButton size="big" full drawing={<CameraDrawing />} onPress={onStart}>Start</CalmButton></div>
          </div>
        )}
      </div>
    </div>
  )
}

/** Keeps the screen on while the camera runs. Phones without this just use their own screen time. */
function useScreenOn() {
  useEffect(() => {
    let over = false
    let lock: WakeLockSentinel | undefined
    const release = () => void lock?.release().catch(() => {})
    if ('wakeLock' in navigator) {
      navigator.wakeLock.request('screen').then(
        (got) => {
          lock = got
          if (over) release()
        },
        () => {}, // not allowed now, such as with a low battery
      )
    }
    return () => {
      over = true
      release()
    }
  }, [])
}

/** Reads reps or seconds from the body points, in the same form for the screen. */
function reader(exercise: Exercise) {
  if (isHold(exercise)) {
    const timer = createHold(exercise)
    return (...frame: Parameters<typeof timer.push>) => {
      const { ms, holding, hint } = timer.push(...frame)
      return { count: Math.floor(ms / 1000), hint, holding }
    }
  }
  const counter = createCounter(exercise)
  return (...frame: Parameters<typeof counter.push>) => {
    const { reps, hint } = counter.push(...frame)
    return { count: reps, hint, holding: false }
  }
}

interface LiveProps {
  exercise: Exercise
  sound: Sound | null
  onCancel: () => void
  onProblem: (code: PoseErrorCode) => void
  onEnd: (result: Result) => void
}

function Live({ exercise, sound, onCancel, onProblem, onEnd }: LiveProps) {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  /** Seconds before the start. null while the camera opens, 0 while counting. */
  const [left, setLeft] = useState<number | null>(null)
  const hold = isHold(exercise)
  /** Reps, or seconds held. */
  const [count, setCount] = useState(0)
  const [holding, setHolding] = useState(false)
  const [hint, setHint] = useState<AnyHint>(null)
  const set = useRef({ count: 0, from: 0, last: 0 })
  useScreenOn()

  const end = (why?: Why) => {
    const { count, from, last } = set.current
    onEnd({ count, seconds: Math.min(MAX_SECONDS, Math.max(1, hold ? count : Math.round((last - from) / 1000))), why })
  }
  const ended = useEffectEvent(end)
  const failed = useEffectEvent(onProblem)
  const tell = useEffectEvent((what: keyof typeof NOTES) => {
    sound?.play(what)
    if (what !== 'rep') navigator.vibrate?.(80)
  })

  useEffect(() => {
    const picture = video.current!
    let closed = false
    const leave = new AbortController()
    let timer: ReturnType<typeof setInterval> | undefined
    let read: ((points: Point[] | null, timeMs: number, aspect: number) => { count: number; hint: AnyHint; holding: boolean }) | undefined
    const level = watchLevel()
    let before = { holding: false, timeMs: 0 }
    /** How long the phone was tilted. The timer must not see this time, or it would count it. */
    let tiltedMs = 0
    let wanted: { hint: AnyHint; since: number } = { hint: null, since: 0 }

    const close = () => {
      if (closed) return
      closed = true
      clearInterval(timer)
      level.stop()
      leave.abort() // stops the camera, also while the body model still loads
    }
    const stopFor = (why?: Why) => {
      if (closed) return
      close()
      ended(why)
    }
    const most = isHold(exercise) ? MAX_SECONDS : MAX_REPS
    const onFrame = (points: Point[] | null, timeMs: number, aspect: number) => {
      if (closed) return
      if (canvas.current) sew(canvas.current, picture, points, aspect)
      if (!read) return
      const now = set.current
      if (!now.from) now.from = timeMs
      const tilted = level.tilted()
      if (tilted && before.timeMs) tiltedMs += timeMs - before.timeMs
      const state = tilted ? { count: now.count, hint: 'phone_tilted' as const, holding: false } : read(points, timeMs - tiltedMs, aspect)
      const paused = before.holding && !state.holding
      if (state.holding !== before.holding) tell(paused ? 'pause' : 'run')
      before = { holding: state.holding, timeMs }
      setHolding(state.holding)
      if (state.count > now.count) {
        now.count = Math.min(state.count, most)
        now.last = timeMs
        setCount(now.count)
        if (!isHold(exercise)) tell('rep')
      }
      if (state.hint !== wanted.hint) wanted = { hint: state.hint, since: timeMs }
      // Why the time stopped is said at once.
      if (paused || timeMs - wanted.since >= HINT_MS) setHint(state.hint)
      if (now.count >= most || timeMs - now.from >= MAX_SECONDS * 1000) stopFor()
    }
    const open = async () => {
      await Promise.resolve() // React's strict mode closes the first try at once, before the camera is touched
      if (closed) return
      try {
        await startPose(picture, onFrame, 'user', { signal: leave.signal, onEnd: (error) => stopFor(error ? 'lost' : 'left') })
      } catch (e) {
        if (closed) return
        close()
        return failed(e instanceof PoseError ? e.code : 'load')
      }
      if (closed) return
      let seconds = COUNTDOWN
      setLeft(seconds)
      timer = setInterval(() => {
        setLeft(--seconds)
        if (seconds) return
        clearInterval(timer)
        read = reader(exercise)
      }, 1000)
    }
    const onHide = () => {
      if (document.hidden) stopFor('left')
    }
    document.addEventListener('visibilitychange', onHide)
    void open()
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      close()
    }
  }, [exercise])

  const counting = left === 0
  const waits = counting && hold && !holding
  const paused = waits && count > 0
  let words = 'Opening the camera. The first time takes a little longer.'
  if (left) words = 'Step back and get ready'
  if (counting) {
    if (waits) words = (paused ? 'Paused. ' : '') + (hint ? HINTS[hint] : 'Get into position')
    else if (hold) words = 'Holding. The time is running.'
    else words = hint ? HINTS[hint] : count ? 'Counting' : 'Start when you are ready'
  }
  // For screen readers: every rep, but the time only every 10 seconds.
  const tens = count - (count % 10)
  let news = ''
  if (left) news = `Starting in ${left}`
  else if (counting && !isHold(exercise)) news = count ? repsText(exercise, count) : ''
  else if (counting && tens) news = timeText(tens)
  const back = () => {
    if (counting) end()
    return counting
  }
  return (
    <div className="page reps-live">
      <CheckTitle onBack={back}>{nameOf(exercise).label}</CheckTitle>
      <div className="reps-body">
        <div className="reps-frame">
          <PaintPatch tone="outline" seed={91} />
          <div className="reps-picture">
            <video ref={video} muted playsInline aria-label="Live picture from your camera" />
            <canvas ref={canvas} aria-hidden="true" />
            {left !== null && (
              <div aria-hidden="true" className={`reps-number${counting ? '' : ' is-countdown'}${counting && hold ? ' is-time' : ''}${paused ? ' is-paused' : ''}`}>
                <PaintPatch tone={paused ? 'check' : 'outlineSea'} seed={92} />
                {paused && <span className="reps-paused">Paused</span>}
                <span data-testid="number">{!counting ? left : hold ? clockText(count) : count}</span>
              </div>
            )}
          </div>
        </div>
        <div className="reps-side">
          <p role="status" className="reps-words">{words}</p>
          <p role="status" className="visually-hidden">{news}</p>
          {/* One button that changes its job, so the focus stays on it. */}
          <CalmButton job={counting ? 'finish' : 'cancel'} variant={counting ? 'main' : 'outline'} size={counting ? 'big' : 'normal'} full onPress={counting ? () => end() : onCancel}>
            {counting ? 'Finish' : 'Cancel'}
          </CalmButton>
          <p className="soft">Stop if something hurts.</p>
        </div>
      </div>
    </div>
  )
}

/** Numbers of MediaPipe's body points: arms, body and legs. */
const LIMBS = [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]]
const JOINTS = [0, ...new Set(LIMBS.flat())]
const SEEN = 0.5

/** Draws the body as gold running stitch with a red cross on every joint. The canvas has the shape of the video, so both fit the same box. */
function sew(canvas: HTMLCanvasElement, video: HTMLVideoElement, points: Point[] | null, aspect: number) {
  const shape = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : aspect || 1
  const width = Math.round(shape >= 1 ? 960 : 960 * shape)
  const height = Math.round(shape >= 1 ? 960 / shape : 960)
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
  const pen = canvas.getContext('2d')
  if (!pen) return
  pen.clearRect(0, 0, width, height)
  if (!points) return
  const seen = (n: number) => points[n]?.visibility >= SEEN
  const at = (n: number) => [points[n].x * width, points[n].y * height] as const
  const limbs = new Path2D()
  for (const [a, b] of LIMBS) {
    if (!seen(a) || !seen(b)) continue
    limbs.moveTo(...at(a))
    limbs.lineTo(...at(b))
  }
  const crosses = new Path2D()
  for (const n of JOINTS) {
    if (!seen(n)) continue
    const [x, y] = at(n)
    crosses.moveTo(x - 11, y - 11)
    crosses.lineTo(x + 11, y + 11)
    crosses.moveTo(x + 11, y - 11)
    crosses.lineTo(x - 11, y + 11)
  }
  const stitch = (path: Path2D, colour: string, thick: number, dash: number[] = []) => {
    pen.strokeStyle = colour
    pen.lineWidth = thick
    pen.setLineDash(dash)
    pen.stroke(path)
  }
  pen.lineCap = 'round'
  stitch(limbs, PALETTE.seaD, 13)
  stitch(limbs, PALETTE.ochre, 7, [20, 13])
  stitch(crosses, PALETTE.cream, 13)
  stitch(crosses, PALETTE.felt, 7)
}

const PROBLEMS: Record<PoseErrorCode, { title: string; text: () => string; again: boolean }> = {
  denied: {
    title: 'The camera is not allowed',
    text: () => (isApp() ? "Open your phone's settings, then Apps, Evexia, Permissions, and allow the camera. Then try again." : 'Press the sign next to the web address, allow the camera, and try again.'),
    again: true,
  },
  no_camera: { title: 'No camera found', text: () => 'The exercise check needs a camera. You can connect one and try again.', again: true },
  busy: { title: 'The camera is busy', text: () => 'Another app may be using it. Close that app and try again.', again: true },
  unsupported: { title: 'This does not work here', text: () => (isApp() ? 'This phone cannot do the exercise check.' : 'This browser cannot do the exercise check. Update it, or use another one.'), again: false },
  load: { title: 'The check did not load', text: () => 'Check your internet and try again.', again: true },
}

function CameraProblem({ code, onAgain }: { code: PoseErrorCode; onAgain: () => void }) {
  const navigate = useNavigate()
  const { title, text, again } = PROBLEMS[code]
  return (
    <div className="page">
      <Title back="/">{title}</Title>
      <div className="narrow stack">
        <div role="alert" className="stack">
          <p>{text()}</p>
          <p className="soft">You can also exercise without the camera and mark the workout as done yourself.</p>
        </div>
        <div className="form-buttons">
          {again && <CalmButton onPress={onAgain}>Try again</CalmButton>}
          <CalmButton variant={again ? 'outline' : 'main'} onPress={() => navigate('/', { replace: true })}>Go to Today</CalmButton>
        </div>
      </div>
    </div>
  )
}

interface DoneProps {
  exercise: Exercise
  result: Result
  clientId: string
  sample: boolean
  onAgain: () => void
}

function Done({ exercise, result: { count, seconds, why }, clientId, sample, onAgain }: DoneProps) {
  const navigate = useNavigate()
  const save = useSaveCheck()
  const calm = useCalm()
  const hold = isHold(exercise)
  const check: NewCheck = { client_id: clientId, exercise, reps: hold ? null : count, seconds }
  const text = checkText(check)
  let body: ReactNode
  if (!count) {
    body = (
      <>
        <p>There is nothing to save. Check that your whole body is in view and the room is bright{hold ? '. Hold the position for at least one second.' : ', and move slowly.'}</p>
        <div className="form-buttons"><CalmButton onPress={onAgain}>Try again</CalmButton></div>
      </>
    )
  } else {
    body = (
      <>
        {!hold && <p className="reps-time">in {timeText(seconds)}</p>}
        {why && <p>{WHY[why]} This is what was counted before.</p>}
        <p className="soft">{hold ? 'Only the time in the position was counted. It may be a little wrong.' : 'The check can miss one or count one too many, so the number may be a little wrong.'} This does not mark your workout as done.</p>
        {sample && <p>This is a sample account, so this is not saved.</p>}
        <ErrorNote error={save.error} />
        <div className="form-buttons">
          {!sample && (
            <CalmButton busy={save.isPending} busyLabel="Saving" onPress={() => save.mutate(check, { onSuccess: () => navigate('/', { replace: true, state: { saved: `${text} saved` } }) })}>
              Save
            </CalmButton>
          )}
          <CalmButton variant="outline" disabled={save.isPending} onPress={onAgain}>Try again</CalmButton>
        </div>
      </>
    )
  }
  return (
    <div className="page">
      {/* A double tap on the arrow that finished the check must not throw the result away. */}
      <CheckTitle onBack={() => !calm()}>{count ? text : hold ? 'No time counted' : 'Nothing counted'}</CheckTitle>
      <div className="reps-done">
        <Figure pose={nameOf(exercise).pose} exercise={nameOf(exercise).body} mode={count ? 'painted' : 'outline'} size={190} />
        <div className="narrow stack">{body}</div>
      </div>
    </div>
  )
}
