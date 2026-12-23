from functools import lru_cache
from pathlib import Path

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.config import settings

LOCAL_DATA = Path(__file__).resolve().parents[1] / ".pg"
_local = None


def local_url(database: str = "postgres") -> str:
    """Start (or join) the private local Postgres and return its address."""
    global _local
    if _local is None:
        import pixeltable_pgserver

        _local = pixeltable_pgserver.get_server(LOCAL_DATA)
    return normalise(_local.get_uri(database))


def normalise(url: str) -> str:
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


def make_engine(url: str) -> Engine:
    # Without hide_parameters, an error would write people's data to the logs.
    return create_engine(url, pool_pre_ping=True, pool_size=5, hide_parameters=True)


@lru_cache
def engine() -> Engine:
    e = make_engine(normalise(settings().database_url) or local_url())
    with e.begin() as c:
        c.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    return e


def session() -> Session:
    return sessionmaker(engine(), expire_on_commit=False)()
