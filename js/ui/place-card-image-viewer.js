/* A transparent photo-sized sibling button keeps the image itself as the
   direct tap target. Preserve separate collection and QuizCard actions. */
(function () {
  "use strict";
  const card = document.getElementById("placeCard");
  if (!card) return;
  const popup = ".placecard-round-popup, .hg-popup.person-popup-v2";
  const controls = new Map();
  const viewer = document.createElement("dialog");
  viewer.id = "pcImageViewer";
  viewer.setAttribute("aria-label", "Forstørret bilde");
  viewer.setAttribute("aria-describedby", "pcImageCaption");
  viewer.innerHTML = '<header><button type="button" aria-pressed="false">100 %</button>' +
    '<button type="button" autofocus>Lukk</button></header>' +
    '<div class="pc-photo-stage" tabindex="0"><img alt=""></div><p id="pcImageCaption"></p>';
  document.body.append(viewer);
  const [scale, close] = viewer.querySelectorAll("button");
  const full = viewer.querySelector("img");
  const stage = viewer.querySelector(".pc-photo-stage");
  const caption = viewer.querySelector("p");
  let active = null;
  let quizFlip = null;
  let pending = false;
  let hiddenCloseTimer;
  const cancelHiddenClose = () => { clearTimeout(hiddenCloseTimer); hiddenCloseTimer = undefined; };

  // Keep the caption directly beneath landscape photos even on tall screens.
  function fitCaption() {
    const ratio = full.naturalWidth / full.naturalHeight;
    const space = !ratio || viewer.classList.contains("is-native") ? 0 :
      Math.max(0, (stage.clientHeight - stage.clientWidth / ratio) / 2);
    caption.style.transform = "translateY(-" + Math.floor(space) + "px)";
  }
  const stageResize = new ResizeObserver(fitCaption);
  stageResize.observe(stage);
  full.onload = fitCaption;

  function setScale(native) {
    viewer.classList.toggle("is-native", native);
    scale.textContent = native ? "Vis hele" : "100 %";
    scale.setAttribute("aria-pressed", String(native));
    stage.scrollTop = stage.scrollLeft = 0;
    fitCaption();
  }
  scale.onclick = full.onclick = () => setScale(!viewer.classList.contains("is-native"));
  close.addEventListener("click", () => viewer.close());
  stage.addEventListener("click", event => { if (event.target === stage) viewer.close(); });
  viewer.addEventListener("keydown", event => event.stopPropagation());
  viewer.addEventListener("close", () => {
    if (viewer.open) return;
    cancelHiddenClose();
    if (active && active.placeId === card.dataset.currentPlaceId) active.button.focus({ preventScroll:true });
    active = null;
    full.removeAttribute("src");
  });
  full.onerror = () => {
    if (!active) return;
    if (full.src !== active.preview) full.src = active.preview;
    else {
      active.failed = true;
      caption.textContent = "Bildet kunne ikke lastes.";
    }
  };

  function describe(image) {
    if (image.matches?.("[data-person-hero-image][data-photo-source]")) {
      return [image.dataset.caption || image.alt, image.dataset.credit].filter(Boolean).join(" · ");
    }
    const figure = image.closest("figure")?.querySelector("figcaption");
    const aerial = image.closest(".pc-aerial-photo");
    const owner = image.closest(".pc-editorial-round-slot, .pc-structure-member, .pc-object-member, .pc-person, .pc-round-gallery-item, .pc-heading-hero");
    const detail = owner?.querySelector(".pc-photo-caption, .pc-round-gallery-caption, .pc-person-name")?.textContent;
    const credit = image.dataset.credit || image.dataset.imageCredit || owner?.querySelector(".pc-round-gallery-credit, .pc-object-credit, .pc-structure-credit")?.textContent;
    const place = window.HGPlaceUnifiedSurface?.currentPlace?.();
    const asset = image.id === "pcHeaderImage" ? "image" : image.id === "pcFrontImage" ? "frontImage" : "";
    let exactAsset = false;
    if (asset && place?.id === card.dataset.currentPlaceId && place[asset]) {
      try {
        const shown = image.currentSrc || image.src;
        const variant = window.HG_I18N?.localizeMediaAsset?.(place, asset);
        exactAsset = [place[asset], variant].filter(Boolean).some(path => new URL(path, document.baseURI).href === shown);
      }
      catch { /* Leave unrelated and stale images unchanged. */ }
    }
    const canonicalCredit = exactAsset ? place[asset + "Meta"]?.credit : "";
    const mediaCredit = canonicalCredit && window.HG_I18N?.localizeMediaLabel?.(place, asset, "credit");
    const displayCredit = value => canonicalCredit && value === canonicalCredit ? (mediaCredit || value) : value;
    const parts = [];
    if (aerial && figure) {
      parts.push(figure.textContent.split(" · ")[0].trim());
    } else if (figure) {
      for (const node of figure.childNodes) {
        if (node.nodeName === "A") continue;
        const text = node.textContent.trim().replace(/^[· ]+|[· ]+$/g, "");
        if (text && !text.startsWith("Nedskalert")) parts.push(text);
      }
    }
    if (!parts.length) {
      const hero = image.id === "pcHeaderImage" && place?.id === card.dataset.currentPlaceId;
      parts.push(image.dataset.caption || detail || (hero && (place.imageMeta?.caption || place.imageCaption)) ||
        (image.id === "pcFrontImage" && (place?.frontImageMeta?.caption || place?.frontImageCaption)) ||
        image.alt || card.querySelector("#pcTitle")?.textContent || "Stedsbilde");
      if (hero) parts.push(place.imageCredit || place.imageMeta?.credit, place.imageLicense || place.imageMeta?.license);
      if (image.id === "pcFrontImage") parts.push(place?.frontImageCredit || place?.frontImageMeta?.credit, place?.frontImageMeta?.license);
    }
    if (image.closest("summary, .pc-people-context-person")?.textContent.includes("Illustrasjon") ||
        owner?.querySelector(".pc-object-disclosure") || owner?.querySelector(".pc-editorial-round-button")?.textContent.includes("Illustrasjon")) {
      parts.push("Illustrasjon");
    }
    if (credit) parts.push(credit);
    return [...new Set(parts.filter(Boolean).map(displayCredit))].join(" · ");
  }

  function originalCredit(image) {
    // For opted-in documentary person photos, the profile already exposes
    // these exact reviewed source fields. Do not generate external links from
    // the filename or admit another provider through the viewer.
    if (image.matches?.("[data-person-hero-image][data-photo-source]")) {
      try {
        const source = new URL(image.dataset.photoSource), license = new URL(image.dataset.photoLicenseUrl);
        if (source.origin === "https://commons.wikimedia.org" && !source.username && !source.password &&
            !source.search && !source.hash && /^\/wiki\/File:[^/]+\.(?:jpe?g|png|tiff?|webp)$/i.test(decodeURIComponent(source.pathname)) &&
            !license.username && !license.password && !license.search && !license.hash &&
            ((license.origin === "https://creativecommons.org" && /^\/(?:licenses\/(?:by|by-sa)\/[0-9.]+(?:\/[a-z]+)?|publicdomain\/(?:zero|mark)\/1\.0)\//.test(license.pathname)) ||
              (license.origin === "https://commons.wikimedia.org" && license.pathname === "/wiki/Commons:Public_domain"))) {
          return {source:source.href,license:image.dataset.photoLicense,licenseUrl:license.href};
        }
      } catch { /* Only the verified exact source/license pair is linked. */ }
      return null;
    }
    const field = image.id === "pcHeaderImage" ? "image" : image.id === "pcFrontImage" ? "frontImage" : "";
    const place = window.HGPlaceUnifiedSurface?.currentPlace?.();
    if (!field || !place || place.id !== card.dataset.currentPlaceId || !place[field]) return null;
    const meta = place[field + "Meta"];
    if (meta?.assetType !== "documentary_photo" || !meta?.credit) return null;
    try {
      if (new URL(place[field], document.baseURI).href !== (image.currentSrc || image.src)) return null;
    } catch { return null; }

    if (meta.source === "nasjonalbiblioteket" && meta.license === "Public domain") {
      const source = /^https:\/\/www\.nb\.no\/items\/([a-f0-9]{32}|URN:NBN:no-nb_digifoto_[0-9]{8}_[0-9]{5}_NB_RA_M[0-9]+_A[0-9]+_[0-9]{4}_[A-Z])$/.exec(meta.sourcePage || "");
      if (!source || meta.licenseUrl !== "https://api.nb.no/catalog/v1/items/" + source[1]) return null;
      return { source: source[0] };
    }

    // A separately published Lokalhistoriewiki photo can be public domain
    // even when the book it was reproduced in is not. Link only the exact
    // credited image file, never the book or a general wiki article.
    if (meta.source === "lokalhistoriewiki" && meta.license === "Public domain" &&
        meta.licenseUrl === meta.sourcePage && typeof meta.creator === "string" &&
        meta.creator.trim() && typeof meta.credit === "string" && meta.credit.includes(meta.creator) &&
        typeof meta.transformation === "string" && meta.transformation.trim() &&
        /^[a-f0-9]{64}$/.test(meta.sourceSha256 || "") &&
        /^[a-f0-9]{64}$/.test(meta.assetSha256 || "")) {
      try {
        const url = new URL(meta.sourcePage);
        if (url.origin === "https://lokalhistoriewiki.no" && !url.username && !url.password &&
            !url.search && !url.hash && /^\/wiki\/Fil:[^/\\?#]+\.(?:jpe?g|png|tiff?|webp)$/i.test(decodeURIComponent(url.pathname))) {
          return { source: url.href };
        }
      } catch { return null; }
    }

    const hasCommonsLicense =
      (meta.license === "CC0" && meta.licenseUrl === "https://creativecommons.org/publicdomain/zero/1.0/") ||
      (meta.license === "CC BY 2.0" && meta.licenseUrl === "https://creativecommons.org/licenses/by/2.0/") ||
      (meta.license === "CC BY 3.0" && meta.licenseUrl === "https://creativecommons.org/licenses/by/3.0/") ||
      (meta.license === "CC BY 4.0" && meta.licenseUrl === "https://creativecommons.org/licenses/by/4.0/") ||
      (meta.license === "CC BY-SA 2.0" && meta.licenseUrl === "https://creativecommons.org/licenses/by-sa/2.0/") ||
      (meta.license === "CC BY-SA 3.0" && meta.licenseUrl === "https://creativecommons.org/licenses/by-sa/3.0/") ||
      (meta.license === "CC BY-SA 4.0" && meta.licenseUrl === "https://creativecommons.org/licenses/by-sa/4.0/") ||
      (meta.license === "CC BY-SA 3.0 NO" && meta.licenseUrl === "https://creativecommons.org/licenses/by-sa/3.0/no/deed.en") ||
      (meta.license === "Public domain" && meta.licenseUrl === "https://creativecommons.org/publicdomain/mark/1.0/");
    if (meta.source === "wikimedia_commons" && hasCommonsLicense &&
        typeof meta.creator === "string" && meta.creator.trim() && meta.credit.includes(meta.creator) &&
        typeof meta.transformation === "string" && meta.transformation.trim()) {
      try {
        const url = new URL(meta.sourcePage);
        if (url.origin === "https://commons.wikimedia.org" && !url.username && !url.password &&
            !url.search && !url.hash && /^\/wiki\/File:[^/]+\.(?:jpe?g|png|tiff?|webp)$/i.test(decodeURIComponent(url.pathname))) {
          return { source: url.href, license: meta.license, licenseUrl: meta.licenseUrl, transformation: meta.transformation };
        }
      } catch { return null; }
    }
    return null;
  }

  function updateCaption(image) {
    const description = describe(image);
    const credit = originalCredit(image);
    const label = " · Originalfoto";
    const terms = credit?.license ? " · " + credit.license + (credit.transformation ? " · " + credit.transformation : "") : "";
    if (caption.textContent === description + (credit ? label : "") + terms &&
        (caption.querySelector("a")?.getAttribute("href") || "") === (credit?.source || "")) return;
    caption.textContent = description;
    if (!credit) return;
    const addLink = (href, text) => {
      const link = document.createElement("a");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = text;
      caption.append(" · ", link);
    };
    addLink(credit.source, "Originalfoto");
    if (credit.license) {
      addLink(credit.licenseUrl, credit.license);
      if (credit.transformation) caption.append(" · " + credit.transformation);
    }
  }

  function open(image, button) {
    cancelHiddenClose();
    const preview = image.currentSrc || image.src;
    const larger = image.dataset.fullSrc || image.dataset.fullImage ||
      image.closest(".pc-aerial-photo a")?.href || preview;
    const round = image.closest("[data-pc-editorial-round]")?.getAttribute("data-pc-editorial-round");
    active = { image, button, preview, round, placeId:card.dataset.currentPlaceId };
    setScale(false);
    full.alt = image.alt;
    updateCaption(image);
    full.src = larger;
    viewer.showModal();
  }

  function create(image, host) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pc-photo-expand";
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", viewer.id);
    button.onclick = event => {
      event.preventDefault();
      event.stopPropagation();
      open(image, button);
    };
    if (getComputedStyle(host).position === "static") host.dataset.pcZoomHost = "1";
    host.append(button);
    controls.set(image, button);
    resize.observe(image);
    return button;
  }

  function currentRoots() {
    return card.matches(".is-unified-place.is-place-sheet-direct") && card.getAttribute("aria-hidden") !== "true"
      ? [...card.querySelectorAll(".pc-sheet-shell, dialog[open]"), ...document.querySelectorAll(".placecard-round-popup, .hg-popup.person-popup-v2 .hg-person-credited-portrait")] : [];
  }

  function sync() {
    pending = false;
    const wanted = new Set();
    const roots = currentRoots();
    if (viewer.open && active) {
      if (active.placeId !== card.dataset.currentPlaceId ||
          card.dataset.userCollapsedPlaceId === active.placeId) {
        cancelHiddenClose();
        viewer.close();
      } else if (!roots.length) {
        // Background hydration temporarily hides and reopens the same sheet.
        // Match the sources modal's grace period; never delay explicit
        // navigation/collapse and never keep a permanently hidden card's photo.
        if (hiddenCloseTimer === undefined) hiddenCloseTimer = setTimeout(() => {
          hiddenCloseTimer = undefined;
          if (viewer.open && active && !currentRoots().length) viewer.close();
          schedule();
        }, 250);
        return;
      } else {
        cancelHiddenClose();
      }
    }
    for (const root of roots) for (const image of root.querySelectorAll("img")) {
      // Badge and map artwork are identity marks, not expandable photographs.
      if (image.closest("#pcBadgesIcon, .pc-badge-round-img, .pc-underbadge-thumb")) continue;
      if (image.closest(".pc-map-logo")) continue;
      // Brand logos in the collection preview are identity/navigation marks.
      // Keep their pointer target on the canonical Brands action, including
      // the compact legacy gallery and linked brand rows in the popup.
      // Documentary Object artwork still expands.
      if (image.closest('#pcBrandsIcon, [data-pc-editorial-round="pcBrandsIcon"], [data-pc-round-gallery-brand="1"], button[data-brand]')) continue;
      // Compact People controls and linked member portraits are navigational
      // thumbnails. Keep the actual person popup photograph expandable.
      if (image.closest('#pcPeopleIcon, [data-pc-editorial-round="pcPeopleIcon"], .pc-people-context-cover, .pc-people-context-portrait, button[data-person]')) continue;
      // The QuizCard back already has its own expansion and reading controls.
      if (!image.naturalWidth || image.closest("[hidden], .pc-side-stack, .pc-card-face-back, .is-flipped .pc-card-face-front, [data-pc-editorial-source]")) continue;
      const box = image.getBoundingClientRect();
      if (!box.width || !box.height || getComputedStyle(image).visibility !== "visible") continue;
      const action = image.closest('button,a,summary,[role="button"],.pc-frontcard,.pc-round');
      const host = action?.matches("summary") ? action.closest(".pc-people-context-host") :
        (action || image.closest("picture") || image).parentElement;
      if (!host || !root.contains(host)) continue;
      const previous = controls.get(image);
      if (previous && previous.parentElement !== host) {
        previous.remove();
        controls.delete(image);
      }
      const button = controls.get(image) || create(image, host);
      wanted.add(image);
      const parent = host.getBoundingClientRect();
      button.style.left = Math.round(box.left - parent.left + host.scrollLeft - host.clientLeft) + "px";
      button.style.top = Math.round(box.top - parent.top + host.scrollTop - host.clientTop) + "px";
      button.style.width = Math.round(box.width) + "px";
      button.style.height = Math.round(box.height) + "px";
      if (image.id === "pcFrontImage") {
        const flip = image.closest("#pcFrontCardFlip");
        const rendered = flip?.querySelector("#pcQuizCardContent:not([hidden]) .pc-rendered-quiz-card");
        if (flip instanceof HTMLElement && (flip.classList.contains("has-quiz-card") || rendered)) {
          if (quizFlip && quizFlip.parentElement !== host) { quizFlip.remove(); quizFlip = null; }
          if (!quizFlip) {
            quizFlip = document.createElement("button");
            quizFlip.type = "button";
            quizFlip.className = "pc-photo-quiz-flip";
            quizFlip.onclick = event => {
              event.preventDefault();
              event.stopPropagation();
              flip.click();
            };
            host.append(quizFlip);
          }
          const label = flip.getAttribute("aria-label") || "Vis quizkort";
          if (quizFlip.textContent !== label) quizFlip.textContent = label;
          quizFlip.style.left = button.style.left;
          quizFlip.style.top = Math.round(box.bottom - parent.top + host.scrollTop - host.clientTop - 44) + "px";
          quizFlip.style.width = button.style.width;
        }
      }
      const kind = image.id === "pcHeaderImage" ? "toppbilde" : image.id === "pcFrontImage" ? "frontbilde" : "bilde";
      const label = "Forstørr " + kind + " – " + (image.alt || card.querySelector("#pcTitle")?.textContent || "stedet");
      if (button.getAttribute("aria-label") !== label) button.setAttribute("aria-label", label);
    }
    if (quizFlip && ![...wanted].some(image => image.id === "pcFrontImage" &&
        (image.closest("#pcFrontCardFlip")?.classList.contains("has-quiz-card") ||
         image.closest("#pcFrontCardFlip")?.querySelector("#pcQuizCardContent:not([hidden]) .pc-rendered-quiz-card")))) {
      quizFlip.remove();
      quizFlip = null;
    }
    for (const [image, button] of controls) {
      if (wanted.has(image)) continue;
      resize.unobserve(image);
      button.remove();
      controls.delete(image);
    }
    if (!viewer.open || !active) return;
    if (!roots.length || active.placeId !== card.dataset.currentPlaceId) return viewer.close();
    // A collection may rebuild its controls while a photo is open. Reattach
    // only to the same photo in the same collection, without reloading it.
    if (active.round && !wanted.has(active.image)) {
      const replacement = [...wanted].find(img =>
        img.closest("[data-pc-editorial-round]")?.getAttribute("data-pc-editorial-round") === active.round &&
        (img.currentSrc || img.src) === active.preview);
      if (!replacement) return;
      active.image = replacement;
    }
    const image = active.image;
    if (!wanted.has(image) || active.preview !== (image.currentSrc || image.src)) return viewer.close();
    active.button = controls.get(image);
    if (!active.failed) {
      full.alt = image.alt;
      updateCaption(image);
    }
  }

  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(sync);
  }
  window.addEventListener("hg:langchange", schedule);
  const resize = new ResizeObserver(schedule);
  resize.observe(card);
  const observer = new MutationObserver(records => {
    if (records.some(record => record.target instanceof Element &&
      (card.contains(record.target) || record.target.closest(popup) ||
       [...record.addedNodes, ...record.removedNodes].some(node => node instanceof Element &&
         (node.matches(popup) || node.querySelector(popup)))))) schedule();
  });
  observer.observe(document.body, {subtree:true, childList:true, attributes:true,
    attributeFilter:["open","src","srcset","alt","data-caption","data-credit","data-image-credit",
      "hidden","aria-hidden","class","data-current-place-id","data-user-collapsed-place-id"]});
  document.addEventListener("load", event => {
    if (event.target instanceof HTMLImageElement && (card.contains(event.target) || event.target.closest(popup))) schedule();
  }, true);
  document.addEventListener("error", event => {
    if (controls.has(event.target)) schedule();
  }, true);
  window.addEventListener("resize", schedule);
  schedule();
})();
