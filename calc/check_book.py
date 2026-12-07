#!/usr/bin/env python3
"""Print and check the derived figures on the untouched sample book.

Opens db/thennanthoopu.sqlite read-only. A mismatch exits 1.
The seed is not rewritten.
"""

from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import book

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / "db" / "thennanthoopu.sqlite"

MONTH_PROFIT = {
    "Jan": -14000000,
    "Feb": 12590000,
    "Mar": 0,
    "Apr": -4000000,
    "May": -4000000,
    "Jun": 13926000,
    "Jul": -2000000,
    "Aug": -3000000,
    "Sep": 0,
    "Oct": 8084000,
    "Nov": 0,
    "Dec": 0,
}


def main() -> int:
    if not DB_PATH.is_file():
        print(f"missing\t{DB_PATH}")
        return 1
    uri = DB_PATH.resolve().as_uri() + "?mode=ro"
    con = sqlite3.connect(uri, uri=True)
    con.row_factory = sqlite3.Row
    try:
        con.execute("PRAGMA query_only = ON")
        got = book.compute(con)
    finally:
        con.close()

    lines = _report(got)
    for line in lines:
        print(line)

    problems = _expect(got)
    if problems:
        for problem in problems:
            print(f"FAIL\t{problem}")
        print("result\tFAIL")
        return 1
    print("result\tok")
    return 0


def _report(got: dict) -> list[str]:
    profit = got["profit_paise"]
    sales = got["nut_sales_paise"]
    lease = got["lease_paid_paise"]
    wages = got["wages_paise"]
    truck = got["truck_spend_paise"]
    commission = got["commission_paise"]
    cash = got["cash_15"]
    lines = [
        (
            f"profit\t{profit} paise ({book.format_rupees(profit)}) = "
            "nut sales − lease paid − wages − truck spend − posted commission"
        ),
        (
            f"identity\t{sales} − {lease} − {wages} − {truck} − {commission} = "
            f"{sales - lease - wages - truck - commission}"
        ),
        f"nut_sales\t{sales}",
        f"lease_paid\t{lease}",
        f"wages\t{wages}",
        f"truck_spend\t{truck}",
        f"commission\t{commission}",
        f"stock\t{got['stock_nuts']} nuts",
        f"contract\t{got['contract_paise']}",
        f"farmer_due\t{got['farmer_due_paise']}",
        f"buyer_balance\t{got['buyer_balance_paise']}",
        f"cost_per_nut\t₹{got['cost_per_nut_rupees']} ({got['cost_per_nut_paise']} paise)",
    ]
    for farm in got["farms"]:
        lines.append(f"nuts_per_tree\t{farm['id']}\t{farm['nuts_per_tree']}")
    lines.append(
        f"cash_15\t{cash['cash_paise']} paise ({book.format_rupees(cash['cash_paise'])})"
    )
    lines.append(f"cash_15_collect\t{cash['collect_paise']}")
    lines.append(f"cash_15_pay_farmers\t{cash['pay_farmers_paise']}")
    lines.append(f"cash_15_pay_wages\t{cash['pay_wages_paise']}")
    return lines


