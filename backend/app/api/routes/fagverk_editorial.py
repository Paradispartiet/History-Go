from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.exc import SQLAlchemyError

from app.api.dependencies import get_current_admin, get_database, get_settings
from app.auth.supabase import AuthPrincipal
from app.core.config import Settings
from app.core.database import Database
from app.domains.fagverk_editorial import read_worklist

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
