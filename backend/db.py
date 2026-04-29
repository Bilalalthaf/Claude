import pyodbc
from contextlib import contextmanager
from config import settings

_connection_string = (
    f"DRIVER={{{settings.sql_server_driver}}};"
    f"SERVER={settings.sql_server_host};"
    f"DATABASE={settings.sql_server_database};"
    f"UID={settings.sql_server_username};"
    f"PWD={settings.sql_server_password};"
    "TrustServerCertificate=yes;"
)


@contextmanager
def get_connection():
    conn = pyodbc.connect(_connection_string, timeout=10)
    try:
        yield conn
    finally:
        conn.close()


def query(sql: str, params: tuple = ()) -> list[dict]:
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute(sql, params)
        columns = [col[0] for col in cursor.description]
        return [dict(zip(columns, row)) for row in cursor.fetchall()]
