(function () {
  "use strict";

  function renderOnboardingPanel() {
    const host = document.getElementById("civiOnboardingPanel");
    if (!host) return;

    const career = window.CivicationState;
    const current = career?.getState?.();
    const locked = window.CivicationJobEligibilityRuntime?.hasAnyActiveLock?.(current);
    const previousJobEnded = current?.career_outcome_state?.status === "FIRED" || current?.stability === "FIRED";
    if (!career?.getActivePosition?.() && (locked || previousJobEnded)) {
      const hasOffer = !!window.CivicationJobs?.getLatestPendingOffer?.();
      const next = hasOffer
        ? "Du har et jobbtilbud. Du finner det under «Aktiv rolle» i Karriere. Les tilbudet før du svarer."
        : locked
          ? "Vil du søke jobb igjen? Prøv et annet fagfelt i History Go. Når du har svart på en oppgave som teller i arbeidsplanen i den nye jobben, kan du søke jobb i det gamle fagfeltet igjen."
          : "Vil du søke jobb igjen? Se etter tilbud under «Aktiv rolle» i Karriere. Du kan også bygge videre på det du har lært i History Go.";
      host.innerHTML = `
        <div class="latest-knowledge-box">
          <div class="lk-topic">På jobbjakt igjen</div>
          <div class="lk-text">${next}</div>
          <div class="lk-text">Det du har lært, er fortsatt ditt. Du kan fortsette dagen som vanlig mens du ser etter jobb.</div>
        </div>
      `;
      return;
    }

    const onboarding = window.HGOnboarding;
    if (!onboarding?.getState || !onboarding?.getCurrentStepMeta) {
      host.innerHTML = `<div class="muted">Onboarding-data er ikke tilgjengelig ennå.</div>`;
      return;
    }

    const state = onboarding.getState();
    const meta = onboarding.getCurrentStepMeta();

    if (!state?.current_step || !meta) {
      host.innerHTML = `<div class="muted">Ingen aktiv onboarding-retning akkurat nå.</div>`;
      return;
    }

    host.innerHTML = `
      <div class="latest-knowledge-box">
        <div class="lk-topic">Neste naturlige steg</div>
        <div class="lk-category">Steg: ${meta.title || "Videre progresjon"}</div>
        <div class="lk-text">${meta.nextText || "Fortsett å utforske byen og la Civication reagere på det du åpner."}</div>
        <div class="lk-category" style="margin-top:10px;">Hvorfor dette betyr noe</div>
        <div class="lk-text">${meta.unlockText || "Dette steget bygger bro mellom History Go og Civication."}</div>
      </div>
    `;
  }

  window.CivicationOnboardingUI = {
    render: renderOnboardingPanel
  };

  document.addEventListener("DOMContentLoaded", renderOnboardingPanel);
  window.addEventListener("updateProfile", renderOnboardingPanel);
  window.addEventListener("civi:dataReady", renderOnboardingPanel);
  window.addEventListener("civi:booted", renderOnboardingPanel);
})();
