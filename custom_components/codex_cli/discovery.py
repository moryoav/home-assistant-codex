"""Worker discovery helpers for the Codex integration."""

from __future__ import annotations

import secrets
from dataclasses import dataclass

from aiohasupervisor import SupervisorError
from aiohasupervisor.models import InstalledAddon, InstalledAddonComplete
from aiohttp import ClientSession
from homeassistant.components.hassio import get_supervisor_client
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError

from .api import CodexCliApiClient, CodexCliApiError
from .const import WORKER_ADDON_NAME, WORKER_ADDON_SLUG


@dataclass(slots=True, frozen=True)
class WorkerConnection:
    """Discovered worker connection details."""

    base_url: str
    api_token: str
    addon_slug: str | None = None


def _add_candidate(candidates: list[str], base_url: str) -> None:
    """Append a URL to the candidates without its trailing slash, skipping empty and duplicate URLs."""
    base_url = base_url.rstrip("/")
    if base_url and base_url not in candidates:
        candidates.append(base_url)


def _addon_matches(addon: InstalledAddon) -> bool:
    """Return true if a Supervisor app entry is the Codex worker."""
    return (
        addon.slug == WORKER_ADDON_SLUG
        or addon.slug.endswith(f"_{WORKER_ADDON_SLUG}")
        or addon.name.casefold() == WORKER_ADDON_NAME.casefold()
    )


def _candidate_urls_from_addon(addon: InstalledAddonComplete) -> list[str]:
    """Return URL candidates for one Supervisor app entry."""
    candidates: list[str] = []
    if addon.hostname:
        _add_candidate(candidates, f"http://{addon.hostname}:9123")
    if addon.slug:
        _add_candidate(candidates, f"http://{addon.slug.replace('_', '-')}:9123")
    return candidates


async def _async_worker_addons(hass: HomeAssistant) -> list[InstalledAddonComplete]:
    """Look up installed Codex worker apps through Home Assistant's Supervisor client."""
    try:
        addons = get_supervisor_client(hass).addons
        return [
            await addons.addon_info(addon.slug)
            for addon in await addons.list()
            if addon.slug and _addon_matches(addon)
        ]
    except (SupervisorError, LookupError, ValueError):
        raise CodexCliApiError("Could not query Supervisor for the Codex worker") from None


async def _async_provision_worker_token(hass: HomeAssistant, addon_slug: str, api_token: str) -> None:
    """Provision the worker API token through Supervisor-managed app stdin."""
    try:
        await hass.services.async_call(
            "hassio",
            "app_stdin",
            {
                "app": addon_slug,
                "input": {
                    "command": "set_api_token",
                    "token": api_token,
                },
            },
            blocking=True,
        )
    except HomeAssistantError as exc:
        raise CodexCliApiError("Could not provision the Codex worker API token") from exc


async def async_discover_worker(hass: HomeAssistant, session: ClientSession) -> WorkerConnection:
    """Find the reachable worker app and its generated API token."""
    workers = await _async_worker_addons(hass)
    if not workers:
        raise CodexCliApiError("Codex CLI Worker app is not installed")

    last_error: CodexCliApiError | None = None
    for addon in workers:
        api_token = secrets.token_urlsafe(32)
        try:
            await _async_provision_worker_token(hass, addon.slug, api_token)
        except CodexCliApiError as exc:
            last_error = exc
            continue

        for base_url in _candidate_urls_from_addon(addon):
            client = CodexCliApiClient(session, base_url, api_token)
            try:
                await client.status()
            except CodexCliApiError as exc:
                last_error = exc
                continue
            return WorkerConnection(
                base_url=base_url,
                api_token=api_token,
                addon_slug=addon.slug,
            )

    if last_error is not None:
        raise CodexCliApiError(f"Could not connect to the Codex worker: {last_error}") from last_error
    raise CodexCliApiError("Could not discover the Codex worker app")
