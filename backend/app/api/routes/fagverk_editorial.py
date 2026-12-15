from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.api.dependencies import get_current_admin, get_database, get_settings
from app.auth.supabase import AuthPrincipal
from app.core.config import Settings
from app.core.database import Database
from app.domains.fagverk_editorial import read_worklist
from app.domains.fagverk_online import (
    InvalidReview,
    ReviewConflict,
    record_online_review,
)
from app.domains.fagverk_online_models import OnlineReview

router = APIRouter(prefix="/fagverk/editorial", tags=["Fagverk Editorial"])


@router.get("/worklist")
def get_editorial_worklist(
    admin: AuthPrincipal = Depends(get_current_admin),
    settings: Settings = Depends(get_settings),
    database: Database = Depends(get_database),
) -> Response:
    del admin
    if not settings.fagverk_editorial_read_enabled or not database.configured:
        raise HTTPException(status_code=503, detail="Editorial register is disabled")
    try:
        worklist = read_worklist(database)
    except (SQLAlchemyError, ValueError) as exc:
        raise HTTPException(status_code=503, detail="Editorial register unavailable") from exc
    if worklist is None:
        raise HTTPException(status_code=503, detail="No verified register imported")
    return Response(
        content=worklist,
        media_type="application/json",
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.post("/reviews")
def save_editorial_review(
    payload: OnlineReview,
    admin: AuthPrincipal = Depends(get_current_admin),
    settings: Settings = Depends(get_settings),
    database: Database = Depends(get_database),
) -> Response:
    if (
        not settings.fagverk_editorial_read_enabled
        or not settings.fagverk_editorial_write_enabled
        or not database.configured
    ):
        raise HTTPException(status_code=503, detail="Editorial writes are disabled")
    try:
        result = record_online_review(database, payload, admin.user_id)
    except ReviewConflict as exc:
        raise HTTPException(status_code=409, detail="Stale editorial decision") from exc
    except InvalidReview as exc:
        raise HTTPException(status_code=422, detail="Invalid editorial decision") from exc
    except (SQLAlchemyError, ValueError) as exc:
        raise HTTPException(status_code=503, detail="Editorial register unavailable") from exc
    return JSONResponse(result, headers={"Cache-Control": "no-store"})
