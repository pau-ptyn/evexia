# Try Evexia on your phone

For Windows and an Android phone with Android 8 or newer. Everything here is free. **If any site or app asks for a card, stop.**

- **Way A:** by USB cable. Your laptop runs the server. You can do this now.
- **Way B:** over the internet. Only after [going-live.md](going-live.md) is done.

Never put a password, key or invite code in a chat, a picture or a file of this project.

## Way A: by USB cable

You need the phone, a USB cable that can also move files, and an app file that talks to your laptop. Make it in the `mobile` folder: `powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1 -ApiUrl http://localhost:8000 -Test`. The file is `mobile\dist\Evexia-<version>-emulator.apk`.

### 1. Prepare the phone (only once)

1. Open **Settings > About phone**. On Samsung, also open **Software information**.
2. Tap **Build number** 7 times. The phone says that you are a developer.
3. Search in Settings for **USB debugging** and turn it on.
4. Connect the phone to the laptop. Unlock it. When it asks **Allow USB debugging?**, tap **Allow**.

### 2. Start the server on the laptop

1. Open the `evexia` folder in File Explorer. Click the address bar at the top, type `powershell` and press Enter. A blue or black window opens. This is **window 1**. Always use a new window, never the one from going-live.md.
2. Paste these lines and press Enter. They prepare the database on your laptop. It is safe to run them again.

   ```powershell
   cd backend
   .venv\Scripts\alembic.exe upgrade head
   .venv\Scripts\python.exe -m app.foods.seed
   .venv\Scripts\python.exe -m app.exercise.seed
   ```

   You should see `693 foods are in the table`. The first line may print nothing.
3. Make an invite code for your account. Skip this if you already have an account on this laptop.

   ```powershell
   .venv\Scripts\python.exe -m app.auth.cli invite
   ```

4. Start the server:

   ```powershell
   .venv\Scripts\uvicorn.exe app.main:app
   ```

   Wait for `Uvicorn running on http://127.0.0.1:8000`. **Leave this window open.** To stop the server later, press Ctrl+C.
5. Check it: open http://localhost:8000/api/health on the laptop. You should see `{"ok":true}`.

If a line says that a file in `.venv` was not found, do "Run it on a computer" in the [README](../README.md) first.

### 3. Put the app on the phone

1. Open a second window in the `evexia` folder, in the same way. This is **window 2**.
2. Look for the phone:

   ```powershell
   $adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
   & $adb devices
   ```

   You should see one line that ends in `device`.
3. Install the app, then connect it to the laptop:

   ```powershell
   & $adb -d install -r (Get-Item mobile\dist\Evexia-*-emulator.apk).FullName
   & $adb -d reverse tcp:8000 tcp:8000
   ```

   The first line should end with `Success`.
4. Open **Evexia** on the phone. Tap **Get started** and make an account with your invite code.

**Each time you take the cable out and put it back, run the `reverse` line again.** In a new window, run the `$adb = ...` line first.

### If something goes wrong

| What you see | What to do |
|---|---|
| No phone in the list | Unlock the phone. Try another cable or USB port. Choose "File transfer" on the phone. Some phones need a USB driver from their maker |
| `unauthorized` | Unlock the phone and tap **Allow**. If nothing shows, take the cable out and put it back |
| Install is blocked | Look at the phone for a question. Some brands also need "Install via USB" in Developer options |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | Another version of Evexia is on the phone. Remove it, then install again. Steps on the phone that were not saved to your account are lost |
| "You are offline, or Evexia cannot be reached" | Is window 1 still running? Is the cable in? Run the `reverse` line again |

## Way B: when Evexia is online

Your account from way A is only on the laptop. Make a new one with a new invite code from [going-live.md](going-live.md), step 8.

**In the browser.** Open the Vercel address in Chrome on the phone. Everything works there except counting steps. The first exercise check downloads about 10 MB, so use Wi-Fi.

**In the app.** The file from way A only talks to your laptop. Build a new one with your real Render address:

