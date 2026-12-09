"""Exercise native Remote Control through the worker's settings routes."""

import json
import subprocess
import time
from unittest.mock import patch

from test_server import server


INGRESS = {
    "headers": {"X-Ingress-Path": "/preview"},
    "environ_overrides": {"REMOTE_ADDR": server.INGRESS_PROXY_IP},
}


def test_remote_control_rejects_non_ingress_requests():
    client = server.app.test_client()
    with patch.object(server, "api_token", return_value="worker-token"), patch.object(
        server, "run_remote_control"
    ) as run:
        for action in ("start", "pair", "stop"):
            path = f"/remote-control/{action}"
            assert client.post(path, json={}).status_code == 401
            assert client.post(path, json={}, headers={"X-Codex-Worker-Token": "worker-token"}).status_code == 403
            assert client.post(path, json={}, headers=INGRESS["headers"]).status_code == 403
            assert client.post(path, data={"action": action}, **INGRESS).status_code == 415
        assert client.post("/remote-control/other-command", json={}, **INGRESS).status_code == 404
        run.assert_not_called()


def test_remote_control_uses_fixed_cli_commands_and_returns_only_the_manual_code(tmp_path):
    client = server.app.test_client()
    enabled_path = tmp_path / "remote_control_enabled"
    expiry = int(time.time()) + 180
    outputs = [
        {"status": "connected", "environmentId": "private-host"},
        {"manualPairingCode": "ABCD-EFGH", "pairingCode": "private-code",
         "environmentId": "private-host", "expiresAt": expiry},
        {"status": "stopped"},
    ]
    with patch.object(server, "CODEX_HOME", tmp_path), patch.object(
        server, "REMOTE_CONTROL_ENABLED_PATH", enabled_path
    ), patch.object(
        server, "codex_login_status", return_value={"status_ok": True}
    ), patch.object(
        server, "read_options", return_value={"HA_TOKEN": "private-ha-token"}
    ), patch.dict(
        server.os.environ, {"SUPERVISOR_TOKEN": "private-supervisor-token", "HASSIO_TOKEN": "private-legacy-token"}
    ), patch.object(
        server.subprocess, "run",
        side_effect=[subprocess.CompletedProcess([], 0, json.dumps(output)) for output in outputs],
    ) as run:
        assert client.post("/remote-control/start", json={}, **INGRESS).status_code == 200
        assert enabled_path.is_file()
        pairing = client.post("/remote-control/pair", json={}, **INGRESS)
        assert pairing.get_json() == {"ok": True, "code": "ABCD-EFGH", "expires_at": expiry}
        assert pairing.headers["Cache-Control"] == "no-store"
        assert client.post("/remote-control/stop", json={}, **INGRESS).status_code == 200
        assert not enabled_path.exists()

    for action, call in zip(("start", "pair", "stop"), run.call_args_list, strict=True):
        assert call.args[0] == [server.CODEX_BINARY, "remote-control", action, "--json"]
        assert call.kwargs["cwd"] == server.CONFIG_ROOT
        env = call.kwargs["env"]
        assert env["CODEX_HOME"] == str(tmp_path)
        assert not ({"SUPERVISOR_TOKEN", "HASSIO_TOKEN", "HA_TOKEN", "HA_URL"} & env.keys())

    settings = json.loads((tmp_path / "app-server-daemon" / "settings.json").read_text())
    assert settings["updater"]["autoUpdateEnabled"] is False


def test_remote_control_selects_the_bundled_cli_once_after_worker_restart(tmp_path):
    (tmp_path / "packages" / "app-server-daemon" / "current").mkdir(parents=True)
    with patch.object(server, "CODEX_HOME", tmp_path), patch.object(
        server, "run_remote_control_cli", return_value={"status": "connected"}
    ) as cli:
        server.run_remote_control("start")
        server.run_remote_control("stop")
        server.run_remote_control("start")
    assert [call.args for call in cli.call_args_list] == [
        ("app-server", "daemon", "update", "--from-cli", "--yes"),
        ("remote-control", "start", "--json"),
        ("remote-control", "stop", "--json"),
        ("remote-control", "start", "--json"),
    ]


def test_read_only_worker_can_stop_but_cannot_start_or_pair(tmp_path):
    client = server.app.test_client()
    with patch.object(server, "read_options", return_value={"codex_sandbox": "read-only"}), patch.object(
        server, "REMOTE_CONTROL_ENABLED_PATH", tmp_path / "remote_control_enabled"
    ), patch.object(
        server, "run_remote_control", return_value={"status": "stopped"}
    ) as run:
        for action in ("start", "pair"):
            assert client.post(f"/remote-control/{action}", json={}, **INGRESS).status_code == 409
        run.assert_not_called()
        assert client.post("/remote-control/stop", json={}, **INGRESS).status_code == 200
        run.assert_called_once_with("stop")


def test_remote_control_failures_do_not_return_cli_output():
    client = server.app.test_client()
    with patch.object(server, "codex_login_status", return_value={"status_ok": False}), patch.object(
        server, "run_remote_control",
        side_effect=[
            subprocess.CalledProcessError(1, [], stderr="private pairing output"),
            {"manualPairingCode": "EXPIRED", "expiresAt": 1},
            subprocess.TimeoutExpired([], 90, output="private pairing output"),
        ],
    ) as run:
        assert client.post("/remote-control/start", json={}, **INGRESS).status_code == 409
        run.assert_not_called()
        for status in (503, 502, 504):
            response = client.post("/remote-control/pair", json={}, **INGRESS)
            assert response.status_code == status
            assert "code" not in response.get_json()
            assert b"private pairing output" not in response.data


def test_remote_control_restore_requires_saved_opt_in_a_writable_sandbox_and_sign_in(tmp_path):
    enabled_path = tmp_path / "remote_control_enabled"
    options = {"codex_sandbox": "workspace-write"}
    login = {"status_ok": True}
    with patch.object(server, "REMOTE_CONTROL_ENABLED_PATH", enabled_path), patch.object(
        server, "read_options", return_value=options
    ), patch.object(
        server, "codex_login_status", return_value=login
    ), patch.object(server, "run_remote_control") as run:
        server.restore_remote_control()
        enabled_path.touch()
        options["codex_sandbox"] = "read-only"
        server.restore_remote_control()
        options["codex_sandbox"] = "workspace-write"
        login["status_ok"] = False
        server.restore_remote_control()
        run.assert_not_called()
        login["status_ok"] = True
        server.restore_remote_control()
        run.assert_called_once_with("start")


def test_signing_out_stops_the_native_host_first(tmp_path):
    daemon = tmp_path / "app-server-daemon"
    daemon.mkdir()
    (daemon / "settings.json").write_text("{}")
    enabled_path = tmp_path / "remote_control_enabled"
    enabled_path.touch()
    client = server.app.test_client()
    actions = []

    def sign_out():
        actions.append("logout")
        return {"ok": True}

    with patch.object(server, "CODEX_HOME", tmp_path), patch.object(
        server, "REMOTE_CONTROL_ENABLED_PATH", enabled_path
    ), patch.object(
        server, "active_task_id", return_value=None
    ), patch.object(server, "run_remote_control", side_effect=actions.append), patch.object(
        server, "logout_codex", side_effect=sign_out
    ):
        assert client.post("/auth/logout", json={}, **INGRESS).status_code == 200
    assert actions == ["stop", "logout"]
    assert not enabled_path.exists()
