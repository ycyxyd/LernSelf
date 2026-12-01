# Konto: E-Mail, Passwort, Google-Anmeldung

Umsetzung von Abschnitt 10.1 und 10.2 der Release-Checkliste.

## Entscheidungen

- Bestehende Anmeldung bleibt (eigene Tabelle `families`, signierte Sitzungs-Token). `fastapi-users` wurde geprüft und nicht eingesetzt: es bringt ein eigenes Nutzermodell und eigene Datenbank-Adapter mit und würde Eltern-PIN, Kinderprofile und alle Tests umbauen.
- Google: `httpx-oauth` 0.17 (MIT), Authorization-Code-Flow, Scope `openid email`, nur Eltern.
- E-Mail: `smtplib` aus der Standardbibliothek gegen den SMTP-Zugang eines Dienstes (Resend, Postmark, Amazon SES EU). Vorlagen mit Jinja2 (Autoescape für HTML), de/en/zh.
- Einmal-Link: zufälliger Wert (`secrets.token_urlsafe(32)`), in der Datenbank nur der SHA-256-Hash. Bestätigung 48 h, Zurücksetzen 1 h, genau einmal einlösbar. Ein neuer Link ersetzt den alten.

## Regeln

- Passwort zurücksetzen antwortet immer gleich, egal ob die Adresse existiert. Rate-Limit 5 pro Stunde je IP und Adresse.
- Nach dem Zurücksetzen enden alle älteren Sitzungen (`sessionsFrom`), und der Besitzer bekommt eine Mail.
- Google meldet nur mit `email_verified=true` an. Neue Konten über Google brauchen die Einwilligung (Häkchen vor dem Knopf).
- Hat jemand vorab ein Konto mit fremder Adresse angelegt (unbestätigt), verliert dessen Passwort die Wirkung, sobald der echte Besitzer sich mit Google anmeldet.
- Der `state` ist signiert und an den Browser gebunden (Cookie `ls_oauth`). Das Ergebnis kommt im URL-Fragment zurück, nicht in der Query (kein Eintrag in Server-Logs).
- Die Google-Anmeldung wird in den nativen Apps (Capacitor) nicht angeboten. Für iOS und Android folgt das später mit dem nativen SDK und Sign in with Apple.

## Einrichtung Google

1. Google Cloud Console, OAuth-Client "Web". Weiterleitungs-URI `https://<PUBLIC_URL>/api/auth/google/callback`.
2. `GOOGLE_CLIENT_ID` und `GOOGLE_CLIENT_SECRET` in `deploy/.env`.
3. Zustimmungsbildschirm: Scope `openid`, `email`. App-Name, Datenschutz-Link und Impressum eintragen.

## Einrichtung E-Mail

1. Domain beim Dienst verifizieren, SPF, DKIM und DMARC setzen.
2. `MAIL_BACKEND=smtp`, `SMTP_*` und `MAIL_FROM` in `deploy/.env`. Anbieter, DNS (SPF, DKIM, DMARC), Mailpit und Testbefehl: [MAIL.md](MAIL.md).
3. Testlauf: Registrieren, Mail kommt an, Link bestätigt.

## Tests

`server/tests/test_account_unit.py`, `test_account_api.py` (Token, Vorlagen, Ablauf, Google mit Attrappe), `web/e2e/account.mjs` (Browser: Registrieren, bestätigen, Passwort vergessen, neues Passwort).
