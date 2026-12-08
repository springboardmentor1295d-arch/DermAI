"""Image storage behind a tiny interface, so MinIO / S3 / Azure Blob can replace the local folder later."""
import logging
from pathlib import Path

log = logging.getLogger("dermai")


class StorageError(Exception):
    pass


class LocalStorage:
    def __init__(self, root: Path):
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, key: str) -> Path:
        path = (self.root / key).resolve()
        if self.root.resolve() not in path.parents:  # block keys like "../../x"
            raise StorageError("invalid storage key")
        return path

    def save(self, key: str, data: bytes) -> None:
        try:
            path = self._path(key)
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_name(path.name + ".tmp")
            tmp.write_bytes(data)
            tmp.replace(path)  # the final file only appears once fully written
        except OSError as exc:
            raise StorageError("could not write file") from exc

    def read(self, key: str) -> bytes:
        try:
            return self._path(key).read_bytes()
        except OSError as exc:
            raise StorageError("could not read file") from exc

    def read(self, key: str) -> bytes:
        try:
            return self._path(key).read_bytes()
        except OSError as exc:
            raise StorageError("could not read file") from exc

    def exists(self, key: str) -> bool:
        try:
            return self._path(key).is_file()
        except (OSError, StorageError):
            return False

    def delete(self, key: str) -> None:
        try:
            self._path(key).unlink(missing_ok=True)
        except (OSError, StorageError):
            log.warning("could not delete stored file for key %s", key)

    def is_writable(self) -> bool:
        probe = self.root / ".healthcheck"
        try:
            probe.write_bytes(b"ok")
            probe.unlink()
            return True
        except OSError:
            return False
