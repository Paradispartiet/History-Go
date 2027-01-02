import type { PlaceLike } from "../visits/physicalVisits";

export type QuizCardQuestion = {
  number?: unknown;
  question?: unknown;
  options?: unknown;
  answer?: unknown;
};

export type QuizCardAnswer = {
  number?: unknown;
  answer?: unknown;
};

export type QuizCardData = {
  categoryId?: unknown;
  targetId?: unknown;
  title?: unknown;
  subtitle?: unknown;
  questions?: unknown;
  answerKey?: unknown;
};

export type QuizCardCollection = {
  cards?: unknown;
};

export type PlaceQuizCardsRuntimeWindow = Window & typeof globalThis & {
  DataHub?: {
    loadQuizCardsCollection?: (
      path: string,
      options?: { cache?: string }
    ) => unknown;
  };
  renderPlaceCardQuizData?: (card: QuizCardData) => string;
  HG_I18N?: {
    getLang?: () => string;
    localizeQuizCard?: (card: QuizCardData) => QuizCardData;
    t?: (key: string, fallback?: string) => string;
  };
  HGQuizLoadAccelerator?: {
    prewarm?: () => unknown;
  };
};

export type PlaceQuizCardsController = {
  prewarm: () => void;
  applyForPlace: (place: PlaceLike, linkedPeople?: unknown) => Promise<boolean>;
};

const QUIZ_CARD_MANIFESTS = Object.freeze([
  "by/manifest.json",
  "historie/manifest.json",
  "kunst/manifest.json",
  "litteratur/manifest.json",
  "scenekunst/manifest.json",
  "media/manifest.json",
  "naeringsliv/manifest.json",
  "natur/manifest.json",
  "politikk/manifest.json",
  "sport/manifest.json",
  "subkultur/manifest.json"
]);

