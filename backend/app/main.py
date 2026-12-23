from fastapi import FastAPI

from app import errors
from app.activity.router import router as activity
from app.auth.origin import OriginCheck
from app.auth.router import router as auth
from app.body_limit import BodyLimit
from app.exercise.router import router as exercise
from app.foods.router import router as foods
from app.health.router import router as health
from app.meals.router import router as meals
from app.rewards.router import router as rewards
from app.telegram.router import router as telegram


def create_app() -> FastAPI:
    app = FastAPI(title="Evexia", docs_url=None, redoc_url=None, openapi_url=None)
    errors.install(app)
    app.add_middleware(BodyLimit)
    app.add_middleware(OriginCheck)  # added last, so it runs first

    @app.get("/api/health")
    def alive() -> dict:
        return {"ok": True}

    for r in (auth, health, foods, meals, exercise, activity, rewards, telegram):
        app.include_router(r, prefix="/api")
    return app


app = create_app()
