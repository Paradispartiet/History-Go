// @ts-nocheck
(function installFagverkPortal(global) {
  'use strict';

  const PORTAL_URL = 'data/fagverk/fagverk_portal.json';
  const CONTRACT_URL = 'data/categories/category_contract.json';
  const text = (value) => String(value == null ? '' : value).trim();
  const esc = (value) => String(value == null ? '' : value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
  const fetchJson = async (url) => {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    return response.json();
  };

  function meritPoints(id) {
    try {
      const map = JSON.parse(localStorage.getItem('merits_by_category') || '{}');
      return Number(map?.[id]?.points || 0);
    } catch {
      return 0;
    }
  }

  function currentTier(badge, points) {
    const tiers = Array.isArray(badge?.tiers) ? badge.tiers : [];
    let label = 'Nybegynner';
    for (const tier of tiers) if (points >= Number(tier?.threshold || 0)) label = text(tier?.label) || label;
    return label;
  }

  async function badgeData(id) {
    try {
      return await fetchJson(`data/badges/${encodeURIComponent(id)}.json`);
    } catch {
      return { id, name: '', description: '', icon: '◆', image: '' };
    }
  }

  // Explicit read-only preview: no new learning state or credential grants.
  function educationIndex(registry, preview, ids) {
    if (registry.schema !== 'history_go_education_institutions_v1' ||
        preview.schema !== 'history_go_education_portal_preview_v1' ||
        preview.status !== 'preview_only' ||
        preview.policy?.certificationEnabled !== false ||
        preview.policy?.externalResourceLinksEnabled !== false ||
        preview.policy?.newProgressStorage !== false) {
      throw new Error('Ugyldig institusjonskontrakt');
    }
    const roots = registry.institutions || [];
    const inventory = preview.institutions || [];
    const byId = new Map(roots.map(root => [root.id, root]));
    const byInventory = new Map(inventory.map(row => [row.institutionId, row]));
    if (roots.length !== ids.length || inventory.length !== ids.length ||
        byId.size !== ids.length || byInventory.size !== ids.length ||
        ids.some(id => !byId.has(id) || !byInventory.has(id) ||
          byId.get(id).subjectId !== id || !text(byId.get(id).name))) {
      throw new Error('Institusjonsregisteret samsvarer ikke med fagene');
    }
    return new Map(ids.map(id => [id, { ...byId.get(id), scope: byInventory.get(id).scope }]));
  }

  function assessmentIndex(contract, institutions) {
    if (contract.schema !== 'history_go_education_assessment_contract_v1' ||
        contract.status !== 'draft_contract' || contract.activation !== 'none' ||
        contract.policy?.certificationEnabled !== false ||
        contract.policy?.noAutomaticAward !== true ||
        contract.policy?.newProgressStorage !== false) {
      throw new Error('Ugyldig vurderingskontrakt');
    }
    const rows = contract.assessment?.packages;
    const levels = contract.proposedLevels;
    if (!Array.isArray(rows) || !Array.isArray(levels) ||
        levels.map(level => level.id).join(',') !== 'foundation,applied,advanced' ||
        levels.some(level => !text(level.label))) throw new Error('Ugyldig vurderingsoversikt');
    const seen = new Set();
    const setIds = new Set();
    const questionIds = new Set();
    for (const row of rows) {
      if (!institutions.has(row.institutionId) || !text(row.subjectId) || seen.has(row.subjectId) ||
          row.certificationEnabled !== false || typeof row.currentEngineStatusGatePass !== 'boolean' ||
          !Array.isArray(row.sets) || !row.sets.length ||
          !Number.isInteger(row.questionCount) || row.questionCount !== row.sets.length * 5) {
        throw new Error('Ugyldig fagforløpsregistrering');
      }
      seen.add(row.subjectId);
      for (const set of row.sets) {
        if (!text(set.id) || setIds.has(set.id) || !Array.isArray(set.questionIds) ||
            set.questionIds.length !== 5) throw new Error('Ugyldig vurderingssett');
        setIds.add(set.id);
        for (const id of set.questionIds) {
          if (!text(id) || questionIds.has(id)) throw new Error('Duplikat i vurderingsregisteret');
          questionIds.add(id);
        }
      }
      const root = institutions.get(row.institutionId);
      (root.assessments ||= []).push(row);
    }
    return { rows, levels };
  }

  function assessmentDetails(institution) {
    const rows = institution.assessments || [];
    if (institution.id === 'psykologi') return '<p class="fagverk-portal-card-meta">Psykoakademiet: selvstendig faglig vurderingsprogram; ingen resultatoverføring.</p><a class="fagverk-portal-compat" href="fagverk.html?subject=psykologi&amp;psykoReference=1#educationPsykoReference">Se vurderingsprogram →</a>';
    if (!rows.length) return '<p class="fagverk-portal-card-meta">Felles fagforløp: ikke registrert i vurderingsoversikten. Andre tester kan finnes.</p>' + (['helse','utdanning'].includes(institution.id) ? '<a class="fagverk-portal-compat" href="fagverk.html?subject=' + encodeURIComponent(institution.id) + '&amp;chapterPractice=1#educationChapterPractice">Kapitteltester →</a>' : '');
    return rows.map(row => {
      const specialization = row.subjectId !== row.institutionId ? 'Teknologi (spesialisering): ' : '';
      const status = row.currentEngineStatusGatePass ? 'Statusport bestått; oppstart ikke nettleserverifisert' : 'Oppstart blokkert av pakkestatus';
      return '<p class="fagverk-portal-card-meta">' + esc(specialization + row.sets.length + ' fagforløp · ' + row.questionCount + ' flervalg · ' + status) + '</p>' + (row.currentEngineStatusGatePass ? '<a class="fagverk-portal-compat" href="fagverk.html?subject=' + encodeURIComponent(institution.id) + '&amp;education=1#educationPractice">Velg fagforløp →</a>' : '');
    }).join('');
  }

  function applyEducationHeading(assessment) {
    document.title = 'Utdanningsuniverset – History Go (forhåndsvisning)';
    const hero = document.querySelector('.fagverk-portal-hero');
    hero.querySelector('.fagverk-kicker').textContent = 'Forhåndsvisning · institusjoner';
    const heading = hero.querySelector('h1');
    heading.textContent = 'Utdanningsuniverset';
    heading.style.maxWidth = '100%';
    heading.style.fontSize = 'clamp(1.75rem, 6vw, 4.5rem)';
    heading.style.overflowWrap = 'anywhere';
    heading.style.lineHeight = '1.1';
    hero.querySelector('.fagverk-portal-lead').textContent =
      'Utforsk institusjonene og åpne eksisterende fag og lærestoff. Kartlegging er ikke en fullført utdanning. Sertifisering og eksterne praksisressurser er ikke aktivert.';
    document.getElementById('fagverkPortalTitle').textContent = 'Velg institusjon';
    document.querySelector('.fagverk-portal-section-head .fagverk-kicker').textContent = 'Alle institusjoner';
    const back = document.createElement('a');
    back.className = 'fagverk-portal-compat';
    back.href = 'fagverk-forside.html';
    back.textContent = 'Til ordinær fagoversikt';
    hero.appendChild(back);
    const summary = document.createElement('section');
    summary.className = 'fagverk-portal-role-grid';
    const sets = assessment.rows.reduce((n, row) => n + row.sets.length, 0);
    const questions = assessment.rows.reduce((n, row) => n + row.questionCount, 0);
    const eligible = assessment.rows.filter(row => row.currentEngineStatusGatePass).reduce((n, row) => n + row.sets.length, 0);
    summary.innerHTML = '<article><h2>Fagforløp</h2><p>' + sets + ' registrerte sett · ' + questions + ' flervalgsoppgaver. ' + eligible + ' sett passerer statusporten; ' + (sets - eligible) + ' er blokkert av pakkestatus. Ingen full mestring er dokumentert her.</p></article>' +
      '<article><h2>Foreslått kompetansestige</h2><p>' + assessment.levels.map(level => esc(level.label)).join(' → ') + '. Sertifisering er ikke aktivert.</p></article>';
    hero.appendChild(summary);
    const student = document.createElement('a');
    student.className = 'fagverk-portal-compat';
    student.href = 'emner.html?education=1#educationStudentProfile';
    student.textContent = 'Min studieprofil →';
    hero.appendChild(student);
  }

  function cardHtml(item, label, badge, institution = null) {
    const id = text(item.id);
    const points = meritPoints(id);
    const tier = currentTier(badge, points);
    const name = text(badge?.name) || text(label) || id;
    const description = text(badge?.description) || `Fagområde i History Go: ${name}.`;
    const heading = institution ? text(institution.name) : name;
    const children = institution && Array.isArray(institution.children) ? institution.children : [];
    const institutionDetails = institution ? `<p class="fagverk-portal-card-meta">Fag: ${esc(name)} · ${institution.scope === 'football_school_only' ? 'Fotballskolen kartlagt; øvrige idrettsfag gjenstår' : 'Fagressurser kartlagt'}</p>${children.length ? `<p class="fagverk-portal-card-meta">Underinstitusjoner: ${children.map(child => esc(child.name)).join(' · ')}</p>` : ''}` : '';
    const image = text(badge?.image);
    const icon = text(badge?.icon) || '◆';
    const subjectPage = text(item.subjectPage);
    const subjectReady = text(item.subjectStatus) === 'materialized' && Boolean(subjectPage);
    const badgePage = text(item.badgePage);
    const integratedBadgeRoute = subjectReady && badgePage === `${subjectPage}#fagverkIaProgresjon`;

    const subjectAction = subjectReady
      ? `<a class="fagverk-portal-action is-primary" href="${esc(subjectPage)}"><strong>Åpne faget →</strong><small>Emner, lærestoff, utforsk og progresjon</small></a>`
      : '<span class="fagverk-portal-action is-pending" aria-disabled="true"><strong>Faget bygges →</strong><small>Fagsiden er ikke materialisert ennå</small></span>';
    const badgeCompatibility = badgePage && !integratedBadgeRoute
      ? `<a class="fagverk-portal-compat" href="${esc(badgePage)}">Åpne eksisterende merkevisning</a>`
      : '';
    const activeUnderbadgeCount = Object.keys(badge?.subBadgeImages || {}).length;
    const underbadgeAction = subjectReady && activeUnderbadgeCount
      ? `<a class="fagverk-portal-compat" href="${esc(subjectPage)}#fagverkIaProgresjon">Vis ${activeUnderbadgeCount} undermerker</a>`
      : '';

    return `<article id="fag-${esc(id)}" class="fagverk-portal-card" data-subject="${esc(id)}">
      <div class="fagverk-portal-card-head">
        <div class="fagverk-portal-badge">${image ? `<img src="${esc(image)}" alt="">` : `<span aria-hidden="true">${esc(icon)}</span>`}</div>
        <div><h3>${esc(heading)}</h3><div class="fagverk-portal-card-meta">${points} poeng · ${esc(tier)}${institution ? ' · Fagprogresjon' : ''}</div></div>
      </div>
      ${institutionDetails}${institution ? assessmentDetails(institution) : ''}<p class="fagverk-portal-card-description">${esc(description)}</p>
      <div class="fagverk-portal-actions">${subjectAction}${underbadgeAction}${badgeCompatibility}</div>
    </article>`;
  }

  // The published portal keeps its original image URLs. Only a loopback
  // session with explicit opt-in may use the verified music pilot.
  function bindPortalBadgeImage(img) {
    const path = img.getAttribute('src');
    const location = global.location;
    if (path !== 'bilder/merker/musikk-brodert-v1.webp' || !location ||
        !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ||
        new URLSearchParams(location.search).get('r2pilot') !== '1') {
      img.addEventListener('error', () => { img.hidden = true; }, { once: true });
      return;
    }
    // Only hide after a local failure, not when R2 fails and falls back.
    img.addEventListener('error', () => {
      if (img.getAttribute('src') === path) img.hidden = true;
    });
    void Promise.all([
      import(new URL('js/core/r2-media-pilot.mjs', document.baseURI).href),
      fetchJson('docs/R2_MEDIA_VERIFIED_PILOT.json')
    ]).then(([pilot, manifest]) => {
      if (!img.isConnected || img.getAttribute('src') !== path) return;
      const plan = pilot.resolvePilotImage(path, manifest, { enabled: true });
      if (!plan.fallback) return;
      img.addEventListener('load', () => { img.hidden = false; });
      pilot.loadPilotImage(img, plan);
    }).catch(() => {});
  }

  async function init() {
    const loading = document.getElementById('fagverkPortalLoading');
    const grid = document.getElementById('fagverkPortalGrid');
    const error = document.getElementById('fagverkPortalError');
    try {
      const [portal, contract] = await Promise.all([fetchJson(PORTAL_URL), fetchJson(CONTRACT_URL)]);
      const byId = new Map((portal.categories || []).map((item) => [text(item.id), item]));
      const ids = Array.isArray(contract.fagSubjects) ? contract.fagSubjects : [];
      const missing = ids.filter((id) => !byId.has(text(id)));
      if (missing.length) throw new Error(`Portalregisteret mangler: ${missing.join(', ')}`);
      const previewRequested = new URLSearchParams(global.location.search).get('education') === '1';
      let institutions = null;
      if (previewRequested) {
        const [registry, preview, assessment] = await Promise.all([
          fetchJson('data/education/institution_registry_v1.json'),
          fetchJson('data/education/education_portal_preview_v1.json'),
          fetchJson('data/education/education_assessment_contract_v1.json')
        ]);
        institutions = educationIndex(registry, preview, ids);
        applyEducationHeading(assessmentIndex(assessment, institutions));
      }
      const rows = await Promise.all(ids.map(async (id) => {
        const item = byId.get(text(id));
        const badge = await badgeData(text(id));
        return cardHtml(item, contract.labels?.[id], badge, institutions?.get(id) || null);
      }));
      grid.innerHTML = rows.join('');
      grid.querySelectorAll('img').forEach(bindPortalBadgeImage);
      loading.hidden = true;
      grid.hidden = false;
      error.hidden = true;
    } catch (err) {
      loading.hidden = true;
      grid.hidden = true;
      error.hidden = false;
      error.textContent = `Fagverkforsiden kunne ikke lastes: ${err.message}`;
      if (new URLSearchParams(global.location.search).get('education') === '1') {
        const back = document.createElement('a');
        back.href = 'fagverk-forside.html';
        back.textContent = ' Til ordinær fagoversikt';
        error.appendChild(back);
      }
      console.error('[fagverk-portal]', err);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})(window);
