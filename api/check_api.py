#!/usr/bin/env python3
"""Hit the local API and check the sample book, one edit lock, and the field role.

Uses a copy of db/thennanthoopu.sqlite. The file in the repo is not written.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import sqlite3
import sys
import tempfile
import threading
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "api"))
sys.path.insert(0, str(ROOT / "calc"))

import book
from server import make_server

SEED = ROOT / "db" / "thennanthoopu.sqlite"
PROBLEMS: list[str] = []


def eq(name: str, got, want) -> None:
    mark = "ok" if got == want else "FAIL"
    if isinstance(got, (dict, list)) or isinstance(want, (dict, list)):
        print(f"{name}\t{mark}")
    else:
        print(f"{name}\t{got}\t{mark}")
    if got != want:
        PROBLEMS.append(f"{name}\t{got}\t!=\t{want}")


class Client:
    def __init__(self, base: str):
        self.base = base
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor())

    def request(self, method: str, path: str, body: dict | None = None, headers: dict | None = None):
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(self.base + path, data=data, method=method)
        if body is not None:
            req.add_header("Content-Type", "application/json")
        for key, value in (headers or {}).items():
            req.add_header(key, value)
        try:
            res = self.opener.open(req, timeout=10)
            return res.status, json.loads(res.read().decode())
        except urllib.error.HTTPError as exc:
            return exc.code, json.loads(exc.read().decode())


def reset(db_path: Path) -> None:
    for suffix in ("-wal", "-shm"):
        sidecar = Path(str(db_path) + suffix)
        if sidecar.exists():
            sidecar.unlink()
    shutil.copy(SEED, db_path)


def lock(client: Client, body: dict) -> dict:
    status, payload = client.request("POST", "/locks", body)
    if status not in {200, 201}:
        raise RuntimeError(f"lock {status} {payload}")
    return payload


def main() -> int:
    digest_before = hashlib.sha256(SEED.read_bytes()).hexdigest()
    tmp = Path(tempfile.mkdtemp(prefix="coco-api-"))
    db_path = tmp / "book.sqlite"
    reset(db_path)
    server = make_server(str(db_path), port=0)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base = f"http://127.0.0.1:{port}"
    print(f"api\t{base}")
    owner = Client(base)
    try:
        status, session = owner.request("POST", "/session/sample")
        eq("sample_login", status, 200)
        eq("sample_role", session.get("role"), "owner")
        status, body = owner.request("GET", "/book")
        eq("book_status", status, 200)
        assert_book(db_path, body)
        assert_day_book(owner)
        assert_readings(owner)
        assert_field(owner)
        reset(db_path)
        assert_share_invoice(owner, db_path)
        reset(db_path)
        assert_edit_lock(owner)
        reset(db_path)
        assert_idempotency(owner)
        reset(db_path)
        assert_errors(owner)
        reset(db_path)
        assert_formulas(owner, db_path)
    finally:
        server.shutdown()
        server.server_close()
    digest_after = hashlib.sha256(SEED.read_bytes()).hexdigest()
    eq("seed_file", digest_after, digest_before)
    if PROBLEMS:
        for problem in PROBLEMS:
            print(f"FAIL\t{problem}")
        print("result\tFAIL")
        return 1
    print("result\tok")
    return 0


def assert_book(db_path: Path, body: dict) -> None:
    con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    try:
        expected = json.loads(json.dumps(book.compute(con)))
    finally:
        con.close()
    eq("book_matches_calc", body, expected)
    eq("profit", body["profit_paise"], 7600000)
    eq("nut_sales", body["nut_sales_paise"], 43200000)
    eq("lease_paid", body["lease_paid_paise"], 30000000)
    eq("wages", body["wages_paise"], 4800000)
    eq("truck_spend", body["truck_spend_paise"], 800000)
    eq("commission", body["commission_paise"], 0)
    eq(
        "identity",
        body["nut_sales_paise"]
        - body["lease_paid_paise"]
        - body["wages_paise"]
        - body["truck_spend_paise"]
        - body["commission_paise"],
        body["profit_paise"],
    )
    eq("stock", body["stock_nuts"], 18800)
    eq("contract", body["contract_paise"], 48450000)
    eq("farmer_due", body["farmer_due_paise"], 18450000)
    eq("buyer_balance", body["buyer_balance_paise"], 7800000)
    eq("cost_per_nut", body["cost_per_nut_rupees"], "12.71")
    per = {farm["id"]: farm["nuts_per_tree"] for farm in body["farms"]}
    eq("nuts_per_tree", (per["vellalore"], per["aliyar"], per["pattukkottai"]), ("38", "57.3", "66.7"))
    eq("cash_15", body["cash_15"]["cash_paise"], 2300000)
    print(
        f"profit\t{body['profit_paise']} paise (₹76,000) = "
        f"{body['nut_sales_paise']} − {body['lease_paid_paise']} − {body['wages_paise']} − "
        f"{body['truck_spend_paise']} − {body['commission_paise']}"
    )
    print(f"stock\t{body['stock_nuts']} nuts")
    print(f"contract\t{body['contract_paise']}")
    print(f"farmer_due\t{body['farmer_due_paise']}")
    print(f"buyer_balance\t{body['buyer_balance_paise']}")
    print(f"cost_per_nut\t₹{body['cost_per_nut_rupees']}")
    print(f"nuts_per_tree\tvellalore {per['vellalore']}\taliyar {per['aliyar']}\tpattukkottai {per['pattukkottai']}")
    print(f"cash_15\t{body['cash_15']['cash_paise']} paise")


def assert_share_invoice(owner: Client, db_path: Path) -> None:
    status, cat = owner.request("GET", "/catalog")
    eq("catalog_status", status, 200)
    kovai = next(b for b in cat["buyers"] if b["id"] == "kovai")
    ag20 = next(a for a in kovai["agreements"] if a["id"] == "ag-20")
    noyyal = next(b for b in cat["buyers"] if b["id"] == "noyyal")
    ag_noy = next(a for a in noyyal["agreements"] if a["id"] == "ag-noyyal")
    arun = next(w for w in cat["workers"] if w["id"] == "arun")
    eq("kovai_invoice_path", ag20["invoice_status"], "sent")
    eq("noyyal_invoice_path", ag_noy["invoice_status"], "paid")
    eq("arun_slip_estimate", arun["invoice_status"], "estimate")

    status, share_sms = owner.request(
        "POST",
        "/share",
        {"channel": "sms", "subject_type": "buyer", "subject_id": "kovai"},
    )
    eq("share_sms_status", status, 201)
    eq("share_sms_body_prefix", share_sms["body"].startswith("Balance due "), True)

    status, share_wa = owner.request(
        "POST",
        "/share",
        {"channel": "whatsapp", "subject_type": "wage_slip", "subject_id": "arun"},
    )
    eq("share_whatsapp_status", status, 201)
    eq("share_wa_body_prefix", share_wa["body"].startswith("Pay amount "), True)

    status, cat2 = owner.request("GET", "/catalog")
    eq("share_row_buyer", cat2["shares"].get("buyer:kovai", {}).get("channel"), "sms")
    eq("share_row_slip", cat2["shares"].get("wage_slip:arun", {}).get("channel"), "whatsapp")

    con = sqlite3.connect(db_path)
    con.execute("UPDATE worker SET phone = '' WHERE id = 'murugan'")
    con.commit()
    con.close()
    status, _ = owner.request(
        "POST",
        "/share",
        {"channel": "sms", "subject_type": "wage_slip", "subject_id": "murugan"},
    )
    eq("share_no_phone", status, 422)

    status, _ = owner.request(
        "POST",
        "/invoice-steps/advance",
        {"subject_type": "agreement", "subject_id": "ag-20"},
    )
    eq("invoice_advance_no_lock", status, 409)

    lock(owner, {"scope": "buyer", "agreement_id": "ag-20"})
    status, advanced = owner.request(
        "POST",
        "/invoice-steps/advance",
        {"subject_type": "agreement", "subject_id": "ag-20"},
    )
    eq("invoice_advance_status", status, 200)
    eq("kovai_now_paid", advanced["status"], "paid")

    lock(owner, {"scope": "pay"})
    status, slip_adv = owner.request(
        "POST",
        "/invoice-steps/advance",
        {"subject_type": "wage_slip", "subject_id": "arun"},
    )
    eq("slip_advance_status", status, 200)
    eq("arun_now_sent", slip_adv["status"], "sent")

    status, body = owner.request("GET", "/book")
    eq("profit_after_share_path", body["profit_paise"], 7600000)


def assert_readings(owner: Client) -> None:
    status, overview = owner.request("GET", "/insights/overview")
    eq("insights_overview", status, 200)
    eq("insights_overview_rows", len(overview.get("rows", [])) >= 8, True)
    eq("insights_cash_row", any(row.get("label_key") == "owner.row.cash15" for row in overview["rows"]), True)
    status, explain = owner.request("GET", "/explain?key=profit")
    eq("explain_profit", status, 200)
    eq("explain_profit_lines", len(explain.get("lines", [])) >= 4, True)
    eq("explain_profit_figure", explain.get("figure_paise"), 7600000)
    status, cash = owner.request("GET", "/explain?key=cash")
    eq("explain_cash", status, 200)
    eq("explain_cash_figure", cash.get("figure_paise"), 2300000)


def assert_day_book(owner: Client) -> None:
    status, book_day = owner.request("GET", "/day-book")
    eq("day_book", status, 200)
    eq("day_cash_out", book_day["cash_out_paise"], 10200000)
    eq("day_bank_out", book_day["bank_out_paise"], 20000000)
    eq("day_gap_wage", book_day["gap_wage_paise"], 4600000)
    eq("day_gap_truck", book_day["gap_truck_paise"], 800000)
    eq("day_gap_load", book_day["gap_load_in_paise"], 10600000)


def assert_field(owner: Client) -> None:
    status, _ = owner.request(
        "POST",
        "/users",
        {"name": "Field Hand", "phone": "9000000001", "password": "field-pass", "role": "field"},
    )
    eq("create_field", status, 201)
    field = Client(owner.base)
    status, session = field.request("POST", "/session", {"phone": "9000000001", "password": "field-pass"})
    eq("field_login", status, 200)
    eq("field_role", session.get("role"), "field")
    status, hidden = field.request("GET", "/book")
    eq("field_book", status, 200)
    eq("field_months_hidden", "months" not in hidden, True)
    eq("field_lease_hidden", "lease_paid_paise" not in hidden, True)
    eq("field_wages_hidden", "wages_paise" not in hidden, True)
    eq("field_sales_hidden", "nut_sales_paise" not in hidden, True)
    eq("field_commission_hidden", "commission_paise" not in hidden, True)
    eq("field_pay_run_hidden", "pay_run" not in hidden, True)
    eq("field_keeps_stock", hidden.get("stock_nuts"), 18800)
    status, workers = field.request("GET", "/workers")
    eq("field_workers", status, 200)
    eq("field_rates_hidden", all("rate_paise" not in row for row in workers["workers"]), True)
    status, farm = field.request("GET", "/farms/vellalore")
    eq("field_farm", status, 200)
    eq("field_reason_hidden", "reason" not in (farm.get("decision") or {}), True)
    eq("field_rate_hidden", "rate_paise" not in farm, True)
    status, _ = field.request("GET", "/day-book")
    eq("field_day_book", status, 403)
    status, load = field.request("GET", "/loads/ld1")
    eq("field_load", status, 200)
    eq("field_load_commission_hidden", "commission_paise" not in load, True)
    status, denied = field.request("POST", "/locks", {"scope": "farm", "farm_id": "vellalore"})
    eq("field_lock_farm", status, 403)
    status, _ = field.request("POST", "/locks", {"scope": "market", "region_id": "pollachi"})
    eq("field_lock_market", status, 403)
    status, _ = field.request(
        "PATCH",
        "/workers/arun",
        {"rate_paise": 1},
        {"If-Match": "1"},
    )
    eq("field_rate", status, 403)
    status, _ = field.request(
        "PATCH",
        "/regions/pollachi/quote",
        {"with_top_paise": 1, "without_top_paise": 1, "noted_on": "2026-12-06"},
        {"If-Match": "1"},
    )
    eq("field_quote", status, 403)
    status, _ = field.request("DELETE", "/farms/vellalore/contract")
    eq("field_delete_contract", status, 403)
    status, _ = owner.request("DELETE", "/lease-contracts/lc-vellalore-2026")
    eq("owner_delete_contract", status, 403)
    status, pay = field.request("POST", "/locks", {"scope": "pay"})
    eq("field_lock_pay", status, 201)
    status, buyer = field.request("POST", "/locks", {"scope": "buyer", "agreement_id": "ag-20"})
    eq("field_lock_buyer", status, 201)
    field.request("DELETE", f"/locks/{pay['id']}")
    field.request("DELETE", f"/locks/{buyer['id']}")
    status, still = owner.request("GET", "/book")
    eq("field_did_not_change_profit", still["profit_paise"], 7600000)


def installment(amount: int, key: str, version: int) -> tuple[dict, dict]:
    return (
        {
            "paid_on": "2026-12-06",
            "amount_paise": amount,
            "payee": "Selvam R.",
            "method": "cash",
        },
        {"Idempotency-Key": key, "If-Match": str(version)},
    )


def assert_edit_lock(owner: Client) -> None:
    body, headers = installment(100, "edit-without-lock", 1)
    status, payload = owner.request("POST", "/farms/vellalore/installments", body, headers)
    eq("edit_read_only", status, 409)
    eq("edit_read_only_error", payload.get("error"), "read_only")
    status, before = owner.request("GET", "/farms/vellalore")
    eq("edit_version_before", before["version"], 1)
    eq("edit_installments_before", len(before["installments"]), 2)
    opened = lock(owner, {"scope": "farm", "farm_id": "vellalore"})
    again = lock(owner, {"scope": "farm", "farm_id": "vellalore"})
    eq("edit_same_lock", again["id"], opened["id"])
    eq("edit_version_seen", opened["version_seen"], 1)
    status, drafted = owner.request("PATCH", f"/locks/{opened['id']}", {"amount_paise": 100})
    eq("edit_draft", status, 200)
    eq("edit_draft_kept", drafted["fields"]["amount_paise"], 100)
    status, _ = owner.request("DELETE", f"/locks/{opened['id']}")
    eq("edit_cancel", status, 200)
    status, after_cancel = owner.request("GET", "/farms/vellalore")
    eq("edit_cancel_version", after_cancel["version"], 1)
    eq("edit_cancel_rows", len(after_cancel["installments"]), 2)
    opened = lock(owner, {"scope": "farm", "farm_id": "vellalore"})
    body, headers = installment(100, "edit-save", opened["version_seen"])
    status, saved = owner.request("POST", "/farms/vellalore/installments", body, headers)
    eq("edit_save", status, 201)
    eq("edit_save_version", saved["version"], 2)
    status, moved = owner.request("GET", "/book")
    eq("edit_lease_once", moved["lease_paid_paise"], 30000100)
    eq("edit_profit_once", moved["profit_paise"], 7599900)
    status, farm = owner.request("GET", "/farms/vellalore")
    eq("edit_balance_once", farm["balance_paise"], 7099900)
    opened = lock(owner, {"scope": "farm", "farm_id": "vellalore"})
    body, headers = installment(100, "edit-stale", 1)
    status, stale = owner.request("POST", "/farms/vellalore/installments", body, headers)
    eq("edit_stale_version", status, 409)
    eq("edit_stale_error", stale.get("error"), "version_conflict")
    status, once = owner.request("GET", "/book")
    eq("edit_paid_moves_once", once["lease_paid_paise"], 30000100)
    owner.request("DELETE", f"/locks/{opened['id']}")


def assert_idempotency(owner: Client) -> None:
    opened = lock(owner, {"scope": "farm", "farm_id": "vellalore"})
    body, headers = installment(100, "same-key", opened["version_seen"])
    status, first = owner.request("POST", "/farms/vellalore/installments", body, headers)
    eq("idem_first", status, 201)
    status, second = owner.request("POST", "/farms/vellalore/installments", body, headers)
    eq("idem_replay", status, 201)
    eq("idem_same_body", second, first)
    status, farm = owner.request("GET", "/farms/vellalore")
    eq("idem_one_row", len(farm["installments"]), 3)
    status, day = owner.request("GET", "/day-book")
    matches = [line for line in day["lines"] if line["source_id"] == first["id"]]
    eq("idem_one_ledger", len(matches), 1)
    body, headers = installment(200, "same-key", 2)
    status, clash = owner.request("POST", "/farms/vellalore/installments", body, headers)
    eq("idem_conflict", status, 409)
    eq("idem_conflict_error", clash.get("error"), "idempotency_conflict")
    status, farm = owner.request("GET", "/farms/vellalore")
    eq("idem_still_one_row", len(farm["installments"]), 3)


def assert_errors(owner: Client) -> None:
    opened = lock(owner, {"scope": "farm", "farm_id": "vellalore"})
    body, headers = installment(7100100, "over-lease", opened["version_seen"])
    status, payload = owner.request("POST", "/farms/vellalore/installments", body, headers)
    eq("k_over", status, 422)
    eq("k_over_error", payload.get("error"), "k.over")
    owner.request("DELETE", f"/locks/{opened['id']}")
    opened = lock(owner, {"scope": "farm", "farm_id": "vellalore"})
    status, payload = owner.request(
        "PATCH",
        "/farms/vellalore",
        {"trees": 100},
        {"If-Match": str(opened["version_seen"])},
    )
    eq("k_over_trees", status, 422)
    eq("k_over_trees_error", payload.get("error"), "k.overTrees")
    status, farm = owner.request("GET", "/farms/vellalore")
    eq("trees_stay", farm["trees"], 180)
    owner.request("DELETE", f"/locks/{opened['id']}")
    opened = lock(owner, {"scope": "buyer", "agreement_id": "ag-20"})
    status, payload = owner.request(
        "POST",
        "/agreements/ag-20/loads",
        {
            "truck_no": "TN 00 XX 0001",
            "marks": 1,
            "count": 100,
            "advance_paise": 200100,
            "loaded_on": "2026-12-06",
        },
        {"Idempotency-Key": "over-advance", "If-Match": str(opened["version_seen"])},
    )
    eq("k_over_advance", status, 422)
    eq("k_over_advance_error", payload.get("error"), "k.overAdvance")
    status, saved = owner.request(
        "POST",
        "/agreements/ag-20/loads",
        {
            "truck_no": "TN 00 XX 0001",
            "marks": 1,
            "count": 100,
            "advance_paise": 200000,
            "loaded_on": "2026-12-06",
        },
        {"Idempotency-Key": "advance-ok", "If-Match": str(opened["version_seen"])},
    )
    eq("advance_ok", status, 201)
    eq("advance_balance", saved["balance_paise"], 0)
    eq("advance_price_locked", saved["price_paise"], 2000)


def assert_formulas(owner: Client, db_path: Path) -> None:
    opened = lock(owner, {"scope": "buyer", "agreement_id": "ag-20"})
    status, _ = owner.request(
        "POST",
        "/loads/ld1/commission",
        {"amount_paise": 100000, "posted_on": "2026-12-06"},
        {"Idempotency-Key": "comm-1"},
    )
    eq("commission_post", status, 201)
    status, body = owner.request("GET", "/book")
    eq("commission_profit", body["profit_paise"], 7500000)
    eq("commission_sales", body["nut_sales_paise"], 43200000)
    eq("commission_buyer", body["buyer_balance_paise"], 7800000)
    owner.request("DELETE", f"/locks/{opened['id']}")

    reset(db_path)
    regions = owner.request("GET", "/regions")[1]["regions"]
    quote = next(row for row in regions if row["id"] == "pattukkottai")
    opened = lock(owner, {"scope": "market", "region_id": "pattukkottai"})
    status, _ = owner.request(
        "PATCH",
        "/regions/pattukkottai/quote",
        {"with_top_paise": 1600, "without_top_paise": quote["without_top_paise"], "noted_on": "2026-12-06"},
        {"If-Match": str(opened["version_seen"])},
    )
    eq("with_top", status, 200)
    body = owner.request("GET", "/book")[1]
    eq("with_top_sales", body["nut_sales_paise"], 44800000)
    eq("with_top_profit", body["profit_paise"], 9200000)
    eq("with_top_load_price", owner.request("GET", "/loads/ld1")[1]["price_paise"], 2000)

    reset(db_path)
    status, _ = owner.request(
        "POST",
        "/stock-counts",
        {"counted_on": "2026-12-06", "nuts": 18000, "farm_id": None},
        {"Idempotency-Key": "stock-1"},
    )
    eq("stock_count", status, 201)
    body = owner.request("GET", "/book")[1]
    eq("stock_on_hand", body["stock_nuts"], 18000)
    eq("stock_missing", body["missing_nuts"], 800)
    eq("stock_profit", body["profit_paise"], 7600000)

    reset(db_path)
    opened = lock(owner, {"scope": "buyers", "agreement_id": "ag-20"})
    status, _ = owner.request(
        "PATCH",
        "/agreements/ag-20",
        {"price_paise": 2200},
        {"If-Match": str(opened["version_seen"])},
    )
    eq("price_patch", status, 200)
    eq("old_load_price", owner.request("GET", "/loads/ld1")[1]["price_paise"], 2000)
    opened = lock(owner, {"scope": "buyer", "agreement_id": "ag-20"})
    status, created = owner.request(
        "POST",
        "/agreements/ag-20/loads",
        {
            "truck_no": "TN 00 XX 0002",
            "marks": 1,
            "count": 50,
            "advance_paise": 0,
            "loaded_on": "2026-12-06",
        },
        {"Idempotency-Key": "new-price", "If-Match": str(opened["version_seen"])},
    )
    eq("new_load", status, 201)
    eq("new_load_price", created["price_paise"], 2200)

    reset(db_path)
    opened = lock(owner, {"scope": "harvest", "cycle_n": 3})
    status, held = owner.request(
        "POST",
        "/cycles/3/lines",
        {"farm_id": "vellalore", "nuts": 1},
        {"Idempotency-Key": "rain-1"},
    )
    eq("rain_hold", status, 201)
    body = owner.request("GET", "/book")[1]
    eq("rain_nuts", body["harvested_nuts"], 28000)
    eq("rain_cycles", body["cycles_done"], 3)
    eq("rain_alert_gone", not any(row["kind"] == "late_harvest" for row in body["alerts"]), True)
    opened = lock(owner, {"scope": "harvest", "cycle_n": 3})
    status, _ = owner.request("DELETE", f"/harvest-lines/{held['id']}/rain-hold")
    eq("rain_clear", status, 200)
    body = owner.request("GET", "/book")[1]
    eq("rain_alert_back", any(row["kind"] == "late_harvest" and row["farm_id"] == "vellalore" for row in body["alerts"]), True)
    eq("rain_nuts_still", body["harvested_nuts"], 28000)

    reset(db_path)
    opened = lock(owner, {"scope": "farm", "farm_id": "aliyar"})
    status, noted = owner.request(
        "POST",
        "/farms/aliyar/tree-condition",
        {"noted_on": "2026-12-06", "dead_count": 10, "weak_count": 0, "note": "Ten dead"},
    )
    eq("dead_trees", status, 201)
    eq("dead_contract_farm", noted["contract_paise"], 8550000)
    body = owner.request("GET", "/book")[1]
    eq("dead_contract_book", body["contract_paise"], 48450000)
    eq("dead_profit", body["profit_paise"], 7600000)
    eq("dead_decision", owner.request("GET", "/farms/aliyar")[1]["decision"]["choice"], "renew")

    reset(db_path)
    opened = lock(owner, {"scope": "pay"})
    status, _ = owner.request("PUT", "/pay-runs/advance-mode", {"mode": "carry"})
    eq("carry_mode", status, 200)
    status, run = owner.request("GET", "/pay-runs/current")
    eq("carry_net", run["net_paise"], 2200000)
    eq("carry_open", owner.request("GET", "/book")[1]["open_advance_count"], 1)

    reset(db_path)
    opened = lock(owner, {"scope": "pay"})
    status, posted = owner.request(
        "POST",
        "/pay-runs",
        {"method": "cash", "days": 10},
        {"Idempotency-Key": "pay-10"},
    )
    eq("pay_post", status, 201)
    eq("pay_net", posted["net_paise"], 2000000)
    body = owner.request("GET", "/book")[1]
    eq("pay_wages", body["wages_paise"], 7000000)
    eq("pay_profit", body["profit_paise"], 5400000)
    eq("pay_advance_closed", body["open_advance_count"], 0)
    day = owner.request("GET", "/day-book")[1]
    ledger = next(line for line in day["lines"] if line["source_id"] == posted["id"])
    eq("pay_ledger", ledger["amount_paise"], 2000000)
    eq("pay_ledger_method", ledger["method"], "cash")


if __name__ == "__main__":
    sys.exit(main())
