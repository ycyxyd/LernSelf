<#
  Signiertes Android-Paket bauen: AAB für Google Play und APK zum direkten Installieren.

  Beispiel:
    .\mobile\scripts\release-android.ps1 -ApiBase https://lernen.example.de -VersionName 1.0.0 -VersionCode 1

  -ApiBase      Adresse des LernSelf-Servers (https). Wird fest in die App eingebaut;
                die Servereinstellungen sind dann in der App ausgeblendet.
  -VersionCode  Muss bei jedem Upload zu Google Play größer werden.
  -AppId        Paketname, Standard com.lernself.app. Nach dem ersten Upload nicht mehr ändern.
  -AllowNoServer  Nur zum Testen: ohne feste Serveradresse bauen (die App fragt dann beim Start).

  Ausgabe: release\android\
#>
param(
  [string]$ApiBase = "",
  [string]$VersionName = "1.0.0",
  [int]$VersionCode = 1,
  [string]$AppId = "",
  [switch]$AllowNoServer
)
# Nicht "Stop": Java, Gradle und npm schreiben Hinweise nach stderr. Fehler werden über $LASTEXITCODE geprüft.
$ErrorActionPreference = "Continue"
. "$PSScriptRoot\common.ps1"
$root = (Resolve-Path "$PSScriptRoot\..\..").Path

if (-not $ApiBase -and -not $AllowNoServer) {
  throw "Bitte -ApiBase https://dein-server angeben (oder -AllowNoServer für einen Testbuild)."
}
if ($ApiBase -and -not $ApiBase.StartsWith("https://")) { throw "-ApiBase muss mit https:// beginnen." }
if (-not (Test-Path "$root\mobile\android\keystore.properties") -and -not $env:LERNSELF_KEYSTORE) {
  throw "Kein Signaturschlüssel. Einmalig .\mobile\scripts\new-upload-key.ps1 ausführen."
}

Use-AndroidToolchain
$env:VITE_API_BASE = $ApiBase
$env:LERNSELF_VERSION_NAME = $VersionName
$env:LERNSELF_VERSION_CODE = "$VersionCode"
if ($AppId) { $env:LERNSELF_APP_ID = $AppId }

Push-Location "$root\web"
try {
  if (-not (Test-Path node_modules)) { npm.cmd ci --no-audit --no-fund; if ($LASTEXITCODE) { throw "npm ci (web)" } }
  npm.cmd run build; if ($LASTEXITCODE) { throw "Web-Build fehlgeschlagen" }
} finally { Pop-Location }

Push-Location "$root\mobile"
try {
  if (-not (Test-Path node_modules)) { npm.cmd ci --no-audit --no-fund; if ($LASTEXITCODE) { throw "npm ci (mobile)" } }
  npx.cmd cap sync android; if ($LASTEXITCODE) { throw "cap sync fehlgeschlagen" }
} finally { Pop-Location }

Push-Location "$root\mobile\android"
try {
  .\gradlew.bat clean bundleRelease assembleRelease --no-daemon
  if ($LASTEXITCODE) { throw "Gradle-Build fehlgeschlagen" }
} finally { Pop-Location }

$out = "$root\release\android"
New-Item -ItemType Directory -Force $out -ErrorAction Stop | Out-Null
$name = "lernself-$VersionName-$VersionCode"
if (-not $ApiBase) { $name += "-noserver" }
Copy-Item "$root\mobile\android\app\build\outputs\bundle\release\app-release.aab" "$out\$name.aab" -Force -ErrorAction Stop
Copy-Item "$root\mobile\android\app\build\outputs\apk\release\app-release.apk" "$out\$name.apk" -Force -ErrorAction Stop
Get-FileHash "$out\$name.aab", "$out\$name.apk" -Algorithm SHA256 | Format-Table -AutoSize
Write-Host "Fertig: $out"