1. Connect the phone by cable, and close the Android emulator if it is open. This time you do not need the server or the `reverse` line.
2. Open a window in the `evexia` folder and run this. Change the address if yours is different. The build is heavy work, so close other programs first.

   ```powershell
   cd mobile
   powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1 -ApiUrl https://evexia-api.onrender.com -Test -Install
   ```

3. Take the cable out. The app now works over Wi-Fi and mobile data. After a quiet time, the first try can take about a minute.

The new file is `mobile\dist\Evexia-<version>-phone.apk`. The older file is deleted. To go back to way A, build again with `-ApiUrl http://localhost:8000`.

This is a test version and needs no key. For a version for other people, **only you** make the signing key. Follow "Make a release" in [mobile/README.md](../mobile/README.md). Remove the test version from the phone before you install the real one.

## Test list

Write down what happened, also when it is wrong. The limits in the camera check were not tested on real people yet, so your notes help. Stop if something hurts.

For way A you can take the cable out during a test. The counting is done on the phone. To save, put the cable back, run the `reverse` line, and open the app or press **Save** again. Do not close the app before you save an exercise check.

### Steps

First: **Settings > Steps > Turn on**. Allow physical activity and notifications. A notification says "Evexia is counting your steps".

| Test | How | Good result |
|---|---|---|
| 1. 100 steps | Write down "Steps today" on the Today page. Walk and count 100 steps without stopping. Wait one minute, then look again | About 90 to 110 more. This range is our guess, not a rule |
| 2. Screen off | Write down the number. Turn the screen off, put the phone in your pocket and walk 100 steps. Open Evexia | Also about 100 more. It can take a minute |
| 3. Restart | Write down the number. Restart the phone and unlock it. Do **not** open Evexia. Wait for the notification, then walk 50 steps. Then open Evexia | The old number is still there, with about 50 more |

- No steps at all? The page may say that the phone has no step sensor. That is a correct answer, not an error.
- Counting stops after some time? Look in the phone's battery settings for Evexia and choose "Unrestricted" or "No limits". Write down your phone model.

### Exercise check

On the Today page, tap **Check an exercise with the camera**. Lean the phone on something steady, with the screen facing you. Step back about 2 metres, in a bright room. After you press Start, you have 5 seconds to get ready. Your whole body must be in the picture.

Look at the number **before** you walk back to the phone.

| Test | How | Good result |
|---|---|---|
| 4. 10 squats | Stand up straight first. Go down slowly until your knees bend about 90 degrees, then stand up straight | 10. Write down the real number if it is 9 or 11 |
| 5. 10 push-ups | Turn your side to the phone. Bend your arms to about 90 degrees, then make them straight | 10 |
| 6. Plank, with knees down on purpose | Side to the phone. Hold for 20 seconds. Then put your knees on the floor for 10 seconds. Then lift them for 10 seconds | The time runs, **stops** while your knees are down, then goes on. About 30 seconds in total. It says "Paused. Lift your knees, or rest" or another "Paused" message |
| 7. Side plank | Chest to the phone. Hold for 15 seconds, then put your hip on the floor | The time runs, then stops when your hip is down |

After each one, tap **Finish** and then **Save**. The result must show on the Today page. It must not mark your workout as done.

The most important mistake to find: does the time still run while your knees or hip are on the floor?

### Food photo

8. On the Today page, tap **Take a food photo**. The first time, Evexia asks if it may send your food to Google. Google may use the photo to improve its products, so take a photo with only food, no people or papers.
9. Take the photo from above, with the whole plate in it. Tap **Read this photo**. It can take up to 30 seconds.
10. Check each food and the grams, fix what is wrong, and save. The meal must show on the Today page.

The laptop needs internet and your own Gemini key in `.env` for this. Without a key, only **Search for a food instead** works. You have 10 reads a day.

### What to write down

- Phone model and Android version
- The number of the test, what you counted and what Evexia showed
- The exact words of an error. If you take a picture of it, check that no email or code is in it

## When you are done

1. Turn step counting off in **Settings > Steps**, if you do not want it.
2. In window 1, press Ctrl+C.
3. Turn **USB debugging** off on the phone.
