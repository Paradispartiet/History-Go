export interface PlaceNatureProfile {
  type?: string;
  title?: string;
  summary?: string;
  themes?: string[];
  nearby_place_ids?: string[];
  destinations?: PlaceVisualRoundItem[];
  tour_targets?: PlaceVisualRoundItem[];
  trail_targets?: PlaceVisualRoundItem[];
  viewpoints?: PlaceVisualRoundItem[];
  [key: string]: unknown;
}

export interface PlaceCircularProfile {
  schema?: "history_go_circular_place_profile_v1" | string;
  place_type?: "large_recycling_station" | "small_recycling_station" | "environment_station" | "reuse_point" | "sharing_point" | string;
  operation_status?: "active" | "temporary_unavailable" | "historic" | string;
  free_takeaway?: boolean;
  reuse_sale?: boolean;
  restricted_access?: boolean;
  self_service?: boolean;
  mobile_service?: boolean;
  reuse?: PlaceVisualRoundItem[];
  materials?: PlaceVisualRoundItem[];
  environment?: PlaceVisualRoundItem[];
  systems?: PlaceVisualRoundItem[];
  source_url?: string;
  verified_at?: string;
  [key: string]: unknown;
}

export interface PlaceTrainingProfileExercise {
  id?: string;
  title?: string;
  instruction?: string;
  why?: string;
  duration_minutes?: number;
  intensity?: string;
  [key: string]: unknown;
}

export interface PlaceTrainingProfile {
  title?: string;
  summary?: string;
  safety?: string;
  exercises?: PlaceTrainingProfileExercise[];
  [key: string]: unknown;
}

export interface PlaceForNaProfile {
  title?: string;
  before?: string;
  now?: string;
  change?: string;
  beforeImage?: string;
  beforeImageLabel?: string;
  nowImage?: string;
  nowImageLabel?: string;
  lookFor?: string[];
  sources?: string[];
  [key: string]: unknown;
}

export interface PlaceSportProfile {
  groundhopper_relevant?: boolean;
  sports?: string[];
  venue_kind?: string;
  groundhopper_type?: string;
  clubs_or_teams?: string[];
  teams?: string[];
  competitions?: PlaceVisualRoundItem[];
  matches?: PlaceVisualRoundItem[];
  tournaments?: PlaceVisualRoundItem[];
  major_events?: PlaceVisualRoundItem[];
  notable_events?: PlaceVisualRoundItem[];
  events?: PlaceVisualRoundItem[];
  [key: string]: unknown;
}

export interface PlaceVisualRoundItem {
  id?: string;
  title?: string;
  name?: string;
  label?: string;
  description?: string;
  desc?: string;
  summary?: string;
  image?: string;
  imageCard?: string;
  cardImage?: string;
  img?: string;
  photo?: string;
  thumbnail?: string;
  cover?: string;
  src?: string;
  type?: string;
  kind?: string;
  category?: string;
  place_id?: string;
  placeId?: string;
  target_id?: string;
  targetId?: string;
  [key: string]: unknown;
}

export type PlaceCardCollectionId =
  | "people"
  | "objects"
  | "brands"
  | "map"
  | "flora"
  | "fauna"
  | "historical_events"
  | "productions"
  | "structures"
  | "competitions"
  | "related"
  | "destinations"
  | "reuse"
  | "materials"
  | "environment"
  | "systems";

export interface PlaceCardProfileV2 {
  schema: "history_go_place_card_profile_v2";
  /** 1–4 ferdige, relevante samlinger. Bilder eies av medieflaten; tomme kort er ikke gyldig closeout. */
  collection_ids: PlaceCardCollectionId[];
  reason: string;
  verifiedAt: string;
}

export interface LegacyPlaceRoundProfileV1 {
  schema?: "history_go_place_round_profile_v1" | string;
  /** Leses bare gjennom kompatibilitetsadapteren; `images` filtreres bort. */
  content_round_ids: string[];
  reason: string;
  verifiedAt?: string;
}

export type PlaceTier = "standard" | "micro";
export type PlaceFagverkLevel = "full" | "standard" | "micro";
export type PlaceFagverkStatus = "curated" | "in_production";

