import { WARNING } from './health'

/** The version people agree to. Change it, also in backend/app/auth/service.py, when the text changes. */
export const TERMS = '2026-12-24.1'
export const versionText = 'Version 4, 24 December 2026'

/**
 * MediaPipe's own notice says it sends usage figures to Google and that the app must ask for consent.
 * pose/camera.worker.ts blocks them, but this is not proven on a real phone yet. Set this to false only when it is.
 * It changes the text, so change TERMS too.
 */
export const MEDIAPIPE_SENDS_USAGE = true
export const MEDIAPIPE_NOTE = 'The camera check uses MediaPipe by Google. It is made to send Google figures about speed and use, but its notice says no pictures or video. Evexia blocks this, but that is not yet proven on every phone.'

/** Show this before the camera check. Sources are in docs/health-rules.md. */
export const EXERCISE_SAFETY = [
  'Before you start, clear some space and warm up gently. Go at your own pace and do not hold your breath.',
  'Do not start if you have a fever, chest pain, trouble breathing, or a painful or swollen muscle or joint. Talk to a doctor first if you have a health condition, are over 69 and not used to exercise, or are not sure.',
  'Stop if something hurts, or if you feel dizzy, sick or short of breath, or have chest pain. Get emergency help if chest pain is strong or does not go away when you rest.',
]

export const TERMS_TEXT: { title: string; text: string[] }[] = [
  {
    title: 'Who can use Evexia',
    text: ['Evexia is only for adults 18 and older, outside the EU, the UK and Switzerland. You need an invite, which works once.'],
  },
  {
    title: 'Estimates, not medical advice',
    text: ['Calories, targets and exercise plans can be wrong, and no health professional has checked them.', ...WARNING.slice(1), 'Do not use Evexia to lose weight if you are pregnant, breastfeeding, or have or had an eating disorder.'],
  },
  {
    title: 'Food photos and Google',
    text: [
      'Only if you say yes separately, we send food photos, the dish names and meals you type to Google Gemini. Its free plan lets Google use them to improve its products, and people may review them. Keep faces, names and private things out.',
      'Our server does not store your photos. The Android app deletes photos you took from its own folder soon after, or when you next open it. Foods chosen by hand never go to Google.',
    ],
  },
  {
    title: 'Steps and the camera check',
    text: [
      'Both are your choice. With step counting on in the Android app, your phone counts also when Evexia is closed, the screen is off or it restarts, with a notification if you allow it. It keeps up to 8 days. We save one total for each day in your account. We do not ask for your location.',
      'The camera check counts squats and push-ups and times planks on your device. We never save or send the video or pictures. Only when you press Save, we save the exercise, reps (not for planks), seconds, date and time.',
      ...(MEDIAPIPE_SENDS_USAGE ? [MEDIAPIPE_NOTE] : []),
      'Counts can be wrong. The camera does not check if you move safely. Health answers that rule out exercise plans or food tracking hide steps, the camera check and points.',
    ],
  },
  {
    title: 'Points and rewards',
    text: [
      'Saved steps and camera checks give points, with daily and weekly limits. Weight and food never do. Deleting steps removes their points.',
      'Points are not money. Points and rewards can change or stop, and a request can be refused. Evexia’s owner pays by hand. The app never sends money.',
      'A request saves the amount, points, status, dates, any reason, and the steps, exercise and points of your last 28 days with points, even if you delete steps. We keep your GCash or MariBank QR picture only until the request is decided or removed.',
      'The owner sees this and your email address, and gets it by email through Resend, without the QR picture.',
    ],
  },
  {
    title: 'What we store',
    text: [
      'We store your email, date of birth, sex, height, weights, goal, health and exercise answers, and your scrambled password and recovery code.',
      'We also store meals, daily targets, exercise plans, finished workouts, weekly reports, daily steps, camera checks, reward requests, how many times a day we read food for you, which messages we sent you, and when you last deleted steps and agreed to these terms and to Google.',
      'If you link Telegram, we store your chat number and it gets our messages. Weekly reports can have your average weight, calories, protein and workouts.',
      'To stop password guessing, we keep a scrambled form of your email and internet address after a failed login, and of the address when you open the sample account. It counts for 15 minutes and goes at a later failed login.',
      'A login cookie lasts up to 30 days. We keep data until you delete it or your account. Our server companies store it, and the person who runs Evexia can see it.',
    ],
  },
  {
    title: 'A free hobby project',
    text: ['Evexia can have mistakes, stop working or lose data. To keep your data, download it in Settings.'],
  },
  {
    title: 'Your choices',
    text: [
      'You can turn off step counting at any time. Counted steps stay until you press Delete my steps, always in Settings. This is final. You can remove a camera check on the day you made it, later only with your account.',
      'In Settings you can turn off Google food reading, unlink Telegram, or delete your account. What Google or Telegram already has, and sent emails, stay.',
      'Deleting your account removes its data from our database. Our server companies may keep safety copies for a while. After deleting on the website, a phone stops counting steps when Evexia next opens there. Its last days stay until you remove the app or another person logs in.',
    ],
  },
  {
    title: 'Questions',
    text: ['Ask the person who gave you the invite.'],
  },
]
