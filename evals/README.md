# Accuracy tests

How well does Evexia read a meal? Three separate sets, never one combined score. They run the app's own prompt, food matching, ranges and "please check" rules.

| Set | What it tests | Tuning | Final |
|---|---|---|---|
| `text` | Typed meals in English and Taglish, written by us | 30 | 30 |
| `filipino` | Naming Filipino dishes in photos from Wikimedia Commons | 25 | 37 |
| `n5k` | Grams, calories and protein of weighed meals from Nutrition5k | 25 | 35 |

The lists are fixed in `data/`. The tuning part is for improving the app. The final part is run once, after the owner approves it. Final Nutrition5k meals come only from its official test split. **No final scores exist yet.**

## Run it

From the repo root, with the backend's Python and a filled food table:

```
python evals/run.py --set text --part tuning          # saved answers, no network
python evals/run.py --set n5k --part tuning --show    # every meal
python evals/run.py --set n5k --part tuning --widen 0.4
python evals/download.py                              # photos, only needed for a live run
python evals/run.py --set text --part tuning --live   # ask Google for missing answers
python -m pytest evals/tests -q
```

A live run sends under 10 requests a minute, at most 170 a day, saves after every answer and continues where it stopped. The final part also needs `--owner-approved`. If the app's prompt changes, move the old answer file away before a live run.

## Tuning results, 2026-12-23

**These are not final scores.** Gemini 3.5 Flash Lite, prompt `6b5ea6c8`, `grams_widen` 0.25, 627 foods, 340 of them with embeddings. Brackets are 95% intervals. Before the user corrects anything.

| Reading and matching | Typed (30 entries) | Filipino photos (25) |
|---|---|---|
| Main dish suggested right | 27 of 28 (82-99%) | **15 of 25 (41-77%)** |
| Main dish suggested or in the choices | 28 of 28 (88-100%) | 21 of 25 (65-94%) |
| Foods found | 58 of 59 | 20 of 32 (45-77%) |
| Extra foods | 1 of 59 | 12 of 42 (17-44%) |
| Marked "please check" | 32 of 59 (42-66%) | 36 of 42 (72-93%) |
| Marks that were deserved | 3 of 32 (3-24%) | 13 of 36 (22-52%) |
| **Wrong and not marked** | 0 of 59 (0-6%) | 0 of 42 (0-8%) |

| Weighed meals (25) | Average error | Too high or low | True value inside our range | Typical range width |
|---|---|---|---|---|
| Grams | 33% (24-41%) | -31% | 21 of 25 (65-94%) | 122% |
| Calories | 28% (21-36%), 108 kcal | -10% | 23 of 25 (75-98%) | 129% |
| Protein | 32% (25-39%), 9 g | -20% | 21 of 25 (65-94%) | 131% |
| Baseline: calories | 27% (21-34%), 105 kcal | -6% | gives no range | |
| Baseline: protein | 35% (26-46%), 10 g | -18% | gives no range | |

- The baseline asks the model for total calories and protein of the same photo. **We found no difference in accuracy**: our calorie error is 3 kcal larger per meal (from 34 smaller to 44 larger). What our way adds is a source for each number and a range.
- The ranges are often right partly because they are very wide. A 400 kcal meal is typically shown as about 200 to 700.
- Nothing wrong went unmarked, but most lines are marked, so the mark says little.
- Typed meals: 12% average calorie error (6-19%, 25 meals), measured against our own food table, so it does not test whether the table is right.

### Second round: typed meals after the fixes, same day

Prompt `aa0dda1a`, 692 foods, all with embeddings. 29 of 30 entries were answered; Google was busy for one. The first answers are kept in `answers/first-prompt/`.

| Typed meals | First round | Second round |
|---|---|---|
| Main dish suggested right, when in our table | 27 of 28 | 27 of 27 (88-100%) |
| Foods found | 58 of 59 | 56 of 57 (91-100%) |
| Marked "please check" | 32 of 59 | 11 of 56 (11-32%) |
| Marks that were deserved | 3 of 32 | 1 of 11 (2-38%) |
| Wrong and not marked | 0 of 59 | 0 of 56 (0-6%) |
| Average calorie error, against our own table | 12% | 9% (5-15%) |

- These are the same entries we used to find the problems, so an improvement is expected and **does not prove** the app does as well on new meals. Only the final part can show that.
- Filipino photos were finished on the next day, see below. The weighed meal results above are from the first prompt.
- Four answers in `data/` said "not in our table" for foods that were added later: bagoong and green salad (tuning), papaitan and kikiam (final). They now name the new food. Without this, bagoong would count as one wrong, unmarked food. No final entry has been sent to the model.

