"""python -m lernself  启动 API 服务。"""
import logging
import os

import uvicorn

from .api import create_app

logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"), format="%(asctime)s %(levelname)s %(name)s: %(message)s")



def reports(argv: list[str]) -> None:
    """lernself reports [open|done] / lernself reports close <id>: Meldungen aus der App prüfen."""
    import json
    import sys

    from .config import Settings
    from .store import Store

    store = Store(Settings().db_path)
    if argv[:1] == ["close"] and len(argv) == 2:
        store.set_report_status(argv[1], "done")
        print("closed", argv[1])
        return
    status = argv[0] if argv else "open"
    for r in store.reports(status):
        json.dump(r, sys.stdout, ensure_ascii=False)
        sys.stdout.write("\n")


def review_account(argv: list[str]) -> None:
    """lernself review-account E-Mail Passwort PIN: Testkonto für die App-Prüfung (Apple, Google) anlegen."""
    import sys

    from .api import CONSENT_VERSION
    from .auth import hash_secret
    from .config import Settings
    from .store import Store

    if len(argv) != 3 or len(argv[1]) < 8 or not (argv[2].isdigit() and len(argv[2]) == 4):
        sys.exit("Aufruf: lernself review-account E-Mail Passwort(min. 8 Zeichen) PIN(4 Ziffern)")
    email, password, pin = argv
    store = Store(Settings().db_path)
    if store.family_by_email(email):
        sys.exit(f"{email} gibt es schon")
    fid = store.create_family(email, hash_secret(password))
    store.update_family_settings(fid, {"consentVersion": CONSENT_VERSION, "lang": "de"})
    store.set_pin(fid, hash_secret(pin))
    store.add_child(fid, "Mia", 0, 4, {"subjects": ["math", "english"], "dailyGoal": 10, "dailyMinutes": 30, "lang": "de"})
    print(f"Testkonto angelegt: {email} (PIN {pin}, Kind Mia, Klasse 4)")


def promo_codes(argv: list[str]) -> None:
    """lernself promo-code [Anzahl] [Gültigkeitstage] [max. Einlösungen]."""
    import secrets
    import sys
    import time

    from .config import Settings
    from .store import Store

    if len(argv) > 3:
        sys.exit("Aufruf: lernself promo-code [Anzahl 1-100] [Gültigkeitstage 0=unbegrenzt] [max. Einlösungen]")
    count = int(argv[0]) if argv else 1
    days = int(argv[1]) if len(argv) > 1 else 0
    max_redemptions = int(argv[2]) if len(argv) > 2 else 1
    if not 1 <= count <= 100 or days < 0 or max_redemptions < 1:
        sys.exit("Anzahl 1-100, Gültigkeitstage >= 0, max. Einlösungen >= 1")
    store = Store(Settings().db_path)
    expires_at = time.time() + days * 86400 if days else 0
    for _ in range(count):
        while True:
            code = "LS-" + secrets.token_hex(5).upper()
            try:
                store.create_promo_code(code, expires_at, max_redemptions)
                print(code)
                break
            except Exception:
                continue
    store.close()


def stripe_promo(argv: list[str]) -> None:
    """lernself stripe-promo --percent 20 [--months 3 | --forever] [--count 5] [--max 1] [--days 30] [--first-time] [--code NAME] [--name TEXT]."""
    import argparse
    import sys

    from .config import Settings
    from .stripe_promo import PromoSpec, create

    ap = argparse.ArgumentParser(prog="lernself stripe-promo")
    ap.add_argument("--percent", type=float)
    ap.add_argument("--amount-cents", type=int)
    ap.add_argument("--months", type=int, help="Rabatt für die ersten N Monate (repeating)")
    ap.add_argument("--forever", action="store_true")
    ap.add_argument("--count", type=int, default=1)
    ap.add_argument("--max", type=int, dest="max_redemptions", help="max. Einlösungen je Code")
    ap.add_argument("--days", type=int, help="Code läuft nach N Tagen ab")
    ap.add_argument("--first-time", action="store_true", help="nur für Erstkäufer")
    ap.add_argument("--code")
    ap.add_argument("--name", default="")
    a = ap.parse_args(argv)
    cfg = Settings()
    if not cfg.stripe_secret_key:
        sys.exit("STRIPE_SECRET_KEY fehlt")
    duration = "forever" if a.forever else "repeating" if a.months else "once"
    spec = PromoSpec(percent_off=a.percent, amount_off_cents=a.amount_cents, duration=duration, months=a.months,
                     max_redemptions=a.max_redemptions, expires_days=a.days, first_time_only=a.first_time, name=a.name)
    try:
        for code in create(cfg.stripe_secret_key, spec, a.count, [a.code] if a.code else None):
            print(code)
    except ValueError as e:
        sys.exit(str(e))


def mail_test(argv: list[str]) -> None:
    """lernself mail-test <adresse> [de|en|zh]: schickt eine Testmail mit den Einstellungen aus der Umgebung."""
    import sys

    from .config import Settings
    from .mailer import Mailer, smtp_security

    if not argv or "@" not in argv[0]:
        sys.exit("Aufruf: python -m lernself mail-test <adresse> [de|en|zh]")
    cfg = Settings()
    m = Mailer(backend=cfg.mail_backend, sender=cfg.mail_from, host=cfg.smtp_host, port=cfg.smtp_port,
               user=cfg.smtp_user, password=cfg.smtp_password, security=cfg.smtp_security, file_dir=cfg.mail_file_dir)
    print(f"Backend {m.backend}, Server {m.host}:{m.port} ({smtp_security(m.security, m.port, m.starttls)}), Absender {m.sender}")
    link = (cfg.public_url or "http://localhost:5173").rstrip("/") + "/verify-email?token=test"
    ok = m.send("verify", argv[0], argv[1] if len(argv) > 1 else "de", link=link)
    print("gesendet" if ok else "fehlgeschlagen, Details im Log oben")
    if not ok:
        sys.exit(1)


def main() -> None:
    import sys

    if sys.argv[1:2] == ["mail-test"]:
        logging.basicConfig(level=logging.INFO)
        return mail_test(sys.argv[2:])

    if sys.argv[1:2] == ["review-account"]:
        return review_account(sys.argv[2:])

    if sys.argv[1:2] == ["promo-code"]:
        return promo_codes(sys.argv[2:])

    if sys.argv[1:2] == ["stripe-promo"]:
        return stripe_promo(sys.argv[2:])

    if sys.argv[1:2] == ["reports"]:
        return reports(sys.argv[2:])
    uvicorn.run(create_app(), host=os.environ.get("HOST", "0.0.0.0"), port=int(os.environ.get("PORT", "8090")),
                proxy_headers=True, forwarded_allow_ips=os.environ.get("FORWARDED_ALLOW_IPS", "127.0.0.1"))


if __name__ == "__main__":
    main()
