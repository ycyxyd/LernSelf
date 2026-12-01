# E-Mail-Versand

LernSelf verschickt drei Mails: E-Mail bestätigen, Passwort zurücksetzen, Passwort geändert. Vorlagen in `server/lernself/mailer.py` (de, en, zh, Text und HTML). Versand über SMTP mit `smtplib` aus der Standardbibliothek, das funktioniert mit jedem Anbieter.

## Einstellungen (`deploy/.env`)

| Variable | Bedeutung |
|---|---|
| `MAIL_BACKEND` | `smtp` (echter Versand), `file` (je Mail eine Textdatei in `MAIL_FILE_DIR`), `log` (nur ins Server-Log, Standard) |
| `MAIL_FROM` | Absender, z. B. `LernSelf <noreply@deine-domain.de>`. Die Domain muss beim Anbieter bestätigt sein |
| `SMTP_HOST`, `SMTP_PORT` | Server und Port des Anbieters |
| `SMTP_USER`, `SMTP_PASSWORD` | Zugangsdaten (beim Anbieter meist ein eigener SMTP-Schlüssel) |
| `SMTP_SECURITY` | `starttls` (Port 587, Standard), `ssl` (Port 465), `none` (nur Mailpit auf dem eigenen Rechner). Leer: Port 465 = ssl, sonst starttls |
| `PUBLIC_URL` | Adresse der Web-App, daraus entstehen die Links in den Mails |

Test nach jeder Änderung:

```
cd server
python -m lernself mail-test deine@adresse.de
```

Der Befehl zeigt Server, Verbindungsart und Absender und meldet `gesendet` oder den Fehler.

## Entwicklung: Mailpit

[Mailpit](https://github.com/axllent/mailpit) fängt alle Mails ab und zeigt sie in einem Postfach im Browser. Nichts geht nach außen.

1. Mailpit starten (Windows: `mailpit.exe` aus den GitHub-Releases nach `D:\testProejekt\mailpit`, Prüfsumme mit dem `digest` der Release vergleichen; oder `docker run -p 8025:8025 -p 1025:1025 axllent/mailpit`). Unter Windows erledigt `tools/start-local.ps1` Start und Einstellungen.
2. Server so starten:
   ```
   MAIL_BACKEND=smtp SMTP_HOST=127.0.0.1 SMTP_PORT=1025 SMTP_SECURITY=none PUBLIC_URL=http://127.0.0.1:5173
   ```
3. Postfach: http://127.0.0.1:8025

## Betrieb: Anbieter

Entscheidung (Dezember 2026): in der Entwicklung nur Mailpit, kostenlos und lokal. Zum Start Brevo oder der Mailserver des gemieteten Servers, je nachdem, was besser zugestellt wird.


Für eine App für Kinder in Deutschland einen Anbieter mit Verarbeitung in der EU wählen und den Auftragsverarbeitungsvertrag (Art. 28 DSGVO) abschließen. Alle unten bieten SMTP; die Werte vor der Einrichtung im Konto des Anbieters prüfen.

| Anbieter | SMTP-Server | Port | Hinweis |
|---|---|---|---|
| Brevo (EU) | `smtp-relay.brevo.com` | 587 oder 465 | Login und SMTP-Schlüssel unter „SMTP & API“, kein API-Schlüssel |
| Mailjet (EU) | `in-v3.mailjet.com` | 587 | API-Key als Benutzer, Secret als Passwort |
| Amazon SES (Frankfurt) | `email-smtp.eu-central-1.amazonaws.com` | 587 | eigene SMTP-Zugangsdaten in SES erzeugen; neue Konten starten im Sandkasten |
| Postmark | `smtp.postmarkapp.com` | 587 | Server-Token als Benutzer und Passwort |
| Resend | `smtp.resend.com` | 465 | Benutzer `resend`, Passwort = API-Schlüssel |
| Gmail (nur eigene Tests) | `smtp.gmail.com` | 587 | App-Passwort, Zwei-Faktor nötig; Absender muss die Gmail-Adresse sein. Nicht für den Betrieb |

## DNS der Absender-Domain

Ohne diese Einträge landen Mails oft im Spam oder werden abgelehnt (Gmail und Yahoo verlangen mindestens SPF oder DKIM).

1. **SPF**: TXT-Eintrag auf der Domain, z. B. `v=spf1 include:<Wert des Anbieters> ~all`. Nur einen SPF-Eintrag pro Domain.
2. **DKIM**: die Schlüssel, die der Anbieter anzeigt, als CNAME- oder TXT-Einträge anlegen.
3. **DMARC**: TXT auf `_dmarc.deine-domain.de`, zum Start `v=DMARC1; p=none; rua=mailto:dmarc@deine-domain.de`. Nach einigen Wochen ohne Fehler auf `p=quarantine` stellen.
4. Beim Anbieter die Domain prüfen lassen, dann `mail-test` an eine Gmail- und eine GMX-Adresse schicken und im Kopf der Mail `spf=pass`, `dkim=pass`, `dmarc=pass` kontrollieren.

## Tests

- Komponententests: `server/tests/test_account_unit.py` (Vorlagen, Verbindungsarten, Fehler ohne Absturz)
- Integrationstest mit echtem SMTP-Server (aiosmtpd): `server/tests/test_mail_smtp_integration.py`
- Systemtest im Browser (Registrieren, Bestätigen, Passwort zurücksetzen): `web/e2e/account.mjs`
