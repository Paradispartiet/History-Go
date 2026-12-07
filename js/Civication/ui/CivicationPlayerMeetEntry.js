// Opens the canonical History Go participant inbox. No local demo, identity,
// status transition or Civication calendar write is owned by this entry.
(function (root) {
  "use strict";
  const button = root.document?.getElementById("btnCiviPlayerMeet");
  const status = root.document?.getElementById("civiPlayerMeetStatus");
  if (!button || !status) return;
  let ownsFocus = false;

  button.addEventListener("click", async () => {
    const backend = root.HG_SocialMeetBackend;
    const panel = root.HG_SocialMeetUI;
    if (backend?.backendMode?.() !== "fastapi" || typeof backend?.listInvites !== "function") {
      status.textContent = "Spillermøter er ikke koblet til en aktiv server her. Du kan fortsette å spille alene.";
      return;
    }
    if (typeof panel?.open !== "function") {
      status.textContent = "Møteoversikten kunne ikke åpnes. Prøv å laste siden på nytt.";
      return;
    }
    try {
      button.disabled = true;
      status.textContent = "";
      ownsFocus = true;
      await panel.open({ filter: "all", sourceSurface: "civicationMinDag" });
    } catch {
      ownsFocus = false;
      status.textContent = "Møteoversikten kunne ikke åpnes akkurat nå.";
    } finally {
      button.disabled = false;
    }
  });

  // The shared sheet owns its close action. Restore the place in Min dag
  // afterward instead of changing page, location or game clock.
  root.document.addEventListener("click", (event) => {
    const target = /** @type {Element | null} */ (event.target);
    if (!ownsFocus || !target?.closest?.("#hgSocialMeetSheet [data-hg-social-meet-close]")) return;
    ownsFocus = false;
    root.setTimeout(() => button.focus(), 0);
  }, true);
})(window);
