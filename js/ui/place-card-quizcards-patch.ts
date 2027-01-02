import {
  createPlaceProgressSnapshot,
  type PlaceProgressInput,
  type PlaceProgressSnapshot
} from "../progress/placeProgress";
import {
  installDigitalQuizAccess,
  type QuizAccessRuntimeWindow
} from "../quiz/quizAccess";
import {
  installPhysicalVisitModel,
  type PhysicalVisitRuntimeWindow,
  type PlaceLike
} from "../visits/physicalVisits";
import {
  createPlaceQuizCardsController,
  type PlaceQuizCardsRuntimeWindow
} from "./placeQuizCards";
import {
  createPlaceVisitButtonController,
  type PlaceVisitButtonRuntimeWindow
} from "./placeVisitButton";

type HistoryGoQuizVisitRuntime = PhysicalVisitRuntimeWindow &
  QuizAccessRuntimeWindow &
  PlaceQuizCardsRuntimeWindow &
  PlaceVisitButtonRuntimeWindow & {
    __HG_PLACE_CARD_QUIZCARDS_PATCHED__?: boolean;
    openPlaceCard?: (place: PlaceLike, ...args: unknown[]) => unknown;
    HGPlaceOpen?: {
      getPlace?: (placeId: string) => PlaceLike | null | undefined;
      get?: (placeId: string) => { place?: PlaceLike; people?: unknown } | null | undefined;
    };
    __HG_LAST_FOOTER_PLACE?: PlaceLike | null;
    HG_I18N?: {
      t?: (key: string, fallback?: string) => string;
    };
    HGPlaceProgress?: {
      createSnapshot: (input: PlaceProgressInput) => PlaceProgressSnapshot;
    };
  };

function installPlaceCardQuizVisitRuntime(): void {
  const runtime = window as HistoryGoQuizVisitRuntime;
  if (runtime.__HG_PLACE_CARD_QUIZCARDS_PATCHED__ === true) return;
  runtime.__HG_PLACE_CARD_QUIZCARDS_PATCHED__ = true;

  const legacySaveVisited =
    typeof runtime.saveVisitedFromQuiz === "function"
      ? runtime.saveVisitedFromQuiz.bind(runtime)
      : null;

  const tUI = (key: string, fallback = ""): string => {
    try {
      return runtime.HG_I18N?.t?.(key, fallback) || fallback;
    } catch {
      return fallback;
    }
  };

  const tfUI = (
    key: string,
    fallback = "",
    vars: Record<string, unknown> = {}
  ): string => {
    const template = tUI(key, fallback);
    return String(template).replace(/\{(\w+)\}/g, (_match, name: string) =>
      Object.prototype.hasOwnProperty.call(vars, name)
        ? String(vars[name])
        : `{${name}}`
    );
  };

  runtime.HGPlaceProgress = {
    createSnapshot: createPlaceProgressSnapshot
  };
  installPhysicalVisitModel(runtime, legacySaveVisited);
  installDigitalQuizAccess(runtime);

  const visitButton = createPlaceVisitButtonController({
    runtime,
    document,
    tUI,
    tfUI
  });
  const quizCards = createPlaceQuizCardsController({ runtime, document });

  const originalOpenPlaceCard = runtime.openPlaceCard;
  if (typeof originalOpenPlaceCard !== "function") return;

  runtime.openPlaceCard = async function patchedOpenPlaceCard(
    this: unknown,
    place: PlaceLike,
    ...args: unknown[]
  ) {
    const result = await originalOpenPlaceCard.call(this, place, ...args);

    // Preserve the shipping race guard when rebuilding the compatibility bundle.
    const cardNode = document.getElementById("placeCard");
    const activeId = String(cardNode?.dataset?.currentPlaceId || "").trim();
    if (result === false || (activeId && activeId !== String(place?.id || "").trim())) return result;
    const resolvedId = activeId || String(place?.id || "").trim();
    const activePlace = runtime.HGPlaceOpen?.getPlace?.(resolvedId)
      || (String(runtime.__HG_LAST_FOOTER_PLACE?.id || "").trim() === resolvedId ? runtime.__HG_LAST_FOOTER_PLACE : null)
      || place;
    quizCards.prewarm();
    visitButton.patch(activePlace);

    try {
      const payload = runtime.HGPlaceOpen?.get?.(resolvedId);
      const linkedPeople = String(payload?.place?.id || "").trim() === resolvedId ? payload?.people : undefined;
      await quizCards.applyForPlace(activePlace, linkedPeople);
    } catch (error) {
      console.warn(
        "[place-card-quizcards-patch] kunne ikke aktivere quizkort",
        error
      );
    }

    return result;
  };
}

installPlaceCardQuizVisitRuntime();

export { installPlaceCardQuizVisitRuntime };