const FALLBACK_COLLECTIONS = Object.freeze([
  "by/topp10_by_kort_batch1.json",
  "historie/topp10_historie_sted_kort_batch1.json",
  "litteratur/topp10_lit_kort.json",
  "scenekunst/dramatikkens_hus_quizkort_v1.json"
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object");
}

function escapeHTML(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeKey(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function pushId(ids: string[], value: unknown): void {
  const raw = String(value ?? "").trim();
  if (raw) ids.push(raw);
  const normalized = normalizeKey(value);
  if (normalized) ids.push(normalized);
}

function collectTargetIds(place: PlaceLike): string[] {
  const ids: string[] = [];
  pushId(ids, place.id);
  pushId(ids, place.name);
  pushId(ids, place.title);
  pushId(ids, place.personId);
  pushId(ids, place.targetId);

  const quizProfile = isRecord(place.quiz_profile) ? place.quiz_profile : null;
  pushId(ids, quizProfile?.targetId);
  pushId(ids, quizProfile?.personId);

  const normalized = new Set(ids.map(normalizeKey).filter(Boolean));
  if (normalized.has("bjorvika") || normalized.has("deichman_bjorvika") || normalized.has("deichmanske_bjorvika")) ids.push("deichman_bjorvika");
  return [...new Set(ids.filter(Boolean))];
}

function collectLinkedPeopleIds(place: PlaceLike, linkedPeople: unknown): string[] {
  const ids: string[] = [];
  // Legacy inline links still work; canonical payload links are separate and
  // are matched only by their stable person IDs, never a guessed name.
  if (Array.isArray(place.people)) {
    for (const person of place.people) {
      if (isRecord(person)) {
        pushId(ids, person.id);
        pushId(ids, person.personId);
        pushId(ids, person.targetId);
        pushId(ids, person.name);
        pushId(ids, person.title);
      } else {
        pushId(ids, person);
      }
    }
  }

  if (Array.isArray(linkedPeople)) {
    for (const person of linkedPeople) {
      if (isRecord(person)) pushId(ids, person.id);
    }
  }
  return [...new Set(ids.filter(Boolean))];
}

function renderQuizCard(cardData: QuizCardData, translate: (key: string, fallback: string) => string): string {
  const questions = Array.isArray(cardData.questions)
    ? (cardData.questions as QuizCardQuestion[])
    : [];
  const letters = ["A", "B", "C", "D", "E", "F"];
  const questionItems = questions
    .map((question) => {
      const options = Array.isArray(question?.options)
        ? question.options
        : [];
      const optionsHtml = options.length
        ? `<div class="pc-rendered-quiz-options">${options
            .map(
              (option, index) =>
                `${escapeHTML(letters[index] || String(index + 1))}) ${escapeHTML(
                  option
                )}`
            )
            .join(" · ")}</div>`
        : "";
      return `<li>${escapeHTML(question?.question)}${optionsHtml}</li>`;
    })
    .join("");

  const answers =
    Array.isArray(cardData.answerKey) && cardData.answerKey.length
      ? (cardData.answerKey as QuizCardAnswer[])
      : questions.map((question, index) => ({
          number: question?.number ?? index + 1,
          answer: question?.answer
        }));

  const answerHtml = answers
    .map(
      (entry) =>
        `${escapeHTML(entry?.number)}. ${escapeHTML(entry?.answer)}`
    )
    .join(" · ");

  const title = escapeHTML(cardData.title || translate("ui.place.quizCard", "Quizkort"));
  const categoryId = normalizeKey(cardData.categoryId);
  const kicker = categoryId === "by"
    ? translate("ui.place.cityQuiz", "Byquiz")
    : categoryId === "historie"
      ? translate("ui.place.historyQuiz", "Historiequiz")
      : categoryId === "litteratur"
        ? translate("ui.place.litteratureQuiz", "Litteraturquiz")
        : categoryId === "scenekunst"
          ? translate("ui.place.performingArtsQuiz", "Scenekunstquiz")
          : translate("ui.place.quizCard", "Quizkort");
  const subtitle = escapeHTML(
    cardData.subtitle || `${questions.length} spørsmål · fasit nederst`
  );

  return `
      <div class="pc-rendered-quiz-card">
        <div class="pc-rendered-quiz-head">
          <div class="pc-rendered-quiz-kicker">${escapeHTML(kicker)}</div>
          <h3>${title}</h3>
          <p>${subtitle}</p>
        </div>
        <ol class="pc-rendered-quiz-list">${questionItems}</ol>
        <div class="pc-rendered-quiz-answer-key"><strong>${escapeHTML(translate("ui.place.answerKey", "Fasit:"))}</strong> ${answerHtml}</div>
      </div>
    `;
}

export function createPlaceQuizCardsController(options: {
  runtime: PlaceQuizCardsRuntimeWindow;
  document: Document;
}): PlaceQuizCardsController {
  const { runtime, document } = options;
  let collectionsPromise: Promise<QuizCardCollection[]> | null = null;

  const loadCollectionPaths = async (): Promise<string[]> => {
    const loader = runtime.DataHub?.loadQuizCardsCollection;
    if (typeof loader !== "function") return FALLBACK_COLLECTIONS.slice();

    const manifests = await Promise.all(
      QUIZ_CARD_MANIFESTS.map(async (manifestPath) => ({
        manifestPath,
        manifest: await Promise.resolve(
          loader(manifestPath, { cache: "default" })
        ).catch(() => null)
      }))
    );

    const files = manifests.flatMap(({ manifestPath, manifest }) => {
      if (!isRecord(manifest) || !Array.isArray(manifest.collections)) return [];
      const category = manifestPath.split("/")[0];
      return manifest.collections
        .map((file) => String(file ?? "").trim())
        .map((file) => file.replace(/^\/+/, ""))
        .map((file) => file.replace(/^data\/quizcards\//, ""))
        .map((file) => (file.includes("/") ? file : `${category}/${file}`))
        .filter(Boolean);
    });

    return files.length ? [...new Set(files)] : FALLBACK_COLLECTIONS.slice();
  };

  const loadCollections = async (): Promise<QuizCardCollection[]> => {
    const loader = runtime.DataHub?.loadQuizCardsCollection;
    if (typeof loader !== "function") return [];
    if (collectionsPromise) return collectionsPromise;

    collectionsPromise = loadCollectionPaths()
      .then((paths) =>
        Promise.all(
          paths.map((path) =>
            Promise.resolve(loader(path, { cache: "default" })).catch(
              () => null
            )
          )
        )
      )
      .then((collections) =>
        collections.filter(isRecord) as QuizCardCollection[]
      )
      .catch(() => []);

    return collectionsPromise;
  };

  const resolveQuizCard = async (
    place: PlaceLike,
    linkedPeople?: unknown
  ): Promise<QuizCardData | null> => {
    const directIds = new Set(collectTargetIds(place));
    const originalImage = document.getElementById("pcQuizCardImage")?.getAttribute("src");
    const personIds = new Set(collectLinkedPeopleIds(place, originalImage ? undefined : linkedPeople));
    if (!directIds.size && !personIds.size) return null;

    const collections = await loadCollections();
    // Keep a true place card ahead of an incidental linked person, regardless
    // of collection order; only fall back when there is no direct card.
    for (const targetIds of [directIds, personIds]) {
      for (const collection of collections) {
        const cards = Array.isArray(collection.cards)
          ? (collection.cards as QuizCardData[])
          : [];
        for (const card of cards) {
          const rawTarget = String(card?.targetId ?? "").trim();
          const normalizedTarget = normalizeKey(rawTarget);
          if (rawTarget && (targetIds.has(rawTarget) || targetIds.has(normalizedTarget))) return card;
        }
      }
    }

    return null;
  };

  const applyQuizCard = (cardData: QuizCardData): boolean => {
    const flipElement = document.getElementById("pcFrontCardFlip");
    const contentElement = document.getElementById("pcQuizCardContent");
    const imageElement = document.getElementById(
      "pcQuizCardImage"
    ) as HTMLImageElement | null;
    if (!flipElement || !contentElement || !cardData) return false;

    const i18n = runtime.HG_I18N;
    const language = i18n && typeof i18n.getLang === "function" ? i18n.getLang() : "nb";
    const translate = (key: string, fallback: string): string => i18n && typeof i18n.t === "function" ? i18n.t(key, fallback) : fallback;
    const view = i18n && typeof i18n.localizeQuizCard === "function" ? i18n.localizeQuizCard(cardData) : cardData;
    const signature = JSON.stringify([language, cardData]);
    if (contentElement.dataset.quizCardSignature !== signature || !contentElement.querySelector(".pc-rendered-quiz-card")) {
      contentElement.innerHTML = runtime.renderPlaceCardQuizData
        ? runtime.renderPlaceCardQuizData(cardData) : renderQuizCard(view, translate);
      contentElement.dataset.quizCardSignature = signature;
    }
    contentElement.hidden = false;

    if (imageElement) {
      imageElement.alt = "";
      imageElement.style.display = "none";
      if (imageElement.getAttribute("src")) {
        imageElement.removeAttribute("src");
      }
    }

    flipElement.classList.add("has-quiz-card");
    flipElement.setAttribute("aria-label", translate("ui.attr.showQuizCard", "Vis quizkort"));
    return true;
  };

  const prewarm = (): void => {
    runtime.HGQuizLoadAccelerator?.prewarm?.();
  };

  const applyForPlace = async (place: PlaceLike, linkedPeople?: unknown): Promise<boolean> => {
    const cardData = await resolveQuizCard(place, linkedPeople);
    const showingId = String(document.getElementById("placeCard")?.dataset?.currentPlaceId || "").trim();
    if (showingId && showingId !== String(place?.id || "").trim()) return false;
    return cardData ? applyQuizCard(cardData) : false;
  };

  return { prewarm, applyForPlace };
}
