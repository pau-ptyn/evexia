# Version 2 research

All links were checked on 2026-12-23. This is general information, not legal advice. Nothing here has been built or tested on a phone.

**Short answer:** Version 2 looks possible for a small, invite-only group, but ask three questions before promising money. (1) Ask DTI if the rewards need a sales promotion permit. The legal definition is wide and we found no clear exemption. (2) Ask the National Privacy Commission (NPC) if automatic exercise checking means the app must be registered. (3) Ask GCash if sending these rewards from a personal account is allowed, because its rules ban business use without written permission. The rewards do not look like gambling, because nobody pays or bets to join. For the technology, start with squats, checked on the phone with MediaPipe, and steps counted while the app is open. Both can be cheated, so the owner must check every request. Resend can email the owner for free without a card.

"Not confirmed" means we found no official answer, or could not open the official page. Some pages were read only as search excerpts: the NPC pages, the JMIR study, the step-count study, the July 2026 news report, the Brevo pages, Resend's terms and Google's 12-tester page.

## 1. Philippines: permits, tax, gambling, privacy, payments

### DTI permit: not confirmed, ask first

- The [Consumer Act, RA 7394](https://lawphil.net/statutes/repacts/ra1992/ra_7394_1992.html), Article 4, describes a sales promotion as a technique meant for broad consumer participation that promises gain, such as prizes in cash or in kind. It also covers techniques meant only to raise sales, patronage or goodwill. **Chance is not needed**, so "no raffle" does not by itself remove the permit question.
- Article 116 requires a permit for sales campaigns that are national in scope. The application is filed at least 30 days before the start. Breaking Articles 116 to 121 can mean a fine of ₱200 to ₱600, one to six months in jail, or both.
- [DTI's permit page](https://fairtrade.dti.gov.ph/?p=43) says any person or company running a sales promotion campaign needs a permit first. It does not mention apps, or free apps with nothing for sale.
- The same page lists basic fees from ₱250 (one province or city) to ₱1,000 (national or with Metro Manila), plus a fee based on prize value, from ₱250.
- **Our reading, not a ruling:** a few invited friends is a weaker case for "broad consumer participation" than a public app. A public launch makes a permit more likely.
- **Not confirmed:** whether a private person with no business and nothing for sale is covered, and whether a business name is needed to apply.

### Gambling: low concern

- [PD 1602](https://hrlibrary.umn.edu/research/Philippines/Presidential_Decree_1602.html) covers games of chance or skill where **wagers** of money or things of value are made. Here nobody stakes anything.
- Keep it that way: no joining fee, deposit, paid points, betting on results, raffle or random prize.

### Tax: small amounts, but the type is not confirmed

- [RA 10963](https://lawphil.net/statutes/repacts/ra2017/ra_10963_2017.html) keeps prizes of ₱10,000 or less out of the 20% final tax. That does not make them tax free: a small prize may count as normal income for the person who gets it.
- If the money is a gift, the same law taxes only the part of a year's gifts above ₱250,000. ₱350 a month is far below that.
- **Not confirmed:** whether BIR would call this a prize, a gift or something else, and whether the owner must file anything. Keep a simple list of payments.

### Data Privacy Act

From [RA 10173](https://lawphil.net/statutes/repacts/ra2012/ra_10173_2012.html):

- It covers people as well as companies. The exception for personal, family or household affairs probably does not fit an app that keeps other people's data.
- **Health data is sensitive personal information.** The safest basis is clear consent, given before collection, for each stated purpose (Section 13).
- **Video** of a person who can be recognised is personal information. If it is never saved or sent, there is much less to protect.
- **Payment names, numbers and QR codes** are personal information too. [Older SeaBank terms](https://www.maribank.ph/assets/pdf/pages/ToS/Terms_of_Service_for_March_27.pdf) (MariBank's former name) say a QR code can hold the name, account number and city.
- Collect only what is needed, protect it, and delete it when done. People can ask to see, correct or remove their data. Some leaks must be reported to the NPC and to the people affected.

**NPC registration:** the NPC site refused our tool, so this comes from search excerpts of [Circular 2022-04](https://privacy.gov.ph/wp-content/uploads/2023/05/Circular-2022-04.pdf) and an [NPC reminder](https://privacy.gov.ph/?p=43514). Open both by hand.

- Registration is required with 250 or more employees, with sensitive data of 1,000 or more people, or when the processing is likely to put people at risk.
- Systems with automated decisions or profiling must register **whatever their size**. Automatic rep checking that gives points might count. **Not confirmed.**
- Those below the limits are asked to send a sworn declaration instead. How this applies to a private person is **not confirmed**.

### GCash and MariBank

| | GCash | MariBank |
|---|---|---|
| Personal QR | Made for sending money between people | Can read QR Ph codes (2023 terms) |
| Business use | Not allowed without written permission. The account can be suspended | **Not confirmed.** The current terms did not load |
| Fee | First 500 sends a month free. Bank transfer ₱10 | Its page says bank transfers are free and unlimited, but [a July 2026 news report](https://mb.com.ph/2026/07/07/these-banks-and-e-wallets-made-changes-in-their-transfer-fees) says 50 free a month, then ₱15 |
| Wrong person | A refund is not guaranteed | Check in the app |
| Source | [Terms, 10 May 2026](https://gcash.com/terms-and-conditions), [fees](https://gcash.com/terms-and-conditions/fees) | [Fees](https://www.maribank.ph/fees-rates), [terms page](https://www.maribank.ph/terms-of-service) |

- **Not confirmed:** whether a private person giving small rewards counts as "business use" for GCash. We found no rule about a user showing their own QR code to a payer.
- Always compare the name on the payment screen with the request before sending.

### Who to ask

| Question | Office |
|---|---|
| Permit | DTI Fair Trade Enforcement Bureau: fteb@dti.gov.ph, (02) 7215 1165, or the nearest DTI provincial office. **Start here.** |
| Privacy and registration | National Privacy Commission, privacy.gov.ph |
| Tax | The BIR Revenue District Office for the owner's address |
| Payment rules | Help in the GCash app. MariBank: (+632) 8424 8050 |

We found no fee for asking a question. Ask by email so there is a written answer.

## 2. Checking exercise with the camera

| | MediaPipe Pose Landmarker | ML Kit pose detection |
|---|---|---|
| Works in | [Web, Android, iOS](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) | [Android and iOS](https://developers.google.com/ml-kit/vision/pose-detection), no web version |
| Cost and licence | No fee found. [Apache 2.0](https://github.com/google-ai-edge/mediapipe) | No fee found. [Google's ML Kit terms](https://developers.google.com/ml-kit/terms) |
| Status | Not marked as beta on the page we read | Beta, may change without notice |
| Size | Models: Lite 3 MB, Full 6 MB, Heavy 26 MB ([model card](https://developers.google.cn/static/ml-kit/images/vision/pose-detection/pose_model_card.pdf)). The web code adds more, amount not confirmed | [About 10.1 MB, or 13.3 MB for the accurate version](https://developers.google.com/ml-kit/vision/pose-detection/android) |
| Published speed | Pixel 3 processor: Lite about 44 frames a second, Full 18, Heavy 4 | Pixel 3 XL: about 30 basic, 23 accurate |
| Fit with this app | The web version can run inside the current screens | Needs a native plugin |

- **Speed on today's mid-range phones inside a Capacitor web view is not confirmed.** The figures above are for older flagship phones and native code. Test this first.
- **Video stays on the phone** with both. But both send usage and speed figures to Google. MediaPipe's notice makes the developer responsible for informed consent, and ML Kit's terms require telling users. The privacy text must say so.
- The model card lists rep counting as a use. It says the model is not meant for people more than about 4 metres away or when the head is not visible.
- Neither tool counts reps itself. The app needs its own counting rules.

### Published accuracy

| Study | Result | Limits |
|---|---|---|
| [Pūioio](https://arxiv.org/pdf/2308.02420), BlazePose (the model family behind MediaPipe), squats, push-ups, pull-ups | 98.9% in live use, 86% on 90 online videos | Live test had only 2 people. Preprint |
| [PoseTracker](https://journal.binus.ac.id/index.php/ijcshai/article/view/15123/5710), MediaPipe on Android | Squats 85%, push-ups 83%, sit-ups 82% | 10 people, 60 reps for each exercise |
| [JMIR 2026](https://mhealth.jmir.org/2026/1/e82412/), 44 students, camera position | Best squat view found 95.5% of sets, worst 0%. Best push-up view 85.7%, worst 20% | Read from search excerpts only. Pose model not confirmed |

Camera position matters a lot. The JMIR study favours a diagonal or front view from about 1.8 to 2 metres. Expect some good reps to be missed.

### Which exercises are realistic

This is our judgement from the evidence above.

| Exercise | Verdict |
|---|---|
| Squats | **Start here.** Standing, whole body visible, best results |
| Push-ups | Second. The phone must be low and diagonal, and the face must be visible |
| Sit-ups | Later. About 82% in one small study, and body parts hide each other |
| Lunges | Possible, but we found no good accuracy study |
| Plank | A timer for holding a straight body, not reps. We found no accuracy study |

A camera check can also be fooled, for example by filming another person or a video. The studies did not test cheating.

## 3. Walking and running

| Option | Permission | In the background | Notes |
|---|---|---|---|
| [Step counter and step detector](https://developer.android.com/develop/sensors-and-location/sensors/sensors_motion) | Physical activity (`ACTIVITY_RECOGNITION`), Android 10 and up | [No events in the background](https://developer.android.com/develop/sensors-and-location/sensors/sensors_overview) on Android 9 and up without a foreground service | The counter is more accurate but up to 10 seconds late. The detector is faster, under 2 seconds |
| [Activity Recognition](https://developer.android.com/develop/sensors-and-location/location/transitions) | Same | Yes, Google Play services tells the app | Says walking, running, cycling, in a vehicle or still. **Does not count steps** |
| [Health Connect](https://developer.android.com/health-and-fitness/health-connect/features/steps) | `READ_STEPS`, asked on its own screen | Counts by itself on Android 14 and up with a recent update | Other apps can write steps too. Needs a Google Play declaration |
| [Recording API](https://developer.android.com/health-and-fitness/recording-api) | Physical activity | Yes, keeps up to 10 days | No Google account needed. Works below Android 14. No Capacitor plugin checked |

**Cheating:** all of them read phone movement, so shaking can probably add steps. We found no study that tested shaking on purpose. [One small study](https://pmc.ncbi.nlm.nih.gov/articles/PMC4666074/) found phone apps counting steps in a slow car.

- Step sensors alone: easiest to cheat.
- Activity Recognition: may help reject a car or a still phone, but it is not proof.
- Health Connect: a person can also add steps through another app. Reading only the phone's own steps helps.
- Useful limits: a daily maximum, a normal step speed, and a minimum walking time.

**Free and simplest for Capacitor:** the step counter through [`@capgo/capacitor-pedometer`](https://github.com/Cap-go/capacitor-pedometer). Version 9 matches this app's Capacitor 9. It gives steps only on Android, and it **pauses when the app is in the background**, which fits the current plan. Its page shows two different licences (MIT and MPL-2.0), so read the licence file before using it. For background steps later, look at Health Connect.

A [foreground service](https://developer.android.com/develop/background-work/services/fgs/service-types) could count with the screen off, but it shows a constant notification and needs its own Play declaration.

## 4. Free email to the owner

**Use Resend through its web API.** Render's free plan [blocks the normal email ports](https://render.com/docs/outbound-connections), so ordinary SMTP email, including Gmail's, will not work from the server.

| | Resend | Brevo |
|---|---|---|
| Card | [Not needed for the free plan](https://resend.com/legal/terms-of-service) | [Not needed](https://www.brevo.com/features/email-api/) |
| Free limit | [100 a day, 3,000 a month](https://resend.com/docs/knowledge-base/what-is-resend-pricing) | 300 a day |
| Without your own domain | [Can send only to the account owner's own email](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain) | [Free addresses such as Gmail are replaced with a Brevo address](https://help.brevo.com/hc/en-us/articles/14925263522578) |

- Resend's limit fits, because only the owner gets these emails. Open the Resend account with the address that should receive them.
- Resend calls this shared sender a testing feature, so it could change, and emails may land in spam.
- Save the request in the database first, then send the email. If the email fails, the request must still show in the app.
- The email should say only "new reward request" and link to the app. No name, health data, payment number or QR code.
- The app already has a Telegram bot, which could be a free backup alert.

## 5. Google Play rules

These apply only if the app is published on Google Play.

- **Paying for exercise is a known use.** Google's [health permissions page](https://support.google.com/googleplay/android-developer/answer/12991134?hl=en) lists "rewards" as an approved use: apps that encourage healthy habits in return for financial rewards. This is about health permissions, not a promise that the app will pass review.
- **Gambling policy:** [Google's rules](https://support.google.com/googleplay/android-developer/answer/9877032) ban paying or betting for a chance at real prizes. The loyalty section expects a real purchase, so it does not clearly fit a free app. Fixed rewards with no payment are **not directly covered**.
- **Health data:** no selling, no ads, and no use for loans, insurance or jobs. Ask only for permissions the app needs.
- **Forms:** every app fills in the [Health apps declaration](https://support.google.com/googleplay/android-developer/answer/16679511) and the [Data safety section](https://developer.android.com/health-and-fitness/health-connect/publish). It also needs a public privacy policy web page, and a note that it is not a medical device. `ACTIVITY_RECOGNITION` is [on the health policy's list](https://support.google.com/googleplay/android-developer/answer/13996367?hl=en).
- **New personal accounts** must run a closed test with [at least 12 testers for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en). A one-time $25 fee is widely reported, but we did not confirm it on an official page.

## Recommended smallest version

1. **Ask DTI, NPC and GCash first.** Do not promise money before the answers.
2. Keep it to invited adults. Reuse the health limits in `health-rules.md` to decide who may join.
3. **Test on two or three normal phones before building the rest:** squats only, MediaPipe Lite, web version. Count 100 real squats by hand and compare.
4. Add steps with the step counter while the app is open, with a daily maximum.
5. Give points only for planned exercise. Never for more than the plan.
6. One "Request reward" button. The app saves the request, emails the owner, and shows the rep and step history.
7. The owner checks the request and pays by hand. Ask for payment details only after approval, and delete them after payment.
8. Add consent screens for health data, the camera, and the usage figures sent to Google.

Leave for later: push-ups, sit-ups, lunges, plank, background steps, Health Connect, and Google Play.

## Open questions

**For the owner**

- Will this stay with invited friends, or open to the public? This changes the permit answer.
- What happens when a good rep is missed? We suggest the owner can add points by hand.
- Is ₱350 a month enough? It equals the three rewards of one person, so a few people asking in the same month will have to wait.
- Is it fine to collect only a payment name and number, and no QR picture?

**Still not confirmed**

- Whether DTI needs a permit for a private person with a free app.
- Whether automatic rep checking means NPC registration.
- Whether GCash sees these rewards as business use, and MariBank's current account rules.
- How BIR would class the rewards.
- Speed and accuracy on normal phones inside this app.
- How easily shaking the phone adds steps.
- The licence of the pedometer plugin.
