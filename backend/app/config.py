from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """App settings, read from environment variables or backend/.env."""

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    # Database
    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/postgres"

    # Supabase auth
    supabase_url: str = ""
    supabase_jwt_secret: str = ""  # legacy HS256 secret; empty = verify with JWKS
    supabase_service_role_key: str = ""
    jwt_audience: str = "authenticated"

    # Photo storage
    storage_backend: str = "local"  # "local" or "supabase"
    supabase_storage_bucket: str = "ifoundu"
    local_upload_dir: Path = BASE_DIR / "uploads"
    public_base_url: str = "http://localhost:8000"

    # API
    cors_origins: str = "http://localhost:5173"
    max_images_per_item: int = 5
    max_upload_mb: int = 5

    # AI models
    preload_models: bool = False
    clip_model_name: str = "ViT-B-32"
    clip_pretrained: str = "laion2b_s34b_b79k"
    text_model_name: str = "sentence-transformers/all-MiniLM-L6-v2"
    # Trained layer from scripts/train_adapter.py; ignored if the file does not exist.
    use_clip_adapter: bool = True
    clip_adapter_path: Path = BASE_DIR / "models" / "clip_adapter.npz"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
