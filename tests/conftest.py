import atexit
import os
import tempfile
from pathlib import Path


_test_storage = tempfile.TemporaryDirectory(prefix="dermai-tests-")
_test_root = Path(_test_storage.name)
os.environ["DERMAI_DATABASE_PATH"] = str(_test_root / "dermai.sqlite3")
os.environ["DERMAI_UPLOAD_DIR"] = str(_test_root / "uploads")
os.environ["DERMAI_SECRET_KEY"] = "test-only-secret-not-for-deployment"
atexit.register(_test_storage.cleanup)