### Photos with the current prompt, finished 2026-12-24

All 25 photos were read with the current prompt `aa0dda1a`: 10 on 2026-12-23 and 15 on 2026-12-24, because our own limit is 170 requests a day.

| Filipino photos (the same 25) | First prompt | Current prompt |
|---|---|---|
| Main dish suggested right | 15 of 25 (41-77%) | **16 of 25 (45-80%)** |
| Right dish suggested or in the choices, with today's matching | 22 of 25 (70-96%) | 20 of 25 (61-91%) |
| Foods found | 20 of 32 (45-77%) | 20 of 32 (45-77%) |
| Extra foods | 12 of 42 | 11 of 36 (18-47%) |
| Marked "please check" | 36 of 42 | 33 of 36 (78-97%) |
| Wrong and not marked | 0 of 42 lines (0-8%) | 0 of 36 lines (0-10%) |

- **The new prompt did not make naming better.** One more main dish is right and the right dish is in the choices two times less. Both differences are too small to mean anything with 25 photos.
- Most mistakes are the model naming a dish that looks similar: red stews for each other (f04, f08), Bicol express as curry or sisig (f03, f24), turon as lumpia (f16), kutsinta as maja blanca (f18). Matching cannot repair a wrong name; it can only offer the right dish in the choices.
- Fix 1: a food that shares only the way of cooking is no longer suggested. Found on f10, where ginisang dilis (anchovies) became pancit canton. It now suggests canned anchovies, which is still counted as wrong.
- Fix 2: the choices also offer other versions of the model's other names, for example kaldereta with another meat. Found on f08. It put the right dish in the choices for the first prompt's answer, but not for the current prompt's.
- Both fixes were replayed on the tuning answers saved at that time: 25 + 10 photos, 29 typed meals and 25 weighed meals. Typed results did not change. Weighed meals: calorie error 100 to 99 kcal (26%), no real difference. They were found on these same photos, so this does not prove they help on new ones.
- The weighed meals still use the first prompt's answers. With today's food table they give 26% (20-32%) calorie error, 30% (23-37%) protein error and 33% (24-41%) gram error. Grams are still 31% too low.

### Typed amounts from our own portion table, 2026-12-24

For "1 cup kanin" or "2 pcs turon" the code now uses the weight in our portion table instead of the AI's guess. Typed grams always win, and an unclear amount keeps the AI's range. The same 29 saved answers were scored again with 693 foods. No new requests were sent.

| Typed meals | Before | After |
|---|---|---|
| Household amounts: average error | 6% | 2% |
| Calories for each meal: average error | 9% | 4% (1-7%) |
| Protein for each meal: average error | 11% | 6% (1-12%) |
| True calories inside our range | 22 of 24 | 24 of 24 |

**This does not show that we match a real scale.** The "true" weights come from the same portion table, and we saw these meals while writing the code. It only shows that the app now follows its own table.

## How it is scored

- A line is right when the suggested food is one of the right foods in `data/`. A wrongly named dish counts as one missed food and one extra food.
- Garnishes are optional: right if read, not missed if left out.
- Error as % is the average error divided by the average true value. Intervals: Wilson for shares, bootstrap over whole meals for errors. Lines in one meal are related, so the intervals for lines are a little too narrow.
- Three tuning photo labels were completed after we saw the answers, because the photo really showed the food: rice under the egg (f22), milk (f15) and a cup of liquid (f03). This moved right lines from 26 to 29 of 42 and did not change the main dish result.

## Limits

- **Calorie accuracy for Filipino meals was not measured.** The Filipino photos have no weights, so they test names only.
- Nutrition5k is United States cafeteria food, photographed from above by a fixed camera. Phone photos may do better or worse. We used only meals of 150 g or more.
- Commons photos are often clear, single dishes, and the model may have seen them in training. We checked each label by eye against the photo and its title, but nobody tasted the food.
- We wrote the typed entries ourselves, and household amounts ("1 cup") use our table's portions as the truth. Real users will write less clearly.
- The samples are small. The food table was still changing on the day of the run, so a replay can give slightly different numbers.

## Credits

- **Nutrition5k**, Google Research, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): Thames et al., "Nutrition5k: Towards Automatic Nutritional Understanding of Generic Food", CVPR 2021. https://github.com/google-research-datasets/Nutrition5k
- **Wikimedia Commons**: title, author, licence and page of every photo are in `data/filipino.json`. Photos are not stored in this repo.
