from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # SQL Server
    sql_server_host: str = "localhost"
    sql_server_database: str = "BusyData"
    sql_server_username: str = "sa"
    sql_server_password: str
    sql_server_driver: str = "ODBC Driver 17 for SQL Server"

    # Anthropic
    anthropic_api_key: str

    # Meta WhatsApp Business Cloud
    whatsapp_phone_number_id: str
    whatsapp_access_token: str
    whatsapp_verify_token: str
    whatsapp_recipient_phone: str

    # Scheduler
    daily_report_hour: int = 8
    daily_report_minute: int = 0
    weekly_report_day: str = "mon"

    class Config:
        env_file = ".env"


settings = Settings()
