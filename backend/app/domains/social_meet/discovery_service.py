from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy.exc import DBAPIError

from app.core.config import Settings
from app.domains.social_meet.discovery_models import (
    ContextCandidateRequest,
    ContextCandidateResponse,
    DiscoveryCandidate,
    DiscoveryCandidateProfile,
    DiscoveryFeatureGate,
    DiscoveryMatchReason,
    DiscoveryMode,
    RankedDiscoveryCandidate,
    discovery_gate_allows,
)
from app.domains.social_meet.discovery_repository import PostgresSocialMeetDiscoveryRepository
from app.domains.social_meet.friend_projection import FRIEND_FEATURE_KEY
from app.domains.social_meet.models import (
    KnowledgeFingerprint,
    PlaceStatusState,
    PlaceStatusUpdateRequest,
    ProfileVisibility,
    SocialMeetProfileRecord,
)
from app.domains.social_meet.repository import SocialMeetIdentityRepository
from app.domains.social_meet.service import SUPPORTED_CONSENT_VERSION, SocialMeetDomainError

SUPPORTED_PLACE_STATUS_CONSENT_VERSION = "social_meet_place_status_v1"
_PLACE_STATUS_FEATURE_KEY = "social_meet_place_status"


class SocialMeetCandidateDiscoveryService:
    def __init__(
        self,
        settings: Settings,
        identity_repository: SocialMeetIdentityRepository,
        discovery_repository: PostgresSocialMeetDiscoveryRepository,
    ) -> None:
        self._settings = settings
        self._identity_repository = identity_repository
        self._discovery_repository = discovery_repository

    def find_context_candidates(
        self,
        auth_user_id: UUID,
        request: ContextCandidateRequest,
        *,
        now: datetime | None = None,
    ) -> ContextCandidateResponse:
        generated_at = now or datetime.now(UTC)
        requester = self._identity_repository.get_or_create_for_user(auth_user_id)
        requester_profile_id = _require_discoverable_requester(requester)

        gate = self._discovery_repository.get_feature_gate()
        if not self._settings.spotmeeting_discovery_enabled or not _gate_allows(
            gate,
            requester_profile_id,
        ):
            raise SocialMeetDomainError(
                code="backend_not_enabled",
                detail="Spotmeeting candidate discovery is not enabled for this profile",
            )

        if (
            request.mode is DiscoveryMode.PLACE_STATUS
            and request.context.context_type.value != "place"
        ):
            raise SocialMeetDomainError(
                code="invalid_place_status_context",
                detail="Temporary place status can only be discovered in a place context",
            )
        if request.mode is DiscoveryMode.PLACE_STATUS:
            place_gate = self._discovery_repository.get_feature_gate(_PLACE_STATUS_FEATURE_KEY)
            if not _gate_allows(place_gate, requester_profile_id):
                raise SocialMeetDomainError(
                    code="backend_not_enabled",
                    detail="Temporary place status is not enabled for this profile",
                )

        limit = min(request.limit, self._settings.spotmeeting_discovery_max_candidates)
        if request.mode is DiscoveryMode.FRIENDS:
            if not self._settings.spotmeeting_friends_enabled:
                raise _friends_unavailable()
            friend_gate = self._discovery_repository.get_feature_gate(FRIEND_FEATURE_KEY)
            if not _gate_allows(friend_gate, requester_profile_id):
                raise _friends_unavailable()
            try:
                ranked = self._discovery_repository.rank_context_candidates(
                    requester_profile_id=requester_profile_id,
                    requester_auth_user_id=auth_user_id,
                    context=request.context,
                    supported_consent_version=SUPPORTED_CONSENT_VERSION,
                    mode=DiscoveryMode.FRIENDS,
                    now=generated_at,
                    limit=limit,
                )
            except DBAPIError as exc:
                # Missing/unavailable private projection must never become
                # an ordinary discovery fallback or expose database details.
                raise _friends_unavailable() from exc
            ranked = [
                item
                for item in ranked
                if DiscoveryMatchReason.AHA_FRIEND in item.match_reasons
                and _gate_allows(gate, item.profile.profile_id)
                and _gate_allows(friend_gate, item.profile.profile_id)
            ][:limit]
        elif request.mode is DiscoveryMode.PLACE_STATUS:
            ranked = self._discovery_repository.rank_context_candidates(
                requester_profile_id=requester_profile_id,
                context=request.context,
                supported_consent_version=SUPPORTED_CONSENT_VERSION,
                place_status_consent_version=SUPPORTED_PLACE_STATUS_CONSENT_VERSION,
                mode=request.mode,
                now=generated_at,
                limit=limit,
            )
        else:
            ranked = self._discovery_repository.rank_context_candidates(
                requester_profile_id=requester_profile_id,
                context=request.context,
                supported_consent_version=SUPPORTED_CONSENT_VERSION,
                now=generated_at,
                limit=limit,
            )
        return ContextCandidateResponse(
            mode=request.mode,
            context_type=request.context.context_type,
            context_id=request.context.context_id,
            generated_at=generated_at,
            stale_after_seconds=self._settings.spotmeeting_discovery_stale_after_seconds,
            candidates=[_to_candidate(item) for item in ranked],
        )

    def set_place_status(
        self,
        auth_user_id: UUID,
        request: PlaceStatusUpdateRequest,
        *,
        now: datetime | None = None,
    ) -> PlaceStatusState:
        checked_at = now or datetime.now(UTC)
        requester = self._identity_repository.get_or_create_for_user(auth_user_id)
        requester_profile_id = _require_discoverable_requester(requester)
        gate = self._discovery_repository.get_feature_gate(_PLACE_STATUS_FEATURE_KEY)
        if not self._settings.spotmeeting_discovery_enabled or not _gate_allows(
            gate,
            requester_profile_id,
        ):
            raise SocialMeetDomainError(
                code="backend_not_enabled",
                detail="Temporary place status is not enabled for this profile",
            )
        if request.consent_version != SUPPORTED_PLACE_STATUS_CONSENT_VERSION:
            raise SocialMeetDomainError(
                code="unsupported_place_status_consent_version",
                detail="The supplied place-status consent version is not supported",
            )
        if not request.preview_confirmed:
            raise SocialMeetDomainError(
                code="place_status_preview_required",
                detail="The place-status preview must be confirmed before activation",
            )
        visible_until = checked_at + timedelta(minutes=request.duration_minutes)
        saved = self._identity_repository.set_place_status(
            auth_user_id,
            place_id=request.place_id,
            visible_until=visible_until,
            consent_version=request.consent_version,
        )
        return PlaceStatusState(
            active=True,
            place_id=saved.current_place_id,
            visible_until=saved.current_place_visible_until,
        )

    def clear_place_status(self, auth_user_id: UUID) -> PlaceStatusState:
        self._identity_repository.clear_place_status(auth_user_id)
        return PlaceStatusState(active=False)


