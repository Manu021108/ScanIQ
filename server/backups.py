import os
import re
from hashlib import sha256


class StorageFailure(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def connect():
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = os.getenv("SUPABASE_SECRET_KEY", "").strip()
    if not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co", url) or not key:
        raise StorageFailure(503, "Set SUPABASE_URL and SUPABASE_SECRET_KEY on the server.")
    from supabase import create_client
    return create_client(url, key).storage


class PrivateBackups:
    def __init__(self, uid, storage=None):
        self.path = "private/" + sha256(uid.encode()).hexdigest() + "/snapshot.json"
        name = os.getenv("SUPABASE_BUCKET") or "scaniq-documents"
        try:
            client = storage if storage is not None else connect()
            info = client.get_bucket(name)
            public = info.get("public") if isinstance(info, dict) else info.public
            if public is not False:
                raise StorageFailure(503, "ScanIQ requires a private Supabase bucket.")
            self.bucket = client.from_(name)
        except StorageFailure:
            raise
        except Exception:
            raise StorageFailure(503, "Check Supabase credentials and bucket.") from None

    def save(self, data):
        try:
            self.bucket.upload(self.path, data, file_options={
                "content-type": "application/json", "upsert": "true", "cache-control": "0"
            })
        except Exception:
            raise StorageFailure(502, "Backup upload failed. Check storage quota.") from None

    def read(self):
        try:
            return self.bucket.download(self.path)
        except Exception as exc:
            if str(getattr(exc, "status", "")) == "404" or getattr(exc, "code", "") in ("NoSuchKey", "not_found"):
                raise StorageFailure(404, "No backup found") from None
            raise StorageFailure(502, "Backup download failed.") from None

    def remove(self):
        try:
            self.bucket.remove([self.path])
        except Exception:
            raise StorageFailure(502, "Could not remove backup. Account retained.") from None
