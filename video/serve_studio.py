"""The real app plus the studio page, with the clinic's clock fixed on a Monday morning."""
import sys
import tempfile
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent))

import uvicorn
from starlette.routing import Mount
from starlette.staticfiles import StaticFiles

from app import rules
from app.main import _default_ai, create_app

MONDAY = datetime(2027, 4, 26, 9, 40, tzinfo=rules.ZONE)
database = Path(tempfile.mkdtemp(prefix="clinic-film-"), "film.db").as_posix()  # every start is a clean calendar
app = create_app(f"sqlite:///{database}", lambda: MONDAY, _default_ai())
app.router.routes.insert(0, Mount("/studio", StaticFiles(directory=HERE, html=True)))
uvicorn.run(app, host="127.0.0.1", port=8002, log_level="warning")