def _require_discoverable_requester(record: SocialMeetProfileRecord) -> UUID:
    if (
        record.profile_id is None
        or record.profile_visibility is not ProfileVisibility.DISCOVERABLE
        or record.consent_version != SUPPORTED_CONSENT_VERSION
    ):
        raise SocialMeetDomainError(
            code="profile_not_published",
            detail="A current discoverable Social Meet profile is required for discovery",
        )
    return record.profile_id


def _gate_allows(gate: DiscoveryFeatureGate, profile_id: UUID) -> bool:
    return discovery_gate_allows(gate, profile_id)


def _to_candidate(item: RankedDiscoveryCandidate) -> DiscoveryCandidate:
    profile = item.profile
    return DiscoveryCandidate(
        profile=DiscoveryCandidateProfile(
            profile_id=profile.profile_id,
            display_name=profile.display_name,
            avatar_ref=profile.avatar_ref,
            short_bio=profile.short_bio,
            preferred_themes=list(profile.preferred_themes),
            favorite_eras=list(profile.favorite_eras),
            learning_goals=list(profile.learning_goals),
            knowledge_fingerprint_summary=KnowledgeFingerprint.model_validate(
                profile.knowledge_fingerprint_summary
            ),
            profile_updated_at=profile.updated_at,
        ),
        match_reasons=list(item.match_reasons),
    )


def _friends_unavailable() -> SocialMeetDomainError:
    return SocialMeetDomainError(
        code="backend_not_enabled",
        detail="Friend discovery is not enabled or currently unavailable",
    )
