(function () {
  "use strict";
  const form = document.getElementById("recovery-form");
  const password = /** @type {HTMLInputElement} */ (document.getElementById("archive-password"));
  const confirm = /** @type {HTMLInputElement} */ (document.getElementById("archive-confirm"));
  const button = /** @type {HTMLButtonElement} */ (document.getElementById("archive-export"));
  const status = document.getElementById("recovery-status");
  const download = document.getElementById("download");
  const backup = window.HGPsychologyPrivateBackup;
  let busy = false;
  let objectUrl = null;
  function clearDownload() {
    download.replaceChildren();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || !backup || button.disabled) return;
    if (!window.HGLoginGate?.allowed || !await window.HGLoginGate.ready) return;
    if (busy || button.disabled || !window.HGLoginGate.allowed) return;
    clearDownload();
    if (password.value.length < 12 || password.value.length > 512 || password.value !== confirm.value) {
      status.textContent = "Passordene må være like og inneholde minst 12 tegn.";
      return;
    }
    busy = true;
    button.disabled = true;
    status.textContent = "Krypterer lokalt …";
    try {
      const archive = await backup.exportFullEncrypted(window.localStorage, password.value);
      if (!archive.count) {
        status.textContent = "Ingen tidligere Psyko-data funnet i denne nettleserprofilen.";
        return;
      }
      const file = new Blob([archive.text], {type:"application/json"});
      objectUrl = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = "psykorom-komplett-" + new Date().toISOString().slice(0,10) + ".json";
      link.textContent = "Last ned kryptert arkiv";
      download.appendChild(link);
      status.textContent = "Kryptert fil klar. Last den ned og behold passordet separat. Ingen gamle data er endret.";
    } catch (_) {
      status.textContent = "Kunne ikke opprette arkivet. Ingen data er endret. Prøv i nettleserprofilen som inneholder de gamle dataene.";
    } finally {
      password.value = "";
      confirm.value = "";
      busy = false;
      button.disabled = false;
    }
  });
  window.addEventListener("pagehide", clearDownload);
  if (!backup || typeof backup.exportFullEncrypted !== "function" || !window.isSecureContext) {
    status.textContent = "Lokal kryptering er ikke tilgjengelig. Åpne siden over HTTPS i en støttet nettleser.";
    return;
  }
  Promise.resolve(window.HGLoginGate?.ready).then(allowed => {
    if (!allowed || !window.HGLoginGate?.allowed) return;
    button.disabled = false;
    status.textContent = "Klar til lokal eksport. Ingen psykologidata leses før du velger å lage arkivet.";
  }).catch(() => { status.textContent = "Innloggingen kunne ikke bekreftes."; });
})();
