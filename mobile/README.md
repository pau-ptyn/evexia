# Evexia for Android

This folder packs the screens from `../frontend` into an Android app with Capacitor. Change the screens there, not here.

You need Node 24 and Android Studio. Run every command below in PowerShell, from this `mobile` folder.
The first time, get the packages:

```powershell
npm ci
npm --prefix ../frontend ci
```

## Test version in the emulator

1. Start the emulator, and start the Evexia API on port 8000.
2. Let the emulator reach that port. Do this again each time the emulator restarts:

   ```powershell
   adb reverse tcp:8000 tcp:8000
   ```

3. Build and install:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1 -ApiUrl http://localhost:8000 -Test -Install
   ```

The file is `dist\Evexia-<version>-emulator.apk`, or `-phone.apk` when the server address is on the internet. Each build deletes the older files in `dist`. Use it only for testing. It needs no key of yours.

## Steps and camera

The `Steps` plugin in `android/app/src/main/java/com/evexia/app` counts real steps with the phone's own step sensor.

- `StepLog.java` does the sums and has no Android code. Its tests: `cd android; .\gradlew.bat testDebugUnitTest`.
- `StepService.java` keeps counting while other apps are open, with a notification that has a Stop button.
- Counting goes on after the phone restarts or the app is updated, if it was on.
- Steps are left out when we cannot know their day, for example when the phone was off over midnight.
- The numbers stay in the app's private storage. This code sends nothing.

Test steps and the camera on a real phone. Many emulators have no step sensor.
On Google Play, declare the `health` foreground service and why the app needs it.

## Make a release

### Once: make your key

Only the owner does this. The command asks for a password. Choose a long one.

```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair -v -storetype PKCS12 -keystore "$HOME\evexia-release.keystore" -alias evexia -keyalg RSA -keysize 4096 -validity 10000
```

It also asks for your name and city. Anyone who has the app can read these answers, so you can leave them empty.

Then make a file `mobile\.env.signing` with these two lines. Git ignores this file. Never share it.

```
EVEXIA_KEYSTORE=C:\Users\YOU\evexia-release.keystore
EVEXIA_KEYSTORE_PASSWORD=your password
```

You can also set two environment variables with the same names. They win over the file.

### Every release

1. Raise `version` in `frontend\package.json`, such as 1.1.0 to 1.2.0. The website and the Android app both use this number, and Settings shows it.
2. Build, with the real address of the server. It must start with `https`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1 -ApiUrl https://your-server
   ```

The signed app is `dist\Evexia-<version>.apk`. Add `-Install` to put it on a connected phone.

A test version and a release have different signatures, so one cannot replace the other. Remove the old one first.

## Do not lose the keystore

Android accepts an update only when it is signed with the same key as the installed app.

- If you lose the keystore or its password, you cannot update the app. Nobody can make the same key again. Every user must remove the app and install a new one.
- If someone else gets both, they can make a false update that phones accept.

Keep a copy of the keystore in a second safe place, such as a USB drive, and the password in a password manager. Never put them in git.
