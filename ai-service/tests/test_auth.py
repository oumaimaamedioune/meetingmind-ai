import httpx
import pytest

from app.auth import verify_token
from app.config import Settings
from app.errors import ApiError

pytestmark = pytest.mark.anyio

SETTINGS = Settings(_env_file=None, supabase_url="https://exemple.supabase.co", supabase_anon_key="cle-anon")


def make_client(handler) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


async def test_valid_token_with_company():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen[request.url.path] = request.headers
        if request.url.path == "/auth/v1/user":
            return httpx.Response(200, json={"id": "u-1", "email": "sara@exemple.com"})
        return httpx.Response(200, json=[{"company_id": "c-1"}])

    async with make_client(handler) as client:
        user = await verify_token("jeton", SETTINGS, client)

    assert user.id == "u-1"
    assert user.email == "sara@exemple.com"
    assert seen["/auth/v1/user"]["authorization"] == "Bearer jeton"
    assert seen["/auth/v1/user"]["apikey"] == "cle-anon"


async def test_invalid_token_is_rejected():
    async with make_client(lambda request: httpx.Response(401, json={})) as client:
        with pytest.raises(ApiError) as error:
            await verify_token("mauvais", SETTINGS, client)
    assert error.value.status_code == 401


async def test_user_without_company_is_forbidden():
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/auth/v1/user":
            return httpx.Response(200, json={"id": "u-2"})
        return httpx.Response(200, json=[])

    async with make_client(handler) as client:
        with pytest.raises(ApiError) as error:
            await verify_token("jeton", SETTINGS, client)
    assert error.value.status_code == 403


async def test_response_without_user_id_is_rejected():
    async with make_client(lambda request: httpx.Response(200, json={})) as client:
        with pytest.raises(ApiError) as error:
            await verify_token("jeton", SETTINGS, client)
    assert error.value.status_code == 401


async def test_supabase_unreachable_returns_503():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("réseau coupé")

    async with make_client(handler) as client:
        with pytest.raises(ApiError) as error:
            await verify_token("jeton", SETTINGS, client)
    assert error.value.status_code == 503
