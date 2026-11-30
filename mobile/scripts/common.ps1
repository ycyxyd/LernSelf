# Gemeinsame Helfer für die Windows-Skripte: JDK 21+ und Android SDK finden.
function Find-JdkCompatible {
  $candidates = @()
  if ($env:JAVA_HOME) { $candidates += $env:JAVA_HOME }
  $root = Resolve-Path "$PSScriptRoot\..\.."
  $candidates += Get-ChildItem "$root\..\_tools" -Directory -Filter "jdk-*" -ErrorAction SilentlyContinue | ForEach-Object FullName
  $candidates += Get-ChildItem "C:\Program Files\Eclipse Adoptium" -Directory -Filter "jdk-*" -ErrorAction SilentlyContinue | ForEach-Object FullName
  $candidates += Get-ChildItem "C:\Program Files\Microsoft" -Directory -Filter "jdk-*" -ErrorAction SilentlyContinue | ForEach-Object FullName
  $candidates += Get-ChildItem "C:\Program Files\Java" -Directory -Filter "jdk-*" -ErrorAction SilentlyContinue | ForEach-Object FullName
  $candidates += "C:\Program Files\Android\Android Studio\jbr"
  foreach ($c in ($candidates | Select-Object -Unique)) {
    $rel = Join-Path $c "release"
    if (-not (Test-Path (Join-Path $c "bin\java.exe")) -or -not (Test-Path $rel)) { continue }
    $version = Get-Content $rel -Raw
    if ($version -match 'JAVA_VERSION="(2[1-9]|[3-9][0-9])\.') { return $c }
  }
  throw "JDK 21 oder neuer nicht gefunden. Bitte Temurin 21+ installieren (https://adoptium.net) oder JAVA_HOME auf ein kompatibles JDK setzen."
}

function Use-AndroidToolchain {
  $env:JAVA_HOME = Find-JdkCompatible
  $env:Path = "$env:JAVA_HOME\bin;$env:Path"
  if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" }
  if (-not (Test-Path "$env:ANDROID_HOME\platforms")) {
    throw "Android SDK nicht gefunden ($env:ANDROID_HOME). Android Studio installieren oder ANDROID_HOME setzen."
  }
  Write-Host "JDK: $env:JAVA_HOME"
  Write-Host "Android SDK: $env:ANDROID_HOME"
}
