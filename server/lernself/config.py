"""运行配置，全部来自环境变量。"""
from __future__ import annotations

import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _bool(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _list(name: str, default: str) -> list[str]:
    return [x.strip() for x in os.environ.get(name, default).split(",") if x.strip()]


@dataclass
class Settings:
    data_dir: Path = field(default_factory=lambda: Path(os.environ.get("LERNSELF_DATA_DIR", ROOT / "server" / "data")))
    packs_dir: Path = field(default_factory=lambda: Path(os.environ.get("LERNSELF_PACKS_DIR", ROOT / "content" / "packs")))
    vocab_dir: Path = field(default_factory=lambda: Path(os.environ.get("LERNSELF_VOCAB_DIR", ROOT / "content" / "vocab")))
    # 商用模式：只加载 license.commercial=true 的内容包
    commercial: bool = field(default_factory=lambda: _bool("LERNSELF_COMMERCIAL"))
    secret: str = field(default_factory=lambda: os.environ.get("LERNSELF_SECRET", ""))
    cors_origins: list[str] = field(default_factory=lambda: _list(
        "LERNSELF_CORS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080,capacitor://localhost,https://localhost,http://localhost",
    ))
    # offline | anthropic | openai | deeptutor
    tutor_backend: str = field(default_factory=lambda: os.environ.get("TUTOR_BACKEND", "offline"))
    tutor_daily_limit: int = field(default_factory=lambda: int(os.environ.get("TUTOR_DAILY_LIMIT", "60")))
    llm_base_url: str = field(default_factory=lambda: os.environ.get("LLM_BASE_URL", "https://api.openai.com/v1"))
    llm_api_key: str = field(default_factory=lambda: os.environ.get("LLM_API_KEY", ""))
    llm_model: str = field(default_factory=lambda: os.environ.get("LLM_MODEL", "gpt-4o-mini"))
    # Claude (Anthropic Messages API). Schlüssel aus der Claude Console, nicht aus dem Claude-Abo
    anthropic_api_key: str = field(default_factory=lambda: os.environ.get("ANTHROPIC_API_KEY", ""))
    anthropic_base_url: str = field(default_factory=lambda: os.environ.get("ANTHROPIC_BASE_URL", "https://api.anthropic.com"))
    anthropic_version: str = field(default_factory=lambda: os.environ.get("ANTHROPIC_VERSION", "2023-06-01"))
    anthropic_model: str = field(default_factory=lambda: os.environ.get("ANTHROPIC_MODEL", "claude-haiku-5-5"))
    anthropic_paths_model: str = field(default_factory=lambda: os.environ.get("ANTHROPIC_PATHS_MODEL", "claude-sonnet-5-5"))
    deeptutor_url: str = field(default_factory=lambda: os.environ.get("DEEPTUTOR_URL", "http://localhost:8001"))
    deeptutor_token: str = field(default_factory=lambda: os.environ.get("DEEPTUTOR_TOKEN", ""))
    deeptutor_username: str = field(default_factory=lambda: os.environ.get("DEEPTUTOR_USERNAME", ""))
    deeptutor_password: str = field(default_factory=lambda: os.environ.get("DEEPTUTOR_PASSWORD", ""))
    # DeepTutor（MCP）和外部工具读课程图谱用的密钥（/mcp 和 /api/curriculum/*）。留空则这些接口关闭
    curriculum_api_key: str = field(default_factory=lambda: os.environ.get("LERNSELF_CURRICULUM_KEY", ""))
    # KI-Lernpfade: welches Backend erzeugt sie (anthropic | openai | deeptutor | offline). Leer: wie TUTOR_BACKEND
    paths_backend: str = field(default_factory=lambda: os.environ.get("PATHS_BACKEND", ""))
    paths_per_day: int = field(default_factory=lambda: int(os.environ.get("PATHS_PER_DAY", "5")))
    paths_max: int = field(default_factory=lambda: int(os.environ.get("PATHS_MAX", "30")))
    # Sprachen und Schulsystem stehen in i18n.py (LERNSELF_LANGS, LERNSELF_SCHOOL);
    # die Hilfe-Hotline bei Notfall-Nachrichten in TUTOR_HELPLINE (Standard: Nummer gegen Kummer 116 111)
    # AI 对话记录保留天数，到期自动删除
    tutor_log_days: int = field(default_factory=lambda: int(os.environ.get("TUTOR_LOG_DAYS", "90")))
    # 运营方信息，显示在隐私说明和 Impressum 页面
    operator: dict = field(default_factory=lambda: {
        "name": os.environ.get("OPERATOR_NAME", ""),
        "address": os.environ.get("OPERATOR_ADDRESS", ""),
        "email": os.environ.get("OPERATOR_EMAIL", ""),
    })
    # Stripe 只在配置密钥和价格 ID 后启用；优惠码兑换不依赖 Stripe。
    stripe_secret_key: str = field(default_factory=lambda: os.environ.get("STRIPE_SECRET_KEY", ""))
    stripe_webhook_secret: str = field(default_factory=lambda: os.environ.get("STRIPE_WEBHOOK_SECRET", ""))
    stripe_price_id: str = field(default_factory=lambda: os.environ.get("STRIPE_PRICE_ID", ""))
    stripe_success_url: str = field(default_factory=lambda: os.environ.get("STRIPE_SUCCESS_URL", ""))
    stripe_cancel_url: str = field(default_factory=lambda: os.environ.get("STRIPE_CANCEL_URL", ""))
    # Konto: öffentliche Adresse der Web-App, E-Mail (SMTP) und Google-Anmeldung
    public_url: str = field(default_factory=lambda: os.environ.get("PUBLIC_URL", "").rstrip("/"))
    mail_backend: str = field(default_factory=lambda: os.environ.get("MAIL_BACKEND", "log"))
    mail_from: str = field(default_factory=lambda: os.environ.get("MAIL_FROM", "LernSelf <noreply@localhost>"))
    mail_file_dir: str = field(default_factory=lambda: os.environ.get("MAIL_FILE_DIR", ""))
    smtp_host: str = field(default_factory=lambda: os.environ.get("SMTP_HOST", ""))
    smtp_port: int = field(default_factory=lambda: int(os.environ.get("SMTP_PORT", "587")))
    smtp_user: str = field(default_factory=lambda: os.environ.get("SMTP_USER", ""))
    smtp_password: str = field(default_factory=lambda: os.environ.get("SMTP_PASSWORD", ""))
    smtp_security: str = field(default_factory=lambda: os.environ.get("SMTP_SECURITY", ""))
    google_client_id: str = field(default_factory=lambda: os.environ.get("GOOGLE_CLIENT_ID", ""))
    google_client_secret: str = field(default_factory=lambda: os.environ.get("GOOGLE_CLIENT_SECRET", ""))
    revenuecat_webhook_auth: str = field(default_factory=lambda: os.environ.get("REVENUECAT_WEBHOOK_AUTH", ""))
    membership_price_label: str = field(default_factory=lambda: os.environ.get("MEMBERSHIP_PRICE_LABEL", ""))

    def __post_init__(self) -> None:
        self.data_dir = Path(self.data_dir)
        self.packs_dir = Path(self.packs_dir)
        self.vocab_dir = Path(self.vocab_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        if not self.secret:
            key_file = self.data_dir / ".secret"
            if key_file.exists():
                self.secret = key_file.read_text().strip()
            else:
                self.secret = secrets.token_urlsafe(48)
                key_file.write_text(self.secret)
                key_file.chmod(0o600)

    @property
    def db_path(self) -> Path:
        return self.data_dir / "lernself.sqlite3"
