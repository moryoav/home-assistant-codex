"""Check managed policy through the packaged native daemon without a relay or account."""

import json
import os
from pathlib import Path
import socket

from websocket import create_connection


def main():
    socket_path = Path(os.environ["CODEX_HOME"]) / "app-server-control/app-server-control.sock"
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
        connection.settimeout(10)
        connection.connect(str(socket_path))
        ws = create_connection("ws://localhost", socket=connection, timeout=10)

        def request(request_id, method, params):
            ws.send(json.dumps({"id": request_id, "method": method, "params": params}))
            while True:
                message = json.loads(ws.recv())
                if message.get("id") == request_id:
                    return message

        response = request(1, "initialize", {"clientInfo": {"name": "remote-policy-smoke", "version": "1"}})
        assert "result" in response, response
        ws.send(json.dumps({"method": "initialized"}))
        default = request(2, "thread/start", {"cwd": "/config", "ephemeral": True})["result"]
        assert default["sandbox"]["type"] == "workspaceWrite", default
        request_params = {
            "cwd": "/config", "ephemeral": True, "sandbox": "danger-full-access",
            "approvalPolicy": "never", "approvalsReviewer": "auto_review",
        }
        limited = request(3, "thread/start", request_params)["result"]
        assert limited["sandbox"]["type"] in ("readOnly", "workspaceWrite"), limited
        for thread in (default, limited):
            assert thread["approvalPolicy"] == "on-request" and thread["approvalsReviewer"] == "user", thread
        for request_id, override in enumerate((
            {"sandboxPolicy": {"type": "dangerFullAccess"}},
            {"approvalPolicy": "never"},
            {"approvalsReviewer": "auto_review"},
        ), start=4):
            result = request(request_id, "turn/start", {
                "threadId": default["thread"]["id"],
                "input": [{"type": "text", "text": "Say hello."}],
                **override,
            })
            assert "invalid thread settings override" in result.get("error", {}).get("message", ""), result
        ws.close()
    print("Native daemon enforced the worker sandbox and user approvals at thread and turn start.")


if __name__ == "__main__":
    main()
