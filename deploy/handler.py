"""The door for AWS Lambda. Everything else is the normal app."""
from mangum import Mangum

from app.main import app

handler = Mangum(app, lifespan="off")
