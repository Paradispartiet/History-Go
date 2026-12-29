// js/Civication/systems/civicationHistoryFigures.js
// CivicationHistoryFigures — «byens skikkelser»: samlede History Go-personer
// dukker opp som figurer på Civication-bykartet i fritids-/kveldsfasene.
//
// Prinsipp (hybridmodellen):
// - De fleste skikkelsene er kulturelle nærvær, ikke hverdags-NPC-er.
//   Ett eksplisitt rutineforsøk lar en simulert aktør opptre i en offentlig park.
// - Alt er deterministisk fase-simulering (samme samling + dag + fase gir
//   samme skikkelser), samme kontrakt som CivicationFriendsEngine.
// - Leser kun samlingen via CivicationHistoryPeopleBridge; skriver aldri.
(function () {
  "use strict";

  if (window.CivicationHistoryFigures) return;

  // Skikkelsene viser seg bare i fritids- og kveldsfasene (fase-minnefaser).
  const VISIBLE_SNAPSHOT_PHASES = ["leisure", "evening"];

  // Stedstyper der en historisk skikkelse kan dukke opp, i prioritert rekkefølge.
  const ELIGIBLE_LOCATION_TYPES = ["culture", "park", "cafe"];

  const MAX_FIGURES = 2;

  function norm(value) {
    return String(value || "").trim();
  }

  function stableHash(str) {
    let h = 0;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  function eligibleLocations(locations) {
    const rows = Array.isArray(locations) ? locations : [];
    return ELIGIBLE_LOCATION_TYPES
      .map((type) => rows.filter((loc) => norm(loc?.type) === type))
      .reduce((flat, group) => flat.concat(group), []);
  }

  function activityText(phase) {
    return phase === "evening"
      ? "Er til stede som byens skikkelse i kveld"
      : "Er til stede som byens skikkelse";
  }

  // Sted-kobling: bymodellens sosiale steder (CivicationSocialPlaceResolver)
  // bærer sourcePlaceId = ekte History Go-placeId. Første lokasjon per placeId
  // vinner (stabil rekkefølge i modellen -> deterministisk).
  function locationsByPlaceId(locations) {
    const map = new Map();
    (Array.isArray(locations) ? locations : []).forEach((loc) => {
      const pid = norm(loc?.sourcePlaceId);
      if (pid && !map.has(pid)) map.set(pid, loc);
    });
    return map;
  }

  function figureRow(person, loc, snapshotPhase, atHomePlace) {
    return {
      figure: {
        id: norm(person.id),
        name: norm(person.name),
        category: norm(person.category),
        desc: norm(person.desc),
        placeId: norm(person.placeId),
        year: Number.isFinite(Number(person.year)) ? Number(person.year) : null,
        image: norm(person.cardImage || person.image)
      },
      presence: {
        locationId: norm(loc.id),
        state: "in_event",
        activity: atHomePlace ? "Er ved sitt eget History Go-sted" : activityText(snapshotPhase),
        phase: snapshotPhase,
        atHomePlace: !!atHomePlace,
        visibleOnMap: true
      }
    };
  }

  // Ren og testbar: deterministisk utvalg av skikkelser for (fase, dag).
  // collected: samlede personer (LightPerson-rader fra indeksen), sortert-uavhengig.
  // Sted-kobling: personer hvis ekte placeId finnes i bymodellen prioriteres og
  // stilles ved sitt eget sted (uansett stedstype); resten fyller opp på de
  // generiske kultur-/park-/kafésstedene.
  function pickFiguresForPhase(collected, phase, dayIndex, locations) {
    const snapshotPhase = norm(phase);
    if (!VISIBLE_SNAPSHOT_PHASES.includes(snapshotPhase)) return [];

    const people = (Array.isArray(collected) ? collected : [])
      .filter((p) => norm(p?.id) && norm(p?.name))
      .sort((a, b) => norm(a.id).localeCompare(norm(b.id)));
    if (!people.length) return [];

    const byPlace = locationsByPlaceId(locations);
    const homePeople = people.filter((p) => byPlace.has(norm(p.placeId)));
    const otherPeople = people.filter((p) => !byPlace.has(norm(p.placeId)));
    const spots = eligibleLocations(locations);
    if (!homePeople.length && !spots.length) return [];

    const seedBase = "figday_" + String(Number(dayIndex) || 0) + "_" + snapshotPhase;
    const rows = [];

    // 1) Sted-koblede skikkelser først: personen står ved sitt ekte sted.
    if (homePeople.length) {
      const start = stableHash(seedBase + "_home") % homePeople.length;
      for (let i = 0; i < homePeople.length && rows.length < MAX_FIGURES; i++) {
        const person = homePeople[(start + i) % homePeople.length];
        rows.push(figureRow(person, byPlace.get(norm(person.placeId)), snapshotPhase, true));
      }
    }

    // 2) Fyll resten med generiske kultursteder.
    if (rows.length < MAX_FIGURES && otherPeople.length && spots.length) {
      const start = stableHash(seedBase) % otherPeople.length;
      const slots = Math.min(MAX_FIGURES - rows.length, otherPeople.length, spots.length);
      for (let i = 0; i < slots; i++) {
        const person = otherPeople[(start + i) % otherPeople.length];
        rows.push(figureRow(person, spots[i % spots.length], snapshotPhase, false));
      }
    }
    return rows;
  }

  // Samler alle samlede personer på tvers av kategoriene i indeksen.
  function allCollected(bridge) {
    const seen = new Set();
    const out = [];
    const categories = bridge.inspect?.().categories || [];
    categories.forEach((cat) => {
      (bridge.getCollectedByCategory(cat) || []).forEach((p) => {
        const id = norm(p?.id);
        if (id && !seen.has(id)) {
          seen.add(id);
          out.push(p);
        }
      });
    });
    return out;
  }

  // Async inngang for CityLayer.render(): tar bymodellen fra FriendsEngine
  // ({ snapshotPhase, dayIndex, locations }) og returnerer figur-rader.
  // Legger til aktør-ID fra den samme katalogen. figur.id er fortsatt
  // kilde-ID: den skal ikke brukes som sosial adresse eller skrives om.
  async function getFiguresForRender(model) {
    const bridge = window.CivicationHistoryPeopleBridge;
    if (!bridge?.load) return [];
    try {
      await bridge.load();
      const byFriends = new Set((model?.friends || [])
        .filter(row => row.friend?.actor_type === "history_go_simulation_pilot")
        .map(row => row.friend.source_person_id));
      // The curated place pilot owns this identity's map presence. Never
      // render it again as a generic figure, even outside its public phase.
      const people=allCollected(bridge).filter(person => !byFriends.has(person.id)), dayIndex=model?.dayIndex;
      const phase=model?.snapshotPhase, locations=model?.locations;
      const engine=window.CivicationFriendsEngine, binding=engine?.historyWalkBinding;
      const clock=window.CivicationCalendar?.getClock?.();
      const guest=people.find(p=>p.id===binding?.personId);
      let walk=null;
      if (guest && phase==="leisure" && clock?.phase==="afternoon" && clock.dayIndex===dayIndex) {
        // A confirmed plan is a snapshot; a later data edit cannot send the
        // figure to a different place during that appointment.
        const plan=window.CivicationMailEngine?.getAcceptedWalkAppointments?.(dayIndex)
          ?.find(p=>window.CivicationSpatialDayBridge?.isHistoryRoutineWalk?.(p));
        if(plan) walk=plan;
        else if(engine?.historyWalkPresence) walk=await engine.historyWalkPresence(dayIndex).catch(()=>null);
      }
      const walking=walk && clock.currentMinutes>=walk.startMinute && clock.currentMinutes<walk.endMinute;
      // A figure with an authored routine belongs to that routine. Outside
      // its public slot it must not reappear at a randomly chosen city node.
      const rows=pickFiguresForPhase(guest?people.filter(p=>p!==guest):people,phase,dayIndex,locations);
      if (walking && guest) {
        // A café and the public park can share a History Go sourcePlaceId.
        // Never pick the first business node as the venue for a park routine.
        const park=(locations || []).find(loc=>loc.id==="place:"+walk.placeId
          && loc.sourcePlaceId===walk.placeId && loc.socialPlaceType==="park_public_space");
        if (park) {
          const row=figureRow(guest,park,phase,false);
          row.presence.state="walking_in_city";
          row.presence.activity="Går sin faste tur i parken";
          rows.unshift(row);
          rows.length=Math.min(rows.length,MAX_FIGURES);
        }
      }
      return rows.flatMap(row => {
        const actor = bridge.projectCollectedActor?.(row.figure.id);
        return actor ? [{ ...row, actor }] : [];
      });
    } catch {
      return [];
    }
  }

  window.CivicationHistoryFigures = {
    VISIBLE_SNAPSHOT_PHASES: VISIBLE_SNAPSHOT_PHASES.slice(),
    ELIGIBLE_LOCATION_TYPES: ELIGIBLE_LOCATION_TYPES.slice(),
    pickFiguresForPhase,
    getFiguresForRender
  };
})();
