// js/Civication/ui/CivicationLifestoryActions.js
//
// Handlinger fra Min dag: et valg med `handling: { type }` skal UTFØRE noe
// ekte i spillet, ikke bare fortelle om det:
//
//   velg_bosted    -> åpner Personlig-panelet der nabolagsvalget bor
//                     (CivicationHome/MiniSections' bostedskontroller)
//   aapne_butikk   -> åpner Kommers-panelet (CivicationStoreUI)
//   aapne_karriere -> åpner Karriere-panelet (jobbtilbudene)
//   gaa_til_quiz   -> navigerer til History GO (index.html#/map) — byen er
//                     spillbrettet, quizzene tas på stedene
//
// Kontrakt:
//   - Utføres ETTER at valget er tatt og Player State er lagret, så en
//     navigasjon bort fra siden aldri mister progresjon.
//   - Uten skall-DOM (ren Min dag-flate) er fanebytte en stille no-op;
//     navigasjonen til History GO virker overalt.
//   - Handlingstypene eies av lifestoryContent.HANDLING_TYPES (fail fast i
//     validatoren); denne modulen utfører kun kjente typer.
//
// Dual-eksportert (window + module.exports) og globalScope-basert som
// lifestory-kjernen, så den testes rett i Node med mocket document.

(function (globalScope) {
  "use strict";

  /** Menneskelig hint per handlingstype — vises på valgknappen i Min dag. */
  const HANDLING_LABELS = {
    velg_bosted: "åpner nabolagsvalget",
    aapne_butikk: "åpner butikken",
    aapne_karriere: "åpner karrierepanelet",
    aapne_livsposisjoner: "åpner livsposisjonene",
    gaa_til_quiz: "går til History GO",
    gaa_til_byen: "går ut i byen (History GO)",
    gaa_til_debatt: "går til debatten i History GO"
  };

  // Samme lokale returbillett som kartbesøk. Ingen ny oppdrags- eller lagringsmotor.
  const RETURN_KEY = "hg_civi_map_return_v1";
  const MISSION_KEY = "hg_civication_mode_v1";

  function prepareMinDayReturn(g, destination = "history_go") {
    try {
      const storage = g.localStorage;
      if (!storage) return null;
      const mission = JSON.parse(storage.getItem(MISSION_KEY) || "null");
      if (mission && typeof mission === "object" && mission.active !== false) return null;
      const previous = storage.getItem(RETURN_KEY);
      storage.setItem(RETURN_KEY, JSON.stringify({ source: "min_day", destination, started_ts: Date.now() }));
      // If navigation itself throws, restore the former ticket.
      return () => {
        try {
          if (previous === null) storage.removeItem(RETURN_KEY);
          else storage.setItem(RETURN_KEY, previous);
        } catch {}
      };
    } catch { return null; }
  }

  // Voluntary navigation, never a narrative choice or an automatic psychology activity.
  function openPsychologyRoom() {
    const g = /** @type {any} */ (globalScope);
    let rollback = null;
    try {
      if (!g.location) return false;
      rollback = prepareMinDayReturn(g, "psychology");
      g.location.href = "index.html?room=psychology#/map";
      return true;
    } catch {
      rollback?.();
      return false;
    }
  }

  /** Handling -> skallkategori (footer-fanene i Civication.html). */
  const HANDLING_TO_CATEGORY = {
    velg_bosted: "personlig",
    aapne_butikk: "kommers",
    aapne_karriere: "karriere",
    aapne_livsposisjoner: "karriere"
  };

  /**
   * Bytt til en skallkategori ved å klikke footer-fanen — samme vei som
   * spilleren selv, så MiniSections' egen logikk (kartmodus av, filter,
   * scroll) kjører uendret. Uten skall-DOM: stille no-op.
   * @param {string} category
   * @returns {boolean} om fanebyttet skjedde
   */
  function openCategory(category) {
    const doc = /** @type {any} */ (globalScope).document;
    if (!doc || typeof doc.querySelector !== "function") return false;
    const btn = doc.querySelector(`.civi-footer button[data-category="${category}"]`);
    if (!btn || typeof btn.click !== "function") return false;
    btn.click();
    return true;
  }

  /**
   * Utfør en handling fra et Min dag-valg.
   * @param {{ type?: string, id?: string }|null|undefined} handling
   * @returns {{ utfoert: boolean, type: string|null }}
   */
  function perform(handling) {
    const type = handling && typeof handling === "object" ? String(handling.type || "") : "";
    if (!type) return { utfoert: false, type: null };

    if (type === "aapne_livsposisjoner") {
      if (!openCategory(HANDLING_TO_CATEGORY[type])) return { utfoert: false, type };
      // Valget er nettopp lagret. Hent forslaget fra historien før panelet
      // åpnes, også når valget bare endret flagg og ikke ga updateProfile.
      /** @type {any} */ (globalScope).CivicationLifePositionUI?.render?.();
      // Livsprofilen eies av activeJobCard under Karriere og åpnes med
      // seksjonens vanlige knapp. Ingen rolle eller jobb aktiveres her.
      const btn = /** @type {any} */ (globalScope).document?.querySelector?.("#activeJobSection [data-civi-mini-open]");
      if (!btn || typeof btn.click !== "function") return { utfoert: false, type };
      btn.click();
      return { utfoert: true, type };
    }

    if (HANDLING_TO_CATEGORY[type]) {
      return { utfoert: openCategory(HANDLING_TO_CATEGORY[type]), type };
    }

    // Navigasjoner til History GO — byen er spillbrettet.
    if (type === "gaa_til_quiz" || type === "gaa_til_byen" || type === "gaa_til_debatt") {
      const g = /** @type {any} */ (globalScope);
      let href = "index.html#/map";
      if (type === "gaa_til_debatt") {
        const id = typeof handling.id === "string" ? handling.id.trim() : "";
        if (!id) return { utfoert: false, type }; // validatoren skal ha stoppet dette
        href = "index.html#/debate/" + encodeURIComponent(id);
      }
      let rollback = null;
      try {
        if (g.location) {
          rollback = prepareMinDayReturn(g);
          g.location.href = href;
          return { utfoert: true, type };
        }
      } catch {
        rollback?.();
      }
      return { utfoert: false, type };
    }

    // Ukjent type skal ha blitt stoppet av validatoren — ikke gjett her.
    console.warn(`[CivicationLifestoryActions] ukjent handlingstype "${type}"`);
    return { utfoert: false, type };
  }

  const api = { HANDLING_LABELS, HANDLING_TO_CATEGORY, openCategory, perform, openPsychologyRoom };
  /** @type {any} */ (globalScope).CivicationLifestoryActions = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
