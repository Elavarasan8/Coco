"""JSON handlers for the ThennanThoopu book.

Amounts are paise. The sample book's today stays the business as-of date.
Writes stay refused until the caller holds an edit lock, then Save bumps
the row version and releases the lock. Cancel releases it and writes nothing.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import sys
import uuid
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "calc"))

import book
import readings

SCOPES = {"farm", "harvest", "pay", "employee", "buyers", "buyer", "market"}
FIELD_LOCKS = {"pay", "buyer"}
SESSIONS: dict[str, str] = {}
KOLKATA = ZoneInfo("Asia/Kolkata")


class ApiError(Exception):
    def __init__(self, status: int, error: str, **extra):
        self.status = status
        self.payload = {"error": error, **extra}


def connect(db_path: str) -> sqlite3.Connection:
    con = sqlite3.connect(db_path, isolation_level=None)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    con.execute("PRAGMA busy_timeout = 5000")
    return con


@contextmanager
def transaction(con: sqlite3.Connection):
    con.execute("BEGIN IMMEDIATE")
    try:
        yield
    except Exception:
        con.rollback()
        raise
    else:
        con.commit()


def now_iso() -> str:
    return datetime.now(KOLKATA).isoformat(timespec="seconds")


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 20_000)
    return "pbkdf2$" + salt.hex() + "$" + digest.hex()


def check_password(password: str, stored: str) -> bool:
    if not stored or not stored.startswith("pbkdf2$"):
        return False
    try:
        _, salt_hex, digest_hex = stored.split("$", 2)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), 20_000)
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(digest.hex(), digest_hex)


def cookies(header: str) -> dict[str, str]:
    found = {}
    for part in (header or "").split(";"):
        if "=" not in part:
            continue
        key, value = part.strip().split("=", 1)
        found[key] = value
    return found


def cookie_header(token: str, clear: bool = False) -> tuple[str, str]:
    if clear:
        return ("Set-Cookie", "session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0")
    return ("Set-Cookie", f"session={token}; HttpOnly; Path=/; SameSite=Lax")


def current_user(con: sqlite3.Connection, headers: dict) -> sqlite3.Row:
    token = cookies(headers.get("cookie", "")).get("session")
    user_id = SESSIONS.get(token or "")
    if not user_id:
        raise ApiError(401, "unauthorized")
    row = con.execute("SELECT * FROM app_user WHERE id = ?", (user_id,)).fetchone()
    if row is None or row["disabled_at"]:
        raise ApiError(401, "unauthorized")
    return row


def require_owner(user: sqlite3.Row) -> None:
    if user["role"] != "owner":
        raise ApiError(403, "forbidden")


def start_session(user_id: str) -> str:
    token = secrets.token_urlsafe(32)
    SESSIONS[token] = user_id
    return token


def public_user(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "role": row["role"],
        "name": row["name"],
        "business_id": row["business_id"],
        "locale": row["locale"],
    }


def require_key(headers: dict) -> str:
    key = headers.get("idempotency-key")
    if not key:
        raise ApiError(422, "k.need")
    return key


def require_version(headers: dict) -> int:
    raw = headers.get("if-match")
    if raw is None or str(raw).strip() == "":
        raise ApiError(422, "k.need")
    text = str(raw).strip().strip('"')
    if not text.isdigit():
        raise ApiError(409, "version_conflict")
    return int(text)


def iso_date(value, code: str = "k.badDate") -> str:
    if not isinstance(value, str) or len(value) != 10:
        raise ApiError(422, code)
    try:
        datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        raise ApiError(422, code) from None
    return value


def pos_int(value, code: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value <= 0:
        raise ApiError(422, code)
    return value


def non_neg_int(value, code: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise ApiError(422, code)
    return value


def need_text(body: dict, key: str) -> str:
    value = body.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ApiError(422, "k.need")
    return value.strip()


def book_year(con: sqlite3.Connection, business_id: str) -> int:
    row = con.execute("SELECT book_year FROM business WHERE id = ?", (business_id,)).fetchone()
    if row is None:
        raise ApiError(404, "not_found")
    return int(row["book_year"])


def audit(con, user, action: str, entity: str, entity_id: str, version: int | None, before, after) -> None:
    con.execute(
        """
        INSERT INTO audit_event (
          id, business_id, actor_id, at, action, entity, entity_id, version, before_json, after_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            new_id("aud"),
            user["business_id"],
            user["id"],
            now_iso(),
            action,
            entity,
            entity_id,
            version,
            None if before is None else json.dumps(before),
            None if after is None else json.dumps(after),
        ),
    )


def request_hash(path: str, body: dict) -> str:
    raw = json.dumps({"path": path, "body": body}, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode()).hexdigest()


def idempotency_lookup(con, user, key: str, digest: str):
    row = con.execute(
        "SELECT request_hash, response FROM idempotency_key WHERE user_id = ? AND key = ?",
        (user["id"], key),
    ).fetchone()
    if row is None:
        return None
    if row["request_hash"] != digest:
        raise ApiError(409, "idempotency_conflict")
    return json.loads(row["response"])


def idempotency_store(con, user, key: str, digest: str, status: int, body: dict) -> None:
    con.execute(
        """
        INSERT INTO idempotency_key (user_id, key, request_hash, response, created_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (user["id"], key, digest, json.dumps({"status": status, "body": body}), now_iso()),
    )


def contract_row(con, business_id: str, farm_id: str):
    year = book_year(con, business_id)
    row = con.execute(
        """
        SELECT c.*, f.name AS farm_name, f.version AS farm_version
        FROM lease_contract AS c
        JOIN farm AS f ON f.id = c.farm_id
        WHERE c.business_id = ? AND c.farm_id = ? AND c.year = ?
        """,
        (business_id, farm_id, year),
    ).fetchone()
    if row is None:
        raise ApiError(404, "not_found")
    return row


def paid_on_contract(con, contract_id: str) -> int:
    row = con.execute(
        "SELECT COALESCE(SUM(amount_paise), 0) AS paid FROM lease_installment WHERE contract_id = ?",
        (contract_id,),
    ).fetchone()
    return int(row["paid"])


def lock_subject(body: dict, scope: str) -> dict:
    subject = {}
    if scope == "farm":
        subject["farm_id"] = need_text(body, "farm_id")
    elif scope == "buyer":
        subject["agreement_id"] = need_text(body, "agreement_id")
    elif scope == "buyers" and body.get("agreement_id"):
        subject["agreement_id"] = need_text(body, "agreement_id")
    elif scope == "market" and body.get("region_id"):
        subject["region_id"] = need_text(body, "region_id")
    elif scope == "harvest" and body.get("cycle_n") is not None:
        subject["cycle_n"] = pos_int(body.get("cycle_n"), "k.badCycle")
    elif scope == "employee":
        subject["worker_id"] = need_text(body, "worker_id")
    return subject


def version_for_subject(con, user, scope: str, subject: dict) -> int | None:
    if scope == "farm" and subject.get("farm_id"):
        return int(contract_row(con, user["business_id"], subject["farm_id"])["version"])
    if subject.get("agreement_id") and scope in {"buyer", "buyers"}:
        row = con.execute(
            "SELECT version FROM sale_agreement WHERE id = ? AND business_id = ?",
            (subject["agreement_id"], user["business_id"]),
        ).fetchone()
        if row is None:
            raise ApiError(404, "not_found")
        return int(row["version"])
    if scope == "market" and subject.get("region_id"):
        row = con.execute(
            "SELECT version FROM market_quote WHERE region_id = ? AND business_id = ?",
            (subject["region_id"], user["business_id"]),
        ).fetchone()
        if row is None:
            raise ApiError(404, "not_found")
        return int(row["version"])
    if scope == "harvest" and subject.get("cycle_n"):
        row = con.execute(
            """
            SELECT version FROM harvest_cycle
            WHERE business_id = ? AND year = ? AND n = ?
            """,
            (user["business_id"], book_year(con, user["business_id"]), subject["cycle_n"]),
        ).fetchone()
        if row is None:
            raise ApiError(404, "not_found")
        return int(row["version"])
    if scope == "employee" and subject.get("worker_id"):
        row = con.execute(
            "SELECT version FROM worker WHERE id = ? AND business_id = ?",
            (subject["worker_id"], user["business_id"]),
        ).fetchone()
        if row is None:
            raise ApiError(404, "not_found")
        return int(row["version"])
    return None


def lock_view(con, row: sqlite3.Row) -> dict:
    holder = con.execute("SELECT name FROM app_user WHERE id = ?", (row["user_id"],)).fetchone()
    draft = json.loads(row["draft"] or "{}")
    return {
        "id": row["id"],
        "scope": row["scope"],
        "subject": draft.get("subject") or {},
        "fields": draft.get("fields"),
        "version_seen": row["version_seen"],
        "holder": holder["name"] if holder else row["user_id"],
        "at": row["created_at"],
    }


def acquire_lock(con, user, body: dict) -> tuple[int, dict]:
    scope = body.get("scope")
    if scope not in SCOPES:
        raise ApiError(422, "k.need")
    if user["role"] == "field" and scope not in FIELD_LOCKS:
        raise ApiError(403, "forbidden")
    subject = lock_subject(body, scope)
    other = con.execute(
        """
        SELECT l.created_at, u.name AS holder
        FROM edit_lock AS l
        JOIN app_user AS u ON u.id = l.user_id
        WHERE l.business_id = ? AND l.scope = ? AND l.released_at IS NULL AND l.user_id != ?
        """,
        (user["business_id"], scope, user["id"]),
    ).fetchone()
    if other is not None:
        raise ApiError(409, "lock_held", holder=other["holder"], at=other["created_at"])
    mine = con.execute(
        """
        SELECT * FROM edit_lock
        WHERE business_id = ? AND scope = ? AND user_id = ? AND released_at IS NULL
        """,
        (user["business_id"], scope, user["id"]),
    ).fetchone()
    if mine is not None:
        return 200, lock_view(con, mine)
    seen = version_for_subject(con, user, scope, subject)
    lock_id = new_id("lock")
    stamp = now_iso()
    draft = {"subject": subject, "fields": None}
    con.execute(
        """
        INSERT INTO edit_lock (
          id, business_id, scope, user_id, draft, version_seen, created_at, created_by, updated_at, updated_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            lock_id,
            user["business_id"],
            scope,
            user["id"],
            json.dumps(draft),
            seen,
            stamp,
            user["id"],
            stamp,
            user["id"],
        ),
    )
    audit(con, user, "lock", "edit_lock", lock_id, 1, None, {"scope": scope, "subject": subject})
    stored = con.execute("SELECT * FROM edit_lock WHERE id = ?", (lock_id,)).fetchone()
    return 201, lock_view(con, stored)