def _expect(got: dict) -> list[str]:
    problems = []

    def eq(name, actual, want) -> None:
        if actual != want:
            problems.append(f"{name}\t{actual}\t!=\t{want}")

    eq("profit", got["profit_paise"], 7600000)
    eq("nut_sales", got["nut_sales_paise"], 43200000)
    eq("lease_paid", got["lease_paid_paise"], 30000000)
    eq("wages", got["wages_paise"], 4800000)
    eq("truck_spend", got["truck_spend_paise"], 800000)
    eq("commission", got["commission_paise"], 0)
    eq(
        "identity",
        got["nut_sales_paise"]
        - got["lease_paid_paise"]
        - got["wages_paise"]
        - got["truck_spend_paise"]
        - got["commission_paise"],
        got["profit_paise"],
    )
    eq("stock", got["stock_nuts"], 18800)
    eq("harvested", got["harvested_nuts"], 28000)
    eq("loaded", got["loaded_nuts"], 9200)
    eq("missing", got["missing_nuts"], 0)
    eq("contract", got["contract_paise"], 48450000)
    eq("farmer_due", got["farmer_due_paise"], 18450000)
    eq("buyer_balance", got["buyer_balance_paise"], 7800000)
    eq("load_invoices", got["load_invoices_paise"], 18400000)
    eq("invoices_are_not_nut_sales", got["load_invoices_paise"] != got["nut_sales_paise"], True)
    eq("trees", got["trees"], 510)
    eq("cycles_done", got["cycles_done"], 3)
    eq("cycles_expected", got["cycles_expected"], 5)
    eq("paid_percent", got["paid_percent"], 62)
    eq("open_advances", got["open_advance_count"], 1)
    eq("open_advance_paise", got["open_advance_paise"], 200000)
    eq("settlement_gross", got["settlement_gross_paise"], 6184000)
    eq("settlement_is_not_wages", got["settlement_gross_paise"] != got["wages_paise"], True)
    eq("cost_per_nut", got["cost_per_nut_rupees"], "12.71")
    eq("cost_per_nut_paise", got["cost_per_nut_paise"], 1271)
    eq("dependence", got["dependence"]["share"], "91.3%")
    eq("promised", got["promised_nuts"], 2400)
    eq("available", got["available_nuts"], 16400)
    eq("truck_size", got["truck_size"], 800)
    eq("week_in", got["week"]["in_paise"], 0)
    eq("week_out", got["week"]["out_paise"], 0)
    eq("due_7", got["due_7"], [])
    eq("renew", got["renewal"]["renew"], 2)
    eq("stop", got["renewal"]["stop"], 1)
    eq("renegotiate", got["renewal"]["renegotiate"], 0)

    cash = got["cash_15"]
    eq("cash_15", cash["cash_paise"], 2300000)
    eq("cash_15_collect", cash["collect_paise"], 7800000)
    eq("cash_15_farmers", cash["pay_farmers_paise"], 3500000)
    eq("cash_15_wages", cash["pay_wages_paise"], 2000000)
    eq("cash_15_window", (cash["from"], cash["through"]), ("2026-12-06", "2026-12-21"))

    month_sum = 0
    for slot in got["months"]:
        eq(f"month_{slot['name']}", slot["profit_paise"], MONTH_PROFIT[slot["name"]])
        month_sum += slot["profit_paise"]
    eq("month_sum", month_sum, 7600000)

    farms = {row["id"]: row for row in got["farms"]}
    eq("stock_vellalore", farms["vellalore"]["stock_nuts"], 3934)
    eq("stock_aliyar", farms["aliyar"]["stock_nuts"], 3708)
    eq("stock_pattukkottai", farms["pattukkottai"]["stock_nuts"], 11158)
    eq("loaded_vellalore", farms["vellalore"]["loaded_nuts"], 2906)
    eq("loaded_aliyar", farms["aliyar"]["loaded_nuts"], 1452)
    eq("loaded_pattukkottai", farms["pattukkottai"]["loaded_nuts"], 4842)
    eq("profit_vellalore", farms["vellalore"]["profit_paise"], -82000)
    eq("profit_aliyar", farms["aliyar"]["profit_paise"], 2482000)
    eq("profit_pattukkottai", farms["pattukkottai"]["profit_paise"], 6000000)
    eq("balance_vellalore", farms["vellalore"]["balance_paise"], 7100000)
    eq("balance_aliyar", farms["aliyar"]["balance_paise"], 3550000)
    eq("balance_pattukkottai", farms["pattukkottai"]["balance_paise"], 7800000)
    eq("per_tree_pattukkottai", farms["pattukkottai"]["nuts_per_tree"], "66.7")
    eq("per_tree_aliyar", farms["aliyar"]["nuts_per_tree"], "57.3")
    eq("per_tree_vellalore", farms["vellalore"]["nuts_per_tree"], "38")
    eq("under_vellalore", farms["vellalore"]["yield_under"], True)
    eq("suggestion_vellalore", farms["vellalore"]["suggestion"], "renew")
    eq("suggestion_pattukkottai", farms["pattukkottai"]["suggestion"], "stop")

    farmers = {row["id"]: row for row in got["farmers"]}
    eq("farmer_selvam", farmers["selvam"]["profit_paise"], 2400000)
    eq("farmer_meenakshi", farmers["meenakshi"]["profit_paise"], 6000000)

    run = got["pay_run"]
    eq("pay_10_gross", run["gross_paise"], 2200000)
    eq("pay_10_take", run["take_paise"], 200000)
    eq("pay_10_net", run["net_paise"], 2000000)
    eq("pay_10_window", (run["start"], run["end"]), ("2026-11-26", "2026-12-05"))
    by_worker = {row["worker_id"]: row for row in run["rows"]}
    eq("pay_arun", by_worker["arun"]["net_paise"], 240000)
    eq("pay_lakshmi", by_worker["lakshmi"]["net_paise"], 20000)
    eq("pay_karthik", by_worker["karthik"]["gross_paise"], 360000)
    eq("pay_divya", by_worker["divya"]["gross_paise"], 360000)
    eq("pay_murugan", by_worker["murugan"]["gross_paise"], 630000)
    eq("pay_revathi", by_worker["revathi"]["gross_paise"], 390000)

    run15 = got["pay_run_15"]
    eq("pay_15_gross", run15["gross_paise"], 3258000)
    eq("pay_15_take", run15["take_paise"], 200000)
    eq("pay_15_net", run15["net_paise"], 3058000)
    eq("pay_15_window", (run15["start"], run15["end"]), ("2026-11-21", "2026-12-05"))

    eq(
        "alerts",
        [(row["kind"], row.get("farm_id") or row.get("buyer_id"), row.get("days") or row.get("net_paise") or row.get("stock_nuts")) for row in got["alerts"]],
        [
            ("late_harvest", "vellalore", 59),
            ("farmer_payment", "vellalore", 9),
            ("buyer_balance", "kovai", None),
            ("stock_truck", None, 18800),
            ("pay_ready", None, 2000000),
        ],
    )
    kinds = [row["kind"] for row in got["alerts"]]
    eq("alert_order", kinds, ["late_harvest", "farmer_payment", "buyer_balance", "stock_truck", "pay_ready"])
    late = got["alerts"][0]
    eq("late_cycle", late["cycle_n"], 3)
    pay = got["alerts"][1]
    eq("farmer_alert_amount", pay["amount_paise"], 3500000)
    buyer = got["alerts"][2]
    eq("buyer_alert_amount", buyer["amount_paise"], 7800000)
    return problems


if __name__ == "__main__":
    sys.exit(main())
