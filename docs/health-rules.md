# Health rules

Checked 2026-12-23. No health professional has reviewed these rules. Evexia gives estimates for healthy adults 18 and older. It is not medical advice.

## Values taken from a source

| Rule | Value | Source |
|---|---|---|
| Resting calories, men | 10 x kg + 6.25 x cm - 5 x age + 5 | [Mifflin 1990](https://pubmed.ncbi.nlm.nih.gov/2305711/) |
| Resting calories, women | 10 x kg + 6.25 x cm - 5 x age - 161 | same |
| Activity bands | light 1.40-1.69, moderate 1.70-1.99, vigorous 2.00-2.40 | [FAO/WHO/UNU](https://www.fao.org/4/y5686e/y5686e07.htm) |
| Weight loss rate | about 1 to 2 lb (0.45-0.9 kg) a week | [CDC](https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html) |
| Calorie cut, public advice | about 600 kcal a day | [NHS](https://www.nhs.uk/better-health/lose-weight/calorie-counting/) |
| Calorie cut if overweight, not obese | 300-500 kcal a day | [NHLBI](https://www.nhlbi.nih.gov/files/docs/guidelines/prctgd_c.pdf) |
| Lowest daily calories without supervision | women 1,200, men 1,500 | [Harvard Health](https://www.harvardhealth.org/healthy-aging-and-longevity/calorie-counting-made-easy), not a government guideline |
| Extra calories to gain | 300-500 kcal a day | [NHS](https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/healthy-ways-to-gain-weight/) |
| Protein, Filipino adults | 71 g men, 62 g women | [FNRI PDRI](https://fnri.dost.gov.ph/wp-content/uploads/2026/04/PDRI-2018.pdf) |
| Protein where muscle gain levels off | about 1.6 g per kg | [Morton 2018](https://pubmed.ncbi.nlm.nih.gov/28698222/) |
| Protein, most people who exercise | 1.4-2.0 g per kg | [ISSN](https://pubmed.ncbi.nlm.nih.gov/28642676/) |
| Severe thinness | BMI below 16 | [WHO expert report 1995, as reviewed](https://iris.who.int/server/api/core/bitstreams/55780f96-ebf8-4fc5-917f-8be6cc5d51dd/content) |
| Unexplained loss that needs a doctor | 5% of body weight in 6-12 months or less | [MedlinePlus](https://medlineplus.gov/ency/article/003107.htm) |
| Underweight | BMI below 18.5 | [WHO](https://www.who.int/data/nutrition/nlis/info/malnutrition-in-women) |
| Overweight, obese | BMI 25, 30 | [WHO](https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight) |
| Asian action points | BMI 23, 27.5. Not a new definition of overweight | [WHO experts 2004](https://pubmed.ncbi.nlm.nih.gov/14726171/) |
| Weekly exercise | 150-300 min moderate, plus strength on 2 or more days | [WHO 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7719906) |

## Values we chose

These are our own judgement, kept inside or near the ranges above. Do not cite a source for the exact numbers.

| Setting | Value |
|---|---|
| Activity multipliers | 1.40 mostly sitting, 1.55 light, 1.75 moderate, 2.00 very active |
| Default cut | 300 kcal if BMI is below 30, otherwise 500 |
| Largest cut | the smaller of 500 kcal or 20% of daily calories, also for the low end of the shown range |
| Default extra to gain | 300 kcal, never more than 500 unless the minimum calories are higher |
| Gain speed goal | 0.25-0.5% of body weight a week (from a study review about bodybuilders) |
| Protein | 1.2 g per kg, or 1.6 with strength training, never above 2.0 |
| Weight used for protein at BMI 25 or more | the weight at BMI 25 for that height |
| When the target may change | after 14 days with 4 or more weigh-ins in each week |
| Loss speed goal | 0.25-0.5% of body weight a week, never more than 0.9 kg |
| Fast loss | the average of the last 7 days is 5% or more below any week in the last 6 weeks |
| Largest change | 100 kcal, at most once every 14 days. It is more only when the largest cut or the minimum calories need it, and the text then says the real amount |
| New target instead of a change | when the goal is reached or stopped, or the person saves a new weight, goal or activity |

## Safety behaviour

1. No target for anyone under 18, pregnant, breastfeeding, or with a current or past eating disorder. Sex is asked first, and only women get the pregnancy question. Someone who changes to female must answer it before saving.
2. No automatic target until the user confirms they spoke to a doctor, if they have diabetes, kidney disease or another condition, take regular medicine, follow a medical diet, or lost weight without trying.
3. Hide the protein target for kidney disease.
4. Block weight loss when the current or goal BMI is below 18.5.
5. If daily calories are already at or below the minimum, make no weight loss plan. Show maintenance and suggest a professional. If maintenance is below the minimum, show the minimum and say how much more it is.
6. Apply the minimum and maximum again after every weekly change.
7. Say "WHO Asian action point" at BMI 23. Do not call BMI 23-24.9 "overweight".
8. BMI now below 18.5: show a doctor note. A gain goal that is still below 18.5 is allowed.
9. BMI now below 16: no target and no exercise plan, and ask the person to see a doctor. A doctor's yes in the health answers does not lift this. Food log and weigh-ins stay, and the target comes back when the weight does. People with an eating disorder answer keep only the exercise plan, as before.
10. Fast loss: say to see a doctor before anything else, and never lower the target in that review. The goal and underweight stops still apply.
11. Goal reached: end the plan to lose or gain. With fewer than 4 weigh-ins in the week, the latest weight decides.

## Steps and exercise check

Checked 2026-12-23. The app screens use the safety text `EXERCISE_SAFETY` in `frontend/src/lib/terms.ts`.

| Rule | Source |
|---|---|
| Adults: 150-300 minutes of moderate movement a week, or 75-150 minutes of hard movement, or a mix. Some is better than none. Start small and add more slowly | [WHO 2020, at a glance](https://iris.who.int/server/api/core/bitstreams/faa83413-d89e-4be9-bb01-b24671aef7ca/content) |
| No step goal. The WHO advice for adults is in minutes | same |
| Do not start with a fever, chest pain, shortness of breath, or a painful or swollen muscle or joint. Ask a doctor first with a long-term illness, or when over 69 and not used to being very active. Do not hold your breath | [CDC, Growing Stronger](https://www.cdc.gov/physicalactivity/downloads/growing_stronger.pdf), an older guide written for older adults |
| Stop and rest with dizziness, chest pain, shortness of breath or nausea | [MedlinePlus](https://medlineplus.gov/ency/patientinstructions/000094.htm), written for people with heart disease |
| Get emergency help if chest pain lasts | [American Heart Association](https://www.heart.org/en/health-topics/cardiac-rehab/getting-physically-active/develop-a-physical-activity-plan-for-you), read as a search excerpt, written for heart patients |

**Eating disorder answer, current or past: no steps and no exercise check.**

- One [review of 38 studies](https://pubmed.ncbi.nlm.nih.gov/39671845/) links diet and fitness apps to disordered eating and compulsive exercise. Some people felt guilt and pressure to meet goals.
- One [review of 27 studies](https://pubmed.ncbi.nlm.nih.gov/40640999/) found the same kind of link for trackers, but experiments did not show it.
- Neither review proves that tracking causes harm. A [small study of 30 patients](https://pubmed.ncbi.nlm.nih.gov/36006603/) had mixed results.
- We read only the summaries. Hiding both features is our own careful choice, not an official rule.

Our own choices: clear some space first, no streaks, no "burn it off" text, no calories from steps or reps, and the camera never says that a movement is safe.

## Points and rewards

Added 2026-12-24. **The numbers are our own careful choice.** No source gives a safe number of points, and no health professional has checked them.

| Rule | Why |
|---|---|
| At most 20 points a day | More exercise on one day gives nothing extra, so points do not push anyone to overdo it |
| At most 100 points a week | Five full days fill a week, so two days can be for rest |
| No streaks, and no points lost for a day off | Nobody should train when sick, hurt or tired to save a number |
| Nothing for weight, weight change, food or calories | Money must never be a reason to eat less or lose weight fast |
| Closed when the health answers close steps and the exercise check | The same careful choice as above, for example with a current or past eating disorder |

The [CDC page for adults](https://www.cdc.gov/physical-activity-basics/guidelines/adults.html) asks for 150 minutes of moderate activity a week and 2 days of muscle strengthening. It says the time can be spread over the week, and gives 30 minutes on 5 days as an example. This fits a week that is full after five days, but it is not a source for our limits. The page does not speak about rest days. It was read through a tool on 2026-12-24.

20 points are not a health goal, and a day with fewer points is not a bad day.

## Warning text

> Evexia gives estimates for healthy adults 18 and older. It is not medical advice. Do not use it to lose weight if you are pregnant, breastfeeding, or have or had an eating disorder. Talk to a doctor first if you have diabetes, kidney disease or another health condition, take regular medicine, follow a special diet, or lost weight without trying. If you use insulin or diabetes pills, eating less can make your blood sugar too low. Stop and get medical help if you feel faint, confused or unwell.

## Not confirmed

- How accurate the calorie formula is for Filipinos.
- An official weekly gain rate for ordinary adults.
- A WHO or FNRI minimum for daily calories.
- An official safety text made for squats, push-ups and planks at home by healthy adults. We joined general advice.
- How accurate the step counts, rep counts and plank times are in this app.
- How many weigh-ins are needed before changing a target.
- The CDC wording was read through a tool. Check it in a browser before showing it to users.