def open_lock(con, user, scope: str, subject_key: str | None = None, subject_value=None) -> sqlite3.Row:
    row = con.execute(
        """
        SELECT * FROM edit_lock
        WHERE business_id = ? AND scope = ? AND user_id = ? AND released_at IS NULL
        """,
        (user["business_id"], scope, user["id"]),
    ).fetchone()
    if row is None:
        raise ApiError(409, "read_only")
    if subject_key is not None:
        draft = json.loads(row["draft"] or "{}")
        current = (draft.get("subject") or {}).get(subject_key)
        if current != subject_value:
            raise ApiError(409, "read_only")
    return row


def release_lock(con, user, lock_id: str, action: str) -> None:
    row = con.execute(
        "SELECT * FROM edit_lock WHERE id = ? AND business_id = ?",
        (lock_id, user["business_id"]),
    ).fetchone()
    if row is None:
        raise ApiError(404, "not_found")
    if row["user_id"] != user["id"]:
        raise ApiError(403, "forbidden")
    if row["released_at"]:
        raise ApiError(404, "not_found")
    stamp = now_iso()
    con.execute(
        """
        UPDATE edit_lock
        SET released_at = ?, updated_at = ?, updated_by = ?, version = version + 1
        WHERE id = ? AND released_at IS NULL
        """,
        (stamp, stamp, user["id"], lock_id),
    )
    audit(con, user, action, "edit_lock", lock_id, int(row["version"]) + 1, json.loads(row["draft"] or "{}"), None)


def bump(con, sql: str, params: tuple) -> None:
    cur = con.execute(sql, params)
    if cur.rowcount != 1:
        raise ApiError(409, "version_conflict")


def assert_seen(lock, version: int) -> None:
    if lock["version_seen"] is not None and int(lock["version_seen"]) != version:
        raise ApiError(409, "version_conflict")


def redact_book(data: dict) -> dict:
    """Field may read the book, not the profit split, rates, or commission."""
    hidden = {
        "nut_sales_paise",
        "lease_paid_paise",
        "wages_paise",
        "truck_spend_paise",
        "commission_paise",
        "months",
        "farmers",
        "pay_run",
        "pay_run_15",
        "settlement_gross_paise",
        "cost_per_nut_rupees",
        "cost_per_nut_paise",
    }
    farm_hidden = {"profit_paise", "nut_sales_paise", "lease_paid_paise", "attributed_wages_paise"}
    out = {key: value for key, value in data.items() if key not in hidden}
    out["farms"] = []
    for farm in data.get("farms") or []:
        out["farms"].append({key: value for key, value in farm.items() if key not in farm_hidden})
    alerts = []
    for alert in data.get("alerts") or []:
        if alert.get("kind") == "pay_ready":
            alert = {key: value for key, value in alert.items() if key != "net_paise"}
            alert["unposted"] = True
        alerts.append(alert)
    out["alerts"] = alerts
    return out


def day_book(con, business_id: str) -> dict:
    rows = con.execute(
        """
        SELECT id, source_type, source_id, posted_on, direction, method, amount_paise, party_label
        FROM ledger_post
        WHERE business_id = ?
        ORDER BY posted_on, id
        """,
        (business_id,),
    ).fetchall()

    def total(direction: str, method: str) -> int:
        return sum(int(row["amount_paise"]) for row in rows if row["direction"] == direction and row["method"] == method)

    def gap(source_type: str, direction: str | None = None) -> int:
        amount = 0
        for row in rows:
            if row["source_type"] != source_type or row["method"] is not None:
                continue
            if direction and row["direction"] != direction:
                continue
            amount += int(row["amount_paise"])
        return amount

    return {
        "cash_out_paise": total("out", "cash"),
        "bank_out_paise": total("out", "bank"),
        "cash_in_paise": total("in", "cash"),
        "bank_in_paise": total("in", "bank"),
        "gap_wage_paise": gap("wage_post"),
        "gap_truck_paise": gap("truck_spend"),
        "gap_load_in_paise": gap("load", "in"),
        "lines": [dict(row) for row in rows],
    }


def farm_detail(con, user, farm_id: str) -> dict:
    contract = contract_row(con, user["business_id"], farm_id)
    paid = paid_on_contract(con, contract["id"])
    trees = int(contract["trees"])
    rate = int(contract["rate_paise"])
    installments = [
        dict(row)
        for row in con.execute(
            """
            SELECT id, paid_on, amount_paise, payee, method, version
            FROM lease_installment
            WHERE contract_id = ?
            ORDER BY paid_on, id
            """,
            (contract["id"],),
        )
    ]
    decision = con.execute(
        "SELECT choice, reason FROM renewal_decision WHERE farm_id = ? AND business_id = ?",
        (farm_id, user["business_id"]),
    ).fetchone()
    body = {
        "id": farm_id,
        "name": contract["farm_name"],
        "trees": trees,
        "version": int(contract["version"]),
        "farm_version": int(contract["farm_version"]),
        "contract_paise": trees * rate,
        "lease_paid_paise": paid,
        "balance_paise": trees * rate - paid,
        "next_due_on": contract["next_due_on"],
        "next_due_paise": contract["next_due_paise"],
        "installments": installments,
        "decision": None
        if decision is None
        else {"choice": decision["choice"], "reason": decision["reason"]},
    }
    if user["role"] == "field":
        body.pop("lease_paid_paise", None)
        if body["decision"]:
            body["decision"] = {"choice": body["decision"]["choice"]}
    else:
        body["rate_paise"] = rate
    return body


def workers(con, user) -> list[dict]:
    rows = con.execute(
        """
        SELECT id, name, role, pay_basis, rate_paise, qty_10, qty_15
        FROM worker
        WHERE business_id = ?
        ORDER BY rowid
        """,
        (user["business_id"],),
    ).fetchall()
    out = []
    for row in rows:
        item = {"id": row["id"], "name": row["name"], "role": row["role"], "pay_basis": row["pay_basis"]}
        if user["role"] == "owner":
            item["rate_paise"] = int(row["rate_paise"])
            item["qty_10"] = int(row["qty_10"])
            item["qty_15"] = int(row["qty_15"])
        out.append(item)
    return out


