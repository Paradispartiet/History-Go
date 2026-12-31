/* Place Sheet: show the complete image behind each visual round at its
   editorial section. Keep the original round in the DOM: it owns the popup
   action and is reused when the player switches places (including Micro). */
(function () {
  "use strict";

  const card = document.getElementById("placeCard");
  if (!card) return;

  // Preserve the canonical People and Badges actions. People also receives
  // contextual group rounds; other collections retain their editorial galleries.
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
    if (!source || inlineSource(source) || source.hidden || source.getAttribute("aria-hidden") === "true") return null;
    const image = source.querySelector(":scope > img");
    if (!(image instanceof HTMLImageElement) || !image.getAttribute("src")
        || source.dataset.roundReady === "false") return null;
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
    if (section === "about") return shell.querySelector(".pc-sheet-explore-grid") ||
      shell.querySelector('[data-hg-place-sheet-section="about"]');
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
    matches.forEach((item, index) => {
      const button = renderButton(host, item, "pc-round-gallery-item");
      if (button !== host.children[index]) host.insertBefore(button, host.children[index]);
      item.source.dataset.pcRoundGallerySource = "1";
    });
  }

  function syncBrands(shell) {
    const about = shell.querySelector('.pc-sheet-canonical-about[data-hg-place-sheet-owner="about"]');
    const source = original("pcBrandsIcon");
    if (!(about instanceof HTMLElement) || !source) return;
    let host = about.querySelector(':scope > [data-pc-round-gallery-brand="1"]');
    if (inlineSource(source) || source.hidden || source.getAttribute("aria-hidden") === "true") {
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
      if (host.querySelector(".pc-round-gallery-brand-link")) return;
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


  // Contextual People rounds are views of the existing, place-linked popup.
  // Do not duplicate the registry or replace its canonical click handlers.
  function peopleRows() {
    const seen = new Set();
    return Array.from(original("pcPeopleList")?.querySelectorAll("button[data-person]") || []).flatMap(button => {
      const id = String(button.dataset.person || "").trim();
      const name = String(button.querySelector(".pc-person-name")?.textContent || "").trim();
      if (!id || !name || seen.has(id)) return [];
      seen.add(id);
      const image = button.querySelector("img");
      return [{
        id, name,
        description: String(button.querySelector(".pc-person-desc")?.textContent || "").trim(),
        year: String(button.querySelector(".pc-person-year")?.textContent || "").trim(),
        image: image?.getAttribute("src") || "",
        alt: image?.alt || name,
        illustration: Boolean(button.querySelector(".pc-person-image-kind"))
      }];
    });
  }

  function recordedCentury(value) {
    // The registry's displayed year may be a lifetime or another recorded
    // date. Never present it as the year of the person's link to the place.
    const match = String(value || "").match(/^(\d{4})(?:\s*[-–—]\s*(?:\d{4})?)?$/);
    if (!match) return null;
    const year = Number(match[1]);
    return year >= 1000 && year <= 2099 ? Math.floor(year / 100) * 100 : null;
  }

  function buildPeopleGroups(rows, place) {
    const byId = new Map(rows.map(row => [row.id, row]));
    const used = new Set();
    const groups = [];
    for (const entry of Array.isArray(place?.people_groups) ? place.people_groups : []) {
      const title = typeof entry?.title === "string" ? entry.title.trim() : "";
      if (!title || !Array.isArray(entry.person_ids)) continue;
      const members = Array.from(new Set(entry.person_ids)).filter(id => byId.has(id)).map(id => byId.get(id));
      members.forEach(row => used.add(row.id));
      if (members.length) groups.push({
        title, members, section: sections.includes(entry.section) ? entry.section : "history",
        // A curated group is ordered editorially. Do not let photo availability
        // promote an unrelated or less relevant member to its cover.
        representative: members.find(row => row.id === entry.representative_person_id) || members[0]
      });
    }
    const buckets = new Map();
    rows.filter(row => !used.has(row.id)).forEach(row => {
      const key = recordedCentury(row.year);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(row);
    });
    const ordered = Array.from(buckets.entries()).sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity));
    ordered.forEach(([century, members], index) => {
      const title = century === null
        ? (groups.length || ordered.length > 1 ? "Andre personer knyttet til stedet" : "Personer knyttet til stedet")
        : "Registrerte årstall: " + century + "–" + (century + 99);
      // An uncurated grouping describes the registry, not the surrounding
      // historical text. The first group is a compact introduction.
      const section = !groups.length && index === 0 ? "about" : "history";
      groups.push({ title, members, section, representative: members[0] });
    });
    return groups;
  }

  function peoplePortrait(row, className) {
    const circle = document.createElement("span");
    circle.className = className;
    const fallback = document.createElement("span");
    fallback.textContent = row.name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0] || "").join("");
    fallback.setAttribute("aria-hidden", "true");
    circle.appendChild(fallback);
    if (row.image) {
      const image = document.createElement("img");
      image.alt = row.alt;
      image.loading = "lazy";
      image.decoding = "async";
      image.addEventListener("error", () => { image.remove(); fallback.hidden = false; }, { once: true });
      fallback.hidden = true;
      image.src = row.image;
      circle.appendChild(image);
    }
    return circle;
  }

  function openPeopleGroup(group, placeId) {
    if (card.dataset.currentPlaceId !== placeId) return;
    const source = original("pcPeopleList");
    const byId = new Map();
    for (const button of source?.querySelectorAll("button[data-person]") || []) {
      if (!byId.has(button.dataset.person)) byId.set(button.dataset.person, button);
    }
    // Reuse the canonical list rows and popup handler, including the full
    // person descriptions, portraits and PersonCard navigation.
    const html = group.members.map(row => byId.get(row.id)?.outerHTML || "").join("");
    if (!html || typeof window.showPlaceCardRoundPopup !== "function") return;
    window.showPlaceCardRoundPopup({
      title: group.title, subtitle: original("pcTitle")?.textContent?.trim() || "",
      html, kind: "people"
    });
  }

  function renderPeopleGroup(group, placeId) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pc-people-context-group";
    button.setAttribute("aria-haspopup", "dialog");
    const representative = group.representative || group.members[0];
    button.setAttribute("aria-label", representative.name + " – åpne " + group.title +
      " (" + group.members.length + " personer)");
    button.appendChild(peoplePortrait(representative, "pc-people-context-cover"));
    const copy = document.createElement("span");
    copy.className = "pc-people-context-title";
    const name = document.createElement("strong");
    name.className = "pc-people-context-name";
    name.textContent = representative.name;
    copy.appendChild(name);
    if (representative.description) {
      const description = document.createElement("span");
      description.className = "pc-people-context-description";
      description.textContent = representative.description;
      copy.appendChild(description);
    } else if (representative.year) {
      const year = document.createElement("span");
      year.className = "pc-people-context-description";
      year.textContent = representative.year;
      copy.appendChild(year);
    }
    if (representative.illustration) {
      const note = document.createElement("small");
      note.textContent = "Illustrasjon";
      copy.appendChild(note);
    }
    button.appendChild(copy);
    button.onclick = event => {
      event.stopPropagation();
      if (button.isConnected) openPeopleGroup(group, placeId);
    };
    return button;
  }

  function reconcilePeopleGroups(host, selected, placeId) {
    const existing = new Map(Array.from(host.querySelectorAll(":scope > .pc-people-context-group"),
      node => [node.dataset.peopleGroupKey, node]));
    for (const [index, group] of selected.entries()) {
      const key = JSON.stringify([placeId, group.title, group.members.map(row => row.id)]);
      const signature = JSON.stringify(group);
      let node = existing.get(key);
      if (!node) {
        node = renderPeopleGroup(group, placeId);
        node.dataset.peopleGroupKey = key;
      } else if (node.dataset.peopleGroupSignature !== signature) {
        // Keep the same element and focus as images or descriptions hydrate.
        const replacement = renderPeopleGroup(group, placeId);
        node.replaceChildren(...replacement.childNodes);
        node.setAttribute("aria-label", replacement.getAttribute("aria-label"));
        node.onclick = event => {
          event.stopPropagation();
          if (node.isConnected) openPeopleGroup(group, placeId);
        };
      }
      node.dataset.peopleGroupSignature = signature;
      existing.delete(key);
      if (host.children[index] !== node) host.insertBefore(node, host.children[index] || null);
    }
    existing.forEach(node => node.remove());
  }

  function syncPeopleGroups(shell, placeId) {
    const rows = peopleRows();
    let opened = null;
    try { opened = window.HGPlaceOpen?.getPlace?.(placeId); } catch { /* Use the place registry. */ }
    const place = String(opened?.id || "") === placeId && Array.isArray(opened.people_groups)
      ? opened : Array.isArray(window.PLACES) ? window.PLACES.find(p => String(p?.id || "") === placeId) : null;
    const groups = buildPeopleGroups(rows, place);
    const bySection = new Map();
    for (const group of groups) {
      const section = [group.section, "about", "history", ...sections]
        .find(candidate => sectionAnchor(shell, candidate));
      if (!section) continue;
      if (!bySection.has(section)) bySection.set(section, []);
      bySection.get(section).push(group);
    }
    for (const section of sections) {
      const existing = Array.from(shell.querySelectorAll("[data-pc-people-context-section]"))
        .find(node => node.dataset.pcPeopleContextSection === section);
      const anchor = sectionAnchor(shell, section);
      const selected = bySection.get(section);
      if (!anchor || !selected?.length) {
        existing?.remove();
        continue;
      }
      const gallery = anchor.nextElementSibling?.dataset.pcRoundGallerySection === section
        ? anchor.nextElementSibling : anchor;
      const host = existing || document.createElement("div");
      host.className = "pc-people-context-host";
      host.dataset.pcPeopleContextSection = section;
      const signature = JSON.stringify([placeId, selected]);
      if (host.dataset.peopleContextSignature !== signature) {
        reconcilePeopleGroups(host, selected, placeId);
        host.dataset.peopleContextSignature = signature;
      }
      if (gallery.nextElementSibling !== host) gallery.insertAdjacentElement("afterend", host);
    }
  }

  // Live collection controls stay with their owner. The reading surface gets
  // one keyboard-accessible action per collection, including icon-only ones.
  const topics = {
    people: /grunnlegger|kjøpmann|arkitekt|kunstner|forfatter|banksjef|skuespiller|komponist|tegnet av/i,
    objects: /monument|skulptur|statue|fontene|gjenstand|minnesmerke|minneplakett|inventar|instrument|maleri/i,
    structures: /oppsynsmannsbolig|tårn|fasade|\bbygning|\banlegg|arkitektur|konstruksjon|oppført|bygget|bygd/i,
    brands: /foretak|bedrift|butikk|selskap|restaurant|bryggeri|merkevare|virksomhet/i,
    historical_events: /hendelse|demonstrasjon|streik|opprør|krig|okkupasjon|frigjøring/i,
    productions: /produksjon|forestilling|premiere|utgivelse|konsert|utstilling|repertoar/i,
    competitions: /kampen|mesterskap|konkurranse|finale|turnering/i,
    map: /kart|terreng|landskap|utsikt/i,
    destinations: /stien|turmål|rute|vandring|stier/i,
    flora: /plante|blomst|trær|vegetasjon|skog/i,
    fauna: /fugl|dyre|insekt|fisk|pattedyr/i
  };

  function inlineSource(source) {
    return source && source.id !== "pcBadgesIcon" && (source.dataset.collectionId ||
      source.id === "pcObjectsIcon" || source.id === "pcCategoryCollectionIcon");
  }

  function syncInline(shell, placeId) {
    const about = shell.querySelector(".pc-sheet-canonical-about");
    const paragraphs = Array.from(about?.querySelectorAll(".hg-place-longread > p:not([hidden])") || []);
    const sections = Array.from(shell.querySelectorAll(":scope > [data-hg-place-sheet-section]:not([hidden])"))
      .filter(node => !["about", "sources"].includes(node.dataset.hgPlaceSheetSection));
    const sources = Array.from(card.querySelectorAll(".pc-icons-quad > .pc-round, .pc-title-row > #pcPeopleIcon"))
      .filter(node => node.id !== "pcPeopleIcon" && about && node instanceof HTMLElement && inlineSource(node) && !node.hidden && node.getAttribute("aria-hidden") !== "true"
        && (node.dataset.collectionItemCount !== "0" || node.dataset.collectionId === "map")
        && node.querySelector("img[src], .pc-round-emoji"));
    const existing = new Map(Array.from(card.querySelectorAll("[data-pc-editorial-round]"),
      slot => [slot.dataset.pcEditorialRound, slot]));
    const targets = new Map();
    const used = new Set();
    function assign(source, anchor) {
      if (!anchor) return;
      targets.set(source, anchor);
      used.add(anchor);
    }
    // Reserve strong matches before spreading unmatched controls. Avoid
    // assigning two collections to a single paragraph on a long article.
    for (const source of sources) {
      const topic = topics[source.dataset.collectionId];
      if (!topic) continue;
      assign(source, paragraphs.find(p => !used.has(p) && topic.test(p.textContent)));
    }
    for (const [index, source] of sources.entries()) {
      if (targets.has(source)) continue;
      const preferred = Math.floor((index + 1) * paragraphs.length / (sources.length + 1));
      const available = paragraphs.filter(p => !used.has(p));
      const nearest = available.sort((a, b) =>
        Math.abs(paragraphs.indexOf(a) - preferred) - Math.abs(paragraphs.indexOf(b) - preferred))[0];
      const section = sections.find(node => !used.has(node) && node.matches(".pc-sheet-history, .pc-sheet-stories"));
      assign(source, nearest || section || sections.find(node => !used.has(node)) || about);
    }

    const placed = new Set();
    const peopleSource = original("pcPeopleIcon");
    if (peopleSource && shell.querySelector(".pc-people-context-group")) placed.add(peopleSource);
    // Insert in reverse order for stable adjacency on description-only cards.
    const next = new Map();
    for (const source of sources.reverse()) {
      const id = source.id;
      const target = targets.get(source);
      const label = source.getAttribute("aria-label") || source.getAttribute("title") || rounds.find(spec => spec.id === id)?.label || "Samling";
      const count = Number(source.dataset.collectionItemCount || source.querySelector(".pc-round-count")?.textContent);
      const caption = label + (count > 0 ? " · " + count : "");
      const image = source.querySelector(":scope > img");
      const src = image?.getAttribute("src") || "";
      const alt = image?.getAttribute("alt") || label;
      const emoji = source.querySelector(".pc-round-emoji")?.textContent || "";
      const disclosure = source.querySelector(".pc-object-preview-disclosure")?.textContent || "";
      const signature = JSON.stringify([placeId, caption, src, alt, emoji, disclosure]);
      let slot = existing.get(id);
      if (!slot) {
        slot = document.createElement("div");
        slot.className = "pc-editorial-round-slot";
        slot.dataset.pcEditorialRound = id;
      }
      existing.delete(id);
      slot.dataset.shape = source.dataset.collectionShape || "rectangle";
      if (slot.dataset.signature !== signature) {
        slot.dataset.signature = signature;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "pc-editorial-round-button";
        button.setAttribute("aria-label", "Åpne " + caption);
        button.onclick = event => {
          event.stopPropagation();
          const current = original(id);
          if (card.dataset.currentPlaceId === placeId && current && !current.hidden
              && current.getAttribute("aria-hidden") !== "true") current.click();
        };
        if (src) {
          const photo = document.createElement("img");
          photo.alt = alt;
          photo.src = src;
          photo.addEventListener("error", () => photo.remove(), { once: true });
          button.append(photo);
        } else {
          const symbol = document.createElement("span");
          symbol.setAttribute("aria-hidden", "true");
          symbol.textContent = emoji;
          button.append(symbol);
        }
        const text = document.createElement("span");
        text.textContent = [caption, disclosure].filter(Boolean).join(" · ");
        button.append(text);
        slot.replaceChildren(button);
      }
      // Metadata can arrive separately from the thumbnail. Keep focus and
      // the existing zoom action intact while updating the same photo.
      const photo = slot.querySelector("img");
      if (photo && image) {
        const description = image.dataset.caption || source.dataset.imageCaption || alt;
        const credit = image.dataset.credit || image.dataset.imageCredit || source.dataset.imageCredit || source.dataset.credit || "";
        const fullSrc = image.dataset.fullSrc || image.dataset.fullImage || "";
        if (photo.dataset.caption !== description) photo.dataset.caption = description;
        if (photo.dataset.credit !== credit) photo.dataset.credit = credit;
        if (photo.dataset.fullSrc !== fullSrc) photo.dataset.fullSrc = fullSrc;
      }
      const parent = target === about ? about : target.parentElement;
      const before = next.get(target) || (target === about
        ? about.querySelector(":scope > [data-pc-aerial-photo], :scope > [data-pc-round-gallery-brand]") : target);
      if (slot.parentElement !== parent || slot.nextElementSibling !== before) parent.insertBefore(slot, before);
      next.set(target, slot);
      placed.add(source);
    }
    existing.forEach(slot => slot.remove());
    shell.querySelectorAll("[data-pc-editorial-round]").forEach((slot, index) => {
      slot.dataset.side = index % 2 ? "left" : "right";
    });
    card.querySelectorAll("[data-pc-editorial-source]").forEach(node => {
      if (!placed.has(node)) delete node.dataset.pcEditorialSource;
    });
    placed.forEach(node => { node.dataset.pcEditorialSource = "1"; });
    card.dataset.pcEditorialRounds = "1";
  }

  function sync() {
    const shell = card.querySelector('[data-hg-place-sheet-shell="1"]');
    const placeId = card.dataset.currentPlaceId || "";
    if (!card.classList.contains("is-place-sheet-direct")
        || !card.classList.contains("is-unified-place")
        || !(shell instanceof HTMLElement) || !placeId || shell.dataset.placeId !== placeId) {
      delete card.dataset.pcEditorialRounds;
      card.querySelectorAll("[data-pc-editorial-source]").forEach(node => delete node.dataset.pcEditorialSource);
      card.querySelectorAll("[data-pc-editorial-round], [data-pc-people-context-section]").forEach(host => host.remove());
      return;
    }

    rounds.forEach(spec => {
      const source = original(spec.id);
      if (source && !preview(spec)) delete source.dataset.pcRoundGallerySource;
    });
    sections.forEach(section => syncSection(shell, section));
    syncAerialPhoto(shell, placeId);
    syncBrands(shell);
    syncPeopleGroups(shell, placeId);
    syncInline(shell, placeId);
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
        || !node.closest(".pc-round-gallery-section, .pc-round-gallery-brand, [data-pc-aerial-photo], .pc-people-context-host, [data-pc-editorial-round]");
    })) schedule();
  });
  observer.observe(card, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class", "hidden", "src", "alt",
      "data-caption", "data-image-caption", "data-credit", "data-image-credit", "data-full-src", "data-full-image",
      "data-collection-item-count", "aria-hidden", "aria-label", "data-round-ready", "data-current-place-id", "data-place-id", "data-collection-id", "data-person"]
  });
  window.addEventListener("hg:place-sheet-mounted", function (event) {
    const placeId = card.dataset.currentPlaceId;
    const shell = card.querySelector('[data-hg-place-sheet-shell="1"]');
    if (event.detail?.placeId === placeId && shell instanceof HTMLElement &&
        shell.dataset.placeId === placeId && card.classList.contains("is-place-sheet-direct") &&
        card.classList.contains("is-unified-place")) { syncPeopleGroups(shell, placeId); syncInline(shell, placeId); }
    schedule();
  });
  window.addEventListener("hg:langchange", schedule);
  window.addEventListener("hg:place-unified-ready", schedule);
  window.addEventListener("hg:place-selected", schedule);
  schedule();
})();