export interface PlaceFagverkLensV2 {
  id: string;
  title: string;
  prompt: string;
  subject_id: string;
  emne_id: string;
  evidence: string;
}

export interface PlaceFagverkTraceV2 {
  title: string;
  observation: string;
  interpretation_boundary: string;
  source_urls: string[];
}

/** Place-owned learning content. The Fagverk registry only indexes and validates it. */
export interface PlaceFagverkV2 {
  schema: "history_go_place_fagverk_v2";
  level: PlaceFagverkLevel;
  status: PlaceFagverkStatus;
  intro: string;
  article: string[];
  subject_ids: string[];
  emne_ids: string[];
  chapter_ids: string[];
  lenses: PlaceFagverkLensV2[];
  guiding_questions: string[];
  concepts: string[];
  observable_traces: PlaceFagverkTraceV2[];
  source_urls: string[];
  verified_at: string;
}
export type MicroPlaceCurrentStatus = "active" | "temporary_unavailable" | "historic";
export type MicroPlaceQuizMode = "none" | "place";

/**
 * A Micro Place is still a canonical map Place. The profile only reduces the
 * content and PlaceCard obligations; it never changes category, marker colour,
 * identity or coordinate ownership.
 */
export interface MicroPlaceProfileV1 {
  schema: "history_go_micro_place_profile_v1";
  kind:
    | "lesekiosk"
    | "bokskap"
    | "gjenvinningsstasjon"
    | "ombrukspunkt"
    | "miljostasjon"
    | "minneskilt"
    | "snublestein"
    | "annet_dokumentert_mikrosted";
  currentStatus: MicroPlaceCurrentStatus;
  sourceUrl: string;
  sourceLocation: string;
  verifiedAt: string;
  quizMode: MicroPlaceQuizMode;
  /** Optional relation only. A parent never absorbs the Micro Place marker. */
  parent_place_id?: string;
}

export interface Place {
  id: string;
  name?: string;
  title?: string;
  lat?: number;
  lon?: number;
  /**
   * Temporary alias used by some in-flight TypeScript migrations.
   * Prefer `lon` to match the repository's established data contract.
   */
  lng?: number;
  r?: number;
  /** Primary canonical category and Badge family. */
  category?: string;
  /** Canonical Badge specializations used by Badge-driven place-production routing. */
  underbadge_ids?: string[];
  /** Canonical specialization beneath the existing top category. Never creates a new map color. */
  subcategory_id?: string;
  /** Standard is implicit for old Places; micro selects the reduced canonical contract. */
  placeTier?: PlaceTier;
  micro_place_profile?: MicroPlaceProfileV1;
  parent_place_id?: string;
  year?: number;
  desc?: string;
  popupDesc?: string;
  image?: string;
  frontImage?: string;
  /** Dedicated local transparent landmark artwork for the map, not the PlaceCard. */
  mapIllustration?: string;
  /** Source-verified, explicitly scoped map/camera presentation only; never a GPS or visit anchor. */
  mapDisplayCoordinate?: {
    displayOnly: true;
    lat: number;
    lon: number;
    locatorType: string;
    sourceProvider: "osm" | "municipality";
    sourceObjectId: string;
    sourceUrl: string;
    geocodeAccuracy: "rooftop" | "building" | "parcel" | "geometric_center" | "semantic_anchor";
    coordRole: "display_marker" | "label_anchor" | "building_center" | "line_anchor" | "area_anchor";
    coordType: string;
    coordStatus: "verified" | "verified_geometry";
    coordNote: string;
    coordVerifiedAt?: string;
  };
  cardImage?: string;
  popupImage?: string;
  /** Alternative public names used for search without changing canonical identity. */
  aliases?: string[];
  emne_ids?: string[];
  fagverk?: PlaceFagverkV2;
  hidden?: boolean;
  stub?: boolean;
  sport_profile?: PlaceSportProfile;
  quiz_profile?: Record<string, unknown>;
  nature_profile?: PlaceNatureProfile;
  circular_profile?: PlaceCircularProfile;
  for_na?: PlaceForNaProfile;
  training_profile?: PlaceTrainingProfile;
  relations?: unknown[];
  people?: unknown[];
  wonderkammer?: unknown;

