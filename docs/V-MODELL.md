# V-Modell: Entwicklungsplan LernSelf

Vorgehen nach V-Modell. Die linke Seite legt fest, was gebaut wird, die rechte Seite prüft es auf der passenden Ebene. Ein Modul gilt erst als fertig, wenn alle Teststufen bestanden sind und die Abnahmekriterien erfüllt sind.

```
Anforderungen  ─────────────────────────────  Abnahmetest (Browser, Tester)
   Systementwurf  ───────────────────────  Systemtest (Ende-zu-Ende, Browser)
      Modulentwurf  ───────────────────  Integrationstest (API gegen echte Datenbank)
         Implementierung  ─────────────  Komponententest (reine Funktionen, Regeln)
```

## Teststufen und Werkzeuge

| Stufe | Was | Werkzeug | Wann |
|---|---|---|---|
| Komponententest | Regeln und reine Funktionen ohne Datenbank | pytest (`server/tests/test_*_unit`), vitest für Web | nach jeder Funktion |
| Integrationstest | API-Endpunkte mit echter SQLite-Datei | pytest + FastAPI TestClient | nach jedem Modul |
| Systemtest | ganze Wege im Browser (Anmelden, Üben, Medaille, Wechsel des Stils) | Playwright | nach jedem Block |
| Abnahmetest | Kriterien aus den Anforderungen, mit echtem Gerät | Checkliste in RELEASE-CHECKLIST.md | vor Release |

Gate nach jedem Schritt: `pytest -q`, `npx tsc --noEmit`, `npm run build` ohne Fehler. Ein Schritt ist ein Commit.

## Anforderungen (Auszug, nach Geschäftsblöcken)

| ID | Anforderung | Modul |
|---|---|---|
| R-01 | Jede richtige und jede falsche Antwort gibt Rückmeldung; falsche Antworten werden nie bestraft | M1 |
| R-02 | Kinder sammeln XP, steigen im Level auf, bekommen Blumen für Übungsrunden | M1 |
| R-03 | Medaillen (Bronze-Hase, Silber-Vogel, Gold-Engel) und Wörter-Sticker werden nach festen Regeln vergeben, nie zurückgenommen, nie doppelt | M1 |
| R-04 | Belohnungen werden nur vom Server berechnet; der Client kann sie nicht fälschen | M1 |
| R-05 | Drei Stufen (Klasse 1-3, 4-6, 7-13) mit je mehreren Stilen; Stufe folgt dem Alter, Stil wählt das Kind | M2 |
| R-06 | Begleitfigur je Stufe: Tiere (1-3), Frau Sommer (4-6), KI-Orb (7-13) | M2 |
| R-07 | 3D-Szene lädt nur bei Bedarf, fällt auf 2D zurück, respektiert „Bewegung reduzieren" | M3 |
| R-08 | Jeder Bereich hat eigene Seiten und Adressen, Impressum und Datenschutz sind immer erreichbar | M4 |
| R-09 | Passwort zurücksetzen, E-Mail bestätigen, kein Zugriff auf fremde Daten | M5 |
| R-10 | Abo und Gutscheine, App-Käufe laufen über die Stores | M6 |

## Module

| Modul | Geschäftsblock | Entwurf (Kurz) | Komponententest | Integrationstest | Systemtest |
|---|---|---|---|---|---|
| M1 | Belohnungen | `rewards.py` (Regeln, rein), Tabellen `reward_events`, `medals`, API `GET /rewards`, Feld `reward` bei Antworten | XP, Level, Medaillenregeln, Grenzwerte | Antwort gibt XP und Blume; Medaille einmalig; fremdes Kind 404 | Üben bis Medaille im Browser |
| M2 | Themes und Figuren | `themes.ts` (Stufe aus Klasse, Stile), Profilfeld `style`, CSS-Variablen je Stil | Stufe je Klasse, Stilwahl, Standardwerte | Profil speichert Stil | Stilwechsel im Browser |
| M3 | 3D-Szenen | `scenes/` je Stufe und Stil, Lazy Loading, Fallback | Gerätetest-Funktion, Reduced Motion | – | Szene lädt, Fallback ohne WebGL |
| M4 | Seiten | Rahmen je Bereich, öffentliche Seiten | Routentabelle | – | Zurück, Neuladen, Direktlinks |
| M5 | Konto | Passwort zurücksetzen, E-Mail bestätigen | Token-Regeln | Endpunkte, Rechte | Mailfluss im Browser |
| M6 | Abo | RevenueCat, Webhook | Statusregeln | Webhook | Kauf im Sandkasten |

Reihenfolge: M1, M2, M3, M4, M5, M6. M1 steht vorn, weil M2 und M3 seine Daten anzeigen.

## Abnahmekriterien M1

1. Eine richtige Antwort gibt 10 XP, eine falsche 2 XP, nie weniger als vorher.
2. Nach 5 geübten Aufgaben an einem Tag gibt es genau eine Blume, auch bei erneutem Senden derselben Anfrage nicht mehr.
3. Level steigt bei 100, 300, 600 XP und so weiter (50 · n · (n-1)).
4. Jede Medaille wird einmal vergeben, `earnedAt` bleibt gleich.
5. Antworten eines fremden Kindes ändern nichts (404).
6. Alle Zahlen kommen vom Server, die Antwort enthält `reward` mit XP, Level, Blumen, neuen Medaillen.
