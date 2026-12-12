"""Opt-in integration: real JWT verification, API, RLS role and disposable PostgreSQL."""

from __future__ import annotations

import json
import os
import socket
import subprocess
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from time import monotonic, sleep
from typing import Any
from uuid import uuid4

import httpx
import jwt
import psycopg
import pytest
import uvicorn
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import FastAPI
from fastapi.testclient import TestClient
from httpx import Response

from app.core.config import Settings
from app.main import create_app

MIGRATIONS = Path(__file__).resolve().parents[2] / "supabase/migrations"
SOCIAL = "/api/v1/social-meet"
INVITES = SOCIAL + "/spotmeeting"


@pytest.fixture
def pg_cluster(tmp_path: Path) -> Iterator[tuple[str, str]]:
    raw = os.getenv("CIVICATION_TEST_POSTGRES_BIN")
    if not raw:
        pytest.skip("Set CIVICATION_TEST_POSTGRES_BIN to a local PostgreSQL bin directory")
    binaries = Path(raw)
    data = tmp_path / "pg"
    # No external DSN: loopback only, ephemeral passwords and an empty cluster.
    with socket.socket() as selected_port:
        selected_port.bind(("127.0.0.1", 0))
        port = str(selected_port.getsockname()[1])
    base_dsn = f"dbname=postgres host=127.0.0.1 port={port}"
    admin_password, backend_password = uuid4().hex, uuid4().hex
    password_file = tmp_path / "admin-password"
    password_file.touch(mode=0o600)
    password_file.write_text(admin_password + "\n")
    subprocess.run(
        [
            binaries / "initdb",
            "-D",
            data,
            "-U",
            "fixture_admin",
            "-A",
            "scram-sha-256",
            "--pwfile",
            password_file,
            "--no-locale",
            "--encoding=UTF8",
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    proc = subprocess.run(
        [
            binaries / "pg_ctl",
            "-D",
            data,
            "-l",
            tmp_path / "postgres.log",
            "-o",
            f"-h 127.0.0.1 -k '' -p {port}",
            "-w",
            "start",
        ],
        capture_output=True,
        text=True,
    )
    if proc.returncode:
        pytest.fail((tmp_path / "postgres.log").read_text())
    admin_dsn = base_dsn + f" user=fixture_admin password={admin_password}"
    try:
        with psycopg.connect(admin_dsn, autocommit=True) as conn:
            conn.execute("""
                create role authenticated nologin;
                create role anon nologin;
                create schema auth;
                create table auth.users (id uuid primary key);
                create function auth.uid() returns uuid language sql stable as
                    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
                grant usage on schema auth to authenticated;
            """)
            for migration in sorted(MIGRATIONS.glob("*.sql")):
                conn.execute(migration.read_text())
            conn.execute(f"alter role history_go_backend login password '{backend_password}'")
            conn.execute("""
                update public.hg_social_meet_feature_flags
                set enabled=true, rollout_percent=100
                where feature_key='spotmeeting_discovery'
            """)
        # The real application's connection is never the fixture admin/superuser.
        backend_url = (
            f"postgresql+psycopg://history_go_backend:{backend_password}@127.0.0.1:{port}/postgres"
        )
        yield admin_dsn, backend_url
    finally:
        subprocess.run(
            [binaries / "pg_ctl", "-D", data, "-m", "immediate", "-w", "stop"],
            capture_output=True,
            text=True,
            check=True,
        )


@pytest.fixture
def local_identity() -> Iterator[tuple[str, rsa.RSAPrivateKey]]:
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(private.public_key()))
    public_jwk.update({"kid": "civication-fixture", "use": "sig", "alg": "RS256"})

    class Keys(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            if self.path != "/auth/v1/.well-known/jwks.json":
                self.send_error(404)
                return
            body = json.dumps({"keys": [public_jwk]}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    server = ThreadingHTTPServer(("127.0.0.1", 0), Keys)
    host = f"http://127.0.0.1:{server.server_port}"
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield host, private
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


def _expect(response: Response, status: int) -> Any:
    assert response.status_code == status, response.text
    return response.json()


def test_two_authenticated_players_plan_and_cancel_without_a_physical_meeting(
    pg_cluster: tuple[str, str],
    local_identity: tuple[str, rsa.RSAPrivateKey],
) -> None:
    admin_dsn, backend_url = pg_cluster
    auth_host, signing_key = local_identity
    anna, bo, outsider = (uuid4() for _ in range(3))
    with psycopg.connect(admin_dsn, autocommit=True) as conn:
        for player in (anna, bo, outsider):
            conn.execute("insert into auth.users (id) values (%s)", (player,))

    def headers(player: object) -> dict[str, str]:
        encoded = jwt.encode(
            {
                "sub": str(player),
                "aud": "authenticated",
                "iss": f"{auth_host}/auth/v1",
                "exp": datetime.now(UTC) + timedelta(minutes=5),
                "role": "authenticated",
            },
            signing_key,
            algorithm="RS256",
            headers={"kid": "civication-fixture"},
        )
        return {"Authorization": "Bearer " + encoded}

    a, b, other = (headers(p) for p in (anna, bo, outsider))
    settings = Settings(
        _env_file=None,
        environment="test",
        database_url=backend_url,
        supabase_url=auth_host,
        spotmeeting_discovery_enabled=True,
    )
    app = create_app(settings)

    def publish(client: TestClient, who: dict[str, str], name: str) -> str:
        return _expect(
            client.put(
                SOCIAL + "/profile",
                headers=who,
                json={
                    "displayName": name,
                    "profileVisibility": "discoverable",
                    "previewConfirmed": True,
                    "consentVersion": "social_meet_identity_v1",
                    "interestPlaces": ["st_hanshaugen_park"],
                },
            ),
            200,
        )["profileId"]

    def proposal(target: str, date: str) -> dict[str, Any]:
        return {
            "recipientProfileId": target,
            "idempotencyKey": str(uuid4()),
            "presetMessageId": "route_one_day",
            "context": {
                "contextType": "civication",
                "contextId": f"st_hanshaugen_park:{date}:0980",
                "title": "Civication · St. Hanshaugen park",
                "reason": "Avtale på spillklokka, ikke et fysisk møte.",
                "sourceSurface": "civicationMinDag",
            },
        }

    with TestClient(app) as client:
        _expect(client.get(INVITES + "/inbox"), 401)
        anna_profile = publish(client, a, "Anna lokal")
        bo_profile = publish(client, b, "Bo lokal")
        discovered = _expect(
            client.post(
                INVITES + "/discovery/context-candidates",
                headers=a,
                json={
                    "mode": "match",
                    "context": {"contextType": "place", "contextId": "st_hanshaugen_park"},
                },
            ),
            200,
        )
        assert [c["profile"]["profileId"] for c in discovered["candidates"]] == [bo_profile]
        body = proposal(bo_profile, "2026-12-09")
        pending = _expect(client.post(INVITES + "/invites", headers=a, json=body), 201)
        ref = pending["inviteId"]
        assert pending["state"] == "pending"
        assert str(anna) not in json.dumps(pending) and str(bo) not in json.dumps(pending)
        retry = _expect(client.post(INVITES + "/invites", headers=a, json=body), 201)
        assert retry["inviteId"] == ref

        def change(who: dict[str, str], action: str, version: int) -> Response:
            return client.post(
                f"{INVITES}/invites/{ref}/{action}", headers=who, json={"expectedVersion": version}
            )

        def items(who: dict[str, str], suffix: str = "") -> list[dict[str, Any]]:
            return _expect(client.get(INVITES + "/inbox" + suffix, headers=who), 200)["invites"]

        assert not items(other)
        _expect(change(other, "accept", 1), 404)
        _expect(change(a, "accept", 1), 409)
        b_items = items(b)
        assert [p["inviteId"] for p in b_items] == [ref]
        assert b_items[0]["actorCanAct"]["canAccept"]
        accepted = _expect(change(b, "accept", 1), 200)
        assert accepted["version"] == 2
        assert not accepted["actorCanAct"]["canComplete"]
        assert items(a, "?state=accepted")[0]["context"] == body["context"]
        _expect(change(a, "cancel", 1), 409)
        _expect(change(b, "complete", 2), 409)
        assert _expect(change(a, "cancel", 2), 200)["state"] == "cancelled"
        assert not items(a, "?state=accepted") and not items(b, "?state=accepted")

        reverse = _expect(
            client.post(INVITES + "/invites", headers=b, json=proposal(anna_profile, "2026-12-10")),
            201,
        )
        ref = reverse["inviteId"]
        assert _expect(change(a, "accept", 1), 200)["state"] == "accepted"
        _expect(
            client.post(
                SOCIAL + "/blocks",
                headers=a,
                json={
                    "blockedProfileId": bo_profile,
                    "relatedInviteId": ref,
                },
            ),
            201,
        )
        assert not items(a, "?state=accepted") and not items(b, "?state=accepted")
        assert not items(other)

        with psycopg.connect(admin_dsn) as conn:
            assert conn.execute("""
                select count(*) from public.hg_spotmeeting_invites
                where context_type <> 'civication'
            """).fetchone() == (0,)
            assert conn.execute("""
                select count(*) from public.hg_profiles where current_place_id is not null
            """).fetchone() == (0,)


@contextmanager
def _serve_http(app: FastAPI) -> Iterator[str]:
    # Pre-bind so the URL cannot point at any preexisting service.
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        server = uvicorn.Server(uvicorn.Config(app, log_level="warning", ws="none"))
        thread = Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        thread.start()
        try:
            deadline = monotonic() + 5
            while not server.started and monotonic() < deadline:
                sleep(0.03)
            assert server.started, "Local FastAPI test server did not start"
            yield f"http://127.0.0.1:{port}"
        finally:
            server.should_exit = True
            thread.join(timeout=10)


def test_two_browser_sessions_use_the_real_meeting_api(
    pg_cluster: tuple[str, str],
    local_identity: tuple[str, rsa.RSAPrivateKey],
) -> None:
    if os.getenv("CIVICATION_TEST_WITH_NODE") != "1":
        pytest.skip("Set CIVICATION_TEST_WITH_NODE=1 after installing repository npm dependencies")
    admin_dsn, backend_url = pg_cluster
    auth_host, signing_key = local_identity
    with psycopg.connect(admin_dsn, autocommit=True) as conn:
        players = [uuid4(), uuid4()]
        for player in players:
            conn.execute("insert into auth.users (id) values (%s)", (player,))

    tokens = [
        jwt.encode(
            {
                "sub": str(player),
                "aud": "authenticated",
                "iss": f"{auth_host}/auth/v1",
                "exp": datetime.now(UTC) + timedelta(minutes=5),
                "role": "authenticated",
            },
            signing_key,
            algorithm="RS256",
            headers={"kid": "civication-fixture"},
        )
        for player in players
    ]
    app = create_app(
        Settings(
            _env_file=None,
            environment="test",
            database_url=backend_url,
            supabase_url=auth_host,
            spotmeeting_discovery_enabled=True,
        )
    )
    with _serve_http(app) as base:
        profile = None
        for token, name in zip(tokens, ["Anna lokal", "Bo lokal"], strict=True):
            profile = _expect(
                httpx.put(
                    base + SOCIAL + "/profile",
                    headers={"Authorization": "Bearer " + token},
                    json={
                        "displayName": name,
                        "profileVisibility": "discoverable",
                        "previewConfirmed": True,
                        "consentVersion": "social_meet_identity_v1",
                        "interestPlaces": ["st_hanshaugen_park"],
                    },
                    trust_env=False,
                ),
                200,
            )
        assert profile is not None
        result = subprocess.run(
            ["node", str(MIGRATIONS.parents[1] / "tests/civication-player-meet-live.cjs")],
            input=json.dumps(
                {
                    "base": base,
                    "a": tokens[0],
                    "b": tokens[1],
                    "recipientProfile": profile["profileId"],
                }
            ),
            text=True,
            capture_output=True,
            timeout=45,
            check=False,
        )
        assert result.returncode == 0, result.stderr
