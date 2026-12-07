import os
import sys
from pathlib import Path

# Test settings, set before the app is imported.
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-secret-for-unit-tests-only-0123456789")
os.environ.setdefault("STORAGE_BACKEND", "local")

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
