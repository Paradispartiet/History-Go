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
  const SAFETY_REASONS = Object.freeze([['harassment','Trakassering'],['spam','Spam'],['unsafe_behavior','Utrygg atferd'],['impersonation','Falsk identitet'],['minor_safety','Barns sikkerhet'],['other_policy_violation','Annet regelbrudd']]);
  const blockedPairs = new Set();
  const reportedInvites = new Set();
  let safetyNotice = '';
  let safetyStatusKnown = true;
  let safetyOverview = null;
  const REPORT_STATES = Object.freeze({
    submitted:'Mottatt', queued:'I kø', under_review:'Under behandling',
    actioned:'Tiltak registrert', no_action:'Ingen tiltak', appealed:'Til ny vurdering',
    closed:'Avsluttet', retained_for_safety:'Bevart for sikkerhet', unknown:'Ukjent status'
  });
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
      #${SHEET_ID} .hg-social-meet-chat-direct{color:#f7e2a3;font-size:12px;white-space:nowrap}
      #${SHEET_ID} .hg-social-meet-chat-head{flex-wrap:wrap}
      #${SHEET_ID} .hg-social-meet-chat-close{min-height:40px;padding:6px 12px;border:1px solid rgba(255,255,255,.3);border-radius:10px;background:#222;color:#fff;cursor:pointer}
      @media(max-width:720px){#${SHEET_ID} .hg-social-meet-chat-layer iframe{min-height:65dvh}}
      #${SHEET_ID} .profile-social-stack{display:grid;gap:12px}
      #${SHEET_ID} .hg-social-meet-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
      #${SHEET_ID} .hg-social-meet-tab{min-height:40px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:rgba(255,255,255,.07);color:#fff;font-size:12px;font-weight:750;cursor:pointer}
      #${SHEET_ID} .hg-social-meet-tab[aria-selected="true"]{border-color:#f7e2a3;background:rgba(247,226,163,.16);color:#f7e2a3}
      #${SHEET_ID} .hg-social-meet-friends-entry{display:grid;gap:6px}
      #${SHEET_ID} .hg-social-meet-friends-entry p{margin:0}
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
      #${SHEET_ID} .hg-social-safety{display:grid;gap:8px;margin-top:6px;border-top:1px solid rgba(255,255,255,.12);padding-top:8px}
      #${SHEET_ID} .hg-social-safety select{width:100%;min-height:38px;background:#252622;color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:8px;font:inherit;padding:6px;box-sizing:border-box}
      #${SHEET_ID} .hg-social-safety summary{cursor:pointer;font-size:13px;color:#f7e2a3}
      #${SHEET_ID} .hg-social-safety-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:7px}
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
    if (isBlocked(invite)) return 'Blokkert i Møtes.';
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
    if (currentMode !== 'fastapi' || !safetyStatusKnown || !/^[a-f0-9-]{36}$/i.test(id)) return '';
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

  const safetyUuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)?value.toLowerCase():'';
  function pairKey(invite){
    const one=safetyUuid(invite?.senderProfileId),two=safetyUuid(invite?.recipientProfileId);
    return one&&two&&one!==two?[one,two].sort().join(':'):'';
  }
  function isBlocked(invite){return blockedPairs.has(pairKey(invite));}
  function safetyAllowed(invite,action){
    const caps=invite?.actorCanAct||invite?.actor_can_act;
    return currentMode==='fastapi'&&Boolean(safetyUuid(inviteId(invite))&&pairKey(invite))&&
      ['pending','accepted','completed','declined','cancelled','expired','reported'].includes(statusValue(invite))&&
      (action==='block'?!isBlocked(invite)&&(caps?.canBlock===true||caps?.can_block===true):!reportedInvites.has(inviteId(invite))&&(caps?.canReport===true||caps?.can_report===true));
  }
  function safetyControls(invite){
    const id=escapeHTML(inviteId(invite));
    const block=safetyAllowed(invite,'block'),report=safetyAllowed(invite,'report');
    if(!block&&!report)return '';
    const button=(action,label)=>`<button class="hg-social-meet-action" type="button" data-hg-social-meet-safety="${action}" data-hg-social-meet-invite-id="${id}"${pendingTransitions.has(inviteId(invite))?' disabled':''}>${label}</button>`;
    return `<details class="hg-social-safety"><summary>Sikkerhet</summary>${report?`<label>Rapporter årsak<select data-hg-social-meet-report-reason><option value="">Velg årsak</option>${SAFETY_REASONS.map(([code,label])=>`<option value="${code}">${label}</option>`).join('')}</select></label>`:''}<div class="hg-social-safety-actions">${report?button('report','Send rapport'):''}${block?button('block','Blokker person'):''}</div></details>`;
  }
  function currentInvite(id){return inboxItems(currentData).find(invite=>inviteId(invite)===id);}
  async function readSafetySnapshot(){
    const adapter=root.HG_SocialMeetBackend;
    // Compatibility adapters without the modern safety API keep their
    // existing flow. Production always exposes the canonical read methods.
    if(!fastApiExpected()||typeof adapter?.listBlocks!=='function')return null;
    try{
      const [me,blocked,reports]=await Promise.all([
        adapter.getMyProfile(),adapter.listBlocks(),
        typeof adapter.listSubmittedReports==='function'?adapter.listSubmittedReports():Promise.resolve(null)
      ]);
      const profile=safetyUuid(me?.profile?.profileId||me?.profile?.profile_id);
      const pairs=new Set(),reported=new Set(),reportCounts={};
      if(!me?.ok||!profile||!blocked?.ok||!Array.isArray(blocked.blocks))return {known:false};
      for(const row of blocked.blocks){
        const other=safetyUuid(row.blockedProfileId||row.blocked_profile_id);
        if(row.status==='active'&&other&&other!==profile)pairs.add([profile,other].sort().join(':'));
      }
      if(reports?.ok&&Array.isArray(reports.reports)){
        for(const row of reports.reports){
          const id=safetyUuid(row.relatedInviteId||row.related_invite_id);
          if(id)reported.add(id);
          const state=Object.hasOwn(REPORT_STATES,row.status)?row.status:'unknown';
          reportCounts[state]=(reportCounts[state]||0)+1;
        }
      }
      return {known:true,pairs,reported,reportsKnown:reports?.ok===true&&Array.isArray(reports.reports),reportCounts};
    }catch(_err){return {known:false};}
  }
  function applySafetySnapshot(snapshot){
    if(snapshot===null){safetyStatusKnown=true;safetyOverview=null;return;}
    safetyStatusKnown=snapshot.known===true;
    safetyOverview={known:safetyStatusKnown,reportsKnown:false,reportCounts:{}};
    if(!safetyStatusKnown)return;
    blockedPairs.clear();for(const pair of snapshot.pairs)blockedPairs.add(pair);
    if(snapshot.reportsKnown){
      reportedInvites.clear();for(const id of snapshot.reported)reportedInvites.add(id);
      safetyOverview.reportsKnown=true;safetyOverview.reportCounts=snapshot.reportCounts;
    }
  }
  async function handleSafetyClick(target){
    const action=target.getAttribute('data-hg-social-meet-safety');
    const id=String(target.getAttribute('data-hg-social-meet-invite-id')||'');
    const invite=currentInvite(id);
    if(!['block','report'].includes(action)||!invite||!safetyAllowed(invite,action)||target.disabled||pendingTransitions.has(id)||
       !ensureSheet().contains(target))return;
    const reason=target.closest('.hg-social-safety')?.querySelector('[data-hg-social-meet-report-reason]')?.value;
    if(action==='report'&&!SAFETY_REASONS.some(([code])=>code===reason))return;
    const person=invite.targetDisplayName||'den andre deltakeren';
    const question=action==='block'?`Vil du blokkere ${person} i Møtes?`:`Vil du sende en rapport om ${person} til moderering?`;
    if(typeof root.confirm!=='function'||!root.confirm(question))return;
    const adapter=root.HG_SocialMeetBackend;
    const method=action==='block'?'blockInviteParticipant':'reportInviteParticipant';
    if(typeof adapter?.[method]!=='function')return;
    const requestId=currentRequestId;
    pendingTransitions.add(id);
    const controls=target.closest('.hg-social-card')?.querySelectorAll('button')||[];
    for(const button of controls)button.disabled=true;
    let result;
    try{result=await adapter[method](invite,reason);}catch(_err){result={ok:false};}
    finally{pendingTransitions.delete(id);}
    if(result?.ok===true){
      if(action==='block')blockedPairs.add(pairKey(invite));else {
        reportedInvites.add(id);
        if(safetyOverview?.reportsKnown){
          const state=Object.hasOwn(REPORT_STATES,result.receipt?.status)?result.receipt.status:'unknown';
          safetyOverview.reportCounts[state]=(safetyOverview.reportCounts[state]||0)+1;
        }
      }
    }
    if(requestId!==currentRequestId)return;
    safetyNotice=result?.ok===true?(action==='block'?'Blokkering registrert på Møtes-serveren.':'Rapport mottatt av Møtes-serveren.'):
      'Kunne ikke bekrefte sikkerhetshandlingen. Kontroller status før du prøver på nytt.';
    render(currentOptions);
  }

  function inviteActions(invite){
    const id = inviteId(invite);
    if (!id || isBlocked(invite)) return '';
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
    return `<article class="hg-social-card"><strong>${escapeHTML(title)}</strong><p>${escapeHTML([person, preset].filter(Boolean).join(' · '))}</p><p>${escapeHTML(statusText(status, invite))}</p>${inviteActions(invite)}${safetyControls(invite)}</article>`;
  }

  function renderBlock(title, items, empty){
    return `<div class="hg-social-block"><div class="hg-social-block-title">${escapeHTML(title)}</div>${items.length ? items.map(inviteCard).join('') : `<p class="hg-social-empty">${escapeHTML(empty)}</p>`}</div>`;
  }

  function renderSafetyOverview(){
    if(currentMode!=='fastapi'||safetyOverview===null)return '';
    const blocks=safetyOverview.known?`<p>Aktive blokkeringer: ${blockedPairs.size}</p>`:'<p>Blokkeringer kunne ikke bekreftes.</p>';
    const counts=safetyOverview.reportCounts;
    const reports=safetyOverview.reportsKnown
      ? `<p>Rapporter: ${Object.values(counts).reduce((sum,n)=>sum+n,0)}</p><ul>${Object.entries(REPORT_STATES).filter(([key])=>counts[key]>0).map(([key,label])=>`<li>${escapeHTML(label)}: ${counts[key]}</li>`).join('')}</ul>`
      : '<p>Rapporthistorikk kunne ikke bekreftes.</p>';
    return `<details class="hg-social-safety" data-hg-social-meet-safety-overview><summary>Min sikkerhetsoversikt</summary>${blocks}${reports}</details>`;
  }

  function renderFriendsEntry(){
    return '<div class="hg-social-meet-friends-entry"><button type="button" class="hg-social-meet-find" data-hg-social-meet-friends="1">Venner i AHA</button><p class="muted">Én venneliste for AHA og History Go. Vennskap deler ikke posisjon eller aktivitet automatisk.</p></div>';
  }

  function renderProfileSocialContent(options){
    if (currentMode === 'unavailable') {
      return `<section class="profile-section profile-social-stack" aria-label="Mine møter">${renderFriendsEntry()}<p class="muted" role="status">${escapeHTML(currentWarning || 'Møteoversikten er ikke tilgjengelig.')}</p>${currentCanRetry ? '<button class="hg-social-meet-find" type="button" data-hg-social-meet-retry="1">Hent møter på nytt</button>' : ''}</section>`;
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
        ${renderFriendsEntry()}
        ${findPeople}
        ${currentWarning ? `<p class="muted" role="status">${escapeHTML(currentWarning)}</p>` : ''}
        ${currentWarning && currentCanRetry ? '<button class="hg-social-meet-find" type="button" data-hg-social-meet-retry="1">Hent møter på nytt</button>' : ''}
        ${safetyNotice ? `<p class="muted" role="status">${escapeHTML(safetyNotice)}</p>` : ''}
        ${!safetyStatusKnown ? '<p class="muted" role="status">Sikkerhetsstatus kunne ikke bekreftes. Privat chat er midlertidig skjult.</p>' : ''}
        <nav class="hg-social-meet-tabs" role="tablist" aria-label="Møtestatus">${tabs}</nav>
        <div id="hg-meet-active-list" role="tabpanel">${renderBlock(heading, invites, currentHasMore ? 'Ingen i den innlastede delen ennå.' : empty)}</div>
        ${currentHasMore ? '<p class="muted" role="status">Flere møter kan finnes. Tallene gjelder den innlastede delen.</p>' : ''}
        ${currentHasMore && currentCursor > 0 ? `<button class="hg-social-meet-find" type="button" data-hg-social-meet-more="1"${currentLoadingMore ? ' disabled' : ''}>${currentLoadingMore ? 'Laster flere møter …' : 'Vis flere møter'}</button>` : ''}
        ${renderSafetyOverview()}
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
    if (!preserveTab) { currentTab = 'pending'; safetyNotice = ''; }
    const sheet = ensureSheet();
    const requestId = ++currentRequestId;
    currentInboxKnown = false;
    currentLoadingMore = false;
    renderLoading(currentOptions);
    sheet.hidden = false;
    const closeButton = sheet.querySelector('[data-hg-social-meet-close]');
    if (closeButton instanceof HTMLElement) closeButton.focus();
    const [loaded,safety] = await Promise.all([loadInbox(currentOptions),readSafetySnapshot()]);
    if (requestId !== currentRequestId) return { ok: true, options: currentOptions, stale: true };
    applySafetySnapshot(safety);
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
    if (!invite || isBlocked(invite) || !canTransition(invite,action)) return;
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
    if (currentMode !== 'fastapi' || !safetyStatusKnown || !/^[a-f0-9-]{36}$/i.test(inviteId)) return;
    const authorized = ['accepted','completed'].flatMap(key=>sourceForStatus(key,currentOptions)).some(invite=>String(invite?.inviteId || invite?.id || '')===inviteId&&!isBlocked(invite));
    if (!authorized) return;
    openAHAFrame({
      label: 'Privat chat · AHA',
      ariaLabel: 'Privat samtale i AHA Chat',
      title: 'AHA privat chat – verifisert møtekontakt',
      url: 'https://echonetaha.github.io/AHA-EchoNet/friend-chat.html?embed=1&meetInviteId='+encodeURIComponent(inviteId)
    });
  }

  function openFriends(){
    // Ordinary friendship is independently authenticated and owned by AHA.
    // Do not pass a meeting, place, account, position, or activity identifier.
    openAHAFrame({
      label: 'Venner · AHA',
      ariaLabel: 'Venner i AHA',
      title: 'AHA venneliste og venneforespørsler',
      url: 'https://echonetaha.github.io/AHA-EchoNet/friend-chat.html?embed=1'
    });
  }

  function openAHAFrame({ label: heading, ariaLabel, title, url }){
    const sheet = ensureSheet();
    const panel = sheet.querySelector('.hg-social-meet-panel');
    if (!panel) return;
    panel.querySelector('.hg-social-meet-chat-layer')?.remove();
    const layer = root.document.createElement('section');
    layer.className = 'hg-social-meet-chat-layer';
    layer.setAttribute('aria-label',ariaLabel);
    const head = root.document.createElement('div');
    head.className = 'hg-social-meet-chat-head';
    const label = root.document.createElement('strong');
    label.textContent = heading;
    const closeButton = root.document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'hg-social-meet-chat-close';
    closeButton.textContent = 'Tilbake til mine møter';
    closeButton.setAttribute('data-hg-social-meet-chat-close','1');
    const direct = root.document.createElement('a');
    direct.href = url;
    direct.target = '_blank';
    direct.rel = 'noopener noreferrer';
    direct.className = 'hg-social-meet-chat-direct';
    direct.textContent = 'Åpne i AHA';
    head.append(label,direct,closeButton);
    const frame = root.document.createElement('iframe');
    frame.title = title;
    frame.src = url;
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
    const target = event.target?.closest?.('[data-hg-social-meet-open], [data-hg-social-meet-close], [data-hg-social-meet-action], [data-hg-social-meet-safety], [data-hg-social-meet-chat], [data-hg-social-meet-chat-close], [data-hg-social-meet-friends], [data-hg-social-meet-tab], [data-hg-social-meet-find], [data-hg-social-meet-retry], [data-hg-social-meet-more]');
    if (!target) return;
    event.preventDefault?.();
    event.stopPropagation?.();
    if (target.hasAttribute('data-hg-social-meet-close')) { close(); return; }
    if (target.hasAttribute('data-hg-social-meet-chat-close')) { target.closest('.hg-social-meet-chat-layer')?.remove(); return; }
    if (target.hasAttribute('data-hg-social-meet-friends')) { openFriends(); return; }
    if (target.hasAttribute('data-hg-social-meet-chat')) { openChat(String(target.getAttribute('data-hg-social-meet-chat') || '')); return; }
    if (target.hasAttribute('data-hg-social-meet-safety')) { handleSafetyClick(target); return; }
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
