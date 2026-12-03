"""Keep the worker informed while the integration is loaded, even without enabled entities."""
import importlib.util
import sys
from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, call, patch

import pytest
from aiohasupervisor import SupervisorConnectionError
from homeassistant.config_entries import ConfigEntryState, current_entry
from homeassistant.exceptions import ConfigEntryNotReady
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

ROOT = Path(__file__).resolve().parents[3] / "custom_components" / "codex_cli"
spec = importlib.util.spec_from_file_location(
    "polling_ha_test", ROOT / "__init__.py", submodule_search_locations=[str(ROOT)]
)
integration = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = integration
spec.loader.exec_module(integration)
discovery = sys.modules[f"{spec.name}.discovery"]


async def test_discovery_pairs_worker_and_tries_its_fallback_address(hass):
    """Filter installed apps, pair with app stdin, then try both worker hostnames."""
    slug = "8a8d906b_codex_cli_worker"
    worker_app = SimpleNamespace(slug=slug, name="Codex CLI Worker", hostname="worker-primary")
    unrelated_app = SimpleNamespace(slug="core_other", name="Other app")
    addons = SimpleNamespace(
        list=AsyncMock(return_value=[unrelated_app, worker_app]),
        addon_info=AsyncMock(return_value=worker_app),
    )
    pairing_requests = []

    async def app_stdin(service):
        """Record the pairing command sent to the Supervisor service."""
        pairing_requests.append(service.data)

    hass.services.async_register("hassio", "app_stdin", app_stdin)
    worker_session = async_get_clientsession(hass)
    with (
        patch.object(discovery, "get_supervisor_client", return_value=SimpleNamespace(addons=addons)),
        patch.object(discovery, "CodexCliApiClient", autospec=True) as worker_client,
    ):
        worker_client.return_value.status.side_effect = [
            discovery.CodexCliApiError("Worker hostname unavailable"),
            {},
        ]
        worker = await discovery.async_discover_worker(hass, worker_session)

    addons.list.assert_awaited_once_with()
    addons.addon_info.assert_awaited_once_with(slug)
    assert worker.addon_slug == slug
    assert worker.api_token
    assert worker.base_url == "http://8a8d906b-codex-cli-worker:9123"
    assert pairing_requests == [
        {"app": slug, "input": {"command": "set_api_token", "token": worker.api_token}}
    ]
    assert worker_client.call_args_list == [
        call(worker_session, "http://worker-primary:9123", worker.api_token),
        call(worker_session, worker.base_url, worker.api_token),
    ]


@pytest.mark.parametrize("failing_method", ["list", "addon_info"])
async def test_setup_retries_when_supervisor_is_unavailable(hass, failing_method):
    """Both Supervisor discovery requests can fail while the integration is loading."""
    entry = MockConfigEntry(domain="codex_cli", title="Codex")
    entry.add_to_hass(hass)
    worker_app = SimpleNamespace(slug="local_codex_cli_worker", name="Codex CLI Worker")
    addons = SimpleNamespace(list=AsyncMock(return_value=[worker_app]), addon_info=AsyncMock())
    getattr(addons, failing_method).side_effect = SupervisorConnectionError("Supervisor offline")
    with (
        patch.object(discovery, "get_supervisor_client", return_value=SimpleNamespace(addons=addons)),
        pytest.raises(ConfigEntryNotReady, match="Could not query Supervisor for the Codex worker"),
    ):
        await integration.async_setup_entry(hass, entry)


@pytest.mark.parametrize("disable_polling", [False, True])
async def test_status_polling_without_entities_and_after_unload(hass, disable_polling):
    """Keep polling after the last entity is disabled, respect disabled polling, and stop on unload."""
    entry = MockConfigEntry(
        domain="codex_cli",
        title="Codex",
        data={"base_url": "http://worker"},
        state=ConfigEntryState.SETUP_IN_PROGRESS,
        pref_disable_polling=disable_polling,
    )
    entry.add_to_hass(hass)
    client = AsyncMock()
    client.status.return_value = {"codex_login": {"status_ok": True}}
    worker = SimpleNamespace(base_url="http://worker", api_token="paired-worker")
    broker = SimpleNamespace(setup=AsyncMock(), close=lambda: None)

    with (
        patch.object(integration, "async_discover_worker", return_value=worker),
        patch.object(integration, "CodexCliApiClient", return_value=client),
        patch.object(integration, "BrowserSessions", return_value=broker),
        # No entity listeners are registered, as when every entity is disabled.
        patch.object(hass.config_entries, "async_forward_entry_setups", return_value=None),
        patch.object(hass.config_entries, "async_unload_platforms", return_value=True),
    ):
        context = current_entry.set(entry)
        try:
            assert await integration.async_setup_entry(hass, entry)
        finally:
            current_entry.reset(context)
        entry._async_set_state(hass, ConfigEntryState.LOADED, None)
        try:
            assert client.status.await_count == 1
            coordinator = entry.runtime_data.coordinator
            # Disabling the last entity removes its coordinator listener.
            remove_entity = coordinator.async_add_listener(lambda: None)
            remove_entity()
            for _ in range(5):
                async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=35))
                await hass.async_block_till_done()
            assert client.status.await_count == (1 if disable_polling else 6)
        finally:
            assert await integration.async_unload_entry(hass, entry)
            await entry._async_process_on_unload(hass)
        calls_after_unload = client.status.await_count
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=3))
        await hass.async_block_till_done()
        assert client.status.await_count == calls_after_unload
