"""Exercise Core's real Supervisor client and socket without a Supervisor token."""

import asyncio
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from aiohttp import ClientSession, web
from aiohttp.test_utils import TestClient, TestServer
from homeassistant.components.hassio.services import async_setup_services
from homeassistant.components.http.const import KEY_HASS_USER
from homeassistant.config_entries import ConfigEntries
from homeassistant.core import HomeAssistant

from custom_components.codex_cli import browser_auth, discovery


async def check_supervisor_socket(config_dir: str) -> None:
    """Discover and pair a worker, then read capped Core logs over the same socket."""
    addon = json.loads(Path(__file__).with_name("supervisor_addon.json").read_text(encoding="utf-8"))
    slug = addon["slug"]
    socket_path = Path(config_dir) / "supervisor.sock"
    os.environ["SUPERVISOR_SOCKET"] = str(socket_path)
    os.environ["SUPERVISOR"] = "127.0.0.1:0"
    os.environ.pop("SUPERVISOR_TOKEN", None)

    calls: list[tuple[str, str]] = []
    pairings: list[str] = []

    async def supervisor(request: web.Request) -> web.Response:
        """Serve representative Supervisor responses and record authenticated requests."""
        assert "Authorization" not in request.headers
        calls.append((request.method, request.path))
        if request.path == "/addons":
            data = {"addons": [addon]}
        elif request.path == f"/addons/{slug}/info":
            data = addon
        elif request.path == f"/addons/{slug}/stdin":
            payload = await request.json()
            assert payload["command"] == "set_api_token"
            pairings.append(payload["token"])
            data = {}
        elif request.path == "/core/logs":
            assert dict(request.query) == {"lines": "100"}
            return web.Response(body=b"x" * 32_769, content_type="text/plain")
        else:
            raise web.HTTPNotFound()
        return web.json_response({"result": "ok", "data": data})

    supervisor_app = web.Application()
    supervisor_app.router.add_route("*", "/{path:.*}", supervisor)
    runner = web.AppRunner(supervisor_app)
    await runner.setup()
    hass = HomeAssistant(config_dir)
    hass.config_entries = ConfigEntries(hass, {})
    try:
        await web.UnixSite(runner, str(socket_path)).start()
        async_setup_services(hass)

        # Stub the worker's status response to exercise only the Supervisor connection.
        with patch.object(discovery.CodexCliApiClient, "status", return_value={}):
            async with ClientSession() as session:
                worker = await discovery.async_discover_worker(hass, session)
        assert worker.api_token
        assert pairings == [worker.api_token]
        assert worker.base_url == f"http://{addon['hostname']}:9123"

        broker = browser_auth.BrowserSessions(hass, worker.api_token)
        hass.data[browser_auth.DOMAIN] = {"browser_sessions": broker}
        view = browser_auth.DiagnosticView(hass)

        async def read_logs(request: web.Request) -> web.Response:
            """Call the diagnostic view with an administrator supplied by the fixture."""
            request[KEY_HASS_USER] = SimpleNamespace(is_admin=True)
            return await view.post(request)

        diagnostic_app = web.Application()
        diagnostic_app.router.add_post(view.url, read_logs)
        async with TestClient(TestServer(diagnostic_app)) as client:
            async with client.post(
                view.url, json={"target": "core", "worker_token": worker.api_token}
            ) as response:
                assert response.status == 200
                assert response.headers["Cache-Control"] == "no-store"
                assert await response.json() == {"text": "x" * 32_768, "truncated": True}

        assert calls == [
            ("GET", "/addons"),
            ("GET", f"/addons/{slug}/info"),
            ("POST", f"/addons/{slug}/stdin"),
            ("GET", "/core/logs"),
        ]
    finally:
        await hass.async_stop(force=True)
        await runner.cleanup()


if __name__ == "__main__":
    with TemporaryDirectory(prefix="codex-supervisor-") as config_dir:
        asyncio.run(check_supervisor_socket(config_dir))
    print("Discovery, pairing and bounded logs used the Supervisor Unix socket.")