  /** Canonical PlaceCard-samlingsprofil for standard Places; Micro Places omit it. */
  place_card_profile?: PlaceCardProfileV2;
  /** Legacy-profil som fortsatt leses, men ikke skal opprettes ved ny produksjon. */
  round_profile?: LegacyPlaceRoundProfileV1;

  /** Fysiske, identifiserbare gjenstander. Civication-egenskaper kan ligge på samme objekt. */
  objects?: PlaceVisualRoundItem[];
  /** Legacy fysisk objektfelt som kan brukes som Objects-kilde under migrering. */
  artifacts?: PlaceVisualRoundItem[];

  /** Avgrensede historiske hendelser; holdes separat fra kalender-events og øvrige produksjoner. */
  historical_events?: PlaceVisualRoundItem[];

  /** Øvrige kategoriers reelle produksjoner. Runtime gir samlingen et konkret kategorinavn. */
  works?: PlaceVisualRoundItem[];
  productions?: PlaceVisualRoundItem[];
  publications?: PlaceVisualRoundItem[];
  artworks?: PlaceVisualRoundItem[];
  books?: PlaceVisualRoundItem[];
  texts?: PlaceVisualRoundItem[];
  songs?: PlaceVisualRoundItem[];
  albums?: PlaceVisualRoundItem[];
  films?: PlaceVisualRoundItem[];
  series?: PlaceVisualRoundItem[];
  performances?: PlaceVisualRoundItem[];
  releases?: PlaceVisualRoundItem[];

  /** Navngitte bygninger og anlegg som kan kvalifisere som PlaceCard-samling. */
  buildings?: PlaceVisualRoundItem[];
  structures?: PlaceVisualRoundItem[];
  facilities?: PlaceVisualRoundItem[];
  venues?: PlaceVisualRoundItem[];
  architecture?: PlaceVisualRoundItem[];

  /** Dokumenterte sportslige konkurranser. */
  competitions?: PlaceVisualRoundItem[];
  matches?: PlaceVisualRoundItem[];
  tournaments?: PlaceVisualRoundItem[];
  sport_events?: PlaceVisualRoundItem[];
  sporting_events?: PlaceVisualRoundItem[];

  /** Faktiske relasjoner til andre History GO-steder. */
  related_places?: Array<string | PlaceVisualRoundItem>;
  relatedPlaces?: Array<string | PlaceVisualRoundItem>;
  related_place_ids?: string[];

  /** Navngitte turmål for natursteder. */
  destinations?: PlaceVisualRoundItem[];
  tour_targets?: PlaceVisualRoundItem[];
  trail_targets?: PlaceVisualRoundItem[];
  viewpoints?: PlaceVisualRoundItem[];
  attractions?: PlaceVisualRoundItem[];

  /** Dokumenterte bilder som eies av frontImage-/medieflaten, ikke av en PlaceCard-samling. */
  images?: Array<string | PlaceVisualRoundItem>;
  gallery?: Array<string | PlaceVisualRoundItem>;
  photos?: Array<string | PlaceVisualRoundItem>;
  imageGallery?: Array<string | PlaceVisualRoundItem>;
  media?: { images?: Array<string | PlaceVisualRoundItem>; [key: string]: unknown };

  /** Steddata som ikke automatisk gir en PlaceCard-samling. */
  details?: PlaceVisualRoundItem[];
  visual_details?: PlaceVisualRoundItem[];
  site_details?: PlaceVisualRoundItem[];
  spots?: PlaceVisualRoundItem[];
  subplaces?: PlaceVisualRoundItem[];
  subPlaces?: PlaceVisualRoundItem[];

  /**
   * Legacy presentasjonsfelt. Hele samlingskontrakten eies av
   * data/places/README_place_rounds.md; schemaet gjentar ikke profiler eller palett.
   */
  rounds?: string[];
  /** Alias for `rounds` (legacy). Foretrekk `rounds` i nye data. */
  rundinger?: string[];
  /** Legacy presentasjonsfelt; skal ikke styre nye/reviderte canonical samlingssett. */
  rounds_exclude?: string[];
  /** Legacy nature fields: arrays of flora/fauna ids attached to a place. */
  flora?: string[];
  fauna?: string[];
}
