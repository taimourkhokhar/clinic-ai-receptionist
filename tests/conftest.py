import os
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app import rules
from app.main import create_app
from app.tables import Base, connect


class Clock:
    """A clock the tests can move. It starts on Monday, 11 January 2027, at 16:39 in the clinic."""

    def __init__(self):
        self.set("2027-01-11 16:39")

    def set(self, text: str) -> None:
        self.moment = datetime.strptime(text, "%Y-%m-%d %H:%M").replace(tzinfo=rules.ZONE)

    def __call__(self) -> datetime:
        return self.moment


@pytest.fixture
def clock():
    return Clock()


@pytest.fixture
def database(tmp_path):
    """SQLite, or an empty Postgres if TEST_DATABASE_URL is set."""
    url = os.environ.get("TEST_DATABASE_URL")
    if url:
        Base.metadata.drop_all(connect(url))
    return url or f"sqlite:///{(tmp_path / 'test.db').as_posix()}"


@pytest.fixture
def server(database, clock):
    return create_app(database, clock)


@pytest.fixture
def patient(server):
    """A visitor who has opened the page."""
    client = TestClient(server)
    client.get("/api/calendar")
    return client
