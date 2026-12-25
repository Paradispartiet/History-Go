/* Home profile card: the real profile document is mounted only while needed. */
(() => {
  "use strict";
  const trigger = document.getElementById("miniProfile");
  const panel = /** @type {HTMLDialogElement | null} */ (document.getElementById("hgProfileCard"));
  const content = document.getElementById("hgProfileCardContent");
  const closeButton = document.getElementById("hgProfileCardClose");
  if (!trigger || !panel || !content || !closeButton || typeof panel.showModal !== "function") return;

  const stateKey = "hgProfileCardOpen";
  let frame = null;
  let closing = false;

  function position() {
    const anchor = trigger.getBoundingClientRect();
    const viewport = window.visualViewport;
    const height = viewport?.height || window.innerHeight;
    const top = Math.max(8, anchor.bottom + 8);
    const cardWidth = Math.min(720, window.innerWidth - 16);
    const right = Math.max(8, Math.min(window.innerWidth - anchor.right, window.innerWidth - cardWidth - 8));
    panel.style.setProperty("--hg-card-top", Math.min(top, Math.max(8, height - 160)) + "px");
    panel.style.setProperty("--hg-card-right", right + "px");
    panel.style.setProperty("--hg-card-height", Math.max(120, height - Math.min(top, Math.max(8, height - 160)) - 8) + "px");
  }

  function refreshMiniProfile() {
    // Same storage and profile owner as the standalone page. Do not invent new user state.
    window.HGUserProfile?.applyProfileToDom?.();
    window.dispatchEvent(new Event("updateProfile"));
  }

  function hide() {
    if (!panel.open) return;
    // Destroy the document so the next open sees current quiz and cloud state.
    frame?.remove();
    frame = null;
    panel.close();
    trigger.setAttribute("aria-expanded", "false");
    refreshMiniProfile();
    trigger.focus({ preventScroll: true });
  }

  function requestClose() {
    if (!panel.open || closing) return;
    if (history.state?.[stateKey]) {
      closing = true;
      hide();
      history.back();
    } else hide();
  }

  function mount() {
    if (panel.open) return true;
    position();
    frame = document.createElement("iframe");
    frame.className = "hg-profile-card-frame";
    frame.title = "Min History Go-profil";
    frame.src = "profile.html?view=profile-card";
    const mounted = frame;
    frame.addEventListener("load", () => {
      if (frame !== mounted) return;
      // A session expiry still goes through the existing fail-closed login gate.
      // Never present a login route or an unrelated page inside the card.
      try {
        const url = new URL(mounted.contentWindow.location.href);
        if (url.pathname.endsWith("/login.html")) {
          url.searchParams.set("next", location.pathname + location.search + location.hash);
          location.assign(url.href);
          return;
        }
        if (!url.pathname.endsWith("/profile.html") && url.protocol !== "about:") {
          location.assign(url.href);
          return;
        }
        mounted.contentDocument.addEventListener("keydown", (event) => {
          if (event.key !== "Escape" || event.defaultPrevented) return;
          // Existing profile modals remain responsible for their own close action.
          if (mounted.contentDocument.querySelector(".profile-modal, #badgeModal[aria-hidden='false'], dialog[open]")) return;
          if (Array.from(mounted.contentDocument.querySelectorAll('[role="dialog"][aria-modal="true"]'))
            .some(dialog => dialog.getClientRects().length > 0)) return;
          event.preventDefault();
          requestClose();
        });
      } catch { /* Existing external navigation can still be opened via the standalone link. */ }
    });
    content.appendChild(frame);
    panel.showModal();
    trigger.setAttribute("aria-expanded", "true");
    closeButton.focus({ preventScroll: true });
    return true;
  }

  function open() {
    if (panel.open) return true;
    closing = false;
    if (!history.state?.[stateKey]) {
      history.pushState({ ...history.state, [stateKey]: true }, "", location.href);
    }
    return mount();
  }

  window.HGProfileCard = { open, close: requestClose };
  // Bind here too, before asynchronous app bootstrap wires the legacy mini profile.
  trigger.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    open();
  }, true);
  closeButton.addEventListener("click", requestClose);
  panel.addEventListener("cancel", event => {
    event.preventDefault();
    requestClose();
  });
  panel.addEventListener("click", event => {
    if (event.target !== panel) return;
    const rect = panel.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) requestClose();
  });
  window.addEventListener("resize", () => { if (panel.open) position(); });
  window.visualViewport?.addEventListener("resize", () => { if (panel.open) position(); });
  window.addEventListener("popstate", () => {
    closing = false;
    if (history.state?.[stateKey]) mount();
    else hide();
  });
  // Reopening a history entry after a reload must retain the current home URL.
  if (history.state?.[stateKey]) mount();
})();
