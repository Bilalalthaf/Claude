import os
import json
import pyodbc
import pandas as pd
from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)

DB_SERVER   = os.getenv("DB_SERVER", "localhost")
DB_PORT     = os.getenv("DB_PORT", "1433")
DB_NAME     = os.getenv("DB_NAME", "")
DB_USER     = os.getenv("DB_USER", "")
DB_PASSWORD = os.getenv("DB_PASSWORD", "")


def get_connection():
    conn_str = (
        f"DRIVER={{ODBC Driver 17 for SQL Server}};"
        f"SERVER={DB_SERVER},{DB_PORT};"
        f"DATABASE={DB_NAME};"
        f"UID={DB_USER};"
        f"PWD={DB_PASSWORD};"
        f"TrustServerCertificate=yes;"
    )
    return pyodbc.connect(conn_str)


def run_query(sql, params=None):
    with get_connection() as conn:
        return pd.read_sql(sql, conn, params=params)


# ── Routes ──────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    try:
        tables_df = run_query("""
            SELECT
                t.TABLE_SCHEMA  AS schema_name,
                t.TABLE_NAME    AS table_name,
                SUM(p.rows)     AS row_count
            FROM INFORMATION_SCHEMA.TABLES t
            LEFT JOIN sys.tables st
                ON st.name = t.TABLE_NAME
            LEFT JOIN sys.partitions p
                ON p.object_id = st.object_id AND p.index_id IN (0, 1)
            WHERE t.TABLE_TYPE = 'BASE TABLE'
            GROUP BY t.TABLE_SCHEMA, t.TABLE_NAME
            ORDER BY t.TABLE_SCHEMA, t.TABLE_NAME
        """)
        tables = tables_df.to_dict(orient="records")
        error = None
    except Exception as exc:
        tables = []
        error = str(exc)

    return render_template("index.html", tables=tables, db_name=DB_NAME, error=error)


@app.route("/table/<schema>/<table>")
def table_view(schema, table):
    page     = max(1, int(request.args.get("page", 1)))
    per_page = int(request.args.get("per_page", 50))
    offset   = (page - 1) * per_page

    try:
        # Sanitise identifiers (no user-supplied data in SQL string)
        safe_schema = _safe_ident(schema)
        safe_table  = _safe_ident(table)
        full_name   = f"[{safe_schema}].[{safe_table}]"

        total_df = run_query(f"SELECT COUNT(*) AS n FROM {full_name}")
        total    = int(total_df["n"].iloc[0])

        data_df = run_query(
            f"SELECT * FROM {full_name} ORDER BY (SELECT NULL) "
            f"OFFSET {offset} ROWS FETCH NEXT {per_page} ROWS ONLY"
        )
        columns = list(data_df.columns)
        rows    = data_df.astype(str).values.tolist()

        # Column info
        col_info_df = run_query(f"""
            SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = '{safe_schema}' AND TABLE_NAME = '{safe_table}'
            ORDER BY ORDINAL_POSITION
        """)
        col_info = col_info_df.to_dict(orient="records")

        error = None
    except Exception as exc:
        columns = rows = col_info = []
        total = 0
        error = str(exc)

    total_pages = max(1, -(-total // per_page))  # ceiling division
    return render_template(
        "table.html",
        schema=schema, table=table,
        columns=columns, rows=rows, col_info=col_info,
        total=total, page=page, per_page=per_page, total_pages=total_pages,
        error=error,
    )


@app.route("/api/chart/<schema>/<table>")
def chart_data(schema, table):
    """Return Plotly-ready JSON for numeric/date columns in the table."""
    try:
        safe_schema = _safe_ident(schema)
        safe_table  = _safe_ident(table)
        full_name   = f"[{safe_schema}].[{safe_table}]"

        col_df = run_query(f"""
            SELECT COLUMN_NAME, DATA_TYPE
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = '{safe_schema}' AND TABLE_NAME = '{safe_table}'
            ORDER BY ORDINAL_POSITION
        """)

        numeric_cols = col_df[col_df["DATA_TYPE"].isin([
            "int","bigint","smallint","tinyint","decimal","numeric",
            "float","real","money","smallmoney"
        ])]["COLUMN_NAME"].tolist()

        date_cols = col_df[col_df["DATA_TYPE"].isin([
            "date","datetime","datetime2","smalldatetime","datetimeoffset"
        ])]["COLUMN_NAME"].tolist()

        charts = []

        # Bar chart: row counts per value for first categorical column
        cat_cols = col_df[~col_df["COLUMN_NAME"].isin(numeric_cols + date_cols)]["COLUMN_NAME"].tolist()
        if cat_cols:
            col = _safe_ident(cat_cols[0])
            df  = run_query(
                f"SELECT TOP 20 [{col}], COUNT(*) AS cnt "
                f"FROM {full_name} GROUP BY [{col}] ORDER BY cnt DESC"
            )
            charts.append({
                "type": "bar",
                "title": f"Top values — {col}",
                "x": df[col].astype(str).tolist(),
                "y": df["cnt"].tolist(),
            })

        # Line chart: numeric over date
        if date_cols and numeric_cols:
            d_col = _safe_ident(date_cols[0])
            n_col = _safe_ident(numeric_cols[0])
            df = run_query(
                f"SELECT TOP 200 [{d_col}], [{n_col}] "
                f"FROM {full_name} WHERE [{d_col}] IS NOT NULL "
                f"ORDER BY [{d_col}]"
            )
            charts.append({
                "type": "line",
                "title": f"{n_col} over time",
                "x": df[d_col].astype(str).tolist(),
                "y": pd.to_numeric(df[n_col], errors="coerce").tolist(),
            })

        # Histogram for first numeric column
        if numeric_cols:
            n_col = _safe_ident(numeric_cols[0])
            df = run_query(
                f"SELECT TOP 500 [{n_col}] FROM {full_name} WHERE [{n_col}] IS NOT NULL"
            )
            charts.append({
                "type": "histogram",
                "title": f"Distribution — {n_col}",
                "x": pd.to_numeric(df[n_col], errors="coerce").dropna().tolist(),
            })

        return jsonify({"charts": charts, "error": None})
    except Exception as exc:
        return jsonify({"charts": [], "error": str(exc)})


@app.route("/api/query", methods=["POST"])
def custom_query():
    sql = request.json.get("sql", "").strip()
    if not sql:
        return jsonify({"error": "Empty query"}), 400
    # Only allow SELECT statements
    if not sql.upper().lstrip().startswith("SELECT"):
        return jsonify({"error": "Only SELECT statements are allowed."}), 400
    try:
        df = run_query(sql)
        return jsonify({
            "columns": list(df.columns),
            "rows":    df.astype(str).values.tolist(),
            "error":   None,
        })
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


# ── Helpers ──────────────────────────────────────────────────────────────────

def _safe_ident(name: str) -> str:
    """Strip characters that could break a bracketed SQL identifier."""
    return name.replace("]", "").replace("[", "").replace(";", "")


if __name__ == "__main__":
    app.run(debug=True, port=5000)
