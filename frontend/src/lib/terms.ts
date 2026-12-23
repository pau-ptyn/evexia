import { WARNING } from './health'

/** The version people agree to. Change it, also in backend/app/auth/service.py, when the text changes. */
export const TERMS = '2026-12-23.3'
export const versionText = 'Version 3, 23 December 2026'

/**
 * MediaPipe's own notice says it sends usage figures to Google and that the app must ask for consent.
 * pose/camera.worker.ts blocks them, but this is not proven on a real phone yet. Set this to false only when it is.
 * It changes the text, so change TERMS too.
 */
export const MEDIAPIPE_SENDS_USAGE = true
export const MEDIAPIPE_NOTE = 'The camera check uses MediaPipe, made by Google. It is made to send Google figures about its speed and use. Evexia blocks this, but we have not yet proven that it works on every phone. The MediaPipe notice says that pictures and video are not sent.'

/** Show this before the camera check. Sources are in docs/health-rules.md. */
export const EXERCISE_SAFETY = [
  'Before you start, clear some space and warm up gently. Go at your own pace and do not hold your breath.',
  'Do not start if you have a fever, chest pain, trouble breathing, or a painful or swollen muscle or joint. Talk to a doctor first if you have a health condition, are over 69 and not used to exercise, or are not sure.',
  'Stop if something hurts, or if you feel dizzy, sick or short of breath, or have chest pain. Get emergency help if chest pain is strong or does not go away when you rest.',
]

export const TERMS_TEXT: { title: string; text: string[] }[] = [
  {
    title: 'Who can use Evexia',
    text: ['Evexia is only for adults 18 and older. You need an invite, and each one works once. Invites are for people outside the EU, the UK and Switzerland.'],
  },
  {
    title: 'Estimates, not medical advice',
    text: ['The calories, targets and exercise plans are estimates and can be wrong. No health professional has checked them.', ...WARNING.slice(1), 'Do not use Evexia to lose weight if you are pregnant, breastfeeding, or have or had an eating disorder.'],
  },
  {
    title: 'Food photos and Google',
    text: [
      'We send your food photos, the dish names and meals you type to Google Gemini only after you say yes to that separately. We use its free plan, so Google may use them to improve its products, and people may review them. Keep faces, names and private things out.',
      'Our server does not store your photos. The Android app deletes a photo you took from its own folder soon after, or when you next open it. You can also choose foods by hand, and then nothing goes to Google.',
    ],
  },
  {
    title: 'Steps and the camera check',
    text: [
      'Both are your choice. If you turn on step counting in the Android app, your phone counts your steps, also when Evexia is closed, the screen is off or the phone restarts. Android shows a notification if you allow it. The phone keeps the last days it counted, up to 8. We save one total for each day in your account. We do not ask for your location.',
      'The camera check counts squats and push-ups and times planks on your own phone or computer. We never save or send the video or pictures. Only when you press Save, we save the exercise, the number of reps (not for planks), the seconds, the date and the time.',
      ...(MEDIAPIPE_SENDS_USAGE ? [MEDIAPIPE_NOTE] : []),
      'Counts can be wrong. The camera does not check if you move safely. Both are hidden if your health answers say that exercise plans or food tracking are not right for you.',
    ],
  },
  {
    title: 'What we store',
    text: [
      'We store your email, your password and recovery code in scrambled form, your date of birth, sex, height, weights and goal, and your health and exercise answers.',
      'We also store your meals, daily targets, exercise plans, finished workouts, weekly reports, daily steps and saved camera checks. We store how many times a day we read food for you, which messages we sent you, when you last deleted your steps, and when you agreed to these terms and to Google.',
      'If you link Telegram, we store your chat number. Our messages pass through Telegram. The weekly report can have your average weight, calories, protein and workouts.',
      'To stop password guessing, we keep a scrambled form of your email and internet address after a failed login. Opening the sample account also keeps the address this way. It counts for 15 minutes and is deleted at a later failed login by anyone.',
      'A cookie keeps you logged in for up to 30 days. We keep your data until you delete it or your account. It is stored by the companies that run our servers, and the person who runs Evexia is able to see it.',
    ],
  },
  {
    title: 'A free hobby project',
    text: ['Evexia is free and made as a hobby. It can have mistakes, stop working or lose data. Download your data in Settings if you want to keep it.'],
  },
  {
    title: 'Your choices',
    text: [
      'You can turn off step counting at any time. The steps already counted stay until you press Delete my steps, which is always in Settings. Deleted steps do not come back. You can remove a camera check on the day you made it. Later, it goes only with your account.',
      'In Settings you can download your data, turn off food reading by Google, unlink Telegram, or delete your account. This does not remove what Google or Telegram already has.',
      'Deleting your account removes it and its data from our database. The companies that run our servers may keep safety copies for a while. If you delete it on the website, a phone that counts your steps stops the next time Evexia opens there. The last days stay on that phone until you remove the app or another person logs in.',
    ],
  },
  {
    title: 'Questions',
    text: ['Ask the person who gave you the invite.'],
  },
]
