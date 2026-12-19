// @ts-nocheck
// Explicit education preview. Reuse the existing quiz engine; no credential or progress store.
(function (global) {
  'use strict';
  const params = new URLSearchParams(global.location.search);
  if (params.get('education') !== '1') return;
  const rootId = params.get('subject');
  const read = async path => {
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) throw new Error('Kunne ikke laste vurderingsregisteret');
    return response.json();
  };
  const element = (tag, value, className) => {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  };
  const stages = ['observe', 'explain', 'evaluate_evidence', 'diagnose_failure', 'decide_and_justify'];

  function verifyPackage(row, entry, pack) {
    if (!entry || entry.file !== row.file || (entry.parentSubjectId || entry.subjectId) !== rootId ||
        pack.subject_id !== row.subjectId || pack.package_kind !== 'subject_pathway' ||
        !['canonical', 'pilot_active'].includes(pack.status) ||
        !Array.isArray(pack.sets) || pack.sets.length !== row.sets.length ||
        row.certificationEnabled !== false || row.currentEngineStatusGatePass !== true) {
      throw new Error('Fagpakken samsvarer ikke med vurderingsregisteret');
    }
    const ids = new Set();
    for (const set of pack.sets) {
      const indexed = row.sets.find(x => x.id === set.set_id);
      if (!indexed || ids.has(set.set_id) || indexed.targetId !== set.targetId ||
          typeof set.title !== 'string' || !set.title.trim() ||
          set.questions?.length !== 5 || set.phase !== 'subject_pathway' ||
          set.target_kind !== 'subject_area' ||
          set.completion_rule?.minimum_correct !== 4 ||
          set.completion_rule?.source_trace_required_for_mastery !== true ||
          !stages.every((stage, i) => set.questions[i]?.pathway_stage === stage &&
            set.questions[i]?.id === indexed.questionIds[i] &&
            set.questions[i]?.categoryId === row.subjectId &&
            set.questions[i]?.targetId === set.targetId &&
            set.questions[i]?.knowledge_link_status === 'linked')) {
        throw new Error('Et fagforløp har endret identitet eller vurderingskontrakt');
      }
      ids.add(set.set_id);
    }
  }

  async function init() {
    const article = document.querySelector('.fagverk-article');
    if (!article || !rootId) return;
    const host = element('section', '', 'fagverk-ia-section');
    host.id = 'educationPractice';
    host.setAttribute('aria-labelledby', 'educationPracticeTitle');
    const heading = element('h2', 'Fagforløp og vurdering');
    heading.id = 'educationPracticeTitle';
    const back = element('a', 'Til Utdanningsuniversetet');
    back.href = 'fagverk-forside.html?education=1';
    const notice = element('p', 'Øving: 4 av 5 riktige gir bestått faktadel. Egen begrunnelse og kildevurdering kreves for mestring. Ingen sertifisering utstedes.');
    const status = element('p', 'Laster fagforløp …');
    status.setAttribute('role', 'status');
    const list = element('div', '', 'fagverk-learning-grid');
    const review = element('section');
    review.id = 'educationPracticeReview';
    review.hidden = true;
    review.setAttribute('aria-live', 'polite');
    const progress = element('section', '', 'fagverk-learning-card');
    const progressTitle = element('h3', 'Min studieprogresjon');
    const progressSummary = element('p', 'Ingen øving registrert på denne siden ennå.');
    const progressNotice = element('p', 'Denne oversikten gjelder den åpne studiesiden. Kontobundne resultater vises separat nedenfor; ingen av delene er sertifisering.');
    const history = element('ol');
    progress.append(progressTitle, progressSummary, progressNotice, history);
    const saved = element('section', '', 'fagverk-learning-card');
    const savedTitle = element('h3', 'Min lagrede studiehistorikk');
    const savedSummary = element('p', 'Kontoeierskap må verifiseres før historikken kan vises.');
    const savedNotice = element('p', 'Lokalt lagrede øvingsresultater inngår i eksisterende AHA-sikkerhetskopi. Dette er ikke en bekreftelse på skysynkronisering eller sertifisering.');
    const savedHistory = element('ol');
    saved.append(savedTitle, savedSummary, savedNotice, savedHistory);
    host.append(heading, back, notice, status, progress, list, review, saved);
    article.prepend(host);
    let busy = false;
    let pending = null;
    let nextAttempt = 0;
    let generation = 0;
    const log = global.HGLearningLog;
    const attempts = new Map();
    const cards = new Map();
    let acceptedAttempts = 0;
    async function refreshSaved() {
      const current = generation;
      if (!log?.verifyStudyOwner) return;
      const owner = await log.verifyStudyOwner();
      const entries = owner ? await log.getStudyPracticeHistory(owner) : null;
      if (current !== generation) return;
      savedHistory.replaceChildren();
      if (!entries) {
        savedSummary.textContent = 'Kontohistorikk utilgjengelig. Øving kan fortsatt gjennomføres uten varig lagring.';
        return;
      }
      const relevant = entries.filter(event => {
        const card = cards.get(event.subjectId + '::' + event.setId);
        return event.categoryId === rootId && card &&
          JSON.stringify(event.questionIds) === JSON.stringify(card.questionIds);
      });
      const best = new Map();
      for (const event of relevant) {
        const key = event.subjectId + '::' + event.setId;
        best.set(key, Math.max(best.get(key) ?? 0, event.correctCount));
      }
      savedSummary.textContent = best.size + ' av ' + cards.size + ' fagforløp øvd · ' +
        [...best.values()].filter(score => score >= 4).length + ' faktadeler bestått · ' + relevant.length + ' lagrede forsøk';
      for (const event of [...relevant].reverse()) {
        const card = cards.get(event.subjectId + '::' + event.setId);
        savedHistory.appendChild(element('li', card.title + ': ' + event.correctCount + '/5'));
      }
    }
    async function persistPractice(attempt, detail, card) {
      if (!attempt.owner || !attempt.id || !log?.recordStudyPractice) return;
      const current = generation;
      const result = await log.recordStudyPractice(attempt.owner, {
        id: attempt.id, categoryId: rootId, subjectId: detail.subjectId, setId: detail.setId,
        questionIds: card.questionIds, correctCount: detail.correct, ts: Date.now()
      });
      if (current !== generation) return;
      if (result.ok) await refreshSaved();
      else savedSummary.textContent = 'Forsøket ble ikke lagret. Resultatet finnes bare i denne åpne studiesiden.';
    }
    const reset = () => {
      generation++;
      savedHistory.replaceChildren();
      savedSummary.textContent = 'Kontoeierskap må verifiseres før historikken kan vises.';
      pending = null;
      attempts.clear();
      acceptedAttempts = 0;
      history.replaceChildren();
      review.replaceChildren();
      review.hidden = true;
      progressSummary.textContent = 'Ingen øving registrert på denne siden ennå.';
      for (const card of cards.values()) card.result.textContent = 'Ikke øvd på denne siden';
    };
    // Account change and restored pages invalidate in-memory evidence.
    global.addEventListener('aha:auth-ready', () => { reset(); void refreshSaved(); });
    global.addEventListener('historygo:aha-readback', () => { reset(); void refreshSaved(); });
    global.addEventListener('pageshow', event => { if (event.persisted) reset(); });
    global.addEventListener('storage', event => {
      if (event.key === 'historygo_cloud_owner_v1' || event.key === 'aha_profile_id' ||
          (typeof event.key === 'string' && /^sb-.*-auth-token$/.test(event.key))) reset();
    });
    global.addEventListener('hg:subjectPathwayPracticed', event => {
      const detail = event.detail;
      if (!pending || !detail || detail.subjectId !== pending.subjectId ||
          detail.setId !== pending.setId || detail.practiceAttempt !== pending.attempt || detail.masteryRecorded !== false ||
          detail.total !== 5 || !Number.isInteger(detail.correct) ||
          detail.correct < 0 || detail.correct > 5) return;
      const completedAttempt = pending;
      const key = pending.key;
      pending = null;
      const card = cards.get(key);
      if (!card) return;
      const previous = attempts.get(key);
      const best = Math.max(previous?.best ?? 0, detail.correct);
      attempts.set(key, { best, last: detail.correct });
      acceptedAttempts++;
      const passed = [...attempts.values()].filter(x => x.best >= 4).length;
      progressSummary.textContent = attempts.size + ' av ' + cards.size +
        ' fagforløp øvd · ' + passed + ' faktadeler bestått · ' + acceptedAttempts + ' forsøk';
      card.result.textContent = 'Siste: ' + detail.correct + '/5 · Beste: ' + best +
        '/5 · ' + (best >= 4 ? 'Faktadel bestått' : 'Øving gjenstår') + ' · Ingen sertifisering';
      const item = element('li', card.title + ': ' + detail.correct + '/5');
      history.prepend(item);
      void persistPractice(completedAttempt, detail, card);
    });
    try {
      const [contract, registry, manifest] = await Promise.all([
        read('data/education/education_assessment_contract_v1.json'),
        read('data/education/institution_registry_v1.json'),
        read('data/quiz/manifest.json')
      ]);
      if (contract.schema !== 'history_go_education_assessment_contract_v1' ||
          contract.activation !== 'none' || contract.policy?.certificationEnabled !== false ||
          contract.policy?.noAutomaticAward !== true || contract.policy?.newProgressStorage !== false ||
          !registry.institutions?.some(x => x.id === rootId)) throw new Error('Ugyldig vurderingskontrakt');
      const rows = contract.assessment.packages.filter(x => x.institutionId === rootId);
      if (!rows.length) {
        status.textContent = 'Ingen felles fagforløp er registrert her ennå. Andre fagtester kan finnes.';
        return;
      }
      const packages = await Promise.all(rows.map(async row => {
        const entry = manifest.subjectPackages?.find(x => x.subjectId === row.subjectId &&
          x.status === 'active' && x.packageKind === 'subject_pathway');
        if (!entry || entry.file !== row.file || !/^data\/quiz\/[a-z_]+\/[a-z0-9_]+\.json$/.test(entry.file)) {
          throw new Error('Fagpakken er ikke registrert som aktiv');
        }
        const pack = await read(entry.file);
        verifyPackage(row, entry, pack);
        return { row, pack };
      }));
      if (typeof global.QuizEngine?.startSubjectPathway !== 'function') throw new Error('Quizmotoren er ikke tilgjengelig');
      let total = 0;
      for (const { row, pack } of packages) {
        for (const set of pack.sets) {
          const card = element('article', '', 'fagverk-learning-card');
          const title = element('h3', set.title);
          const detail = element('p', (row.subjectId === 'teknologi' ? 'Teknologi · ' : '') + '5 flervalg · fagøving');
          const key = row.subjectId + '::' + set.set_id;
          const result = element('p', 'Ikke øvd på denne siden');
          cards.set(key, { result, title: set.title, questionIds: set.questions.map(question => question.id) });
          const button = element('button', 'Start fagforløp');
          button.type = 'button';
          button.setAttribute('aria-label', 'Start fagforløp: ' + set.title);
          button.addEventListener('click', async () => {
            if (busy || button.disabled) return;
            busy = true;
            const attempt = ++nextAttempt;
            pending = { key, subjectId: row.subjectId, setId: set.set_id, attempt, owner: null, id: null };
            button.disabled = true;
            status.textContent = 'Åpner ' + set.title + ' …';
            try {
              if (log?.verifyStudyOwner) {
                const current = generation;
                const owner = await log.verifyStudyOwner();
                if (current !== generation || pending?.attempt !== attempt) return;
                pending.owner = owner;
                pending.id = owner && global.crypto?.randomUUID ? global.crypto.randomUUID() : null;
              }
              const started = await global.QuizEngine.startSubjectPathway(row.subjectId, set.set_id, review.id, attempt);
              if (!started) pending = null;
              status.textContent = started ? 'Fagforløpet er åpnet. Resultatet er øving, ikke sertifisering.' : 'Fagforløpet kunne ikke åpnes.';
            } catch {
              pending = null;
              status.textContent = 'Fagforløpet kunne ikke åpnes.';
            } finally {
              busy = false;
              button.disabled = false;
            }
          });
          card.append(title, detail, result, button);
          list.appendChild(card);
          total++;
        }
      }
      status.textContent = total + ' fagforløp · ' + total * 5 + ' flervalgsoppgaver';
      void refreshSaved();
    } catch (error) {
      list.replaceChildren();
      cards.clear();
      reset();
      status.textContent = 'Vurderingsoversikten kunne ikke lastes: ' + error.message;
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})(window);
