import asyncio

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from .cache import CACHE, refresher_loop, refresh_once, get_refresh_state
from .routers import leaders, players, profile, teams, today
from .store import TableMissing


async def app_lifespan(app: FastAPI):
    try:
        await refresh_once()
    except Exception as e:
        # Start the API even if the warm cache refresh fails; background refresh will retry.
        print("initial cache refresh error:", e)
    task = asyncio.create_task(refresher_loop())
    yield

    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


app = FastAPI(title="Fantasy Hockey Player API", lifespan=app_lifespan)

app.add_middleware(GZipMiddleware, minimum_size=1000)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(TableMissing)
def table_missing(request: Request, error: TableMissing):
    print(f"missing table {error.table} for {request.url.path}")
    return JSONResponse(
        status_code=503,
        content={"detail": f"This data is not available yet (table '{error.table}' is missing)."},
    )


@app.get("/health")
def health():
    refresh = get_refresh_state()
    cache_ready = refresh.get("last_success_at") is not None
    return {
        "ok": cache_ready,
        "degraded": bool(refresh.get("last_error")),
        "players_cached": len(CACHE),
        "cache_ready": cache_ready,
        "last_refresh_attempt_at": refresh.get("last_attempt_at"),
        "last_refresh_success_at": refresh.get("last_success_at"),
        "last_refresh_error_at": refresh.get("last_error_at"),
        "last_refresh_error": refresh.get("last_error"),
        "consecutive_refresh_failures": refresh.get("consecutive_failures", 0),
    }


for module in (players, profile, leaders, teams, today):
    app.include_router(module.router)
