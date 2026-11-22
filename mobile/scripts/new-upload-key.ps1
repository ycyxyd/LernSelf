<#
  Upload-Schlüssel für Google Play erzeugen (einmalig).

  Legt den Schlüssel AUSSERHALB des Repos ab und schreibt mobile/android/keystore.properties,
  damit release-android.ps1 damit signiert. Google Play signiert die App danach mit dem eigenen
  App-Signaturschlüssel (Play App Signing); ging der Upload-Schlüssel verloren, kann man ihn in der
  Play Console zurücksetzen lassen. Trotzdem: Ordner sichern (Passwort-Manager + Backup).

  Beispiel:  .\mobile\scripts\new-upload-key.ps1 -Owner "Dong Yang" -Country DE
#>
param(
  [string]$Owner = "LernSelf",
  [string]$Country = "DE",
  [string]$OutDir = ""
)
# Nicht "Stop": Java, Gradle und npm schreiben Hinweise nach stderr. Fehler werden über $LASTEXITCODE geprüft.
$ErrorActionPreference = "Continue"
. "$PSScriptRoot\common.ps1"
Use-AndroidToolchain
$root = Resolve-Path "$PSScriptRoot\..\.."
if (-not $OutDir) { $OutDir = Join-Path (Split-Path $root -Parent) "lernself-signing" }
New-Item -ItemType Directory -Force $OutDir -ErrorAction Stop | Out-Null
$jks = Join-Path $OutDir "lernself-upload.jks"
if (Test-Path $jks) { throw "Es gibt schon einen Schlüssel: $jks. Nicht überschreiben." }

$chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"
$bytes = New-Object byte[] 28
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$password = -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })

& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v -storetype PKCS12 -keystore $jks -alias upload `
  -keyalg RSA -keysize 4096 -validity 10000 -storepass $password -keypass $password `
  -dname "CN=$Owner, O=LernSelf, C=$Country"
if ($LASTEXITCODE -ne 0) { throw "keytool ist fehlgeschlagen" }

$props = @"
storeFile=$($jks -replace '\\','/')
storePassword=$password
keyAlias=upload
keyPassword=$password
"@
Set-Content -Path (Join-Path $OutDir "keystore.properties") -Value $props -Encoding ASCII
Set-Content -Path "$root\mobile\android\keystore.properties" -Value $props -Encoding ASCII

& "$env:JAVA_HOME\bin\keytool.exe" -list -v -keystore $jks -storepass $password | Select-String "SHA256:" |
  Out-File (Join-Path $OutDir "upload-certificate-fingerprint.txt")
Write-Host ""
Write-Host "Upload-Schlüssel: $jks"
Write-Host "Passwort steht in: $(Join-Path $OutDir 'keystore.properties')"
Write-Host "Diesen Ordner sichern und das Passwort in einen Passwort-Manager übernehmen."
