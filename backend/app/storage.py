"""Photo storage: a local folder for development, or a Supabase Storage bucket."""

import logging
from functools import lru_cache
from pathlib import Path

import httpx

from app.config import get_settings

log = logging.getLogger(__name__)


class LocalStorage:
    """Saves files in backend/uploads and serves them at /uploads/..."""

    def __init__(self, root: Path, public_base_url: str):
        self.root = root
        self.public_base_url = public_base_url.rstrip("/")
        self.root.mkdir(parents=True, exist_ok=True)

    def save(self, path: str, data: bytes, content_type: str = "image/jpeg") -> str:
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return f"{self.public_base_url}/uploads/{path}"

    def read(self, path: str) -> bytes:
        return (self.root / path).read_bytes()

    def delete(self, paths: list[str]) -> None:
        for path in paths:
            try:
                (self.root / path).unlink(missing_ok=True)
            except OSError:
                log.warning("Could not delete %s", path)


class SupabaseStorage:
    """Uploads to a public Supabase Storage bucket using the service role key."""

    def __init__(self, supabase_url: str, service_key: str, bucket: str):
        if not supabase_url or not service_key:
            raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required")
        self.base = f"{supabase_url.rstrip('/')}/storage/v1"
        self.bucket = bucket
        if service_key.startswith("sb_"):
            # New-style secret key (sb_secret_...): not a JWT, so it goes only in the apikey header.
            self.headers = {"apikey": service_key}
        else:
            # Legacy service_role key (a JWT).
            self.headers = {"Authorization": f"Bearer {service_key}", "apikey": service_key}

    def save(self, path: str, data: bytes, content_type: str = "image/jpeg") -> str:
        resp = httpx.post(
            f"{self.base}/object/{self.bucket}/{path}",
            content=data,
            headers={**self.headers, "Content-Type": content_type, "x-upsert": "true"},
            timeout=30,
        )
        resp.raise_for_status()
        return f"{self.base}/object/public/{self.bucket}/{path}"

    def read(self, path: str) -> bytes:
        resp = httpx.get(f"{self.base}/object/{self.bucket}/{path}", headers=self.headers, timeout=30)
        resp.raise_for_status()
        return resp.content

    def delete(self, paths: list[str]) -> None:
        if not paths:
            return
        try:
            httpx.request(
                "DELETE",
                f"{self.base}/object/{self.bucket}",
                json={"prefixes": paths},
                headers=self.headers,
                timeout=30,
            ).raise_for_status()
        except httpx.HTTPError:
            log.warning("Could not delete %s from Supabase Storage", paths)


@lru_cache
def get_storage() -> LocalStorage | SupabaseStorage:
    s = get_settings()
    if s.storage_backend == "supabase":
        return SupabaseStorage(s.supabase_url, s.supabase_service_role_key, s.supabase_storage_bucket)
    return LocalStorage(s.local_upload_dir, s.public_base_url)