def post_installment(con, user, farm_id: str, body: dict, headers: dict, path: str) -> tuple[int, dict]:
    require_owner(user)
    key = require_key(headers)
    version = require_version(headers)
    paid_on = iso_date(body.get("paid_on"))
    amount = pos_int(body.get("amount_paise"), "k.badAmount")
    payee = need_text(body, "payee")
    method = body.get("method")
    if method not in {"bank", "cash"}:
        raise ApiError(422, "k.need")
    digest = request_hash(path, body)
    with transaction(con):
        stored = idempotency_lookup(con, user, key, digest)
        if stored:
            return int(stored["status"]), stored["body"]
        lock = open_lock(con, user, "farm", "farm_id", farm_id)
        assert_seen(lock, version)
        contract = contract_row(con, user["business_id"], farm_id)
        if int(contract["version"]) != version:
            raise ApiError(409, "version_conflict")
        already = paid_on_contract(con, contract["id"])
        if already + amount > int(contract["trees"]) * int(contract["rate_paise"]):
            raise ApiError(422, "k.over")
        installment_id = new_id("li")
        ledger_id = new_id("lg")
        stamp = now_iso()
        con.execute(
            """
            INSERT INTO lease_installment (
              id, business_id, contract_id, paid_on, amount_paise, payee, method, in_feed,
              created_by, updated_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
            """,
            (
                installment_id,
                user["business_id"],
                contract["id"],
                paid_on,
                amount,
                payee,
                method,
                user["id"],
                user["id"],
                stamp,
                stamp,
            ),
        )
        con.execute(
            """
            INSERT INTO ledger_post (
              id, business_id, source_type, source_id, posted_on, direction, method,
              amount_paise, party_label, created_by, updated_by, created_at, updated_at
            ) VALUES (?, ?, 'lease_installment', ?, ?, 'out', ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ledger_id,
                user["business_id"],
                installment_id,
                paid_on,
                method,
                amount,
                payee,
                user["id"],
                user["id"],
                stamp,
                stamp,
            ),
        )
        bump(
            con,
            """
            UPDATE lease_contract
            SET version = version + 1, updated_at = ?, updated_by = ?
            WHERE id = ? AND version = ?
            """,
            (stamp, user["id"], contract["id"], version),
        )
        audit(
            con,
            user,
            "create",
            "lease_installment",
            installment_id,
            version + 1,
            None,
            {"amount_paise": amount, "paid_on": paid_on},
        )
        release_lock(con, user, lock["id"], "unlock")
        payload = {
            "id": installment_id,
            "ledger_id": ledger_id,
            "amount_paise": amount,
            "version": version + 1,
            "lease_paid_paise": already + amount,
        }
        idempotency_store(con, user, key, digest, 201, payload)
        return 201, payload


def patch_trees(con, user, farm_id: str, body: dict, headers: dict) -> tuple[int, dict]:
    require_owner(user)
    version = require_version(headers)
    trees = pos_int(body.get("trees"), "k.overTrees")
    with transaction(con):
        lock = open_lock(con, user, "farm", "farm_id", farm_id)
        assert_seen(lock, version)
        contract = contract_row(con, user["business_id"], farm_id)
        if int(contract["version"]) != version:
            raise ApiError(409, "version_conflict")
        paid = paid_on_contract(con, contract["id"])
        if trees * int(contract["rate_paise"]) < paid:
            raise ApiError(422, "k.overTrees")
        stamp = now_iso()
        bump(
            con,
            """
            UPDATE lease_contract
            SET trees = ?, version = version + 1, updated_at = ?, updated_by = ?
            WHERE id = ? AND version = ?
            """,
            (trees, stamp, user["id"], contract["id"], version),
        )
        audit(con, user, "update", "lease_contract", contract["id"], version + 1, {"trees": contract["trees"]}, {"trees": trees})
        release_lock(con, user, lock["id"], "unlock")
        return 200, {"trees": trees, "version": version + 1}


def patch_quote(con, user, region_id: str, body: dict, headers: dict) -> tuple[int, dict]:
    require_owner(user)
    version = require_version(headers)
    with_top = pos_int(body.get("with_top_paise"), "k.badAmount")
    without = pos_int(body.get("without_top_paise"), "k.badAmount")
    noted = iso_date(body.get("noted_on"))
    with transaction(con):
        lock = open_lock(con, user, "market", "region_id", region_id)
        assert_seen(lock, version)
        row = con.execute(
            "SELECT * FROM market_quote WHERE business_id = ? AND region_id = ?",
            (user["business_id"], region_id),
        ).fetchone()
        if row is None:
            raise ApiError(404, "not_found")
        if int(row["version"]) != version:
            raise ApiError(409, "version_conflict")
        stamp = now_iso()
        bump(
            con,
            """
            UPDATE market_quote
            SET with_top_paise = ?, without_top_paise = ?, noted_on = ?,
                version = version + 1, updated_at = ?, updated_by = ?
            WHERE id = ? AND version = ?
            """,
            (with_top, without, noted, stamp, user["id"], row["id"], version),
        )
        con.execute(
            """
            INSERT INTO market_quote_revision (
              id, business_id, region_id, with_top_paise, without_top_paise, noted_on, actor_id, at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (new_id("mqr"), user["business_id"], region_id, with_top, without, noted, user["id"], stamp),
        )
        audit(con, user, "update", "market_quote", row["id"], version + 1, {"with_top_paise": row["with_top_paise"]}, {"with_top_paise": with_top})
        release_lock(con, user, lock["id"], "unlock")
        return 200, {"region_id": region_id, "with_top_paise": with_top, "version": version + 1}


def insert_load(con, user, agreement_id: str, body: dict, headers: dict, path: str) -> tuple[int, dict]:
    if user["role"] not in {"owner", "field"}:
        raise ApiError(403, "forbidden")
    key = require_key(headers)
    version = require_version(headers)
    truck_no = need_text(body, "truck_no")
    marks = non_neg_int(body.get("marks"), "k.need")
    count = pos_int(body.get("count"), "k.badCount")
    advance = non_neg_int(body.get("advance_paise"), "k.badAmount")
    loaded_on = iso_date(body.get("loaded_on"))
    digest = request_hash(path, body)
    with transaction(con):
        stored = idempotency_lookup(con, user, key, digest)
        if stored:
            return int(stored["status"]), stored["body"]
        lock = open_lock(con, user, "buyer", "agreement_id", agreement_id)
        assert_seen(lock, version)
        agreement = con.execute(
            """
            SELECT a.*, b.name AS buyer_name
            FROM sale_agreement AS a
            JOIN buyer AS b ON b.id = a.buyer_id
            WHERE a.id = ? AND a.business_id = ?
            """,
            (agreement_id, user["business_id"]),
        ).fetchone()
        if agreement is None:
            raise ApiError(404, "not_found")
        if int(agreement["version"]) != version:
            raise ApiError(409, "version_conflict")
        price = int(agreement["price_paise"])
        if advance > count * price:
            raise ApiError(422, "k.overAdvance")
        load_id = new_id("ld")
        stamp = now_iso()
        con.execute(
            """
            INSERT INTO load (
              id, business_id, agreement_id, truck_no, marks, count, price_paise,
              advance_paise, loaded_on, created_by, updated_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                load_id,
                user["business_id"],
                agreement_id,
                truck_no,
                marks,
                count,
                price,
                advance,
                loaded_on,
                user["id"],
                user["id"],
                stamp,
                stamp,
            ),
        )
        ledger_id = None
        if advance > 0:
            ledger_id = new_id("lg")
            con.execute(
                """
                INSERT INTO ledger_post (
                  id, business_id, source_type, source_id, posted_on, direction, method,
                  amount_paise, party_label, created_by, updated_by, created_at, updated_at
                ) VALUES (?, ?, 'load', ?, ?, 'in', NULL, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ledger_id,
                    user["business_id"],
                    load_id,
                    loaded_on,
                    advance,
                    agreement["buyer_name"],
                    user["id"],
                    user["id"],
                    stamp,
                    stamp,
                ),
            )
        audit(con, user, "create", "load", load_id, 1, None, {"count": count, "price_paise": price, "advance_paise": advance})
        bump(
            con,
            """
            UPDATE sale_agreement
            SET version = version + 1, updated_at = ?, updated_by = ?
            WHERE id = ? AND version = ?
            """,
            (stamp, user["id"], agreement_id, version),
        )
        release_lock(con, user, lock["id"], "unlock")
        payload = {
            "id": load_id,
            "ledger_id": ledger_id,
            "price_paise": price,
            "count": count,
            "advance_paise": advance,
            "balance_paise": count * price - advance,
            "version": version + 1,
        }
        idempotency_store(con, user, key, digest, 201, payload)
        return 201, payload


def patch_agreement_price(con, user, agreement_id: str, body: dict, headers: dict) -> tuple[int, dict]:
    require_owner(user)
    version = require_version(headers)
    price = pos_int(body.get("price_paise"), "k.badAmount")
    with transaction(con):
        lock = open_lock(con, user, "buyers", "agreement_id", agreement_id)
        assert_seen(lock, version)
        row = con.execute(
            "SELECT * FROM sale_agreement WHERE id = ? AND business_id = ?",
            (agreement_id, user["business_id"]),
        ).fetchone()
        if row is None:
            raise ApiError(404, "not_found")
        if int(row["version"]) != version:
            raise ApiError(409, "version_conflict")
        stamp = now_iso()
        bump(
            con,
            """
            UPDATE sale_agreement
            SET price_paise = ?, version = version + 1, updated_at = ?, updated_by = ?
            WHERE id = ? AND version = ?
            """,
            (price, stamp, user["id"], agreement_id, version),
        )
        audit(con, user, "update", "sale_agreement", agreement_id, version + 1, {"price_paise": row["price_paise"]}, {"price_paise": price})
        release_lock(con, user, lock["id"], "unlock")
        return 200, {"id": agreement_id, "price_paise": price, "version": version + 1}


def post_commission(con, user, load_id: str, body: dict, headers: dict, path: str) -> tuple[int, dict]:
    require_owner(user)
    key = require_key(headers)
    amount = pos_int(body.get("amount_paise"), "k.badAmount")
    posted_on = iso_date(body.get("posted_on"))
    digest = request_hash(path, body)
    with transaction(con):
        stored = idempotency_lookup(con, user, key, digest)
        if stored:
            return int(stored["status"]), stored["body"]
        load = con.execute(
            "SELECT id, agreement_id FROM load WHERE id = ? AND business_id = ?",
            (load_id, user["business_id"]),
        ).fetchone()
        if load is None:
            raise ApiError(404, "not_found")
        lock = open_lock(con, user, "buyer", "agreement_id", load["agreement_id"])
        stamp = now_iso()
        commission_id = new_id("bc")
        con.execute(
            """
            INSERT INTO broker_commission (
              id, business_id, load_id, amount_paise, posted_on, created_by, updated_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (commission_id, user["business_id"], load_id, amount, posted_on, user["id"], user["id"], stamp, stamp),
        )
        audit(con, user, "create", "broker_commission", commission_id, 1, None, {"amount_paise": amount})
        release_lock(con, user, lock["id"], "unlock")
        payload = {"id": commission_id, "load_id": load_id, "amount_paise": amount}
        idempotency_store(con, user, key, digest, 201, payload)
        return 201, payload


def post_stock(con, user, body: dict, headers: dict, path: str) -> tuple[int, dict]:
    require_owner(user)
    key = require_key(headers)
    counted_on = iso_date(body.get("counted_on"))
    nuts = non_neg_int(body.get("nuts"), "k.badNuts")
    farm_id = body.get("farm_id")
    if farm_id is not None and not isinstance(farm_id, str):
        raise ApiError(422, "k.need")
    digest = request_hash(path, body)
    with transaction(con):
        stored = idempotency_lookup(con, user, key, digest)
        if stored:
            return int(stored["status"]), stored["body"]
        count_id = new_id("sc")
        stamp = now_iso()
        con.execute(
            """
            INSERT INTO stock_count (
              id, business_id, farm_id, counted_on, nuts, created_by, updated_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (count_id, user["business_id"], farm_id, counted_on, nuts, user["id"], user["id"], stamp, stamp),
        )
        audit(con, user, "create", "stock_count", count_id, 1, None, {"nuts": nuts})
        payload = {"id": count_id, "nuts": nuts, "farm_id": farm_id}
        idempotency_store(con, user, key, digest, 201, payload)
        return 201, payload


def post_rain_hold(con, user, cycle_n: int, body: dict, headers: dict, path: str) -> tuple[int, dict]:
    require_owner(user)
    key = require_key(headers)
    counted = body.get("rain_hold") is False
    version = require_version(headers) if counted else None
    farm_id = need_text(body, "farm_id")
    nuts = pos_int(body.get("nuts"), "k.badNuts")
    digest = request_hash(path, body)
    with transaction(con):
        stored = idempotency_lookup(con, user, key, digest)
        if stored:
            return int(stored["status"]), stored["body"]
        lock = open_lock(con, user, "harvest", "cycle_n", cycle_n)
        if counted:
            assert_seen(lock, version or 0)
        cycle = con.execute(
            """
            SELECT * FROM harvest_cycle
            WHERE business_id = ? AND year = ? AND n = ?
            """,
            (user["business_id"], book_year(con, user["business_id"]), cycle_n),
        ).fetchone()
        if cycle is None:
            raise ApiError(404, "not_found")
        stamp = now_iso()
        if counted:
            if version is None or int(cycle["version"]) != version:
                raise ApiError(409, "version_conflict")
            per_tree = 1 if body.get("show_per_tree") else 0
            existing = con.execute(
                "SELECT * FROM harvest_line WHERE cycle_id = ? AND farm_id = ?",
                (cycle["id"], farm_id),
            ).fetchone()
            if existing is None:
                line_id = new_id("hl")
                con.execute(
                    """
                    INSERT INTO harvest_line (
                      id, business_id, cycle_id, farm_id, nuts, show_per_tree, rain_hold, in_feed,
                      created_by, updated_by, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)
                    """,
                    (line_id, user["business_id"], cycle["id"], farm_id, nuts, per_tree, user["id"], user["id"], stamp, stamp),
                )
                audit(con, user, "create", "harvest_line", line_id, 1, None, {"nuts": nuts, "farm_id": farm_id})
            else:
                line_id = existing["id"]
                bump(
                    con,
                    """
                    UPDATE harvest_line
                    SET nuts = ?, show_per_tree = ?, rain_hold = 0, version = version + 1,
                        updated_at = ?, updated_by = ?
                    WHERE id = ? AND version = ?
                    """,
                    (nuts, per_tree, stamp, user["id"], line_id, int(existing["version"])),
                )
                audit(con, user, "update", "harvest_line", line_id, int(existing["version"]) + 1, {"nuts": existing["nuts"]}, {"nuts": nuts})
            if int(cycle["done"]):
                bump(
                    con,
                    """
                    UPDATE harvest_cycle
                    SET version = version + 1, updated_at = ?, updated_by = ?
                    WHERE id = ? AND version = ?
                    """,
                    (stamp, user["id"], cycle["id"], version),
                )
            else:
                cut = iso_date(body.get("cut_on"))
                bump(
                    con,
                    """
                    UPDATE harvest_cycle
                    SET done = 1, cycle_date = ?, version = version + 1, updated_at = ?, updated_by = ?
                    WHERE id = ? AND version = ?
                    """,
                    (cut, stamp, user["id"], cycle["id"], version),
                )
            release_lock(con, user, lock["id"], "unlock")
            payload = {"id": line_id, "rain_hold": False, "nuts": nuts, "version": version + 1}
            idempotency_store(con, user, key, digest, 201, payload)
            return 201, payload
        line_id = new_id("hl")
        con.execute(
            """
            INSERT INTO harvest_line (
              id, business_id, cycle_id, farm_id, nuts, show_per_tree, rain_hold, in_feed,
              created_by, updated_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 0, 1, 0, ?, ?, ?, ?)
            """,
            (line_id, user["business_id"], cycle["id"], farm_id, nuts, user["id"], user["id"], stamp, stamp),
        )
        audit(con, user, "create", "harvest_line", line_id, 1, None, {"rain_hold": 1, "farm_id": farm_id})
        release_lock(con, user, lock["id"], "unlock")
        payload = {"id": line_id, "rain_hold": True, "nuts": nuts}
        idempotency_store(con, user, key, digest, 201, payload)
        return 201, payload


def delete_rain_hold(con, user, line_id: str) -> tuple[int, dict]:
    require_owner(user)
    with transaction(con):
        row = con.execute(
            "SELECT * FROM harvest_line WHERE id = ? AND business_id = ?",
            (line_id, user["business_id"]),
        ).fetchone()
        if row is None or not int(row["rain_hold"]):
            raise ApiError(404, "not_found")
        cycle = con.execute("SELECT n FROM harvest_cycle WHERE id = ?", (row["cycle_id"],)).fetchone()
        lock = open_lock(con, user, "harvest", "cycle_n", int(cycle["n"]))
        con.execute("DELETE FROM harvest_line WHERE id = ?", (line_id,))
        audit(con, user, "update", "harvest_line", line_id, None, {"rain_hold": 1}, {"rain_hold": 0})
        release_lock(con, user, lock["id"], "unlock")
        return 200, {"id": line_id, "removed": True}


def post_trees_condition(con, user, farm_id: str, body: dict) -> tuple[int, dict]:
    require_owner(user)
    noted = iso_date(body.get("noted_on"))
    dead = non_neg_int(body.get("dead_count"), "k.badNuts")
    weak = non_neg_int(body.get("weak_count"), "k.badNuts")
    note = body.get("note")
    with transaction(con):
        lock = open_lock(con, user, "farm", "farm_id", farm_id)
        contract = contract_row(con, user["business_id"], farm_id)
        condition_id = new_id("tc")
        stamp = now_iso()
        con.execute(
            """
            INSERT INTO tree_condition (
              id, business_id, farm_id, noted_on, dead_count, weak_count, note,
              created_by, updated_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                condition_id,
                user["business_id"],
                farm_id,
                noted,
                dead,
                weak,
                note if isinstance(note, str) else None,
                user["id"],
                user["id"],
                stamp,
                stamp,
            ),
        )
        audit(con, user, "create", "tree_condition", condition_id, 1, None, {"dead_count": dead, "weak_count": weak})
        release_lock(con, user, lock["id"], "unlock")
        return 201, {
            "id": condition_id,
            "dead_count": dead,
            "weak_count": weak,
            "contract_paise": int(contract["trees"]) * int(contract["rate_paise"]),
        }


def put_attendance(con, user, worker_id: str, body: dict) -> tuple[int, dict]:
    """Save the open attendance draft. Marks do not post wages."""
    days = body.get("days")
    if not isinstance(days, list) or not days:
        raise ApiError(422, "k.need")
    parsed: list[tuple[str, int]] = []
    for item in days:
        if not isinstance(item, dict):
            raise ApiError(422, "k.need")
        parsed.append((iso_date(item.get("date")), 1 if item.get("absent") else 0))
    with transaction(con):
        lock = open_lock(con, user, "pay")
        worker = con.execute(
            "SELECT id FROM worker WHERE id = ? AND business_id = ?",
            (worker_id, user["business_id"]),
        ).fetchone()
        if worker is None:
            raise ApiError(404, "not_found")
        stamp = now_iso()
        for day, absent in parsed:
            existing = con.execute(
                "SELECT id, absent FROM attendance_day WHERE worker_id = ? AND day = ?",
                (worker_id, day),
            ).fetchone()
            if absent:
                if existing is None:
                    con.execute(
                        """
                        INSERT INTO attendance_day (
                          id, business_id, worker_id, day, absent,
                          created_by, updated_by, created_at, updated_at
                        ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)
                        """,
                        (new_id("ad"), user["business_id"], worker_id, day, user["id"], user["id"], stamp, stamp),
                    )
                elif not int(existing["absent"]):
                    con.execute(
                        """
                        UPDATE attendance_day
                        SET absent = 1, version = version + 1, updated_at = ?, updated_by = ?
                        WHERE id = ?
                        """,
                        (stamp, user["id"], existing["id"]),
                    )
            elif existing is not None:
                con.execute("DELETE FROM attendance_day WHERE id = ?", (existing["id"],))
        audit(con, user, "update", "attendance_day", worker_id, None, None, {"days": [{"date": day, "absent": absent} for day, absent in parsed]})
        release_lock(con, user, lock["id"], "unlock")
        return 200, {"worker_id": worker_id, "days": len(parsed)}


def post_pay_run(con, user, body: dict, headers: dict, path: str) -> tuple[int, dict]:
    require_owner(user)
    key = require_key(headers)
    method = body.get("method")
    if method not in {"bank", "cash"}:
        raise ApiError(422, "k.need")
    days = body.get("days")
    if days not in {10, 15}:
        raise ApiError(422, "k.need")
    digest = request_hash(path, body)
    with transaction(con):
        stored = idempotency_lookup(con, user, key, digest)
        if stored:
            return int(stored["status"]), stored["body"]
        lock = open_lock(con, user, "pay")
        figures = book.compute(con, user["business_id"])
        run = figures["pay_run"] if figures["pay_run"]["days"] == days else figures["pay_run_15"]
        if run["days"] != days:
            raise ApiError(422, "k.need")
        if run["posted"]:
            raise ApiError(409, "version_conflict")
        stamp = now_iso()
        post_id = new_id("wp")
        month = book.MONTHS[int(run["end"][5:7]) - 1]
        con.execute(
            """
            INSERT INTO wage_post (
              id, business_id, posted_on, month_bucket, amount_paise, kind, worker_id, in_feed, label,
              created_by, updated_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 'settlement', NULL, 0, ?, ?, ?, ?, ?)
            """,
            (
                post_id,
                user["business_id"],
                run["end"],
                month,
                int(run["gross_paise"]),
                f"{days}-day settlement",
                user["id"],
                user["id"],
                stamp,
                stamp,
            ),
        )
        ledger_id = None
        if int(run["net_paise"]) > 0:
            ledger_id = new_id("lg")
            con.execute(
                """
                INSERT INTO ledger_post (
                  id, business_id, source_type, source_id, posted_on, direction, method,
                  amount_paise, party_label, created_by, updated_by, created_at, updated_at
                ) VALUES (?, ?, 'wage_post', ?, ?, 'out', ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ledger_id,
                    user["business_id"],
                    post_id,
                    run["end"],
                    method,
                    int(run["net_paise"]),
                    f"{days}-day settlement",
                    user["id"],
                    user["id"],
                    stamp,
                    stamp,
                ),
            )
        for person in run["rows"]:
            if int(person["gross_paise"]) <= 0:
                continue
            con.execute(
                """
                INSERT INTO settlement_line (
                  id, business_id, worker_id, settled_on, period_label, qty, gross_paise,
                  advance_paise, mode, net_paise, nuts, created_by, updated_by, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
                """,
                (
                    new_id("sl"),
                    user["business_id"],
                    person["worker_id"],
                    run["end"],
                    f"{run['start']}–{run['end']}",
                    int(person["qty"]),
                    int(person["gross_paise"]),
                    int(person["take_paise"]),
                    "deduct" if int(person["take_paise"]) else None,
                    int(person["net_paise"]),
                    user["id"],
                    user["id"],
                    stamp,
                    stamp,
                ),
            )
        con.execute(
            """
            UPDATE wage_advance
            SET open = 0, version = version + 1, updated_at = ?, updated_by = ?
            WHERE business_id = ? AND open = 1 AND mode = 'deduct'
            """,
            (stamp, user["id"], user["business_id"]),
        )
        audit(con, user, "create", "wage_post", post_id, 1, None, {"gross_paise": run["gross_paise"], "net_paise": run["net_paise"]})
        release_lock(con, user, lock["id"], "unlock")
        payload = {
            "id": post_id,
            "ledger_id": ledger_id,
            "gross_paise": int(run["gross_paise"]),
            "net_paise": int(run["net_paise"]),
            "method": method,
        }
        idempotency_store(con, user, key, digest, 201, payload)
        return 201, payload


def put_advance_mode(con, user, body: dict) -> tuple[int, dict]:
    require_owner(user)
    mode = body.get("mode")
    if mode not in {"deduct", "carry"}:
        raise ApiError(422, "k.need")
    with transaction(con):
        lock = open_lock(con, user, "pay")
        stamp = now_iso()
        con.execute(
            """
            UPDATE wage_advance
            SET mode = ?, version = version + 1, updated_at = ?, updated_by = ?
            WHERE business_id = ? AND open = 1
            """,
            (mode, stamp, user["id"], user["business_id"]),
        )
        audit(con, user, "update", "wage_advance", user["business_id"], None, None, {"mode": mode})
        release_lock(con, user, lock["id"], "unlock")
        return 200, {"mode": mode}


def patch_worker_rate(con, user, worker_id: str, body: dict, headers: dict) -> tuple[int, dict]:
    require_owner(user)
    version = require_version(headers)
    rate = pos_int(body.get("rate_paise"), "k.badAmount")
    with transaction(con):
        lock = open_lock(con, user, "employee", "worker_id", worker_id)
        assert_seen(lock, version)
        row = con.execute(
            "SELECT * FROM worker WHERE id = ? AND business_id = ?",
            (worker_id, user["business_id"]),
        ).fetchone()
        if row is None:
            raise ApiError(404, "not_found")
        if int(row["version"]) != version:
            raise ApiError(409, "version_conflict")
        stamp = now_iso()
        bump(
            con,
            """
            UPDATE worker
            SET rate_paise = ?, version = version + 1, updated_at = ?, updated_by = ?
            WHERE id = ? AND version = ?
            """,
            (rate, stamp, user["id"], worker_id, version),
        )
        release_lock(con, user, lock["id"], "unlock")
        return 200, {"id": worker_id, "rate_paise": rate, "version": version + 1}


def load_detail(con, user, load_id: str) -> dict:
    row = con.execute(
        """
        SELECT l.*, a.buyer_id
        FROM load AS l
        JOIN sale_agreement AS a ON a.id = l.agreement_id
        WHERE l.id = ? AND l.business_id = ?
        """,
        (load_id, user["business_id"]),
    ).fetchone()
    if row is None:
        raise ApiError(404, "not_found")
    body = {
        "id": row["id"],
        "agreement_id": row["agreement_id"],
        "count": int(row["count"]),
        "price_paise": int(row["price_paise"]),
        "advance_paise": int(row["advance_paise"]),
        "balance_paise": int(row["count"]) * int(row["price_paise"]) - int(row["advance_paise"]),
        "loaded_on": row["loaded_on"],
    }
    if user["role"] == "owner":
        commission = con.execute(
            "SELECT amount_paise FROM broker_commission WHERE load_id = ?",
            (load_id,),
        ).fetchone()
        body["commission_paise"] = int(commission["amount_paise"]) if commission else 0
    return body


def agreement_detail(con, user, agreement_id: str) -> dict:
    row = con.execute(
        "SELECT * FROM sale_agreement WHERE id = ? AND business_id = ?",
        (agreement_id, user["business_id"]),
    ).fetchone()
    if row is None:
        raise ApiError(404, "not_found")
    loads = [
        {
            "id": item["id"],
            "count": int(item["count"]),
            "price_paise": int(item["price_paise"]),
            "advance_paise": int(item["advance_paise"]),
        }
        for item in con.execute(
            "SELECT id, count, price_paise, advance_paise FROM load WHERE agreement_id = ? ORDER BY loaded_on, id",
            (agreement_id,),
        )
    ]
    return {
        "id": row["id"],
        "buyer_id": row["buyer_id"],
        "price_paise": int(row["price_paise"]),
        "trucks": int(row["trucks"]),
        "version": int(row["version"]),
        "loads": loads,
    }


def regions(con, business_id: str) -> list[dict]:
    return [
        {
            "id": row["region_id"],
            "with_top_paise": int(row["with_top_paise"]),
            "without_top_paise": int(row["without_top_paise"]),
            "noted_on": row["noted_on"],
            "version": int(row["version"]),
        }
        for row in con.execute(
            """
            SELECT region_id, with_top_paise, without_top_paise, noted_on, version
            FROM market_quote
            WHERE business_id = ?
            ORDER BY region_id
            """,
            (business_id,),
        )
    ]


def create_field_user(con, user, body: dict) -> tuple[int, dict]:
    require_owner(user)
    name = need_text(body, "name")
    phone = need_text(body, "phone")
    password = body.get("password")
    if not isinstance(password, str) or len(password) < 4:
        raise ApiError(422, "k.need")
    role = body.get("role")
    if role != "field":
        raise ApiError(422, "k.need")
    user_id = new_id("user")
    with transaction(con):
        con.execute(
            """
            INSERT INTO app_user (
              id, business_id, role, name, phone, email, password_hash, locale, created_by, updated_by
            ) VALUES (?, ?, 'field', ?, ?, NULL, ?, 'en', ?, ?)
            """,
            (user_id, user["business_id"], name, phone, hash_password(password), user["id"], user["id"]),
        )
        audit(con, user, "create", "app_user", user_id, 1, None, {"role": "field", "name": name})
    return 201, {"id": user_id, "role": "field", "name": name}


INVOICE_STEPS = ("estimate", "sent", "paid")


def agreement_balance_paise(con: sqlite3.Connection, agreement_id: str) -> int:
    row = con.execute(
        """
        SELECT COALESCE(SUM(count * price_paise), 0) AS sales,
               COALESCE(SUM(advance_paise), 0) AS advance
        FROM load
        WHERE agreement_id = ?
        """,
        (agreement_id,),
    ).fetchone()
    return int(row["sales"]) - int(row["advance"])


def agreement_has_loads(con: sqlite3.Connection, agreement_id: str) -> bool:
    row = con.execute("SELECT 1 FROM load WHERE agreement_id = ? LIMIT 1", (agreement_id,)).fetchone()
    return row is not None


def invoice_status_row(
    con: sqlite3.Connection, business_id: str, subject_type: str, subject_id: str
) -> tuple[str, int]:
    stored = con.execute(
        """
        SELECT status, version FROM invoice_step
        WHERE business_id = ? AND subject_type = ? AND subject_id = ?
        """,
        (business_id, subject_type, subject_id),
    ).fetchone()
    if stored is not None:
        return str(stored["status"]), int(stored["version"])
    if subject_type == "wage_slip":
        return "estimate", 1
    if not agreement_has_loads(con, subject_id):
        return "estimate", 1
    if agreement_balance_paise(con, subject_id) <= 0:
        return "paid", 1
    return "sent", 1


def catalog_shares(con: sqlite3.Connection, business_id: str) -> dict:
    shares: dict = {}
    for row in con.execute(
        """
        SELECT subject_type, subject_id, channel, phone, body, sent_at
        FROM share_message
        WHERE business_id = ?
        ORDER BY sent_at DESC, id DESC
        """,
        (business_id,),
    ):
        key = f"{row['subject_type']}:{row['subject_id']}"
        if key not in shares:
            shares[key] = {
                "channel": row["channel"],
                "phone": row["phone"],
                "body": row["body"],
                "sent_at": row["sent_at"],
            }
    return shares


def buyer_balance_paise(con: sqlite3.Connection, business_id: str, buyer_id: str) -> int:
    total = 0
    for row in con.execute(
        "SELECT id FROM sale_agreement WHERE business_id = ? AND buyer_id = ?",
        (business_id, buyer_id),
    ):
        total += agreement_balance_paise(con, row["id"])
    return total


def post_share(con: sqlite3.Connection, user: sqlite3.Row, body: dict) -> tuple[int, dict]:
    channel = body.get("channel")
    subject_type = body.get("subject_type")
    subject_id = need_text(body, "subject_id")
    if channel not in {"sms", "whatsapp"}:
        raise ApiError(422, "k.need")
    if subject_type not in {"buyer", "wage_slip"}:
        raise ApiError(422, "k.need")
    bid = user["business_id"]
    phone = ""
    message = ""
    if subject_type == "buyer":
        buyer = con.execute(
            "SELECT * FROM buyer WHERE id = ? AND business_id = ?",
            (subject_id, bid),
        ).fetchone()
        if buyer is None:
            raise ApiError(404, "not_found")
        broker = con.execute(
            "SELECT phone FROM broker WHERE buyer_id = ?",
            (subject_id,),
        ).fetchone()
        phone = (broker["phone"] if broker and broker["phone"] else buyer["contact"]) or ""
        balance = buyer_balance_paise(con, bid, subject_id)
        message = f"Balance due {book.format_rupees(balance)} from {buyer['name']}."
    else:
        worker = con.execute(
            "SELECT * FROM worker WHERE id = ? AND business_id = ?",
            (subject_id, bid),
        ).fetchone()
        if worker is None:
            raise ApiError(404, "not_found")
        phone = worker["phone"] or ""
        figures = book.compute(con, bid)
        run = figures["pay_run"]
        row = next((item for item in run["rows"] if item["worker_id"] == subject_id), None)
        if row is None:
            raise ApiError(404, "not_found")
        message = f"Pay amount {book.format_rupees(int(row['net_paise']))} for {worker['name']}."
    phone = str(phone).strip()
    if not phone:
        raise ApiError(422, "k.need")
    share_id = new_id("shr")
    stamp = now_iso()
    with transaction(con):
        con.execute(
            """
            INSERT INTO share_message (
              id, business_id, channel, subject_type, subject_id, phone, body, sent_at,
              version, created_at, created_by, updated_at, updated_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
            """,
            (
                share_id,
                bid,
                channel,
                subject_type,
                subject_id,
                phone,
                message,
                stamp,
                stamp,
                user["id"],
                stamp,
                user["id"],
            ),
        )
        audit(
            con,
            user,
            "share",
            "share_message",
            share_id,
            1,
            None,
            {"channel": channel, "subject_type": subject_type, "subject_id": subject_id},
        )
    return 201, {
        "id": share_id,
        "channel": channel,
        "subject_type": subject_type,
        "subject_id": subject_id,
        "phone": phone,
        "body": message,
        "sent_at": stamp,
    }


def advance_invoice_step(con: sqlite3.Connection, user: sqlite3.Row, body: dict) -> tuple[int, dict]:
    subject_type = body.get("subject_type")
    subject_id = need_text(body, "subject_id")
    if subject_type not in {"wage_slip", "agreement"}:
        raise ApiError(422, "k.need")
    bid = user["business_id"]
    if subject_type == "wage_slip":
        open_lock(con, user, "pay")
        if con.execute(
            "SELECT 1 FROM worker WHERE id = ? AND business_id = ?",
            (subject_id, bid),
        ).fetchone() is None:
            raise ApiError(404, "not_found")
    else:
        open_lock(con, user, "buyer", "agreement_id", subject_id)
        if con.execute(
            "SELECT 1 FROM sale_agreement WHERE id = ? AND business_id = ?",
            (subject_id, bid),
        ).fetchone() is None:
            raise ApiError(404, "not_found")
    status, version = invoice_status_row(con, bid, subject_type, subject_id)
    at = INVOICE_STEPS.index(status)
    if at >= len(INVOICE_STEPS) - 1:
        raise ApiError(422, "k.need")
    next_status = INVOICE_STEPS[at + 1]
    stamp = now_iso()
    with transaction(con):
        stored = con.execute(
            """
            SELECT id, version FROM invoice_step
            WHERE business_id = ? AND subject_type = ? AND subject_id = ?
            """,
            (bid, subject_type, subject_id),
        ).fetchone()
        if stored is None:
            step_id = new_id("inv")
            con.execute(
                """
                INSERT INTO invoice_step (
                  id, business_id, subject_type, subject_id, status, version,
                  created_at, created_by, updated_at, updated_by
                ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
                """,
                (step_id, bid, subject_type, subject_id, next_status, stamp, user["id"], stamp, user["id"]),
            )
            entity_id = step_id
            next_version = 1
        else:
            entity_id = stored["id"]
            next_version = int(stored["version"]) + 1
            bump(
                con,
                """
                UPDATE invoice_step
                SET status = ?, version = ?, updated_at = ?, updated_by = ?
                WHERE id = ? AND version = ?
                """,
                (next_status, next_version, stamp, user["id"], entity_id, int(stored["version"])),
            )
        audit(
            con,
            user,
            "update",
            "invoice_step",
            entity_id,
            next_version,
            {"status": status},
            {"status": next_status},
        )
    return 200, {
        "subject_type": subject_type,
        "subject_id": subject_id,
        "status": next_status,
        "version": next_version,
    }


def _int(value) -> int:
    return int(value or 0)


def catalog(con: sqlite3.Connection, user: sqlite3.Row) -> dict:
    """Read-only directory for the phone. Amounts stay in paise. No writes."""
    bid = user["business_id"]
    owner = user["role"] == "owner"
    biz = con.execute("SELECT * FROM business WHERE id = ?", (bid,)).fetchone()
    regions = []
    for row in con.execute(
        """
        SELECT r.id, r.name, q.with_top_paise, q.without_top_paise, q.noted_on
        FROM region AS r
        LEFT JOIN market_quote AS q ON q.region_id = r.id AND q.business_id = r.business_id
        WHERE r.business_id = ?
        ORDER BY r.name
        """,
        (bid,),
    ):
        item = {"id": row["id"], "name": row["name"], "noted_on": row["noted_on"]}
        if owner:
            item["with_top_paise"] = _int(row["with_top_paise"])
            item["without_top_paise"] = _int(row["without_top_paise"])
        regions.append(item)

    farmers = []
    for row in con.execute(
        "SELECT * FROM farmer WHERE business_id = ? ORDER BY name",
        (bid,),
    ):
        item = {
            "id": row["id"],
            "name": row["name"],
            "place": row["place"],
            "bank": row["bank"],
            "account": row["account"],
            "ifsc": row["ifsc"],
        }
        if owner:
            item["wage_share_paise"] = _int(row["wage_share_paise"])
        farmers.append(item)

    year = int(biz["book_year"])
    farms = []
    for row in con.execute(
        """
        SELECT f.*, c.id AS contract_id, c.year, c.trees, c.rate_paise, c.starts_on, c.ends_on,
               c.next_due_on, c.next_due_paise
        FROM farm AS f
        JOIN lease_contract AS c ON c.farm_id = f.id AND c.year = ? AND c.business_id = f.business_id
        WHERE f.business_id = ?
        ORDER BY f.rowid
        """,
        (year, bid),
    ):
        installments = []
        for pay in con.execute(
            """
            SELECT paid_on, amount_paise, payee, method, in_feed
            FROM lease_installment
            WHERE contract_id = ?
            ORDER BY paid_on, id
            """,
            (row["contract_id"],),
        ):
            installments.append(
                {
                    "paid_on": pay["paid_on"],
                    "amount_paise": _int(pay["amount_paise"]),
                    "payee": pay["payee"],
                    "method": pay["method"],
                    "in_feed": int(pay["in_feed"]),
                }
            )
        decision_row = con.execute(
            "SELECT choice, reason FROM renewal_decision WHERE farm_id = ? AND business_id = ?",
            (row["id"], bid),
        ).fetchone()
        decision = None
        if decision_row is not None:
            decision = {"choice": decision_row["choice"]}
            if owner:
                decision["reason"] = decision_row["reason"]
        farm = {
            "id": row["id"],
            "name": row["name"],
            "place": row["place"],
            "address": row["address"],
            "tag": row["tag"],
            "x_pct": row["x_pct"],
            "y_pct": row["y_pct"],
            "farmer_id": row["farmer_id"],
            "region_id": row["region_id"],
            "trees": _int(row["trees"]),
            "starts_on": row["starts_on"],
            "ends_on": row["ends_on"],
            "next_due_on": row["next_due_on"],
            "next_due_paise": _int(row["next_due_paise"]),
            "installments": installments,
            "decision": decision,
        }
        if owner:
            farm["rate_paise"] = _int(row["rate_paise"])
        farms.append(farm)

    history = []
    if owner:
        for row in con.execute(
            """
            SELECT farm_id, year, trees, rate_paise, hist_revenue_paise, hist_wage_paise,
                   hist_lease_paid_paise, hist_nuts, hist_cycles_done, hist_cycles_expected
            FROM lease_contract
            WHERE business_id = ? AND year <> ?
            ORDER BY year, farm_id
            """,
            (bid, year),
        ):
            history.append(
                {
                    "farm_id": row["farm_id"],
                    "year": int(row["year"]),
                    "trees": _int(row["trees"]),
                    "rate_paise": _int(row["rate_paise"]),
                    "revenue_paise": _int(row["hist_revenue_paise"]),
                    "wage_paise": _int(row["hist_wage_paise"]),
                    "lease_paid_paise": _int(row["hist_lease_paid_paise"]),
                    "nuts": _int(row["hist_nuts"]),
                    "cycles_done": _int(row["hist_cycles_done"]),
                    "cycles_expected": _int(row["hist_cycles_expected"]),
                }
            )

    cycles = []
    for row in con.execute(
        """
        SELECT id, n, cycle_date, done
        FROM harvest_cycle
        WHERE business_id = ? AND year = ?
        ORDER BY n
        """,
        (bid, year),
    ):
        lines = []
        for line in con.execute(
            """
            SELECT farm_id, nuts, show_per_tree, rain_hold, in_feed
            FROM harvest_line
            WHERE cycle_id = ?
            ORDER BY farm_id
            """,
            (row["id"],),
        ):
            lines.append(
                {
                    "farm_id": line["farm_id"],
                    "nuts": _int(line["nuts"]),
                    "show_per_tree": int(line["show_per_tree"]),
                    "rain_hold": int(line["rain_hold"]),
                    "in_feed": int(line["in_feed"]),
                }
            )
        cycles.append(
            {
                "n": int(row["n"]),
                "cycle_date": row["cycle_date"],
                "done": int(row["done"]),
                "lines": lines,
            }
        )

    workers = []
    for row in con.execute(
        "SELECT * FROM worker WHERE business_id = ? ORDER BY rowid",
        (bid,),
    ):
        item = {
            "id": row["id"],
            "name": row["name"],
            "phone": row["phone"],
            "role": row["role"],
            "gender": row["gender"],
            "pay_basis": row["pay_basis"],
            "bank": row["bank"],
            "account": row["account"],
        }
        if owner:
            item["rate_paise"] = _int(row["rate_paise"])
            item["qty_10"] = _int(row["qty_10"])
            item["qty_15"] = _int(row["qty_15"])
        inv_status, inv_version = invoice_status_row(con, bid, "wage_slip", row["id"])
        item["invoice_status"] = inv_status
        item["invoice_version"] = inv_version
        workers.append(item)

    attendance = [
        {"worker_id": row["worker_id"], "day": row["day"], "absent": int(row["absent"])}
        for row in con.execute(
            "SELECT worker_id, day, absent FROM attendance_day WHERE business_id = ? ORDER BY day",
            (bid,),
        )
    ]
    advances = [
        {
            "worker_id": row["worker_id"],
            "given_on": row["given_on"],
            "amount_paise": _int(row["amount_paise"]),
            "mode": row["mode"],
            "open": int(row["open"]),
        }
        for row in con.execute(
            "SELECT worker_id, given_on, amount_paise, mode, open FROM wage_advance WHERE business_id = ? ORDER BY given_on",
            (bid,),
        )
    ]
    settlements = []
    if owner:
        settlements = [
            {
                "worker_id": row["worker_id"],
                "settled_on": row["settled_on"],
                "period_label": row["period_label"],
                "qty": _int(row["qty"]),
                "gross_paise": _int(row["gross_paise"]),
                "advance_paise": _int(row["advance_paise"]),
                "mode": row["mode"],
                "net_paise": _int(row["net_paise"]),
                "nuts": _int(row["nuts"]),
            }
            for row in con.execute(
                """
                SELECT worker_id, settled_on, period_label, qty, gross_paise, advance_paise, mode, net_paise, nuts
                FROM settlement_line
                WHERE business_id = ?
                ORDER BY settled_on, id
                """,
                (bid,),
            )
        ]

    buyers = []
    for row in con.execute("SELECT * FROM buyer WHERE business_id = ? ORDER BY name", (bid,)):
        broker = con.execute(
            "SELECT name, phone FROM broker WHERE buyer_id = ?",
            (row["id"],),
        ).fetchone()
        agreements = []
        for ag in con.execute(
            "SELECT * FROM sale_agreement WHERE buyer_id = ? ORDER BY id",
            (row["id"],),
        ):
            loads = []
            for load in con.execute(
                """
                SELECT id, truck_no, marks, count, price_paise, advance_paise, loaded_on
                FROM load WHERE agreement_id = ? ORDER BY loaded_on, id
                """,
                (ag["id"],),
            ):
                loads.append(
                    {
                        "id": load["id"],
                        "truck_no": load["truck_no"],
                        "marks": _int(load["marks"]),
                        "count": _int(load["count"]),
                        "price_paise": _int(load["price_paise"]) if owner else None,
                        "advance_paise": _int(load["advance_paise"]) if owner else None,
                        "loaded_on": load["loaded_on"],
                    }
                )
            inv_status, inv_version = invoice_status_row(con, bid, "agreement", ag["id"])
            agreements.append(
                {
                    "id": ag["id"],
                    "trucks": _int(ag["trucks"]),
                    "ends_on": ag["ends_on"],
                    "price_paise": _int(ag["price_paise"]) if owner else None,
                    "loads": loads,
                    "invoice_status": inv_status,
                    "invoice_version": inv_version,
                }
            )
        buyers.append(
            {
                "id": row["id"],
                "name": row["name"],
                "address": row["address"],
                "contact": row["contact"],
                "bank": row["bank"],
                "account": row["account"],
                "ifsc": row["ifsc"],
                "broker": None if broker is None else {"name": broker["name"], "phone": broker["phone"]},
                "agreements": agreements,
            }
        )

    truck = []
    if owner:
        truck = [
            {
                "id": row["id"],
                "spent_on": row["spent_on"],
                "truck_no": row["truck_no"],
                "note": row["note"],
                "amount_paise": _int(row["amount_paise"]),
                "in_feed": int(row["in_feed"]),
            }
            for row in con.execute(
                "SELECT * FROM truck_spend WHERE business_id = ? ORDER BY spent_on, id",
                (bid,),
            )
        ]

    wages = []
    if owner:
        wages = [
            {
                "posted_on": row["posted_on"],
                "amount_paise": _int(row["amount_paise"]),
                "kind": row["kind"],
                "label": row["label"],
                "in_feed": int(row["in_feed"]),
                "worker_id": row["worker_id"],
            }
            for row in con.execute(
                "SELECT posted_on, amount_paise, kind, label, in_feed, worker_id FROM wage_post WHERE business_id = ? ORDER BY posted_on, id",
                (bid,),
            )
        ]

    return {
        "business": {
            "name_en": biz["name_en"],
            "name_ta": biz["name_ta"],
            "as_of": biz["as_of"],
            "book_year": year,
            "home_x_pct": biz["home_x_pct"],
            "home_y_pct": biz["home_y_pct"],
            "home_label": biz["home_label"],
            "settlement_days": int(biz["settlement_days"]),
            "weak_trees": _int(
                con.execute(
                    "SELECT COALESCE(SUM(weak_count), 0) FROM tree_condition WHERE business_id = ?",
                    (bid,),
                ).fetchone()[0]
            ),
        },
        "regions": regions,
        "farmers": farmers,
        "farms": farms,
        "history": history,
        "cycles": cycles,
        "workers": workers,
        "attendance": attendance,
        "advances": advances,
        "settlements": settlements,
        "buyers": buyers,
        "truck_spend": truck,
        "wage_posts": wages,
        "shares": catalog_shares(con, bid),
    }


def route(
    con: sqlite3.Connection,
    method: str,
    path: str,
    headers: dict,
    body: dict,
    query: dict | None = None,
) -> tuple[int, list, dict]:
    query = query or {}
    parts = [part for part in path.split("/") if part]
    extra: list[tuple[str, str]] = []

    if method == "POST" and parts == ["session", "sample"]:
        row = con.execute(
            """
            SELECT u.* FROM app_user AS u
            JOIN business AS b ON b.id = u.business_id
            WHERE b.is_sample = 1 AND u.role = 'owner'
            ORDER BY u.id
            LIMIT 1
            """
        ).fetchone()
        if row is None:
            raise ApiError(404, "not_found")
        token = start_session(row["id"])
        return 200, [cookie_header(token)], public_user(row)

    if method == "POST" and parts == ["session", "forgot"]:
        return 200, [], {"ok": True}

    if method == "POST" and parts == ["session"]:
        email = body.get("email")
        phone = body.get("phone")
        password = body.get("password") if isinstance(body.get("password"), str) else ""
        row = None
        if isinstance(email, str) and email:
            row = con.execute("SELECT * FROM app_user WHERE email = ?", (email,)).fetchone()
        elif isinstance(phone, str) and phone:
            row = con.execute("SELECT * FROM app_user WHERE phone = ?", (phone,)).fetchone()
        if row is None or not check_password(password, row["password_hash"]):
            raise ApiError(401, "unauthorized")
        token = start_session(row["id"])
        return 200, [cookie_header(token)], public_user(row)

    if method == "GET" and parts == ["health"]:
        return 200, [], {"ok": True}

    user = current_user(con, headers)

    if method == "DELETE" and parts == ["session"]:
        token = cookies(headers.get("cookie", "")).get("session")
        if token:
            SESSIONS.pop(token, None)
        return 200, [cookie_header("", clear=True)], {"ok": True}

    if method == "GET" and parts == ["session"]:
        return 200, extra, public_user(user)

    if method == "GET" and parts == ["book"]:
        data = book.compute(con, user["business_id"])
        if user["role"] == "field":
            data = redact_book(data)
        return 200, extra, data

    if method == "GET" and parts == ["catalog"]:
        return 200, extra, catalog(con, user)

    if method == "GET" and parts == ["day-book"]:
        require_owner(user)
        return 200, extra, day_book(con, user["business_id"])

    if method == "GET" and len(parts) == 2 and parts[0] == "insights":
        require_owner(user)
        try:
            payload = readings.insights(
                con,
                user["business_id"],
                parts[1],
                query.get("load_id"),
                day_book(con, user["business_id"]),
            )
        except ValueError:
            raise ApiError(404, "not_found")
        return 200, extra, payload

    if method == "GET" and parts == ["explain"]:
        require_owner(user)
        key = query.get("key", "")
        if not key:
            raise ApiError(422, "k.need")
        try:
            payload = readings.explain(con, user["business_id"], key, day_book(con, user["business_id"]))
        except ValueError:
            raise ApiError(404, "not_found")
        return 200, extra, payload

    if method == "GET" and parts == ["pay-runs", "current"]:
        require_owner(user)
        data = book.compute(con, user["business_id"])
        days = headers.get("x-days")
        run = data["pay_run_15"] if days == "15" else data["pay_run"]
        return 200, extra, run

    if method == "GET" and parts == ["workers"]:
        return 200, extra, {"workers": workers(con, user)}

    if method == "PATCH" and len(parts) == 2 and parts[0] == "workers":
        status, payload = patch_worker_rate(con, user, parts[1], body, headers)
        return status, extra, payload

    if method == "PUT" and len(parts) == 3 and parts[0] == "workers" and parts[2] == "attendance":
        status, payload = put_attendance(con, user, parts[1], body)
        return status, extra, payload

    if method == "GET" and parts == ["regions"]:
        return 200, extra, {"regions": regions(con, user["business_id"])}

    if method == "PATCH" and len(parts) == 3 and parts[0] == "regions" and parts[2] == "quote":
        status, payload = patch_quote(con, user, parts[1], body, headers)
        return status, extra, payload

    if method == "GET" and parts == ["farms"]:
        figures = book.compute(con, user["business_id"])
        rows = []
        for farm in figures["farms"]:
            detail = farm_detail(con, user, farm["id"])
            rows.append(
                {
                    "id": farm["id"],
                    "name": farm["name"],
                    "trees": farm["trees"],
                    "balance_paise": detail["balance_paise"],
                    "version": detail["version"],
                    "decision": detail["decision"],
                }
            )
        return 200, extra, {"farms": rows}

    if method == "GET" and len(parts) == 2 and parts[0] == "farms":
        return 200, extra, farm_detail(con, user, parts[1])

    if method == "PATCH" and len(parts) == 2 and parts[0] == "farms":
        status, payload = patch_trees(con, user, parts[1], body, headers)
        return status, extra, payload

    if method == "POST" and len(parts) == 3 and parts[0] == "farms" and parts[2] == "installments":
        status, payload = post_installment(con, user, parts[1], body, headers, path)
        return status, extra, payload

    if method == "POST" and len(parts) == 3 and parts[0] == "farms" and parts[2] == "tree-condition":
        status, payload = post_trees_condition(con, user, parts[1], body)
        return status, extra, payload

    if method == "DELETE" and (
        (len(parts) == 3 and parts[0] == "farms" and parts[2] == "contract")
        or (len(parts) == 2 and parts[0] == "lease-contracts")
    ):
        raise ApiError(403, "forbidden")

    if method == "GET" and len(parts) == 2 and parts[0] == "loads":
        return 200, extra, load_detail(con, user, parts[1])

    if method == "POST" and len(parts) == 3 and parts[0] == "loads" and parts[2] == "commission":
        status, payload = post_commission(con, user, parts[1], body, headers, path)
        return status, extra, payload

    if method == "GET" and len(parts) == 2 and parts[0] == "agreements":
        return 200, extra, agreement_detail(con, user, parts[1])

    if method == "PATCH" and len(parts) == 2 and parts[0] == "agreements":
        status, payload = patch_agreement_price(con, user, parts[1], body, headers)
        return status, extra, payload

    if method == "POST" and len(parts) == 3 and parts[0] == "agreements" and parts[2] == "loads":
        status, payload = insert_load(con, user, parts[1], body, headers, path)
        return status, extra, payload

    if method == "POST" and len(parts) == 3 and parts[0] == "cycles" and parts[2] == "lines":
        if not parts[1].isdigit():
            raise ApiError(422, "k.badCycle")
        status, payload = post_rain_hold(con, user, int(parts[1]), body, headers, path)
        return status, extra, payload

    if method == "DELETE" and len(parts) == 3 and parts[0] == "harvest-lines" and parts[2] == "rain-hold":
        status, payload = delete_rain_hold(con, user, parts[1])
        return status, extra, payload

    if method == "POST" and parts == ["stock-counts"]:
        status, payload = post_stock(con, user, body, headers, path)
        return status, extra, payload

    if method == "POST" and parts == ["pay-runs"]:
        status, payload = post_pay_run(con, user, body, headers, path)
        return status, extra, payload

    if method == "PUT" and parts == ["pay-runs", "advance-mode"]:
        status, payload = put_advance_mode(con, user, body)
        return status, extra, payload

    if method == "POST" and parts == ["users"]:
        status, payload = create_field_user(con, user, body)
        return status, extra, payload

    if method == "POST" and parts == ["share"]:
        status, payload = post_share(con, user, body)
        return status, extra, payload

    if method == "POST" and parts == ["invoice-steps", "advance"]:
        status, payload = advance_invoice_step(con, user, body)
        return status, extra, payload

    if method == "POST" and parts == ["locks"]:
        with transaction(con):
            status, payload = acquire_lock(con, user, body)
        return status, extra, payload

    if method == "PATCH" and len(parts) == 2 and parts[0] == "locks":
        with transaction(con):
            row = con.execute(
                "SELECT * FROM edit_lock WHERE id = ? AND business_id = ? AND released_at IS NULL",
                (parts[1], user["business_id"]),
            ).fetchone()
            if row is None or row["user_id"] != user["id"]:
                raise ApiError(404, "not_found")
            draft = json.loads(row["draft"] or "{}")
            draft["fields"] = body
            stamp = now_iso()
            con.execute(
                "UPDATE edit_lock SET draft = ?, updated_at = ?, updated_by = ? WHERE id = ?",
                (json.dumps(draft), stamp, user["id"], row["id"]),
            )
            payload = lock_view(con, con.execute("SELECT * FROM edit_lock WHERE id = ?", (row["id"],)).fetchone())
        return 200, extra, payload

    if method == "DELETE" and len(parts) == 2 and parts[0] == "locks":
        with transaction(con):
            release_lock(con, user, parts[1], "unlock")
        return 200, extra, {"ok": True}

    raise ApiError(404, "not_found")


def handle(db_path: str, method: str, target: str, headers: dict, body_bytes: bytes) -> tuple[int, list, dict]:
    path = target.split("?", 1)[0]
    if path != "/" and path.endswith("/"):
        path = path[:-1]
    lowered = {str(key).lower(): value for key, value in headers.items()}
    if method == "GET" and "days=15" in target:
        lowered["x-days"] = "15"
    body: dict = {}
    if body_bytes:
        try:
            parsed = json.loads(body_bytes.decode())
        except json.JSONDecodeError:
            return 422, [], {"error": "k.need"}
        if not isinstance(parsed, dict):
            return 422, [], {"error": "k.need"}
        body = parsed
    con = connect(db_path)
    try:
        try:
            query = {}
            if "?" in target:
                from urllib.parse import parse_qs

                query = {key: vals[0] for key, vals in parse_qs(target.split("?", 1)[1]).items() if vals}
            return route(con, method, path, lowered, body, query)
        except ApiError as exc:
            return exc.status, [], exc.payload
        except sqlite3.IntegrityError as exc:
            text = str(exc).lower()
            if "exceeds contract" in text:
                return 422, [], {"error": "k.over"}
            if "trees below" in text or "dead and weak" in text:
                return 422, [], {"error": "k.overTrees"}
            if "advance" in text:
                return 422, [], {"error": "k.overAdvance"}
            return 409, [], {"error": "conflict"}
    finally:
        con.close()
