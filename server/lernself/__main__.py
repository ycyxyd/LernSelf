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


def main() -> None:
    import sys

    if sys.argv[1:2] == ["reports"]:
        return reports(sys.argv[2:])
    uvicorn.run(create_app(), host=os.environ.get("HOST", "0.0.0.0"), port=int(os.environ.get("PORT", "8090")),
                proxy_headers=True, forwarded_allow_ips=os.environ.get("FORWARDED_ALLOW_IPS", "127.0.0.1"))


if __name__ == "__main__":
    main()
