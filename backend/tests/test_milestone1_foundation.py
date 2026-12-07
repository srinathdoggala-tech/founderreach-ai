import importlib
import json

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect

from app.core.crypto import get_fernet_key
from app.db.models import Base, Contact
from app.db.session import SessionLocal
from app.send.fake_transport import FakeTransport
from app.send.smtp_adapter import GmailAdapter, default_transport
from conftest import configure_sender


def test_test_only_mode_blocks_live_smtp_even_without_env_override(client, monkeypatch):
    monkeypatch.delenv("FINIMATIC_TRANSPORT", raising=False)
    monkeypatch.delenv("FINIMATIC_ALLOW_LIVE_SEND", raising=False)

    client.post(
        "/api/settings",
        json={
            "gmail_user": "founder-seeker@example.test",
            "gmail_app_password": "real-looking-password",
            "email_transport": "gmail_api",
            "gmail_api_client_id": "cid",
            "gmail_api_client_secret": "csecret",
            "gmail_api_refresh_token": "rtoken",
            "test_only_mode": False,
        },
    )

    settings = client.get("/api/settings").json()
    assert settings["test_only_mode"] is True
    assert settings["live_send_allowed"] is False
    assert isinstance(default_transport(), FakeTransport)
    with SessionLocal() as db:
        adapter = GmailAdapter.from_settings(db)
        assert isinstance(adapter.transport, FakeTransport)


def test_zero_credential_verify_canary_and_persisted_test_outbox(client):
    verify = client.post("/api/settings/verify-smtp").json()
    assert verify["readiness"] == "smtp_verified"
    assert verify["test_only"] is True

    first_canary = client.post("/api/canary/send").json()
    assert first_canary["status"] == "success"
    assert client.get("/api/settings").json()["mode"] == "DRY-RUN"

    client.post("/api/settings", json={"dry_run": False, "send_window_start": "00:00", "send_window_end": "23:59"})
    assert client.get("/api/settings").json()["mode"] == "TEST-ONLY"

    repeat_canary = client.post("/api/canary/send?force=true").json()
    assert repeat_canary["status"] == "success"

    contact = client.post(
        "/api/contacts",
        json={"email": "aarav@kisanledger.example.test", "creator_name": "Aarav Verma", "business_name": "KisanLedger", "source": "manual"},
    ).json()
    draft = client.post(
        "/api/drafts",
        json={
            "contact_id": contact["id"],
            "subject": "Backend internship inquiry",
            "body": "Hi Aarav, I built an open-source ledger API in FastAPI and would love to contribute for 6 months.",
        },
    ).json()
    approved = client.post(f"/api/drafts/{draft['id']}/approve").json()
    assert approved["delivery_status"] == "sent"

    outbox = client.get("/api/send/outbox").json()
    assert outbox["total"] >= 3
    assert any(item["recipient"] == "aarav@kisanledger.example.test" and item["source"] == "queue" for item in outbox["items"])

    cleared = client.delete("/api/send/outbox").json()
    assert cleared["cleared"] >= 3
    assert client.get("/api/send/outbox").json()["total"] == 0


def test_csv_import_preserves_extra_columns_and_founder_aliases(client):
    csv_content = (
        "founder_name,email,company_name,sector,stage,city,hiring_status,hook\n"
        "Meera Nair,meera@finpulse.example.test,FinPulse AI,Fintech,Seed,Bengaluru,Actively Hiring,Launching UPI reconciliation SDK\n"
    )
    preview = client.post(
        "/api/import/preview",
        json={"format": "csv", "filename": "founders.csv", "content": csv_content},
    ).json()
    assert preview["summary"]["accepted"] == 1

    committed = client.post(
        "/api/import/commit",
        json={"batch_id_temp": preview["batch_id_temp"]},
    ).json()
    assert committed["summary"]["accepted"] == 1

    with SessionLocal() as db:
        contact = db.query(Contact).filter_by(email="meera@finpulse.example.test").one()
        assert contact.creator_name == "Meera Nair"
        assert contact.business_name == "FinPulse AI"
        assert contact.lead_category == "Fintech"
        assert "UPI reconciliation SDK" in (contact.personalization or "")
        custom = json.loads(contact.custom_fields or "{}")
        assert custom["stage"] == "Seed"
        assert custom["city"] == "Bengaluru"
        assert custom["hiring_status"] == "Actively Hiring"


def test_failed_ai_generation_does_not_persist_empty_draft_row(client):
    configure_sender(client, canary_verified=True)
    contact = client.post(
        "/api/contacts",
        json={"email": "founder@emptycheck.example.test", "creator_name": "Kiran Rao", "source": "manual"},
    ).json()
    res = client.post("/api/drafts/generate", json={"contact_id": contact["id"], "provider": "malformed_test"}).json()
    assert res["error_code"] == "malformed_output"
    assert client.get("/api/drafts").json()["total"] == 0


def test_alembic_upgrade_downgrade_0003_and_0004(tmp_path, monkeypatch):
    db_path = tmp_path / "alembic_cycle.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path.as_posix()}")
    cfg = Config("alembic.ini")
    command.upgrade(cfg, "head")
    command.downgrade(cfg, "0002_agent_tables")
    command.upgrade(cfg, "head")

    engine = create_engine(f"sqlite:///{db_path.as_posix()}")
    tables = set(inspect(engine).get_table_names()) - {"alembic_version"}
    assert tables == set(Base.metadata.tables)


def test_get_fernet_key_appends_without_overwriting_existing_env(tmp_path, monkeypatch):
    import app.core.crypto as crypto_mod

    fake_backend = tmp_path / "backend"
    (fake_backend / "app" / "core").mkdir(parents=True)
    env_file = fake_backend / ".env"
    env_file.write_text("DATABASE_URL=sqlite:///./custom.db\nFINIMATIC_TRANSPORT=fake\n", encoding="utf-8")

    monkeypatch.delenv("FERNET_KEY", raising=False)
    monkeypatch.setattr(crypto_mod, "_backend_root", lambda: fake_backend)

    generated = get_fernet_key()
    assert generated
    updated = env_file.read_text(encoding="utf-8")
    assert "DATABASE_URL=sqlite:///./custom.db" in updated
    assert "FINIMATIC_TRANSPORT=fake" in updated
    assert f"FERNET_KEY={generated}" in updated
