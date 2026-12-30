"""Participant-scoped bridge to AHA's canonical accepted friendship relation."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import text
from sqlalchemy.engine import Connection

FRIEND_FEATURE_KEY = "spotmeeting_friends"
FRIEND_INVITE_SURFACE = "aha_friends"


def bind_friend_actor(connection: Connection, auth_user_id: UUID) -> None:
    """Bind the already authenticated server principal for this transaction only."""
    connection.execute(
        text("select set_config('request.jwt.claim.sub', :auth_user_id, true)"),
        {"auth_user_id": str(auth_user_id)},
    )


def friend_allowed(
    connection: Connection, auth_user_id: UUID, target_public_profile_id: UUID
) -> bool:
    """Re-evaluate the mutual relationship inside the caller's transaction."""
    bind_friend_actor(connection, auth_user_id)
    return (
        connection.execute(
            text("select hg_social_meet_friend_private.aha_friend_allowed(:target_profile_id)"),
            {"target_profile_id": target_public_profile_id},
        ).scalar_one()
        is True
    )
