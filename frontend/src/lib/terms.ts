import { WARNING } from './health'

/** The version people agree to. Change it, also in backend/app/auth/service.py, when the text changes. */
export const TERMS = '2026-12-23'
export const versionText = 'Version 23 December 2026'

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
      'We send your food photos and typed meals to Google Gemini only after you say yes to that separately. We use its free plan, so Google may use them to improve its products, and people may review them. Keep faces, names and private things out.',
      'Evexia does not store your photos. You can also choose foods by hand.',
    ],
  },
  {
    title: 'What we store',
    text: [
      'We store your email, your password and recovery code in scrambled form, your date of birth, sex, height, goal and health answers, your weights, meals, exercise plans and reports, and when you agreed to these terms. If you link Telegram, we store your chat number, and our messages to you pass through Telegram.',
      'To stop password guessing, we keep a scrambled form of your internet address for a short time.',
      'A cookie keeps you logged in. The data is on the servers of the companies that host Evexia, and the person who runs Evexia is able to see it.',
    ],
  },
  {
    title: 'A free hobby project',
    text: ['Evexia is free and made as a hobby. It can have mistakes, stop working or lose data. Download your data in Settings if you want to keep it.'],
  },
  {
    title: 'Your choices',
    text: ['In Settings you can download your data, turn off food reading by Google, unlink Telegram, or delete your account. Deleting removes your account and its data from our database. The hosting company may keep safety copies for a while.'],
  },
  {
    title: 'Questions',
    text: ['Ask the person who gave you the invite.'],
  },
]
