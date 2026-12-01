# Startet die lokale Testumgebung unter Windows: Mailpit (Postfach), Backend (8090) und Web (5173).
# Aufruf im Repo-Ordner:  powershell -ExecutionPolicy Bypass -File tools\start-local.ps1
# Mails ansehen: http://127.0.0.1:8025   App: http://127.0.0.1:5173
param(
  [string]$Mailpit = (Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) 'mailpit\mailpit.exe')
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$py = Join-Path $repo 'server\.venv\Scripts\python.exe'
if (-not (Test-Path $py)) { throw "Python-Umgebung fehlt: cd server; python -m venv .venv; .venv\Scripts\python -m pip install -e "".[dev]""" }

function Find-Proc([string]$like) {
  Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine -like $like }
}

# 1. Mailpit: fängt alle Mails ab, nichts geht nach außen
if (Test-Path $Mailpit) {
  if (-not (Find-Proc '*mailpit.exe*')) {
    $db = Join-Path (Split-Path $Mailpit) 'mailpit.db'
    Start-Process -WindowStyle Hidden -FilePath $Mailpit -ArgumentList '--listen', '127.0.0.1:8025', '--smtp', '127.0.0.1:1025', '--database', $db
  }
  $env:MAIL_BACKEND = 'smtp'
  $env:SMTP_HOST = '127.0.0.1'
  $env:SMTP_PORT = '1025'
  $env:SMTP_SECURITY = 'none'
  $env:MAIL_FROM = 'LernSelf <noreply@lernself.local>'
} else {
  Write-Host "Mailpit nicht gefunden ($Mailpit). Mails stehen dann nur im Server-Log."
}
$env:PUBLIC_URL = 'http://127.0.0.1:5173'

# Kern-Inhalte: cn-math-taxonomy (editions/cn/packs) zusätzlich zum eigenen Paket. Nur ohne Kommerzmodus,
# weil die Lizenz (CC BY-NC 4.0) kommerzielle Nutzung ohne Zustimmung des Autors nicht erlaubt.
$env:LERNSELF_PACKS_DIR = (Join-Path $repo 'content\packs') + ';' + (Join-Path $repo 'editions\cn\packs')
$env:LERNSELF_COMMERCIAL = 'false'

# 2. Backend neu starten (damit die Einstellungen gelten)
Find-Proc "*$repo*" | Where-Object { $_.Name -eq 'python.exe' -and $_.CommandLine -like '*-m lernself*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Process -WindowStyle Hidden -FilePath $py -ArgumentList '-m', 'lernself' -WorkingDirectory (Join-Path $repo 'server') `
  -RedirectStandardOutput (Join-Path $repo 'server.log') -RedirectStandardError (Join-Path $repo 'server.err.log')

# 3. Web (Vite), falls noch nicht gestartet
$web = Join-Path $repo 'web'
if (-not (Find-Proc "*$web*vite*")) {
  Start-Process -WindowStyle Hidden -FilePath 'cmd.exe' -ArgumentList '/c', 'npm run dev -- --host 127.0.0.1' -WorkingDirectory $web `
    -RedirectStandardOutput (Join-Path $repo 'web.log') -RedirectStandardError (Join-Path $repo 'web.err.log')
}

Start-Sleep -Seconds 6
foreach ($u in 'http://127.0.0.1:8090/api/health', 'http://127.0.0.1:5173/', 'http://127.0.0.1:8025/') {
  try { $c = (Invoke-WebRequest -UseBasicParsing $u -TimeoutSec 5).StatusCode } catch { $c = 'nicht erreichbar' }
  Write-Host "$u  $c"
}
