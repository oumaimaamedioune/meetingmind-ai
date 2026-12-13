"""Authentification : le jeton Supabase envoyé par l'interface est vérifié auprès de Supabase.

Deux contrôles : le jeton est valide, et l'utilisateur est rattaché à une entreprise
(son profil est lisible avec son propre jeton grâce aux règles RLS).
"""

from dataclasses import dataclass

import httpx
from fastapi import Request

from app.config import Settings
from app.errors import ApiError


@dataclass(frozen=True)
class AuthUser:
    id: str
    email: str | None = None


async def verify_token(token: str, settings: Settings, client: httpx.AsyncClient) -> AuthUser:
    headers = {"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {token}"}
    base = settings.supabase_url.rstrip("/")

    try:
        user_response = await client.get(f"{base}/auth/v1/user", headers=headers)
        if user_response.status_code != 200:
            raise ApiError(401, "Session invalide ou expirée. Reconnectez-vous.")
        user = user_response.json()
        user_id = user.get("id")
        if not user_id:
            raise ApiError(401, "Session invalide ou expirée. Reconnectez-vous.")

        profile_response = await client.get(
            f"{base}/rest/v1/profiles",
            params={"select": "company_id", "id": f"eq.{user_id}"},
            headers=headers,
        )
    except httpx.HTTPError:
        raise ApiError(503, "Service d'authentification indisponible.") from None

    if profile_response.status_code != 200 or not profile_response.json():
        raise ApiError(403, "Votre compte n'est rattaché à aucune entreprise.")

    return AuthUser(id=user_id, email=user.get("email"))


async def current_user(request: Request) -> AuthUser:
    settings: Settings = request.app.state.settings
    if not settings.require_auth:
        return AuthUser(id="anonymous")

    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise ApiError(401, "Connexion requise.")

    return await verify_token(token.strip(), settings, request.app.state.http)
