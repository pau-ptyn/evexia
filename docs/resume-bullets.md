# Resume bullets

Evexia is not live yet. Do not write "launched", "in production" or a number of users. Items marked **[not final]** are practice results and must be replaced after the final accuracy test.

- Built Evexia, a food and exercise app for adults, with React, TypeScript, FastAPI and Postgres. An Android version made with Capacitor is being tested.
- Designed the AI part so that Gemini only names foods and guesses grams. A table of 692 foods and tested code calculate calories and protein as ranges, so each number has a source.
- Made repeatable accuracy tests with three separate data sets and a held-back final set. In practice runs, the average calorie error was 28% on 25 weighed meals, about the same as asking the AI directly (27%), and the main dish was right in 15 of 25 Filipino food photos **[not final]**.
- Wrote safety rules in code, with sources, for age, pregnancy, eating disorders, health conditions, low weight and minimum calories. No health professional has reviewed them.
- Wrote timed jobs for reminders, weekly target reviews and new exercise plans, built so that a repeated run does not send the same message twice. They are tested, but not running for real users yet.

## Before using these

- Replace every number marked **[not final]**, or keep the words "in practice runs".
- Say that calorie accuracy for Filipino meals was not measured if someone asks about accuracy.
- Change "is being tested" only after the Android app is finished.
