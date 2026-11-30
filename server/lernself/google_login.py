"""Google-Anmeldung (OAuth 2.0 Code-Flow) mit httpx-oauth. Nur für Eltern.

Wir fordern nur "openid email" an und lesen die verifizierte E-Mail aus dem OpenID-Userinfo-Endpunkt.
Ohne E-Mail mit email_verified=true wird nicht angemeldet.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

import httpx
from httpx_oauth.clients.google import GoogleOAuth2

SCOPES = ["openid", "email"]
USERINFO = "https://openidconnect.googleapis.com/v1/userinfo"


@dataclass
class GoogleProfile:
    email: str
    verified: bool


class GoogleLogin:
    def __init__(self, client_id: str, client_secret: str) -> None:
        self.client = GoogleOAuth2(client_id, client_secret, scopes=SCOPES)

    async def authorize_url(self, redirect_uri: str, state: str) -> str:
        return await self.client.get_authorization_url(redirect_uri, state=state, scope=SCOPES)

    async def profile(self, code: str, redirect_uri: str) -> Optional[GoogleProfile]:
        token = await self.client.get_access_token(code, redirect_uri)
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.get(USERINFO, headers={"Authorization": f"Bearer {token['access_token']}"})
        if r.status_code != 200:
            return None
        d = r.json()
        email = (d.get("email") or "").strip().lower()
        if not email:
            return None
        return GoogleProfile(email=email, verified=d.get("email_verified") is True)
