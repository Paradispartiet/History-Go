// @ts-nocheck
(function(){
  'use strict';

  const root = typeof window !== 'undefined' ? window : globalThis;
  const SHEET_ID = 'hgSocialMeetSheet';
  const STYLE_ID = 'hg-social-meet-ui-style';
  const TABS = Object.freeze([
    ['pending', 'Venter'],
    ['accepted', 'Avtalt'],
    ['completed', 'Gjennomført'],
    ['declinedCancelled', 'Avsluttet']
  ]);

  let currentOptions = { filter: 'all', placeId: '', sourceSurface: 'unknown' };
  let currentData = makeEmptyInbox();
  let currentWarning = '';
  let currentMode = 'local';
  let currentCanRetry = false;
  let currentInboxKnown = false;
  let currentCursor = 0;
  let currentHasMore = false;
  let currentLoadingMore = false;
  const pendingTransitions = new Set();
  let currentRequestId = 0;
  let currentTab = 'pending';

  function escapeHTML(value){
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function injectStyles(){
    if (!root.document || root.document.getElementById(STYLE_ID)) return;
    const style = root.document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${SHEET_ID}[hidden]{display:none!important}
      #${SHEET_ID}{position:fixed;inset:0;z-index:3010;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.56);color:#fff;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
      #${SHEET_ID} .hg-social-meet-panel{width:min(620px,100%);max-height:min(86vh,760px);overflow:auto;margin:0 10px 10px;border:1px solid rgba(255,255,255,.18);border-radius:24px;background:#10110f;box-shadow:0 24px 70px rgba(0,0,0,.64)}
      #${SHEET_ID} .hg-social-meet-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;padding:18px 18px 12px;border-bottom:1px solid rgba(255,255,255,.10)}
      #${SHEET_ID} h2{margin:0;font-size:22px;line-height:1.05}
      #${SHEET_ID} .hg-social-meet-context{margin:6px 0 0;color:rgba(255,255,255,.72);font-size:14px}
      #${SHEET_ID} .hg-social-meet-close{width:36px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#fff;font-size:20px;line-height:1;cursor:pointer}
      #${SHEET_ID} .hg-social-meet-body{display:grid;gap:12px;padding:15px 18px 18px}
      #${SHEET_ID} .hg-social-meet-chat-layer{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;background:#10110f;border-radius:24px;overflow:hidden}
      #${SHEET_ID} .hg-social-meet-chat-head{display:flex;justify-content:space-between;align-items:center;padding:9px 14px;border-bottom:1px solid rgba(255,255,255,.18);gap:8px}
      #${SHEET_ID} .hg-social-meet-chat-layer iframe{width:100%;flex:1;min-height:420px;border:0;background:#101116}
      #${SHEET_ID} .hg-social-meet-panel{position:relative}
      #${SHEET_ID} .hg-social-meet-chat-close{min-height:40px;padding:6px 12px;border:1px solid rgba(255,255,255,.3);border-radius:10px;background:#222;color:#fff;cursor:pointer}
      @media(max-width:720px){#${SHEET_ID} .hg-social-meet-chat-layer iframe{min-height:65dvh}}
      #${SHEET_ID} .profile-social-stack{display:grid;gap:12px}
      #${SHEET_ID} .hg-social-meet-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
      #${SHEET_ID} .hg-social-meet-tab{min-height:40px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:rgba(255,255,255,.07);color:#fff;font-size:12px;font-weight:750;cursor:pointer}
      #${SHEET_ID} .hg-social-meet-tab[aria-selected="true"]{border-color:#f7e2a3;background:rgba(247,226,163,.16);color:#f7e2a3}
      #${SHEET_ID} .hg-social-meet-find{min-height:42px;border:1px solid rgba(247,226,163,.55);border-radius:12px;background:#f7e2a3;color:#241a0d;font-weight:800;cursor:pointer}
      @media(max-width:520px){#${SHEET_ID} .hg-social-meet-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}}
      #${SHEET_ID} .section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
      #${SHEET_ID} .section-head h2{font-size:20px}
      #${SHEET_ID} .section-meta,#${SHEET_ID} .muted{color:rgba(255,255,255,.66);font-size:13px;line-height:1.35}
      #${SHEET_ID} .social-mini-profile-anchor{padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.10);font-size:13px;color:rgba(255,255,255,.78)}
      #${SHEET_ID} .hg-social-block{display:grid;gap:7px;padding:10px 12px;border-radius:15px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.22)}
      #${SHEET_ID} .hg-social-block-title{font-weight:900;color:#fff;font-size:14px}
      #${SHEET_ID} .hg-social-card{display:grid;gap:4px;padding:9px 10px;border-radius:12px;background:rgba(255,255,255,.055)}
      #${SHEET_ID} .hg-social-card strong{font-size:14px}
      #${SHEET_ID} .hg-social-card p{margin:0;color:rgba(255,255,255,.68);font-size:12px;line-height:1.35}
      #${SHEET_ID} .hg-social-meet-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:6px}
      #${SHEET_ID} .hg-social-meet-action{min-height:32px;border-radius:999px;border:1px solid rgba(247,226,163,.38);background:rgba(247,226,163,.14);color:#f7e2a3;font-size:12px;font-weight:900;cursor:pointer;padding:0 12px}
      #${SHEET_ID} .hg-social-meet-action[data-hg-social-meet-action=decline],#${SHEET_ID} .hg-social-meet-action[data-hg-social-meet-action=cancel]{border-color:rgba(255,255,255,.20);background:rgba(255,255,255,.08);color:rgba(255,255,255,.82)}
      #${SHEET_ID} .hg-social-meet-action:disabled{opacity:.55;cursor:wait}
      #${SHEET_ID} .hg-social-empty{margin:0;color:rgba(255,255,255,.60);font-size:13px;line-height:1.35}
    `;
    root.document.head?.appendChild(style);
  }

  function list(value){ return Array.isArray(value) ? value : []; }

  function makeEmptyInbox(){
    return { pending: [], accepted: [], completed: [], declined: [], cancelled: [], declinedCancelled: [] };
  }

  function normalizeInbox(inbox){
    const base = makeEmptyInbox();
    const source = inbox && typeof inbox === 'object' ? inbox : {};
    base.pending = list(source.pending);
    base.accepted = list(source.accepted);
    base.completed = list(source.completed);
    base.declined = list(source.declined);
    base.cancelled = list(source.cancelled);
    base.declinedCancelled = list(source.declinedCancelled).length ? list(source.declinedCancelled) : base.declined.concat(base.cancelled);
    return base;
  }

  function localInbox(){
    try {
      return normalizeInbox(root.HG_Spotmeeting?.getSpotmeetingInbox?.());
    } catch (_err) {
      return makeEmptyInbox();
    }
  }

  function bucketInvites(invites){
    const inbox = makeEmptyInbox();
    const otherClosed = [];
    list(invites).forEach(invite => {
      const status = String(invite?.status || '').toLowerCase();
      if (status === 'accepted') inbox.accepted.push(invite);
      else if (status === 'completed') inbox.completed.push(invite);
      else if (status === 'declined') inbox.declined.push(invite);
      else if (status === 'cancelled') inbox.cancelled.push(invite);
      else if (status === 'pending') inbox.pending.push(invite);
      else otherClosed.push(invite);
    });
    inbox.declinedCancelled = inbox.declined.concat(inbox.cancelled, otherClosed);
    return inbox;
  }

  function fastApiExpected(){
    return currentMode === 'fastapi' || String(root.HG_SOCIAL_MEET_BACKEND || '').toLowerCase() === 'fastapi' ||
      root.HG_SocialMeetBackend?.backendMode?.() === 'fastapi' ||
      root.HG_SocialMeetBackend?.health?.()?.mode === 'fastapi';
  }

  async function loadInbox(options, cursor = 0){
    const requestOptions = normalizeOptions(options);
    const backend = root.HG_SocialMeetBackend;
    if (backend?.listInvites) {
      try {
        const result = await backend.listInvites({ filter: requestOptions.filter, placeId: requestOptions.placeId, sourceSurface: requestOptions.sourceSurface, ...(cursor > 0 ? { cursor } : {}) });
        if (result?.ok === false) {
          const reason = String(result.reason || '');
          const warning = ['not_authenticated', 'supabase_auth_unavailable', 'auth_session_error'].includes(reason)
            ? 'Logg inn med AHA for å se dine møter.'
            : ['backend_not_enabled', 'missing_backend_url'].includes(reason)
              ? 'Møteoversikten er ikke aktivert på serveren ennå.'
              : reason === 'database_unavailable'
                ? 'Møtes-serveren mangler databaseforbindelse. Møteoversikten er ikke bekreftet.'
                : 'Kunne ikke hente møter fra serveren. Prøv igjen senere.';
          const retryable = !['not_authenticated','supabase_auth_unavailable','auth_session_error','backend_not_enabled','missing_backend_url'].includes(reason);
          return { inbox: makeEmptyInbox(), warning, mode: 'unavailable', retryable };
        }
        const mode = result?.backend || backend.health?.()?.mode || backend.health?.()?.backend || 'backend';
        if (result && Array.isArray(result.invites)) return { inbox: bucketInvites(result.invites), warning: '', mode, hasMore: result.hasMore === true, cursor: Number.isSafeInteger(result.cursor) && result.cursor >= 0 ? result.cursor : 0 };
        if (mode === 'fastapi' || fastApiExpected()) return { inbox: makeEmptyInbox(), warning: 'Møteoversikten kunne ikke bekreftes.', mode: 'unavailable', retryable: true };
        return { inbox: normalizeInbox(result), warning: '', mode };
      } catch (_err) {
        return { inbox: makeEmptyInbox(), warning: 'Kunne ikke kontakte møteserveren. Prøv igjen senere.', mode: 'unavailable', retryable: true };
      }
    }
    if (fastApiExpected()) {
      return { inbox: makeEmptyInbox(), warning: 'Møteserveren er ikke tilgjengelig.', mode: 'unavailable', retryable: true };
    }
    return { inbox: localInbox(), warning: '', mode: 'local' };
  }

  function normalizeOptions(options = {}){
    const filter = String(options.filter || 'all') === 'place' ? 'place' : 'all';
    const placeId = String(options.placeId || options.contextId || '').trim();
    return { filter, placeId: filter === 'place' ? placeId : '', sourceSurface: String(options.sourceSurface || 'unknown') };
  }

  function getPlaceTitle(placeId){
    const id = String(placeId || '').trim();
    const place = (Array.isArray(root.PLACES) ? root.PLACES : []).find(candidate => String(candidate?.id || '') === id);
    return String(place?.name || place?.title || id || 'Alle møter');
  }

  function getDeclinedCancelled(inbox){
    const combined = list(inbox.declinedCancelled);
    return combined.length ? combined : list(inbox.declined).concat(list(inbox.cancelled));
  }

  function filterInvites(invites, options){
    const items = list(invites);
    if (options.filter !== 'place' || !options.placeId) return items;
    return items.filter(invite => String(invite?.context?.contextId || '') === String(options.placeId));
  }

  function sourceForStatus(status, options){
    const inbox = currentData;
    const source = status === 'declinedCancelled' ? getDeclinedCancelled(inbox) : inbox[status];
    return filterInvites(source, options);
  }

  function getPlaceSummary(placeId){
    const options = normalizeOptions({ filter: 'place', placeId });
    const pending = sourceForStatus('pending', options).length;
    const accepted = sourceForStatus('accepted', options).length;
    const active = pending + accepted;
    if (!currentInboxKnown || currentMode === 'unavailable' ||
        (currentOptions.filter === 'place' && currentOptions.placeId !== options.placeId)) {
      return { pending: 0, accepted: 0, active: 0, known: false, label: 'Møteoversikten er ikke bekreftet' };
    }
    let label = 'Ingen aktive forslag her';
    if (pending === 1) label = '1 forslag venter her';
    else if (pending > 1) label = `${pending} forslag venter her`;
    else if (accepted === 1) label = '1 avtale her';
    else if (accepted > 1) label = `${accepted} avtaler her`;
    return { pending, accepted, active, known: true, label };
  }

  function inviteId(invite){
    return String(invite?.inviteId || invite?.id || '').trim();
  }

  function statusValue(invite){
    return String(invite?.status || '').toLowerCase();
  }

  function statusText(status, invite){
    if (status === 'pending') {
      if (fastApiExpected() && actorAllows(invite,'cancel') && !actorAllows(invite,'accept')) return 'Sendt. Venter på svar.';
      if (fastApiExpected() && actorAllows(invite,'accept')) return 'Mottatt møteforslag.';
      return 'Venter på svar.';
    }
    if (status === 'accepted') return 'Avtalt.';
    if (status === 'completed') return 'Gjennomført.';
    if (status === 'declined') return 'Avslått.';
    if (status === 'cancelled') return 'Avbrutt.';
    if (status === 'expired') return 'Utløpt.';
    if (status === 'reported') return 'Rapportert.';
    if (status === 'blocked') return 'Blokkert.';
    return 'Status ukjent.';
  }

  function actionButton(action, label, id){
    return `<button class="hg-social-meet-action" type="button" data-hg-social-meet-action="${escapeHTML(action)}" data-hg-social-meet-invite-id="${escapeHTML(id)}"${pendingTransitions.has(id) ? " disabled" : ""}>${escapeHTML(label)}</button>`;
  }

  function chatActionButton(id){
    if (currentMode !== 'fastapi' || !/^[a-f0-9-]{36}$/i.test(id)) return '';
    return `<button class="hg-social-meet-action" type="button" data-hg-social-meet-chat="${escapeHTML(id)}">Privat chat</button>`;
  }

  function actorAllows(invite, action){
    if (!fastApiExpected()) return true;
    const flag = { accept:'canAccept', decline:'canDecline', cancel:'canCancel', complete:'canComplete' }[action];
    const snake = { accept:'can_accept', decline:'can_decline', cancel:'can_cancel', complete:'can_complete' }[action];
    const capabilities = invite?.actorCanAct || invite?.actor_can_act;
    return Boolean(flag && Number.isSafeInteger(invite?.version) && invite.version > 0 &&
      (capabilities?.[flag] === true || capabilities?.[snake] === true));
  }

  function canTransition(invite, action){
    const status = statusValue(invite);
    const eligible = status === 'pending' ? ['accept','decline','cancel'] : status === 'accepted' ? ['complete','cancel'] : [];
    return eligible.includes(action) && actorAllows(invite, action);
  }

  function inviteActions(invite){
    const id = inviteId(invite);
    if (!id) return '';
    const status = statusValue(invite);
    const labels = { accept:'Godta',decline:'Avslå',cancel:'Avbryt',complete:'Marker gjennomført' };
    const actions = status === 'pending' ? ['accept','decline','cancel'] : status === 'accepted' ? ['complete','cancel'] : [];
    const nodes = actions.filter(action => fastApiExpected() ? canTransition(invite,action) : !(status === 'pending' && action === 'cancel')).map(action=>actionButton(action,labels[action],id));
    if (status === 'accepted' || status === 'completed') nodes.push(chatActionButton(id));
    const html=nodes.filter(Boolean).join('');
    return html ? `<div class="hg-social-meet-actions">${html}</div>` : '';
  }

  function inviteCard(invite){
    const title = invite?.context?.title || invite?.context?.contextId || 'Sted';
    const person = invite?.targetDisplayName || (!fastApiExpected() && invite?.targetUserId) || 'Person';
    const preset = invite?.presetLabel || invite?.presetMessageId || 'Kunnskapsmøte';
    const status = statusValue(invite);
    return `<article class="hg-social-card"><strong>${escapeHTML(title)}</strong><p>${escapeHTML([person, preset].filter(Boolean).join(' · '))}</p><p>${escapeHTML(statusText(status, invite))}</p>${inviteActions(invite)}</article>`;
  }

  function renderBlock(title, items, empty){
    return `<div class="hg-social-block"><div class="hg-social-block-title">${escapeHTML(title)}</div>${items.length ? items.map(inviteCard).join('') : `<p class="hg-social-empty">${escapeHTML(empty)}</p>`}</div>`;
  }

  function renderProfileSocialContent(options){
    if (currentMode === 'unavailable') {
      return `<section class="profile-section profile-social-stack" aria-label="Mine møter"><p class="muted" role="status">${escapeHTML(currentWarning || 'Møteoversikten er ikke tilgjengelig.')}</p>${currentCanRetry ? '<button class="hg-social-meet-find" type="button" data-hg-social-meet-retry="1">Hent møter på nytt</button>' : ''}</section>`;
    }
    const groups = {
      pending: ['Møteforslag', sourceForStatus('pending', options), 'Ingen møteforslag akkurat nå.'],
      accepted: ['Avtalte møter', sourceForStatus('accepted', options), 'Ingen avtalte møter.'],
      completed: ['Gjennomførte møter', sourceForStatus('completed', options), 'Ingen gjennomførte møter ennå.'],
      declinedCancelled: ['Avsluttede møter', sourceForStatus('declinedCancelled', options), 'Ingen avsluttede møter.']
    };
    const [heading, invites, empty] = groups[currentTab] || groups.pending;
    const counts = Object.fromEntries(TABS.map(([status]) => [status, sourceForStatus(status, options).length]));
    const tabs = TABS.map(([status, label]) =>
      `<button type="button" class="hg-social-meet-tab" role="tab" aria-selected="${status === currentTab}" aria-controls="hg-meet-active-list" data-hg-social-meet-tab="${status}">${escapeHTML(label)} (${counts[status]})</button>`
    ).join('');
    const findPeople = options.filter === 'place' && options.placeId
      ? '<button type="button" class="hg-social-meet-find" data-hg-social-meet-find="1">Finn folk å møte her</button>'
      : '<p class="muted">For å finne folk: Åpne et sted på kartet og velg Møtes.</p>';
    return `
      <section class="profile-section knowledge-match-section profile-social-stack" id="hgSocialMeetPopupLayer" aria-label="Mine møter">
        ${findPeople}
        ${currentWarning ? `<p class="muted" role="status">${escapeHTML(currentWarning)}</p>` : ''}
        ${currentWarning && currentCanRetry ? '<button class="hg-social-meet-find" type="button" data-hg-social-meet-retry="1">Hent møter på nytt</button>' : ''}
        <nav class="hg-social-meet-tabs" role="tablist" aria-label="Møtestatus">${tabs}</nav>
        <div id="hg-meet-active-list" role="tabpanel">${renderBlock(heading, invites, currentHasMore ? 'Ingen i den innlastede delen ennå.' : empty)}</div>
        ${currentHasMore ? '<p class="muted" role="status">Flere møter kan finnes. Tallene gjelder den innlastede delen.</p>' : ''}
        ${currentHasMore && currentCursor > 0 ? `<button class="hg-social-meet-find" type="button" data-hg-social-meet-more="1"${currentLoadingMore ? ' disabled' : ''}>${currentLoadingMore ? 'Laster flere møter …' : 'Vis flere møter'}</button>` : ''}
        <p class="muted">Meldinger åpnes i AHA Chat etter at et møte er godtatt.</p>
      </section>
    `;
  }

  function ensureSheet(){
    injectStyles();
    let sheet = root.document?.getElementById?.(SHEET_ID);
    if (!sheet) {
      sheet = root.document.createElement('div');
      sheet.id = SHEET_ID;
      sheet.hidden = true;
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      root.document.body?.appendChild(sheet);
    }
    return sheet;
  }

  function renderLoading(options = currentOptions){
    const sheet = ensureSheet();
    const title = options.filter === 'place' ? getPlaceTitle(options.placeId) : 'Alle møter';
    sheet.innerHTML = `<section class="hg-social-meet-panel"><header class="hg-social-meet-head"><div><h2>Møtes</h2><p class="hg-social-meet-context">${escapeHTML(title)}</p></div><button class="hg-social-meet-close" type="button" data-hg-social-meet-close="1" aria-label="Lukk">×</button></header><div class="hg-social-meet-body"><p class="muted" role="status">Laster møter …</p></div></section>`;
  }

  function render(options = currentOptions){
    const sheet = ensureSheet();
    const title = options.filter === 'place' ? getPlaceTitle(options.placeId) : 'Alle møter';
    sheet.innerHTML = `<section class="hg-social-meet-panel"><header class="hg-social-meet-head"><div><h2>Møtes</h2><p class="hg-social-meet-context">${escapeHTML(title)}</p></div><button class="hg-social-meet-close" type="button" data-hg-social-meet-close="1" aria-label="Lukk">×</button></header><div class="hg-social-meet-body">${renderProfileSocialContent(options)}</div></section>`;
  }

  async function open(options = {}, preserveTab = false){
    currentOptions = normalizeOptions(options);
    if (!preserveTab) currentTab = 'pending';
    const sheet = ensureSheet();
    const requestId = ++currentRequestId;
    currentInboxKnown = false;
    currentLoadingMore = false;
    renderLoading(currentOptions);
    sheet.hidden = false;
    const closeButton = sheet.querySelector('[data-hg-social-meet-close]');
    if (closeButton instanceof HTMLElement) closeButton.focus();
    const loaded = await loadInbox(currentOptions);
    if (requestId !== currentRequestId) return { ok: true, options: currentOptions, stale: true };
    currentData = loaded.inbox;
    currentWarning = loaded.warning || '';
    currentMode = loaded.mode || 'local';
    currentCanRetry = loaded.retryable === true;
    currentHasMore = loaded.hasMore === true;
    currentCursor = loaded.cursor || 0;
    currentLoadingMore = false;
    currentInboxKnown = currentMode !== 'unavailable' && !currentHasMore;
    if (!preserveTab) {
      currentTab = TABS.map(([status]) => status).find(status => sourceForStatus(status, currentOptions).length > 0) || 'pending';
    }
    render(currentOptions);
    return { ok: true, options: currentOptions, mode: loaded.mode };
  }

  function inboxItems(inbox){
    return list(inbox.pending).concat(list(inbox.accepted),list(inbox.completed),getDeclinedCancelled(inbox));
  }

  async function loadMore(){
    if (currentMode !== 'fastapi' || !currentHasMore || currentCursor <= 0 || currentLoadingMore) return;
    const requestId = currentRequestId;
    const cursor = currentCursor;
    currentLoadingMore = true;
    render(currentOptions);
    const loaded = await loadInbox(currentOptions, cursor);
    if (requestId !== currentRequestId) return;
    currentLoadingMore = false;
    if (loaded.mode !== 'fastapi' || (loaded.hasMore && loaded.cursor <= cursor)) {
      currentWarning = loaded.warning || 'Flere møter kunne ikke bekreftes. Prøv igjen senere.';
      render(currentOptions);
      return;
    }
    const unique = new Map();
    for (const invite of inboxItems(currentData).concat(inboxItems(loaded.inbox))) {
      const id = inviteId(invite);
      if (!id) continue;
      const previous = unique.get(id);
      if (!previous || (invite.version || 0) >= (previous.version || 0)) unique.set(id,invite);
    }
    currentData = bucketInvites([...unique.values()]);
    currentHasMore = loaded.hasMore === true;
    currentCursor = loaded.cursor || cursor;
    currentInboxKnown = !currentHasMore;
    currentWarning = '';
    render(currentOptions);
  }

  function close(){
    ++currentRequestId;
    const sheet = root.document?.getElementById?.(SHEET_ID);
    sheet?.querySelector('.hg-social-meet-chat-layer')?.remove();
    if (sheet) sheet.hidden = true;
  }

  function enhanceOnSiteLinks(scope = root.document){
    const roots = [];
    if (scope?.id === 'pcEventsBox') roots.push(scope);
    if (scope?.querySelectorAll) roots.push(...scope.querySelectorAll('#pcEventsBox'));
    roots.forEach(box => {
      box?.querySelectorAll?.('.pc-events-spotmeeting,[data-hg-spotmeeting-onsite="1"],.pc-events-social-meet,[data-hg-social-meet-onsite="1"]').forEach(node => node.remove());
    });
  }


  function statusForAction(action){
    if (action === 'accept') return 'accepted';
    if (action === 'decline') return 'declined';
    if (action === 'cancel') return 'cancelled';
    if (action === 'complete') return 'completed';
    return '';
  }

  function methodForAction(action){
    if (action === 'accept') return 'acceptInvite';
    if (action === 'decline') return 'declineInvite';
    if (action === 'cancel') return 'cancelInvite';
    if (action === 'complete') return 'completeInvite';
    return '';
  }

  function localMethodForAction(action){
    if (action === 'accept') return 'acceptSpotmeetingInvite';
    if (action === 'decline') return 'declineSpotmeetingInvite';
    if (action === 'cancel') return 'cancelSpotmeetingInvite';
    if (action === 'complete') return 'confirmSpotmeetingCompleted';
    return '';
  }

  async function callStatusAction(action, id, version){
    const backendMethod = methodForAction(action);
    const localMethod = localMethodForAction(action);
    const adapters = [root.HG_SocialMeetBackend, root.HG_SocialMeetAdapter].filter(Boolean);
    for (const adapter of adapters) {
      if (typeof adapter?.[backendMethod] !== 'function') continue;
      try {
        const result = await adapter[backendMethod](id, version);
        if (result?.ok === false) throw new Error(result.reason || 'social_meet_status_error');
        return { ok: true, mode: 'backend', result };
      } catch (_err) {
        break;
      }
    }
    // A rejected server transition must never be replaced by a local success in production.
    if (fastApiExpected()) return { ok: false };
    if (typeof root.HG_Spotmeeting?.[localMethod] === 'function') {
      try {
        const result = await root.HG_Spotmeeting[localMethod](id);
        if (result?.ok === false) throw new Error(result.reason || 'spotmeeting_status_error');
        return { ok: true, mode: 'local', result };
      } catch (_err) {
        return { ok: false };
      }
    }
    return { ok: false };
  }

  async function refreshAfterStatusAction(inviteId, status, requestId){
    const loaded = await loadInbox(currentOptions);
    if (requestId !== currentRequestId) return;
    currentData = loaded.inbox;
    currentWarning = loaded.warning || '';
    currentMode = loaded.mode || 'local';
    currentCanRetry = loaded.retryable === true;
    currentHasMore = loaded.hasMore === true;
    currentCursor = loaded.cursor || 0;
    currentLoadingMore = false;
    currentInboxKnown = currentMode !== 'unavailable' && !currentHasMore;
    currentTab = status === 'accepted' ? 'accepted' : status === 'completed' ? 'completed' : ['declined','cancelled'].includes(status) ? 'declinedCancelled' : 'pending';
    render(currentOptions);
    root.dispatchEvent?.(new root.CustomEvent('hg:spotmeetingChanged', { detail: { source: 'socialMeetStatusAction', inviteId, status } }));
    root.dispatchEvent?.(new root.CustomEvent('updateProfile', { detail: { source: 'socialMeetStatusAction' } }));
  }

  async function handleStatusClick(target){
    const action = String(target.getAttribute('data-hg-social-meet-action') || '').trim();
    const inviteId = String(target.getAttribute('data-hg-social-meet-invite-id') || '').trim();
    const status = statusForAction(action);
    if (!inviteId || !status || target.disabled || pendingTransitions.has(inviteId) || currentMode === 'unavailable') return;
    const invite = ['pending','accepted','completed','declinedCancelled'].flatMap(key=>sourceForStatus(key,currentOptions)).find(item=>String(item?.inviteId || item?.id || '')===inviteId);
    if (!invite || !canTransition(invite,action)) return;
    const requestId = currentRequestId;
    pendingTransitions.add(inviteId);
    for (const button of target.closest('.hg-social-card')?.querySelectorAll('[data-hg-social-meet-action]') || []) button.disabled = true;
    target.disabled = true;
    currentWarning = '';
    let result;
    try { result = await callStatusAction(action, inviteId, fastApiExpected() ? invite.version : null); }
    finally { pendingTransitions.delete(inviteId); }
    if (requestId !== currentRequestId) {
      // The current inbox may have refreshed while the old request was in flight.
      // Release only its matching controls; never apply a stale transition result.
      for (const button of ensureSheet().querySelectorAll('[data-hg-social-meet-action]')) {
        if (button.getAttribute('data-hg-social-meet-invite-id') === inviteId) button.disabled = false;
      }
      return;
    }
    if (!result.ok) {
      currentWarning = 'Kunne ikke oppdatere møteforslaget akkurat nå.';
      currentCanRetry = fastApiExpected();
      render(currentOptions);
      return;
    }
    await refreshAfterStatusAction(inviteId, status, requestId);
  }

  function openChat(inviteId){
    if (currentMode !== 'fastapi' || !/^[a-f0-9-]{36}$/i.test(inviteId)) return;
    const authorized = ['accepted','completed'].flatMap(key=>sourceForStatus(key,currentOptions)).some(invite=>String(invite?.inviteId || invite?.id || '')===inviteId);
    if (!authorized) return;
    const sheet = ensureSheet();
    const panel = sheet.querySelector('.hg-social-meet-panel');
    if (!panel) return;
    panel.querySelector('.hg-social-meet-chat-layer')?.remove();
    const layer = root.document.createElement('section');
    layer.className = 'hg-social-meet-chat-layer';
    layer.setAttribute('aria-label','Privat samtale i AHA Chat');
    const head = root.document.createElement('div');
    head.className = 'hg-social-meet-chat-head';
    const label = root.document.createElement('strong');
    label.textContent = 'Privat chat · AHA';
    const closeButton = root.document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'hg-social-meet-chat-close';
    closeButton.textContent = 'Tilbake til mine møter';
    closeButton.setAttribute('data-hg-social-meet-chat-close','1');
    head.append(label,closeButton);
    const frame = root.document.createElement('iframe');
    frame.title = 'AHA privat chat – verifisert møtekontakt';
    frame.src = 'https://paradispartiet.github.io/AHA-EchoNet/friend-chat.html?embed=1&meetInviteId='+encodeURIComponent(inviteId);
    frame.referrerPolicy = 'no-referrer';
    layer.append(head,frame);
    panel.append(layer);
    closeButton.focus();
  }

  function openFindPeople(){
    if (currentOptions.filter !== 'place' || !currentOptions.placeId) return;
    const placeId = currentOptions.placeId;
    const title = getPlaceTitle(placeId);
    if (typeof root.HG_SpotmeetingUI?.open !== 'function') return;
    close();
    root.HG_SpotmeetingUI.open({ contextType: 'place', contextId: placeId, title, preferredAction: 'match', sourceSurface: 'socialMeetInbox' });
  }

  function handleClick(event){
    const target = event.target?.closest?.('[data-hg-social-meet-open], [data-hg-social-meet-close], [data-hg-social-meet-action], [data-hg-social-meet-chat], [data-hg-social-meet-chat-close], [data-hg-social-meet-tab], [data-hg-social-meet-find], [data-hg-social-meet-retry], [data-hg-social-meet-more]');
    if (!target) return;
    event.preventDefault?.();
    event.stopPropagation?.();
    if (target.hasAttribute('data-hg-social-meet-close')) { close(); return; }
    if (target.hasAttribute('data-hg-social-meet-chat-close')) { target.closest('.hg-social-meet-chat-layer')?.remove(); return; }
    if (target.hasAttribute('data-hg-social-meet-chat')) { openChat(String(target.getAttribute('data-hg-social-meet-chat') || '')); return; }
    if (target.hasAttribute('data-hg-social-meet-action')) { handleStatusClick(target); return; }
    if (target.hasAttribute('data-hg-social-meet-more')) { loadMore(); return; }
    if (target.hasAttribute('data-hg-social-meet-retry')) { if (currentCanRetry) open(currentOptions,true); return; }
    if (target.hasAttribute('data-hg-social-meet-find')) { openFindPeople(); return; }
    if (target.hasAttribute('data-hg-social-meet-tab')) {
      const tab = target.getAttribute('data-hg-social-meet-tab');
      if (TABS.some(([status]) => status === tab)) { currentTab = tab; render(currentOptions); }
      return;
    }
    const mode = String(target.getAttribute('data-hg-social-meet-open') || 'all');
    const placeId = String(target.getAttribute('data-hg-social-meet-place') || '').trim();
    const filter = mode === 'place' ? 'place' : 'all';
    const sourceSurface = target.hasAttribute('data-hg-spotmeeting-social-followup') ? 'spotmeetingFollowUp' : 'socialMeetLink';
    open({ filter, placeId, sourceSurface });
  }

  function bind(){
    if (root.__HG_SOCIAL_MEET_UI_BOUND__) return;
    root.__HG_SOCIAL_MEET_UI_BOUND__ = true;
    injectStyles();
    root.document?.addEventListener?.('click', handleClick, true);
    root.addEventListener?.('hg:spotmeetingChanged', event => { enhanceOnSiteLinks(); if (event.detail?.source === 'socialMeetStatusAction') return; const sheet = root.document?.getElementById?.(SHEET_ID); if (sheet && !sheet.hidden) open(currentOptions, true); });
    enhanceOnSiteLinks();
  }

  function health(){
    return { ok: true, ui: 'socialMeetProfilePopup', sheetMounted: Boolean(root.document?.getElementById?.(SHEET_ID)), onSiteLinks: root.document?.querySelectorAll?.('[data-hg-social-meet-onsite="1"]')?.length || 0, hasRuntime: Boolean(root.HG_Spotmeeting) };
  }

  root.HG_SocialMeetUI = { open, close, render, getPlaceSummary, enhanceOnSiteLinks, bind, health };
  bind();
}());
