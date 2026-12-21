from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.api.dependencies import get_current_admin, get_database, get_settings
from app.auth.supabase import AuthPrincipal
from app.core.config import Settings
from app.core.database import Database
from app.domains import fagverk_source_online as source_online
from app.domains.fagverk_editorial import read_worklist
from app.domains.fagverk_online import (
    InvalidReview,
    ReviewConflict,
    record_online_review,
)
from app.domains.fagverk_online_models import OnlineReview
from app.domains.fagverk_source_online_models import SourceReview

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


@router.get("/source-worklist")
def get_source_worklist(
    admin: AuthPrincipal = Depends(get_current_admin),
    settings: Settings = Depends(get_settings),
    database: Database = Depends(get_database),
) -> Response:
    del admin
    if not settings.fagverk_source_editorial_read_enabled or not database.configured:
        raise HTTPException(status_code=503, detail="Source register disabled")
    try:
        result = source_online.read(database, settings.fagverk_source_editorial_snapshot_sha256)
    except (SQLAlchemyError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(status_code=503, detail="Source register unavailable") from exc
    return JSONResponse(
        result, headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}
    )


@router.post("/source-reviews")
def save_source_review(
    payload: SourceReview,
    admin: AuthPrincipal = Depends(get_current_admin),
    settings: Settings = Depends(get_settings),
    database: Database = Depends(get_database),
) -> Response:
    if not (
        settings.fagverk_source_editorial_read_enabled
        and settings.fagverk_source_editorial_write_enabled
        and database.configured
    ):
        raise HTTPException(status_code=503, detail="Source reviews disabled")
    try:
        result = source_online.record(
            database, settings.fagverk_source_editorial_snapshot_sha256, payload, admin.user_id
        )
    except ReviewConflict as exc:
        raise HTTPException(status_code=409, detail="Stale editorial decision") from exc
    except InvalidReview as exc:
        raise HTTPException(status_code=422, detail="Invalid editorial decision") from exc
    except (SQLAlchemyError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(status_code=503, detail="Source register unavailable") from exc
    return JSONResponse(
        result, headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}
    )
