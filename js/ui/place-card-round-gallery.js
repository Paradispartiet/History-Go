/* Place Sheet: show the complete image behind each visual round at its
   editorial section. Keep the original round in the DOM: it owns the popup
   action and is reused when the player switches places (including Micro). */
(function () {
  "use strict";

  const card = document.getElementById("placeCard");
  if (!card) return;

  // People and Badges remain in the original right-hand PlaceCard collection grid.
  // Only other rounds are expanded into full-size editorial images.
  const rounds = [
    { id: "pcNatureIcon", section: "about", label: "Natur" },
    // The canonical Objects and category collections remain source-owned,
    // but Place Sheet Direct must expose them as real interactive previews.
    { id: "pcCategoryCollectionIcon", section: "about", label: "Kategoriinnhold" },
    { id: "pcObjectsIcon", section: "history", label: "Gjenstander" },
    { id: "pcWorksIcon", section: "history", label: "Verk" },
    { id: "pcFortellingerIcon", section: "stories", label: "Fortellinger" },
    { id: "pcForNaIcon", section: "before-after", label: "Før og nå" },
    { id: "pcLeksikonIcon", section: "language", label: "Leksikon" },
    { id: "pcPlayIcon", section: "learning", label: "Lek" },
    { id: "pcTrainingIcon", section: "learning", label: "Trening" },
    { id: "pcTasksIcon", section: "learning", label: "Oppgaver" },
    { id: "pcCivicationStoreIcon", section: "learning", label: "Civication Store" }
  ];
  const sections = ["about", "history", "stories", "before-after", "language", "learning"];
  let scheduled = false;

  function original(id) {
    const node = document.getElementById(id);
    return node instanceof HTMLElement && card.contains(node) ? node : null;
  }

  function preview(spec) {
    const source = original(spec.id);
    if (!source || source.hidden || source.getAttribute("aria-hidden") === "true") return null;
    const image = source.querySelector(":scope > img");
    if (!(image instanceof HTMLImageElement) || !image.getAttribute("src")
        || source.dataset.roundReady === "false") return null;
    if (spec.id === "pcCategoryCollectionIcon") {
      const placeId = String(card.dataset.currentPlaceId || "").trim();
      const place = Array.isArray(window.PLACES)
        ? window.PLACES.find(item => String(item?.id || "") === placeId)
        : null;
      const label = window.HGPlaceCardCollections?.getFourthLabel?.(place)
        || spec.label;
      return { source, image, spec: { ...spec, label } };
    }
    return { source, image, spec };
  }

  function renderButton(parent, item, className) {
    let button = Array.from(parent.children).find(node =>
      node instanceof HTMLElement && node.dataset.pcRoundGalleryItem === item.spec.id
    );
    if (!(button instanceof HTMLButtonElement)) {
      button = document.createElement("button");
      button.type = "button";
      button.className = className;
      button.dataset.pcRoundGalleryItem = item.spec.id;
      const image = document.createElement("img");
      image.loading = "lazy";
      image.decoding = "async";
      const label = document.createElement("span");
      label.className = "pc-round-gallery-label";
      button.append(image, label);
      parent.appendChild(button);
    }

    const image = button.querySelector("img");
    const label = button.querySelector(".pc-round-gallery-label");
    const src = item.image.getAttribute("src") || "";
    if (image.getAttribute("src") !== src) image.setAttribute("src", src);
    const alt = item.image.getAttribute("alt") || item.spec.label;
    if (image.alt !== alt) image.alt = alt;
    if (label.textContent !== item.spec.label) label.textContent = item.spec.label;
    const actionLabel = "Åpne " + item.spec.label;
    if (button.getAttribute("aria-label") !== actionLabel) button.setAttribute("aria-label", actionLabel);

    // Optional editorial photo caption and real credit. Use only existing
    // DOM metadata; never infer photographers or sources from a filename.
    // Brands retains its compact logo layout without these captions.
    function setOptionalLine(className, text) {
      let line = button.querySelector(":scope > ." + className);
      if (!text) {
        if (line) line.remove();
        return;
      }
      if (!line) {
        line = document.createElement("span");
        line.className = className;
        button.appendChild(line);
      }
      if (line.textContent !== text) line.textContent = text;
    }
    if (className === "pc-round-gallery-item") {
      const detail = String(item.image.dataset.caption || item.source.dataset.imageCaption || alt).trim();
      const credit = String(
        item.image.dataset.credit || item.image.dataset.imageCredit ||
        item.source.dataset.imageCredit || item.source.dataset.credit || ""
      ).trim();
      setOptionalLine("pc-round-gallery-caption",
        detail && detail.toLocaleLowerCase() !== item.spec.label.toLocaleLowerCase() ? detail : "");
      setOptionalLine("pc-round-gallery-credit", credit ? "Kilde: " + credit : "");
    }
    // Forward to the canonical popup handler; do not create a second action path.
    button.onclick = function (event) {
      event.stopPropagation();
      const current = original(item.spec.id);
      if (current && !current.hidden) current.click();
    };
    return button;
  }

  function sectionAnchor(shell, section) {
    if (section === "about") return shell.querySelector(".pc-sheet-explore-grid");
    return shell.querySelector('[data-hg-place-sheet-section="' + section + '"]');
  }

  function syncSection(shell, section) {
    const anchor = sectionAnchor(shell, section);
    let host = Array.from(shell.querySelectorAll("[data-pc-round-gallery-section]")).find(node =>
      node.getAttribute("data-pc-round-gallery-section") === section
    ) || null;
    const matches = rounds.filter(spec => spec.section === section).map(preview).filter(Boolean);

    if (!(anchor instanceof HTMLElement) || !matches.length) {
      if (host) host.remove();
      return;
    }

    if (!(host instanceof HTMLElement)) {
      host = document.createElement("div");
      host.className = "pc-round-gallery-section";
      host.setAttribute("data-pc-round-gallery-section", section);
    }
    if (anchor.nextElementSibling !== host) anchor.insertAdjacentElement("afterend", host);

    const wanted = new Set(matches.map(item => item.spec.id));
    host.querySelectorAll("[data-pc-round-gallery-item]").forEach(node => {
      if (!wanted.has(node.getAttribute("data-pc-round-gallery-item"))) node.remove();
    });
    matches.forEach(item => {
      const button = renderButton(host, item, "pc-round-gallery-item");
      if (button !== host.lastElementChild) host.appendChild(button);
      item.source.dataset.pcRoundGallerySource = "1";
    });
  }

  function syncBrands(shell) {
    const about = shell.querySelector('.pc-sheet-canonical-about[data-hg-place-sheet-owner="about"]');
    const source = original("pcBrandsIcon");
    if (!(about instanceof HTMLElement) || !source) return;
    let host = about.querySelector(':scope > [data-pc-round-gallery-brand="1"]');
    if (source.hidden || source.getAttribute("aria-hidden") === "true") {
      if (host) host.remove();
      return;
    }

    const image = source.querySelector(":scope > img");
    const hasImage = image instanceof HTMLImageElement && !!image.getAttribute("src")
      && source.dataset.roundReady !== "false";
    // A brand without a logo retains a text entry at the end of About.
    const brands = document.getElementById("pcBrandsList");
    const hasBrands = Boolean(brands && brands.querySelector(".pc-brand-entry"));
    if (!hasImage && !hasBrands) {
      if (host) host.remove();
      return;
    }

    if (!(host instanceof HTMLElement)) {
      host = document.createElement("div");
      host.className = "pc-round-gallery-brand";
      host.setAttribute("data-pc-round-gallery-brand", "1");
    }
    if (host.parentElement !== about || host !== about.lastElementChild) about.appendChild(host);

    if (hasImage) {
      renderButton(host, {
        source, image, spec: { id: "pcBrandsIcon", label: "Brands" }
      }, "pc-round-gallery-brand-button");
      const button = host.firstElementChild;
      if (button) button.className = "pc-round-gallery-brand-button";
    } else {
      host.replaceChildren();
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pc-round-gallery-brand-link";
      button.textContent = "Se Brands";
      button.onclick = function (event) {
        event.stopPropagation();
        const current = original("pcBrandsIcon");
        if (current && !current.hidden) current.click();
      };
      host.appendChild(button);
    }
  }

  // Documentary aerial photographs, separate from existing hero/front photos.
  // Source-hosted preview pilot; original and licence are linked. No generated imagery.
  const aerialPhotos = Object.freeze({
  "birkelunden": [
    {
      "file": "Birkelunden,_Paulus_kirke_(7._september_2018).jpg",
      "dir": "6/63",
      "caption": "Birkelunden med Paulus kirke, 7. september 2018.",
      "author": "Kjetil Ree",
      "license": "3.0",
      "height": 539
    },
    {
      "file": "Birkelunden_aerial.jpg",
      "dir": "4/45",
      "caption": "Birkelunden og Grünerløkka sett fra luften, 22. juni 2010.",
      "author": "Wilhelm Joys Andersen",
      "license": "2.0",
      "height": 643
    }
  ],
  "sofienbergparken": [
    {
      "file": "Sofienbergparken_(7._september_2018).jpg",
      "dir": "d/d8",
      "caption": "Sofienbergparken sett fra luften, 7. september 2018.",
      "author": "Kjetil Ree",
      "license": "3.0",
      "height": 539
    },
    {
      "file": "Sofienberg_kirke,_Sofienbergparken_(bilde_01)_(7._september_2018).jpg",
      "dir": "6/63",
      "caption": "Sofienbergparken og Sofienberg kirke, 7. september 2018.",
      "author": "Kjetil Ree",
      "license": "3.0",
      "height": 539
    }
  ],
  "olaf_ryes_plass": [
    {
      "file": "Olaf_Ryes_plass,_Toftes_gate,_Grüners_gate_(7._september_2018).jpg",
      "dir": "5/54",
      "caption": "Olaf Ryes plass og kvartalene rundt, 7. september 2018.",
      "author": "Kjetil Ree",
      "license": "3.0",
      "height": 539
    }
  ]
});

  function syncAerialPhoto(shell, placeId) {
    let host = shell.querySelector("[data-pc-aerial-photo]");
    const photos = Object.prototype.hasOwnProperty.call(aerialPhotos, placeId) ? aerialPhotos[placeId] : [];
    const about = shell.querySelector('.pc-sheet-canonical-about[data-hg-place-sheet-owner="about"]');
    if (!photos.length || !(about instanceof HTMLElement)) {
      if (host) host.remove();
      return;
    }
    if (host && host.dataset.pcAerialPhoto === placeId && host.parentElement === about) return;
    if (host) host.remove();
    host = document.createElement("section");
    host.dataset.pcAerialPhoto = placeId;
    const heading = document.createElement("h3");
    heading.textContent = "Flyfoto";
    host.appendChild(heading);
    for (const [index, photo] of photos.entries()) {
      const filename = encodeURIComponent(photo.file);
      const original = "https://upload.wikimedia.org/wikipedia/commons/" + photo.dir + "/" + filename;
      const localBase = "bilder/places/aerial/" + placeId + "_aerial_" + String(index + 1).padStart(2, "0");
      const preview = localBase + "_preview.webp";
      const display = localBase + "_display.webp";
      const figure = document.createElement("figure");
      figure.className = "pc-aerial-photo";
      const link = document.createElement("a");
      link.href = display;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.setAttribute("aria-label", "Åpne større flyfoto");
      const img = document.createElement("img");
      img.loading = "lazy";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      img.width = 960;
      img.height = photo.height;
      img.alt = photo.caption;
      img.src = preview;
      link.append(img);
      const caption = document.createElement("figcaption");
      caption.append(document.createTextNode(photo.caption + " Foto: " + photo.author + " / "));
      const source = document.createElement("a");
      source.href = "https://commons.wikimedia.org/wiki/File:" + filename;
      source.textContent = "Wikimedia Commons";
      const license = document.createElement("a");
      license.href = "https://creativecommons.org/licenses/by-sa/" + photo.license + "/";
      license.textContent = "CC BY-SA " + photo.license;
      const originalLink = document.createElement("a");
      originalLink.href = original;
      originalLink.textContent = "Originalfoto";
      caption.append(source, document.createTextNode(" · "), license, document.createTextNode(" · "), originalLink,
        document.createTextNode(" · Nedskalert WebP-visningskopi, ikke beskåret."));
      const fallback = document.createElement("p");
      fallback.hidden = true;
      fallback.textContent = "Flyfotoet kunne ikke lastes. Åpne originalen via kildelenken.";
      img.addEventListener("error", () => { link.hidden = true; fallback.hidden = false; }, { once: true });
      figure.append(link, fallback, caption);
      host.appendChild(figure);
    }
    about.appendChild(host);
  }


  // Youngstorget is the first full-width editorial pilot. The original
  // controls remain the sole owners of popup actions and collection state.
  function syncEditorialRounds(shell) {
    const about = shell.querySelector(".pc-sheet-canonical-about");
    if (!about) return false;
    const paragraphs = Array.from(about.querySelectorAll(".hg-place-longread > p"));
    const grid = shell.querySelector(".pc-icons-quad");
    const controls = [original("pcPeopleIcon"), ...Array.from(grid?.querySelectorAll(".pc-round, .pc-collection") || [])];
    const sources = [...new Set(controls)].filter(source => source instanceof HTMLElement
      && source.id && source.id !== "pcBadgesIcon" && !source.hidden
      && source.getAttribute("aria-hidden") !== "true" && source.childElementCount > 0);
    const wanted = new Set(sources.map(source => source.id));
    shell.querySelectorAll("[data-pc-editorial-round]").forEach(slot => {
      if (!wanted.has(slot.dataset.pcEditorialRound)) slot.remove();
    });
    card.querySelectorAll("[data-pc-editorial-source]").forEach(source => {
      if (!wanted.has(source.id)) delete source.dataset.pcEditorialSource;
    });
    // Dispose of the earlier full-size gallery projections only in this pilot.
    shell.querySelectorAll("[data-pc-round-gallery-section], [data-pc-round-gallery-brand]").forEach(host => host.remove());
    sources.forEach((source, index) => {
      const id = source.id;
      const kind = source.dataset.collectionId || id;
      const label = source.getAttribute("aria-label") || source.title ||
        rounds.find(spec => spec.id === id)?.label || (id === "pcPeopleIcon" ? "Personer" : "Samling");
      const image = source.querySelector(":scope > img");
      const count = source.dataset.collectionItemCount || source.querySelector(".pc-round-count")?.textContent || "";
      const emoji = source.querySelector(".pc-round-emoji")?.textContent || "●";
      let slot = Array.from(shell.querySelectorAll("[data-pc-editorial-round]")).find(node => node.dataset.pcEditorialRound === id);
      if (!slot) {
        slot = document.createElement("div");
        slot.dataset.pcEditorialRound = id;
        slot.className = "pc-editorial-round-slot";
        slot.dataset.side = index % 2 ? "left" : "right";
        const button = document.createElement("button");
        button.type = "button";
        button.className = "pc-editorial-round-button";
        button.onclick = event => {
          event.stopPropagation();
          const current = original(id);
          if (current && !current.hidden) current.click();
        };
        slot.appendChild(button);
      }
      const signature = JSON.stringify([label, count, emoji, image?.getAttribute("src") || "", image?.alt || ""]);
      const button = slot.firstElementChild;
      if (slot.dataset.signature !== signature) {
        slot.dataset.signature = signature;
        button.replaceChildren();
        button.setAttribute("aria-label", "Åpne " + label + (count ? " · " + count : ""));
        const face = document.createElement("span");
        face.className = "pc-editorial-round-face";
        if (image?.getAttribute("src")) {
          const img = document.createElement("img");
          img.src = image.getAttribute("src");
          img.alt = image.alt || label;
          img.addEventListener("error", () => { face.textContent = emoji; }, { once: true });
          face.appendChild(img);
        } else face.textContent = emoji;
        const caption = document.createElement("span");
        caption.className = "pc-editorial-round-caption";
        caption.textContent = label + (count ? " · " + count : "");
        button.append(face, caption);
      }
      const relevant = kind === "objects" || id === "pcObjectsIcon"
        ? paragraphs.find(p => /Pioneren|fredsmonument|fysiske elementer/i.test(p.textContent))
        : id === "pcPeopleIcon" || kind === "people"
          ? paragraphs.find(p => /Jørgen Young|kjøpmann/i.test(p.textContent))
          : null;
      const spec = rounds.find(item => item.id === id);
      const section = spec && spec.section !== "about" ? sectionAnchor(shell, spec.section) : null;
      // Paragraph anchors take priority; otherwise place the item at an
      // appropriate visible section, or at a distinct point in About.
      const target = relevant || (section && !section.hidden ? section : null) || paragraphs[Math.min(index, paragraphs.length - 1)];
      if (target && slot.nextElementSibling !== target) target.insertAdjacentElement("beforebegin", slot);
      else if (!slot.isConnected) about.appendChild(slot);
      source.dataset.pcEditorialSource = "1";
    });
    card.dataset.pcEditorialRounds = "1";
    return true;
  }

  function sync() {
    const shell = card.querySelector('[data-hg-place-sheet-shell="1"]');
    const placeId = card.dataset.currentPlaceId || "";
    if (placeId !== "youngstorget") {
      delete card.dataset.pcEditorialRounds;
      card.querySelectorAll("[data-pc-editorial-source]").forEach(source => delete source.dataset.pcEditorialSource);
      card.querySelectorAll("[data-pc-editorial-round]").forEach(slot => slot.remove());
    }
    if (!card.classList.contains("is-place-sheet-direct")
        || !card.classList.contains("is-unified-place")
        || !(shell instanceof HTMLElement) || !placeId || shell.dataset.placeId !== placeId) return;

    rounds.forEach(spec => {
      const source = original(spec.id);
      if (source && !preview(spec)) delete source.dataset.pcRoundGallerySource;
    });
    if (placeId === "youngstorget" && syncEditorialRounds(shell)) {
      syncAerialPhoto(shell, placeId);
      return;
    }
    delete card.dataset.pcEditorialRounds;
    card.querySelectorAll("[data-pc-editorial-source]").forEach(source => delete source.dataset.pcEditorialSource);
    shell.querySelectorAll("[data-pc-editorial-round]").forEach(slot => slot.remove());
    sections.forEach(section => syncSection(shell, section));
    syncAerialPhoto(shell, placeId);
    syncBrands(shell);
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () {
      scheduled = false;
      sync();
    });
  }

  const observer = new MutationObserver(function (mutations) {
    // Ignore the gallery's own changes to avoid a render/observer cycle.
    if (mutations.some(mutation => {
      const node = mutation.target;
      return !(node instanceof Element)
        || !node.closest(".pc-round-gallery-section, .pc-round-gallery-brand, [data-pc-aerial-photo], [data-pc-editorial-round]");
    })) schedule();
  });
  observer.observe(card, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class", "hidden", "src", "alt",
      "data-caption", "data-image-caption", "data-credit", "data-image-credit",
      "data-round-ready", "data-current-place-id", "data-place-id", "data-collection-id", "data-collection-item-count", "aria-hidden"]
  });
  window.addEventListener("hg:place-unified-ready", schedule);
  window.addEventListener("hg:place-selected", schedule);
  schedule();
})();
