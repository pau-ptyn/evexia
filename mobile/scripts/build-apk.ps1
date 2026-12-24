# Builds the Android app: dist\Evexia-<version>.apk
# The version comes from frontend\package.json. Raise it first. Older APK files in dist are deleted.
#
#   Release:  powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1 -ApiUrl https://your-server
#   Test:     powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1 -ApiUrl http://localhost:8000 -Test
#   Add -Install to put it on the running emulator or the connected phone.
#
# A release is signed with your own key. Its place and password come from environment variables, or
# from the file mobile\.env.signing, which git ignores. See README.md.
param([string]$ApiUrl, [switch]$Test, [switch]$Install)
$ErrorActionPreference = 'Stop'
$mobile = Split-Path $PSScriptRoot -Parent
$android = Join-Path $mobile 'android'

# Everything is checked first, so a mistake shows now and not after a long build.
if (-not $ApiUrl) { throw 'Give the address of the Evexia server, such as: -ApiUrl https://your-server' }
$url = $ApiUrl -as [uri]
if (-not $url -or -not $url.IsAbsoluteUri -or $url.Scheme -notin 'http', 'https' -or $url.UserInfo -or $url.PathAndQuery -ne '/' -or $url.Fragment) {
  throw "-ApiUrl must be only the server address, such as https://your-server, without /api. You gave: $ApiUrl"
}
if ($url.Scheme -ne 'https') {
  if (-not $Test) { throw 'A release needs an https address. For a test version, add -Test.' }
  if ($url.Host -ne 'localhost') { throw 'A test version can use http only with localhost. Any other server needs https.' }
}

if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" }
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr' }
if (-not (Test-Path "$env:JAVA_HOME\bin\java.exe")) { throw "Java was not found in $env:JAVA_HOME. Install Android Studio, or set JAVA_HOME." }
if (-not (Test-Path "$env:ANDROID_HOME\platform-tools\adb.exe")) { throw "The Android SDK was not found in $env:ANDROID_HOME. Install it with Android Studio, or set ANDROID_HOME." }
foreach ($folder in $mobile, (Join-Path $mobile '..\frontend')) {
  if (-not (Test-Path "$folder\node_modules")) { throw "Run 'npm ci' in $([IO.Path]::GetFullPath($folder)) first." }
}

$names = 'EVEXIA_KEYSTORE', 'EVEXIA_KEYSTORE_PASSWORD'
$before = @{}
foreach ($name in $names + 'VITE_API_URL') { $before[$name] = [Environment]::GetEnvironmentVariable($name) }
Push-Location $mobile
try {
  if (-not $Test) {
    $file = Join-Path $mobile '.env.signing'
    if (Test-Path $file) {
      foreach ($line in Get-Content $file -Encoding UTF8) {
        $name, $value = $line -split '=', 2
        if ($name -in $names -and $value -and -not $before[$name]) { [Environment]::SetEnvironmentVariable($name, $value) }
      }
    }
    foreach ($name in $names) {
      if (-not [Environment]::GetEnvironmentVariable($name)) { throw "$name is not set. A release needs your signing key: see 'Make a release' in mobile\README.md." }
    }
    if (-not (Test-Path $env:EVEXIA_KEYSTORE -PathType Leaf)) { throw "The keystore was not found: $env:EVEXIA_KEYSTORE" }
    $keystore = (Resolve-Path $env:EVEXIA_KEYSTORE).ProviderPath
    & "$env:JAVA_HOME\bin\keytool.exe" -list -keystore $keystore -storepass:env EVEXIA_KEYSTORE_PASSWORD -alias evexia | Out-Null
    if ($LASTEXITCODE) { throw "The keystore could not be opened. Check the password, and that the key is named 'evexia'." }
    $tools = Get-ChildItem "$env:ANDROID_HOME\build-tools" -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' } |
      Sort-Object { [version]$_.Name } | Select-Object -Last 1 -ExpandProperty FullName
    if (-not $tools) { throw 'The Android SDK build tools are missing. Install them with Android Studio.' }
  }

  $env:VITE_API_URL = $url.GetLeftPart('Authority')
  npm.cmd run sync
  if ($LASTEXITCODE) { throw 'Building the web files or cap sync failed' }

  # No daemon: Gradle would otherwise keep a lot of memory after the build.
  $kind = if ($Test) { 'debug' } else { 'release' }
  Set-Location $android
  .\gradlew.bat "assemble$kind" --console=plain --no-daemon
  if ($LASTEXITCODE) { throw 'The Android build failed' }

  $output = "$android\app\build\outputs\apk\$kind"
  $built = (Get-Content "$output\output-metadata.json" -Raw | ConvertFrom-Json).elements[0]
  New-Item -ItemType Directory -Force "$mobile\dist" | Out-Null
  if ($Test) {
    # "phone" uses a server on the internet. "emulator" needs the server on this computer.
    $for = if ($url.Host -eq 'localhost') { 'emulator' } else { 'phone' }
    $apk = "$mobile\dist\Evexia-$($built.versionName)-$for.apk"
    Copy-Item "$output\$($built.outputFile)" $apk -Force
  } else {
    # Signed here and not by Gradle, so the password never gets into the build files.
    $apk = "$mobile\dist\Evexia-$($built.versionName).apk"
    $aligned = "$output\aligned.apk"
    & "$tools\zipalign.exe" -f -P 16 4 "$output\$($built.outputFile)" $aligned
    if ($LASTEXITCODE) { throw 'zipalign failed' }
    & "$tools\apksigner.bat" sign --ks $keystore --ks-key-alias evexia --ks-pass env:EVEXIA_KEYSTORE_PASSWORD --v4-signing-enabled false --out $apk $aligned
    if ($LASTEXITCODE) { throw 'Signing failed' }
    & "$tools\apksigner.bat" verify $apk
    if ($LASTEXITCODE) { throw 'The signature is not valid' }
  }
  # Only the newest file stays, so nobody installs an old one by mistake.
  Get-ChildItem "$mobile\dist" -Filter 'Evexia-*.apk' | Where-Object { $_.FullName -ne (Get-Item $apk).FullName } | Remove-Item
  "APK ready: $apk ($([math]::Round((Get-Item $apk).Length / 1MB, 1)) MB)"
  if ($Install) {
    & "$env:ANDROID_HOME\platform-tools\adb.exe" install -r $apk
    if ($LASTEXITCODE) { throw 'Installing failed. If a version with another signature is installed, remove it first; this signs you out.' }
  }
} finally {
  Pop-Location
  foreach ($name in $before.Keys) { [Environment]::SetEnvironmentVariable($name, $before[$name]) }
}
