"""
Financial data queries for Busy accounting (SQL Server).

Busy stores data in tables like:
  mst_account    — chart of accounts / ledger masters
  trn_main       — voucher headers  (VoucherType, VoucherDate, VoucherNo, Amount)
  trn_accounting — voucher line items (AccountCode, DrCr, Amount)
  mst_party      — customer / vendor master

Column names vary slightly across Busy versions and company configs.
Adjust the aliases below if your schema differs — run
  SELECT TOP 1 * FROM <table>  in SSMS to verify column names.
"""

from datetime import date, timedelta
from db import query


def _today() -> date:
    return date.today()


def _month_range() -> tuple[str, str]:
    today = _today()
    first = today.replace(day=1)
    return str(first), str(today)


def _prev_month_range() -> tuple[str, str]:
    today = _today()
    first_this = today.replace(day=1)
    last_prev = first_this - timedelta(days=1)
    first_prev = last_prev.replace(day=1)
    return str(first_prev), str(last_prev)


# ---------------------------------------------------------------------------
# Revenue (Sales vouchers)
# ---------------------------------------------------------------------------

def get_revenue(start: str, end: str) -> dict:
    rows = query(
        """
        SELECT
            SUM(t.Amount)          AS total,
            COUNT(DISTINCT t.VoucherNo) AS invoice_count
        FROM trn_main t
        WHERE t.VoucherType IN ('Sales', 'Sales Invoice')
          AND CONVERT(date, t.VoucherDate) BETWEEN ? AND ?
        """,
        (start, end),
    )
    row = rows[0] if rows else {}
    return {
        "total": float(row.get("total") or 0),
        "invoice_count": int(row.get("invoice_count") or 0),
    }


# ---------------------------------------------------------------------------
# Expenses (Purchase + Payment vouchers)
# ---------------------------------------------------------------------------

def get_expenses(start: str, end: str) -> dict:
    rows = query(
        """
        SELECT
            SUM(t.Amount) AS total,
            COUNT(*)      AS voucher_count
        FROM trn_main t
        WHERE t.VoucherType IN ('Purchase', 'Payment', 'Purchase Invoice')
          AND CONVERT(date, t.VoucherDate) BETWEEN ? AND ?
        """,
        (start, end),
    )
    row = rows[0] if rows else {}
    return {
        "total": float(row.get("total") or 0),
        "voucher_count": int(row.get("voucher_count") or 0),
    }


# ---------------------------------------------------------------------------
# Outstanding receivables (unpaid sales invoices)
# ---------------------------------------------------------------------------

def get_outstanding_receivables() -> list[dict]:
    rows = query(
        """
        SELECT TOP 20
            p.PartyName,
            SUM(t.Amount) AS outstanding
        FROM trn_main t
        JOIN mst_party p ON p.PartyCode = t.PartyCode
        WHERE t.VoucherType IN ('Sales', 'Sales Invoice')
          AND t.IsCancelled = 0
          AND t.PendingAmount > 0
        GROUP BY p.PartyName
        ORDER BY outstanding DESC
        """,
    )
    return [
        {"party": r["PartyName"], "amount": float(r["outstanding"])}
        for r in rows
    ]


# ---------------------------------------------------------------------------
# Top expense categories this month
# ---------------------------------------------------------------------------

def get_top_expenses_by_category(start: str, end: str, limit: int = 5) -> list[dict]:
    rows = query(
        f"""
        SELECT TOP {limit}
            a.AccountName  AS category,
            SUM(ta.Amount) AS total
        FROM trn_accounting ta
        JOIN mst_account a  ON a.AccountCode = ta.AccountCode
        JOIN trn_main t     ON t.VoucherNo   = ta.VoucherNo
        WHERE t.VoucherType IN ('Purchase', 'Payment', 'Purchase Invoice')
          AND CONVERT(date, t.VoucherDate) BETWEEN ? AND ?
        GROUP BY a.AccountName
        ORDER BY total DESC
        """,
        (start, end),
    )
    return [{"category": r["category"], "amount": float(r["total"])} for r in rows]


# ---------------------------------------------------------------------------
# Cash / bank balance
# ---------------------------------------------------------------------------

def get_cash_bank_balance() -> list[dict]:
    rows = query(
        """
        SELECT
            a.AccountName,
            a.ClosingBalance
        FROM mst_account a
        WHERE a.AccountGroup IN ('Cash', 'Bank Accounts', 'Bank OD Account')
          AND a.IsActive = 1
        ORDER BY a.ClosingBalance DESC
        """
    )
    return [
        {"account": r["AccountName"], "balance": float(r["ClosingBalance"])}
        for r in rows
    ]


# ---------------------------------------------------------------------------
# Composite snapshot used for scheduled reports and as bot context
# ---------------------------------------------------------------------------

def get_financial_snapshot() -> dict:
    start, end = _month_range()
    prev_start, prev_end = _prev_month_range()

    revenue_this = get_revenue(start, end)
    revenue_prev = get_revenue(prev_start, prev_end)
    expenses_this = get_expenses(start, end)
    expenses_prev = get_expenses(prev_start, prev_end)
    receivables = get_outstanding_receivables()
    top_expenses = get_top_expenses_by_category(start, end)
    cash_bank = get_cash_bank_balance()

    net_profit = revenue_this["total"] - expenses_this["total"]
    prev_net = revenue_prev["total"] - expenses_prev["total"]
    total_receivable = sum(r["amount"] for r in receivables)
    total_cash = sum(a["balance"] for a in cash_bank)

    return {
        "period": {"start": start, "end": end},
        "revenue": {
            "this_month": revenue_this,
            "prev_month": revenue_prev,
            "change_pct": _pct_change(revenue_prev["total"], revenue_this["total"]),
        },
        "expenses": {
            "this_month": expenses_this,
            "prev_month": expenses_prev,
            "change_pct": _pct_change(expenses_prev["total"], expenses_this["total"]),
        },
        "net_profit": {
            "this_month": net_profit,
            "prev_month": prev_net,
            "change_pct": _pct_change(prev_net, net_profit),
        },
        "outstanding_receivables": {
            "total": total_receivable,
            "top_parties": receivables[:5],
        },
        "cash_and_bank": {
            "total": total_cash,
            "accounts": cash_bank,
        },
        "top_expense_categories": top_expenses,
    }


def _pct_change(old: float, new: float) -> float | None:
    if old == 0:
        return None
    return round((new - old) / abs(old) * 100, 1)
