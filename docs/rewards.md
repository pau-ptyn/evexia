# Points and rewards: a guide for the owner

Evexia gives points for saved steps and camera checks. A person can ask for a reward with them. You decide, and you pay by hand. **Evexia never sends money.**

## How points work

| What | Points | Most in one day |
|---|---|---|
| Steps | 1 for each full 1,000 | 8 |
| Squats and push-ups | 1 for each full 5 | 12, together with planks |
| Plank and side plank | 1 for each full 15 seconds | 12, together with squats and push-ups |

- The most is 20 points a day and 100 a week, Monday to Sunday.
- There are no points for weight, food or "Mark as done", and none are lost for a rest day.
- Points are worked out from the saved data each time. If the person deletes steps or a check, those points go too.
- The reasons for the limits are in [health-rules.md](health-rules.md#points-and-rewards).

| Reward | Points | Soonest, with every week full |
|---|---|---|
| ₱50 | 500 | 5 weeks |
| ₱100 | 1,000 | 10 weeks |
| ₱200 | 2,000 | 20 weeks |

## What a request looks like

Only the account named in `OWNER_EMAIL` can decide. If it is empty, nobody can ask.

Open Evexia, Settings, "Reward requests". You see:

- the amount, the points and the person's email address
- up to 28 days with points, newest first: steps, squats, push-ups, plank seconds and points
- the picture of the person's GCash or MariBank QR code

If `RESEND_API_KEY` is set, you also get an email with the amount, the points, the email address and the days. The QR picture is only in the app. If no email comes, the request is still in Settings.

A person can have one open request. The QR picture is deleted when you decide or when the person removes the request.

## How to pay safely

1. Look at the days. Ask the person if something looks strange.
2. Open "Reward requests" yourself, not through a link in a message. Show the QR code.
3. Scan it with your own GCash or MariBank app.
4. **Before you send, check the name shown in GCash or MariBank.** Some letters may be hidden. If it does not fit the person, stop and ask them in a way you already know.
5. Type the amount yourself and check it again. A wrong payment can be hard to get back.
6. After the payment worked, press "I paid it". Evexia cannot see if you paid.
7. If you do not want to pay, press "Refuse" and write a reason. The person sees it and can use the points again.

Never give anyone your PIN or a one-time code. Nobody needs them to receive money.

## The most it can cost

`REWARDS_MONTH_PESOS` is the limit for the whole app, not for each person. It is ₱200 unless you change it. Requests that are open or paid count in the month they were **asked**, in Philippine time. If you pay last month's request this month, you can send more than the limit in one month. Fees from your payment app are not counted. If a person deletes their account, their requests go too and no longer count in the month.

If a person removes the request just after you sent the money, press "I already paid this" under "Decided before". Their points are then used.

To stop new requests, make `OWNER_EMAIL` empty. Then you cannot decide in the app either, so decide the open requests first.

## Cheating is still possible

The limits make cheating slow, but they do not stop it. The days in a request are a help for you, not proof.

- Shaking a phone can count as steps.
- Another person, or a video of one, can do the exercise in front of the camera.
- Someone with technical skill can send made-up steps or checks to the server.
- One person can have more than one account, if they get more than one invite.

Give invites only to people you know. You can refuse a request.

## Before you give rewards to other people

Ask the Department of Trade and Industry (DTI) if you need a sales promotion permit. We do not know the answer for Evexia, and this page is not legal advice.

- Official page: [Sales Promotion Permits, DTI Fair Trade Enforcement Bureau](https://fairtrade.dti.gov.ph/?p=43). It says what a sales promotion is, who is exempt and which office to ask.
- [Contact page of the same office](https://fairtrade.dti.gov.ph/contact-us/)

Read through a tool on 2026-12-24. Open the pages yourself before you rely on them.

A question you can send:

> Good day. I run a free fitness app as a hobby. It sells nothing and has no ads. People join by invitation only. They get points for steps and exercise, and can ask to exchange points for ₱50, ₱100 or ₱200. I check each request and pay from my own money by GCash or bank transfer. There is no raffle and no payment to join. The total is at most ₱200 a month.
>
> Do I need a sales promotion permit for this? If yes, which office should I apply to, what do I need to send, and what does it cost? If no, may I have your answer in writing? Does the answer change if more people join or the total is higher?
>
> Thank you.

Change anything in it that is no longer true before you send it.
