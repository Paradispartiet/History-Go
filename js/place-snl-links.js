// History Go — explicit place-ID → dedicated SNL article.
// Publisher article titles and URLs checked 2026-12-30. No inferred slugs.
// Includes collection members not yet active as Places.
(function (global) {
  "use strict";
  const links = Object.freeze({
    "aker_brygge": "https://snl.no/Aker_brygge",
    "akerselva": "https://snl.no/Akerselva",
    "akershus_festning": "https://snl.no/Akershus_slott_og_festning",
    "borgund_stavkirke": "https://snl.no/Borgund_stavkirke",
    "eidsborg_stavkirke": "https://snl.no/Eidsborg_stavkirke",
    "eidsvollsbygningen": "https://snl.no/Eidsvollsbygningen",
    "flesberg_stavkirke": "https://snl.no/Flesberg_stavkirke",
    "frammuseet": "https://snl.no/Frammuseet",
    "frognerparken": "https://snl.no/Frognerparken",
    "garmo_stavkirke_maihaugen": "https://snl.no/Garmo_stavkirke",
    "gol_stavkirke_bygdoy": "https://snl.no/Gol_stavkirke",
    "grip_stavkirke": "https://snl.no/Grip_stavkirke",
    "haltdalen_stavkirke": "https://snl.no/Haltdalen_stavkirke",
    "hedalen_stavkirke": "https://snl.no/Hedalen_stavkirke",
    "heddal_stavkirke": "https://snl.no/Heddal_stavkirke",
    "hegge_stavkirke": "https://snl.no/Hegge_stavkirke",
    "hopperstad_stavkirke": "https://snl.no/Hopperstad_stavkirke",
    "hore_stavkirke": "https://snl.no/H%C3%B8re_stavkirke",
    "hoyjord_stavkirke": "https://snl.no/H%C3%B8yjord_stavkirke",
    "kaupanger_stavkirke": "https://snl.no/Kaupanger_stavkirke",
    "kon_tiki_museet": "https://snl.no/Kon-Tiki_Museet",
    "kvernes_stavkirke": "https://snl.no/Kvernes_stavkirke",
    "lom_stavkirke": "https://snl.no/Lom_stavkirke",
    "lomen_stavkirke": "https://snl.no/Lomen_stavkirke",
    "nasjonalmuseet": "https://snl.no/Nasjonalmuseet",
    "nationaltheatret": "https://snl.no/Nationaltheatret",
    "nidarosdomen": "https://snl.no/Nidarosdomen",
    "nore_stavkirke": "https://snl.no/Nore_stavkirke",
    "norsk_folkemuseum": "https://snl.no/Norsk_Folkemuseum",
    "oslo_domkirke": "https://snl.no/Oslo_domkirke",
    "oslo_radhus": "https://snl.no/Oslo_r%C3%A5dhus",
    "oye_stavkirke": "https://snl.no/%C3%98ye_stavkirke",
    "reinli_stavkirke": "https://snl.no/Reinli_stavkirke",
    "ringebu_stavkirke": "https://snl.no/Ringebu_stavkirke",
    "rodven_stavkirke": "https://snl.no/R%C3%B8dven_stavkirke",
    "roldal_stavkirke": "https://snl.no/R%C3%B8ldal_stavkirke",
    "rollag_stavkirke": "https://snl.no/Rollag_stavkirke",
    "slottet": "https://snl.no/Slottet",
    "stortinget": "https://snl.no/Stortingsbygningen",
    "torpo_stavkirke": "https://snl.no/Torpo_stavkirke",
    "undredal_stavkirke": "https://snl.no/Undredal_stavkirke",
    "urnes_stavkirke": "https://snl.no/Urnes_stavkirke",
    "uvdal_stavkirke": "https://snl.no/Uvdal_stavkirke",
    "vigelandsparken": "https://snl.no/Vigelandsparken"
  });
  global.HGPlaceSnlLinks = Object.freeze({
    get(id) { return typeof id === "string" && Object.prototype.hasOwnProperty.call(links, id) ? links[id] : null; }
  });
})(window);
