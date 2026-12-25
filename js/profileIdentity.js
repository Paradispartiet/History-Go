// ============================================================
// HISTORY GO – USER PROFILE IDENTITY ENGINE
// AHA owns account display name.
// History Go owns local profile preferences: color, nickname, place.
// ============================================================

(function () {
  const PROFILE_KEY = "hg_user_profile_v1";
  const AHA_PROFILE_CACHE_KEY = "aha_profile_cache_v1";
  const AHA_PROFILE_ID_KEY = "aha_profile_id";
  const LEGACY_NAME_KEY = "user_name";
  const LEGACY_COLOR_KEY = "user_color";
  const DEFAULT_DISPLAY_NAME = "Gjest";
  const DEFAULT_COLOR = "#f6c800";
  const COLOR_OPTIONS = ["#f6c800", "#8fd3ff", "#ff8fb3", "#a9f5b5", "#c7a7ff", "#ffb86b"];

  function cleanText(value, fallback = "") {
    const text = String(value || "").trim().replace(/\s+/g, " ");
    return text || fallback;
  }

  function cleanColor(value) {
    const color = String(value || "").trim();
    return /^#[0-9a-fA-F]{6}$/.test(color) ? color : DEFAULT_COLOR;
  }

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw) || fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }

  function getCachedAhaProfile() {
    const cached = readJson(AHA_PROFILE_CACHE_KEY, {});
    if (cached && typeof cached === "object") return cached;
    return {};
  }

  function getAhaDisplayName() {
    const cached = getCachedAhaProfile();
    return cleanText(cached.display_name || cached.name || "", "");
  }

  function getCachedAhaAuthState(state = {}) {
    const cachedProfile = getCachedAhaProfile();
    return {
      ...state,
      signed_in: Boolean(state?.signed_in || state?.profile_id || localStorage.getItem(AHA_PROFILE_ID_KEY)),
      aha_profile: state?.aha_profile || cachedProfile
    };
  }

  function getDisplayName() {
    const displayName = getAhaDisplayName();
    return displayName && displayName !== "Logg inn" ? displayName : DEFAULT_DISPLAY_NAME;
  }

  function initialsFromName(name) {
    const parts = cleanText(name, "HG").replace(/#/g, "").split(/\s+/).filter(Boolean);
    if (!parts.length) return "HG";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || "H"}${parts[parts.length - 1][0] || "G"}`.toUpperCase();
  }

  function getProfile() {
    const stored = readJson(PROFILE_KEY, {});
    const legacyColor = localStorage.getItem(LEGACY_COLOR_KEY);
    return {
      version: 2,
      aha_display_name: getAhaDisplayName(),
      display_name: getDisplayName(),
      nickname: cleanText(stored.nickname || "", ""),
      place: cleanText(stored.place || "", ""),
      color: cleanColor(stored.color || legacyColor || DEFAULT_COLOR),
      updated_at: stored.updated_at || null
    };
  }

  function persistProfile(next) {
    const current = getProfile();
    const profile = {
      ...readJson(PROFILE_KEY, {}),
      version: 2,
      aha_display_name: current.aha_display_name || "",
      nickname: cleanText(next?.nickname ?? current.nickname, ""),
      place: cleanText(next?.place ?? current.place, ""),
      color: cleanColor(next?.color ?? current.color),
      updated_at: new Date().toISOString()
    };

    writeJson(PROFILE_KEY, profile);
    localStorage.setItem(LEGACY_COLOR_KEY, profile.color);

    // Legacy name key is cache only. AHA remains owner of the name.
    localStorage.setItem(LEGACY_NAME_KEY, profile.aha_display_name || DEFAULT_DISPLAY_NAME);
    return getProfile();
  }

  function applyProfileToDom(profile = getProfile()) {
    const displayName = profile.display_name || getDisplayName();
    document.documentElement.style.setProperty("--hg-user-color", profile.color);
    localStorage.setItem(LEGACY_NAME_KEY, displayName);
    localStorage.setItem(LEGACY_COLOR_KEY, profile.color);

    const miniName = document.getElementById("miniName");
    if (miniName) {
      miniName.textContent = displayName;
      miniName.style.color = profile.color;
    }

    const profileName = document.getElementById("profileName");
    if (profileName) {
      profileName.textContent = displayName;
      profileName.style.color = profile.color;
    }

    const openPersonal = document.getElementById("hgPersonalProfileDialog");
    if (openPersonal && openPersonal.dataset.personalOwner !== personalOwner()) {
      if (openPersonal instanceof HTMLDialogElement && openPersonal.open) openPersonal.close();
      else openPersonal.remove();
    }
    renderPersonalButton(profile);
    const sub = document.querySelector(".profile-sub");
    if (sub) {
      const localBits = [profile.nickname ? `Kallenavn: ${profile.nickname}` : "", profile.place ? `Sted: ${profile.place}` : ""].filter(Boolean);
      sub.textContent = localBits.length
        ? localBits.join(" · ")
        : "";
    }

    document.querySelectorAll(".profile-pill.gold").forEach((/** @type {HTMLElement} */ el) => {
      el.style.borderColor = `${profile.color}99`;
      el.style.color = profile.color;
    });
  }

  // Personal presentation stays local, scoped to the current AHA identity.
  // It is not part of getProfile() or the public/sync read model.
  function personalOwner() {
    return localStorage.getItem(AHA_PROFILE_ID_KEY) ? "aha:" + localStorage.getItem(AHA_PROFILE_ID_KEY) : "guest";
  }

  function readPersonal(owner = personalOwner()) {
    const stored = readJson(PROFILE_KEY, {});
    const entry = stored.personal_by_owner?.[owner] || {};
    return {
      bio: cleanText(entry.bio).slice(0, 280),
      interests: cleanText(entry.interests).slice(0, 160),
      featured: Array.isArray(entry.featured) ? [...new Set(entry.featured.filter(id => typeof id === "string"))].slice(0, 4) : [],
      photo: typeof entry.photo === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(entry.photo) && entry.photo.length <= 500000 ? entry.photo : ""
    };
  }

  // Decode and re-encode locally. The original file and its metadata are never stored.
  async function preparePersonalPhoto(file) {
    if (!file || !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size <= 0 || file.size > 20 * 1024 * 1024) throw new Error("Unsupported photo");
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = url;
      });
      const width = image.naturalWidth, height = image.naturalHeight;
      if (!width || !height || width * height > 50000000) throw new Error("Unsupported dimensions");
      const side = Math.min(width, height);
      const size = Math.min(512, side);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size);
      for (const quality of [0.9, 0.75, 0.55, 0.35]) {
        const output = canvas.toDataURL("image/jpeg", quality);
        if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(output) && output.length <= 500000) return output;
      }
      throw new Error("Photo exceeds storage limit");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function paintPersonalAvatar(element, name, photo) {
    if (!element) return;
    element.textContent = initialsFromName(name);
    if (!photo) return;
    const img = document.createElement("img");
    img.alt = "";
    img.src = photo;
    img.addEventListener("error", () => { element.textContent = initialsFromName(name); }, { once: true });
    element.replaceChildren(img);
  }

  function renderMiniAvatar(profile) {
    const mini = document.getElementById("miniProfile");
    const name = document.getElementById("miniName");
    if (!mini || !name || !mini.contains(name) || mini.tagName !== "A") return;
    const photo = readPersonal().photo;
    let avatar = mini.querySelector("[data-mini-personal-avatar]");
    if (!photo) {
      avatar?.remove();
      mini.classList.remove("has-personal-avatar");
      return;
    }
    if (!avatar) {
      avatar = document.createElement("span");
      avatar.setAttribute("data-mini-personal-avatar", "");
      avatar.setAttribute("aria-hidden", "true");
      name.before(avatar);
    }
    paintPersonalAvatar(avatar, profile.display_name, photo);
    mini.classList.add("has-personal-avatar");
  }

  function renderPersonalButton(profile = getProfile()) {
    renderMiniAvatar(profile);
    const button = document.getElementById("hgPersonalProfileButton");
    if (!button) return;
    paintPersonalAvatar(button.querySelector("[data-personal-avatar]"), profile.display_name, readPersonal().photo);
    const subtitle = button.querySelector("[data-personal-subtitle]");
    if (subtitle) subtitle.textContent = [profile.nickname, profile.place].filter(Boolean).join(" · ");
    const name = button.querySelector(".hg-personal-name");
    let strip = button.querySelector("[data-personal-featured-strip]");
    if (!strip && name) { strip = document.createElement("span"); strip.setAttribute("data-personal-featured-strip", ""); name.appendChild(strip); }
    if (strip) {
      strip.replaceChildren();
      const selected = readPersonal().featured;
      const badges = window.HGProfileEarnedBadges?.() || [];
      for (const id of selected) {
        const badge = badges.find(item => item.id === id);
        if (!badge) continue;
        if (badge.image) { const img = document.createElement("img"); img.src = badge.image; img.alt = badge.name; img.title = badge.name; img.addEventListener("error", () => { img.replaceWith(document.createTextNode(badge.name)); }, {once:true}); strip.appendChild(img); }
        else { const text = document.createElement("span"); text.textContent = badge.name; strip.appendChild(text); }
      }
    }
    if (button.dataset.personalBound === "true") return;
    button.dataset.personalBound = "true";
    button.addEventListener("click", openPersonalPopup);
  }

  function openPersonalPopup() {
    injectStyles();
    const old = document.getElementById("hgPersonalProfileDialog");
    if (old) return;
    const owner = personalOwner();
    const profile = getProfile();
    const current = readPersonal(owner);
    let photo = current.photo;
    let selection = 0;
    const badgeRegisterReady = Array.isArray(window.BADGES) && window.BADGES.length > 0;
    const earned = window.HGProfileEarnedBadges?.() || [];
    const featured = new Set(current.featured.filter(id => earned.some(badge => badge.id === id)));
    const dialog = document.createElement("dialog");
    dialog.id = "hgPersonalProfileDialog";
    dialog.className = "hg-personal-profile-dialog";
    dialog.dataset.personalOwner = owner;
    dialog.setAttribute("aria-labelledby", "hgPersonalProfileTitle");
    dialog.innerHTML = `
      <header class="hg-personal-popup-head"><h2 id="hgPersonalProfileTitle"></h2><button type="button" data-personal-close aria-label="Lukk profil">×</button></header>
      <div class="hg-personal-popup-avatar"><span class="hg-personal-avatar" data-popup-avatar aria-hidden="true"></span><span data-popup-subtitle></span></div>
      <section data-personal-view><p data-view-bio></p><p data-view-interests></p><div data-view-badges class="hg-personal-view-badges"></div><button type="button" class="hg-profile-save" data-personal-edit>Rediger profil</button></section>
      <form data-personal-form hidden>
        <label class="hg-profile-field">Profilbilde<input type="file" accept="image/png,image/jpeg,image/webp" data-personal-photo></label>
        <button type="button" data-personal-remove>Fjern bilde</button>
        <label class="hg-profile-field">Om meg<textarea data-personal-bio maxlength="280" rows="3"></textarea></label>
        <label class="hg-profile-field">Interesser<input data-personal-interests type="text" maxlength="160"></label>
        <fieldset class="hg-personal-featured"><legend>Fremhevede merker (maks 4)</legend><div data-personal-featured></div></fieldset>
        <p class="hg-personal-local-note">Lagres bare på denne enheten, ikke offentlig.</p>
        <p data-personal-status role="status"></p>
        <div class="hg-profile-actions"><button type="button" class="hg-profile-cancel" data-personal-cancel>Avbryt</button><button type="submit" class="hg-profile-save">Lagre</button></div>
      </form>`;
    document.body.appendChild(dialog);
    dialog.querySelector("#hgPersonalProfileTitle").textContent = profile.display_name;
    dialog.querySelector("[data-popup-subtitle]").textContent = [profile.nickname, profile.place].filter(Boolean).join(" · ");
    const avatar = dialog.querySelector("[data-popup-avatar]");
    paintPersonalAvatar(avatar, profile.display_name, photo);
    const bio = /** @type {HTMLTextAreaElement} */ (dialog.querySelector("[data-personal-bio]"));
    const interests = /** @type {HTMLInputElement} */ (dialog.querySelector("[data-personal-interests]"));
    const fileInput = /** @type {HTMLInputElement} */ (dialog.querySelector("[data-personal-photo]"));
    const save = /** @type {HTMLButtonElement} */ (dialog.querySelector('button[type="submit"]'));
    const status = dialog.querySelector("[data-personal-status]");
    bio.value = current.bio;
    interests.value = current.interests;
    const view = /** @type {HTMLElement} */ (dialog.querySelector("[data-personal-view]"));
    const form = /** @type {HTMLFormElement} */ (dialog.querySelector("[data-personal-form]"));
    const bioView = /** @type {HTMLElement} */ (dialog.querySelector("[data-view-bio]"));
    const interestsView = /** @type {HTMLElement} */ (dialog.querySelector("[data-view-interests]"));
    bioView.textContent = current.bio;
    bioView.hidden = !current.bio;
    interestsView.textContent = current.interests;
    interestsView.hidden = !current.interests;
    const viewBadges = dialog.querySelector("[data-view-badges]");
    for (const id of current.featured) {
      const badge = earned.find(row => row.id === id);
      if (!badge) continue;
      const item = document.createElement("span");
      if (badge.image) {
        const img = document.createElement("img");
        img.src = badge.image; img.alt = "";
        img.addEventListener("error", () => img.remove(), {once:true});
        item.appendChild(img);
      }
      const label = document.createElement("span"); label.textContent = badge.name; item.appendChild(label);
      viewBadges.appendChild(item);
    }
    dialog.querySelector("[data-personal-edit]").addEventListener("click", () => {
      if (owner !== personalOwner()) { dialog.close(); return; }
      view.hidden = true;
      form.hidden = false;
      const closeButton = dialog.querySelector("[data-personal-close]");
      if (closeButton instanceof HTMLButtonElement) closeButton.focus({ preventScroll: true });
      dialog.scrollTop = 0;
    });
    const featuredRoot = dialog.querySelector("[data-personal-featured]");
    function renderFeatured() {
      featuredRoot.replaceChildren();
      if (!earned.length) { featuredRoot.textContent = badgeRegisterReady ? "Ingen opptjente merker ennå." : "Merkeregisteret er ikke tilgjengelig."; return; }
      for (const badge of earned) {
        const label = document.createElement("label");
        const input = document.createElement("input");
        input.type = "checkbox"; input.value = badge.id; input.checked = featured.has(badge.id);
        input.disabled = !input.checked && featured.size >= 4;
        input.addEventListener("change", () => {
          if (input.checked && featured.size < 4) featured.add(badge.id);
          else featured.delete(badge.id);
          featuredRoot.querySelectorAll("input").forEach(node => { node.disabled = !node.checked && featured.size >= 4; });
        });
        label.appendChild(input);
        if (badge.image) { const img = document.createElement("img"); img.src = badge.image; img.alt = ""; img.addEventListener("error", () => img.remove(), {once:true}); label.appendChild(img); }
        const name = document.createElement("span"); name.textContent = badge.name; label.appendChild(name);
        featuredRoot.appendChild(label);
      }
    }
    renderFeatured();
    dialog.addEventListener("close", () => { dialog.remove(); document.getElementById("hgPersonalProfileButton")?.focus(); });
    dialog.querySelector("[data-personal-close]").addEventListener("click", () => dialog.close());
    dialog.querySelector("[data-personal-cancel]").addEventListener("click", () => dialog.close());
    fileInput.addEventListener("change", async () => {
      const token = ++selection;
      const file = fileInput.files?.[0];
      save.disabled = false;
      if (!file) return;
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 20 * 1024 * 1024 || !file.size) {
        status.textContent = "Velg PNG, JPEG eller WebP på opptil 20 MB.";
        fileInput.value = "";
        return;
      }
      save.disabled = true;
      status.textContent = "Tilpasser bildet …";
      try {
        const result = await preparePersonalPhoto(file);
        if (token !== selection || !dialog.isConnected) return;
        photo = result;
        paintPersonalAvatar(avatar, profile.display_name, photo);
        status.textContent = "";
      } catch {
        if (token !== selection || !dialog.isConnected) return;
        status.textContent = "Bildet kunne ikke behandles. Velg et annet bilde.";
        fileInput.value = "";
      } finally {
        if (token === selection && dialog.isConnected) save.disabled = false;
      }
    });
    dialog.querySelector("[data-personal-remove]").addEventListener("click", () => {
      selection++;
      photo = "";
      fileInput.value = "";
      save.disabled = false;
      status.textContent = "";
      paintPersonalAvatar(avatar, profile.display_name, photo);
    });
    dialog.querySelector("[data-personal-form]").addEventListener("submit", event => {
      event.preventDefault();
      if (save.disabled || form.hidden) return;
      if (owner !== personalOwner()) {
        status.textContent = "Brukeren er endret. Lukk profilen og åpne den på nytt.";
        return;
      }
      const stored = readJson(PROFILE_KEY, {});
      const personal = { ...stored.personal_by_owner, [owner]: { bio: cleanText(bio.value).slice(0, 280), interests: cleanText(interests.value).slice(0, 160), photo, featured: badgeRegisterReady ? [...featured].filter(id => (window.HGProfileEarnedBadges?.() || []).some(badge => badge.id === id)).slice(0, 4) : current.featured } };
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...stored, personal_by_owner: personal }));
      } catch {
        status.textContent = "Kunne ikke lagre profilen. Prøv et mindre bilde.";
        return;
      }
      renderPersonalButton(getProfile());
      dialog.close();
    });
    dialog.showModal();
  }

  function injectStyles() {
    if (document.getElementById("hgUserProfileStyle")) return;
    const style = document.createElement("style");
    style.id = "hgUserProfileStyle";
    style.textContent = `
      .hg-personal-profile-button{display:inline-flex;align-items:center;gap:12px;text-align:left;background:none;border:0;color:inherit;font:inherit;padding:0;cursor:pointer;max-width:100%}
      .hg-personal-avatar{display:inline-grid;place-items:center;width:58px;height:58px;flex:none;border-radius:50%;overflow:hidden;background:rgba(127,127,127,.2);border:2px solid var(--hg-user-color,#f6c800);font-weight:800}
      .hg-personal-avatar img{width:100%;height:100%;object-fit:cover}
      .hg-personal-name{display:grid;gap:3px;min-width:0}.hg-personal-name strong{font-size:1.25rem;overflow-wrap:anywhere}.hg-personal-name span{font-size:.85rem}
      .hg-personal-profile-dialog{width:min(440px,calc(100% - 32px));max-height:85dvh;overflow:auto;box-sizing:border-box;border:1px solid rgba(255,255,255,.18);border-radius:22px;background:#141824;color:#fff;padding:20px}
      .hg-personal-profile-dialog::backdrop{background:rgba(0,0,0,.65)}.hg-personal-popup-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.hg-personal-popup-head h2{margin:0;overflow-wrap:anywhere}
      .hg-personal-popup-avatar{display:flex;align-items:center;gap:12px;margin:14px 0}.hg-personal-popup-avatar .hg-personal-avatar{width:90px;height:90px;font-size:1.5rem}
      .hg-personal-profile-dialog textarea{box-sizing:border-box;width:100%;border:1px solid #777;border-radius:12px;background:rgba(255,255,255,.08);color:inherit;padding:10px;font:inherit;resize:vertical}
      .hg-personal-featured{border:0;padding:0;margin:16px 0}.hg-personal-featured legend{font-weight:700;margin-bottom:8px}.hg-personal-featured [data-personal-featured]{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;max-height:220px;overflow:auto}.hg-personal-featured label{display:flex;align-items:center;gap:6px;overflow-wrap:anywhere;font-size:.85rem}.hg-personal-featured img,[data-personal-featured-strip] img{width:28px;height:28px;object-fit:contain}[data-personal-featured-strip]{display:flex;gap:5px;flex-wrap:wrap}[data-personal-featured-strip]:empty{display:none}
      .hg-personal-profile-dialog [hidden]{display:none!important}.hg-personal-profile-dialog [data-personal-view] p{overflow-wrap:anywhere;white-space:pre-wrap}.hg-personal-view-badges{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}.hg-personal-view-badges:empty{display:none}.hg-personal-view-badges>span{display:grid;justify-items:center;gap:4px;font-size:.75rem;max-width:100px;text-align:center;overflow-wrap:anywhere}.hg-personal-view-badges img{width:44px;height:44px;object-fit:contain}.hg-personal-profile-dialog [data-personal-edit]{border:0;border-radius:999px;padding:10px 16px;font:inherit;font-weight:700;cursor:pointer}
      .hg-personal-profile-dialog [data-personal-close],.hg-personal-profile-dialog [data-personal-remove],.hg-personal-profile-dialog input[type=file]::file-selector-button{border:1px solid rgba(255,255,255,.25);border-radius:10px;background:rgba(255,255,255,.10);color:inherit;font:inherit;font-weight:600;padding:8px 12px;cursor:pointer}
      .hg-personal-profile-dialog [data-personal-close]{flex:none;min-width:40px;min-height:40px;font-size:1.25rem;line-height:1}
      .hg-personal-profile-dialog input[type=file]::file-selector-button{margin-inline-end:8px}
      .hg-personal-profile-dialog [data-personal-form] .hg-profile-actions{position:sticky;bottom:-20px;background:#141824;padding:12px 0 20px;margin-bottom:-20px;border-top:1px solid rgba(255,255,255,.12);z-index:1}
      .hg-personal-profile-dialog button:focus-visible,.hg-personal-profile-dialog textarea:focus-visible{outline:2px solid var(--hg-user-color,#f6c800);outline-offset:2px}
      @media(max-width:350px){.hg-personal-featured [data-personal-featured]{grid-template-columns:minmax(0,1fr)}.hg-personal-featured label{min-height:32px}.hg-personal-featured label input,.hg-personal-featured label img{flex:none}.hg-personal-view-badges{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.hg-personal-view-badges>span{max-width:none}}
      .hg-personal-local-note{font-size:.8rem;color:#c9cdd6}.hg-personal-profile-dialog [data-personal-status]:empty{display:none}
      .hg-profile-editor-backdrop{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.58);display:flex;align-items:center;justify-content:center;padding:22px;backdrop-filter:blur(10px)}
      .hg-profile-editor{width:min(520px,100%);border:1px solid rgba(255,255,255,.16);border-radius:28px;background:rgba(15,18,28,.96);box-shadow:0 30px 90px rgba(0,0,0,.45);color:#fff;padding:22px;font-family:inherit}
      .hg-profile-editor h2{margin:0 0 6px;font-size:1.35rem}.hg-profile-editor p{margin:0 0 18px;color:rgba(255,255,255,.72);line-height:1.35}
      .hg-profile-field{display:flex;flex-direction:column;gap:8px;margin:14px 0}.hg-profile-field label{font-weight:700;font-size:.9rem;color:rgba(255,255,255,.84)}
      .hg-profile-field input{width:100%;box-sizing:border-box;border-radius:16px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#fff;padding:13px 14px;font:inherit;outline:none}
      .hg-profile-field input:focus{border-color:var(--hg-user-color,#f6c800);box-shadow:0 0 0 3px color-mix(in srgb,var(--hg-user-color,#f6c800) 24%,transparent)}
      .hg-profile-colors{display:flex;gap:10px;flex-wrap:wrap;margin-top:6px}.hg-profile-color{width:42px;height:42px;border-radius:999px;border:2px solid rgba(255,255,255,.26);cursor:pointer;box-shadow:inset 0 0 0 3px rgba(0,0,0,.18)}
      .hg-profile-color.is-active{border-color:#fff;transform:scale(1.08)}.hg-profile-actions{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin-top:20px}
      .hg-profile-actions button{border:0;border-radius:999px;padding:11px 16px;font-weight:800;cursor:pointer}.hg-profile-save{background:var(--hg-user-color,#f6c800);color:#111}.hg-profile-cancel{background:rgba(255,255,255,.12);color:#fff}
      .hg-auth-status{margin-top:10px;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.07);color:rgba(255,255,255,.82);font-size:.92rem;line-height:1.35}
      .hg-auth-status.is-ok{background:rgba(130,255,170,.12);color:#d7ffe0}.hg-auth-status.is-error{background:rgba(255,100,100,.13);color:#ffd6d6}
      #loginAhaBtn[data-signed-in="true"]{border-color:rgba(130,255,170,.55);color:#d7ffe0}

      .hg-profile-settings{width:min(1120px,100%);max-height:min(88vh,920px);overflow:auto;border:1px solid rgba(255,255,255,.16);border-radius:30px;background:rgba(15,18,28,.97);box-shadow:0 30px 90px rgba(0,0,0,.5);color:#fff;padding:22px;font-family:inherit}
      .hg-profile-settings-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:16px}.hg-profile-settings-head h2{margin:0 0 6px;font-size:1.55rem}.hg-profile-settings-head p{margin:0;color:rgba(255,255,255,.72)}
      .hg-profile-settings-close{border:0;border-radius:999px;background:rgba(255,255,255,.12);color:#fff;font-size:1.2rem;width:42px;height:42px;cursor:pointer}.hg-profile-settings-grid{display:grid;grid-template-columns:minmax(260px,360px) 1fr;gap:16px;align-items:start}
      .hg-profile-settings-card{border:1px solid rgba(255,255,255,.14);border-radius:22px;background:rgba(255,255,255,.06);padding:16px}.hg-profile-settings-card h3{margin:0 0 10px}.hg-profile-settings-card .profile-action-row{margin-top:10px}
      .hg-profile-settings-social{display:grid;gap:14px}.hg-profile-settings-social #profilePrivacyLayer{display:grid;gap:14px;margin:0}.hg-profile-settings-social .profile-detail-box{display:block}.hg-profile-settings-social details>summary{display:none}
      @media (max-width:820px){.hg-profile-settings-grid{grid-template-columns:1fr}.hg-profile-settings{max-height:92vh;padding:16px}}
    `;
    document.head.appendChild(style);
  }

  function closeEditor() {
    document.getElementById("hgProfileEditorBackdrop")?.remove();
  }

  function closeLoginPopup() {
    document.getElementById("hgAhaLoginBackdrop")?.remove();
  }

  function openEditor() {
    injectStyles();
    closeEditor();
    const profile = getProfile();
    let selectedColor = profile.color;

    const backdrop = document.createElement("div");
    backdrop.id = "hgProfileEditorBackdrop";
    backdrop.className = "hg-profile-editor-backdrop";
    backdrop.innerHTML = `
      <div class="hg-profile-editor" role="dialog" aria-modal="true" aria-labelledby="hgProfileEditorTitle">
        <h2 id="hgProfileEditorTitle">Endre History Go-profil</h2>
        <p>Navnet hentes fra AHA. Her endrer du bare lokale History Go-valg.</p>
        <div class="hg-profile-field">
          <label for="hgProfileNicknameInput">Kallenavn i History Go</label>
          <input id="hgProfileNicknameInput" type="text" maxlength="40" placeholder="Valgfritt kallenavn" value="">
        </div>
        <div class="hg-profile-field">
          <label for="hgProfilePlaceInput">Sted / hjemsted</label>
          <input id="hgProfilePlaceInput" type="text" maxlength="60" placeholder="Valgfritt sted" value="">
        </div>
        <div class="hg-profile-field">
          <label>Profilfarge</label>
          <div class="hg-profile-colors" id="hgProfileColorOptions"></div>
        </div>
        <div class="hg-profile-actions">
          <button class="hg-profile-cancel" type="button" id="hgProfileCancel">Avbryt</button>
          <button class="hg-profile-save" type="button" id="hgProfileSave">Lagre</button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);
    const nicknameInput = /** @type {HTMLInputElement} */ (document.getElementById("hgProfileNicknameInput"));
    const placeInput = /** @type {HTMLInputElement} */ (document.getElementById("hgProfilePlaceInput"));
    nicknameInput.value = profile.nickname || "";
    placeInput.value = profile.place || "";
    nicknameInput.focus();

    const colors = document.getElementById("hgProfileColorOptions");
    colors.innerHTML = COLOR_OPTIONS.map((color) => `
      <button type="button" class="hg-profile-color${color === selectedColor ? " is-active" : ""}" data-color="${color}" style="background:${color}" aria-label="Velg ${color}"></button>
    `).join("");

    colors.querySelectorAll(".hg-profile-color").forEach((/** @type {HTMLElement} */ btn) => {
      btn.addEventListener("click", () => {
        selectedColor = btn.dataset.color;
        colors.querySelectorAll(".hg-profile-color").forEach((b) => b.classList.toggle("is-active", b === btn));
      });
    });

    document.getElementById("hgProfileCancel")?.addEventListener("click", closeEditor);
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) closeEditor();
    });

    document.getElementById("hgProfileSave")?.addEventListener("click", () => {
      const saved = persistProfile({ nickname: nicknameInput.value, place: placeInput.value, color: selectedColor });
      applyProfileToDom(saved);
      closeEditor();
      window.dispatchEvent(new CustomEvent("hg:user-profile-updated", { detail: saved }));
      window.dispatchEvent(new Event("updateProfile"));
      if (typeof window.syncHistoryGoToAHA === "function") window.syncHistoryGoToAHA();
      window.showToast?.("Profilvalg oppdatert");
    });
  }


  function renderSettingsSocialSections() {
    window.renderPrivacySettings?.();
  }

  function renderSocialMeetSections() {
    window.renderMeetInviteInbox?.();
    window.renderConfirmedMeets?.();
    window.renderSpotmeetingInbox?.();
    window.renderSocialTimeline?.();
    window.renderSocialProgression?.();
    window.renderLearningCircles?.();
    window.renderCircleActivity?.();
  }

  function closeProfileSettings() {
    const privacyLayer = document.getElementById("profilePrivacyLayer");
    const home = document.getElementById("profileSettingsSocialMount");
    if (privacyLayer && home) home.appendChild(privacyLayer);
    document.getElementById("hgProfileSettingsBackdrop")?.remove();
  }

  function openProfileSettings() {
    injectStyles();
    closeEditor();
    closeProfileSettings();
    const profile = getProfile();
    let selectedColor = profile.color;
    const backdrop = document.createElement("div");
    backdrop.id = "hgProfileSettingsBackdrop";
    backdrop.className = "hg-profile-editor-backdrop";
    backdrop.innerHTML = `
      <div class="hg-profile-settings" role="dialog" aria-modal="true" aria-labelledby="hgProfileSettingsTitle">
        <div class="hg-profile-settings-head">
          <div><h2 id="hgProfileSettingsTitle">Innstillinger</h2><p>Profil, språk, personvern og lokale data samlet på ett sted.</p></div>
          <button class="hg-profile-settings-close" type="button" id="hgProfileSettingsClose" aria-label="Lukk innstillinger">×</button>
        </div>
        <div class="hg-profile-settings-grid">
          <div class="hg-profile-settings-card" id="hgProfileSettingsProfile">
            <h3>Profil</h3>
            <p>Navnet hentes fra AHA. Her endrer du lokale History Go-valg.</p>
            <div class="hg-profile-field"><label for="hgSettingsNicknameInput">Kallenavn i History Go</label><input id="hgSettingsNicknameInput" type="text" maxlength="40" placeholder="Valgfritt kallenavn"></div>
            <div class="hg-profile-field"><label for="hgSettingsPlaceInput">Sted / hjemsted</label><input id="hgSettingsPlaceInput" type="text" maxlength="60" placeholder="Valgfritt sted"></div>
            <div class="hg-profile-field"><label>Profilfarge</label><div class="hg-profile-colors" id="hgSettingsColorOptions"></div></div>
            <div class="hg-profile-actions"><button class="hg-profile-save" type="button" id="hgSettingsSaveProfile">Lagre profil</button></div>
            <hr style="border-color:rgba(255,255,255,.12);border-width:1px 0 0;margin:18px 0">
            <h3>Språk</h3><div id="hgSettingsLanguageMount"></div>
            <h3>Notater / eksport / nullstill fremgang</h3><div class="profile-action-row"><a href="notater.html" class="btn">Åpne notatboken</a><button id="hgSettingsExportProfile" class="btn" type="button">Del profilkort</button><button id="hgSettingsResetProfile" class="btn danger" type="button">Nullstill fremgang</button></div>
          </div>
          <div class="hg-profile-settings-social" id="hgProfileSettingsSocial"><div class="hg-profile-settings-card"><h3>Personvern</h3><p>Styr offentlig profil, kunnskapsmatcher, møteinvitasjoner, sirkler og sosial tillit.</p></div></div>
        </div>
      </div>`;
    document.body.appendChild(backdrop);

    const nicknameInput = /** @type {HTMLInputElement} */ (document.getElementById("hgSettingsNicknameInput"));
    const placeInput = /** @type {HTMLInputElement} */ (document.getElementById("hgSettingsPlaceInput"));
    nicknameInput.value = profile.nickname || "";
    placeInput.value = profile.place || "";
    const colors = document.getElementById("hgSettingsColorOptions");
    colors.innerHTML = COLOR_OPTIONS.map((color) => `<button type="button" class="hg-profile-color${color === selectedColor ? " is-active" : ""}" data-color="${color}" style="background:${color}" aria-label="Velg ${color}"></button>`).join("");
    colors.querySelectorAll(".hg-profile-color").forEach((/** @type {HTMLElement} */ btn) => btn.addEventListener("click", () => { selectedColor = btn.dataset.color; colors.querySelectorAll(".hg-profile-color").forEach((b) => b.classList.toggle("is-active", b === btn)); }));

    const languageSelect = /** @type {HTMLSelectElement|null} */ (document.getElementById("languageSelect"));
    if (languageSelect) {
      const clone = /** @type {HTMLSelectElement} */ (languageSelect.cloneNode(true));
      clone.id = "hgSettingsLanguageSelect";
      clone.value = languageSelect.value;
      clone.addEventListener("change", () => {
        languageSelect.value = clone.value;
        languageSelect.dispatchEvent(new Event("change", { bubbles: true }));
      });
      document.getElementById("hgSettingsLanguageMount")?.appendChild(clone);
    }
    const privacyLayer = document.getElementById("profilePrivacyLayer");
    if (privacyLayer) document.getElementById("hgProfileSettingsSocial")?.appendChild(privacyLayer);

    document.getElementById("hgProfileSettingsClose")?.addEventListener("click", closeProfileSettings);
    backdrop.addEventListener("click", (event) => { if (event.target === backdrop) closeProfileSettings(); });
    document.getElementById("hgSettingsSaveProfile")?.addEventListener("click", () => { const saved = persistProfile({ nickname: nicknameInput.value, place: placeInput.value, color: selectedColor }); applyProfileToDom(saved); window.dispatchEvent(new CustomEvent("hg:user-profile-updated", { detail: saved })); window.dispatchEvent(new Event("updateProfile")); if (typeof window.syncHistoryGoToAHA === "function") window.syncHistoryGoToAHA(); window.showToast?.("Profilvalg oppdatert"); });
    document.getElementById("hgSettingsExportProfile")?.addEventListener("click", () => window.print?.());
    document.getElementById("hgSettingsResetProfile")?.addEventListener("click", () => {
      if (!window.confirm?.("Nullstille lokal History Go-fremgang?")) return;
      ["visitedPlaces", "completedQuizzes", "hg_learning_log_v1", "hg_social_timeline_v1"].forEach((key) => localStorage.removeItem(key));
      window.showToast?.("Lokal fremgang er nullstilt");
      window.location.reload();
    });
    nicknameInput.focus();
    renderSettingsSocialSections();
  }

  window.renderSocialMeetSections = renderSocialMeetSections;

  async function refreshAhaProfileCache() {
    const loader = window.HistoryGoAHAAuth?.loadAhaProfile;
    if (typeof loader !== "function") return null;

    let result = null;
    try {
      result = await loader();
    } catch (error) {
      if (window.DEBUG) console.warn("[profileIdentity] AHA profile loader failed", error);
      return null;
    }

    if (result?.ok && result.data) {
      writeJson(AHA_PROFILE_CACHE_KEY, result.data);
      persistProfile({});
      applyProfileToDom();
      return result.data;
    }
    if (result?.reason === "no_aha_profile") {
      writeJson(AHA_PROFILE_CACHE_KEY, {});
      applyProfileToDom();
    }
    return null;
  }

  async function refreshLoginButton(stateOverride = null) {
    const btn = document.getElementById("loginAhaBtn");
    if (!btn) return;
    try {
      const state = stateOverride || await window.HistoryGoAHAAuth?.refresh?.();
      if (state?.signed_in) {
        const ahaProfile = state?.aha_profile || await refreshAhaProfileCache();
        btn.textContent = ahaProfile?.display_name ? "AHA koblet" : "Opprett AHA-profil";
        btn.dataset.signedIn = ahaProfile?.display_name ? "true" : "missing-profile";
        btn.title = ahaProfile?.display_name
          ? `Innlogget med AHA: ${ahaProfile.display_name}`
          : "Du er innlogget, men må opprette navn/profil i AHA først.";
      } else {
        btn.textContent = "Logg inn";
        btn.dataset.signedIn = "false";
        btn.title = "Logg inn med AHA";
        writeJson(AHA_PROFILE_CACHE_KEY, {});
        applyProfileToDom();
      }
    } catch {
      btn.textContent = "Logg inn";
      btn.dataset.signedIn = "false";
    }
  }

  function openLoginPopup() {
    closeLoginPopup();
    if (typeof window.HistoryGoAHAAuth?.openAhaLogin === "function") {
      window.HistoryGoAHAAuth.openAhaLogin();
      return;
    }
    window.location.href = "https://paradispartiet.github.io/AHA-EchoNet/?auth=login&source=historygo";
  }

  function bindProfileButtons() {
    const btn = document.getElementById("editProfileBtn");
    if (!btn || btn.dataset.hgProfileBound === "true") return;
    btn.dataset.hgProfileBound = "true";
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openProfileSettings();
    });
  }

  function bindLoginButton() {
    const primaryAhaButton = document.getElementById("btnOpenAHA");
    if (primaryAhaButton) {
      document.getElementById("loginAhaBtn")?.remove();
      return;
    }

    const editBtn = document.getElementById("editProfileBtn");
    if (!editBtn || document.getElementById("loginAhaBtn")) {
      refreshLoginButton();
      return;
    }

    const btn = document.createElement("button");
    btn.id = "loginAhaBtn";
    btn.className = editBtn.className || "btn";
    btn.type = "button";
    btn.textContent = "Logg inn";
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openLoginPopup();
    });

    editBtn.insertAdjacentElement("afterend", btn);
    refreshLoginButton();
  }

  async function init() {
    persistProfile({});
    injectStyles();
    applyProfileToDom();
    bindProfileButtons();
    bindLoginButton();

    try {
      await refreshAhaProfileCache();
    } catch (error) {
      if (window.DEBUG) console.warn("[profileIdentity] AHA profile refresh failed", error);
    }

    applyProfileToDom();
    refreshLoginButton();
  }

  window.HGUserProfile = {
    getProfile,
    getDisplayName,
    refreshPersonalPresentation: renderPersonalButton,
    preparePersonalPhoto,
    saveProfile: persistProfile,
    applyProfileToDom,
    openEditor,
    openProfileSettings,
    closeProfileSettings,
    openLoginPopup,
    refreshAhaProfileCache,
    refreshLoginButton,
    initialsFromName,
    init
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.addEventListener("updateProfile", () => {
    applyProfileToDom();
    refreshLoginButton(getCachedAhaAuthState());
  });
  window.addEventListener("historygo:aha-readback", (event) => {
    const customEvent = /** @type {CustomEvent} */ (event);
    applyProfileToDom();
    refreshLoginButton(getCachedAhaAuthState(customEvent.detail || {}));
  });

  window.addEventListener("aha:auth-ready", async (event) => {
    const customEvent = /** @type {CustomEvent} */ (event);
    const state = customEvent.detail || { signed_in: false, profile_id: null, source_app: "historygo" };
    const buttonState = { ...state };

    try {
      if (state?.aha_profile) {
        writeJson(AHA_PROFILE_CACHE_KEY, state.aha_profile);
      } else if (state?.signed_in) {
        const ahaProfile = await refreshAhaProfileCache();
        if (ahaProfile) buttonState.aha_profile = ahaProfile;
      } else {
        writeJson(AHA_PROFILE_CACHE_KEY, {});
      }
    } catch (error) {
      if (window.DEBUG) console.warn("[profileIdentity] AHA auth event refresh failed", error);
    }

    applyProfileToDom();
    refreshLoginButton(buttonState);
  });
})();
