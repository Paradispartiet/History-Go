// Opt-in pilot controls in the existing Min dag panel. No new map layer.
(function(w){
"use strict";
if(w.CivicationPopulationPilotUI)return;
let selected=null,feedback="",started=false;
function refresh(){
 if(w.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true)return false;
 const adapter=w.CivicationPopulationRuntimeAdapter,dir=w.CivicationPopulationDirectory,doc=w.document;
 const panel=doc?.getElementById("civiLifestorySection");
 if(!adapter||!dir||!panel)return false;
 const context=dir.liveContext(w);if(!context)return false;
 let section=doc.getElementById("civiPopulationPilot");
 if(!section){section=doc.createElement("section");section.id="civiPopulationPilot";section.setAttribute("aria-label","Bekjentskaper – testpilot");panel.appendChild(section);}
 const rows=dir.list(context),card=selected?dir.detail(context,selected):null;
 const ops=adapter.getEncounterOpportunities();
 section.replaceChildren();
 const heading=doc.createElement("h3");heading.textContent="Bekjentskaper – testpilot";section.appendChild(heading);
 const note=doc.createElement("p");note.textContent="Fiktive karakterer. Du kan møte dem i St. Hanshaugen park, ved Sognsvann, langs Akerselva, i Vigelandsparken, i Botanisk hage og ved fugleskjulet på Østensjøvannet (korte, rolige møter), og i fellesarealet på Deichman Bjørvika. Du kan også hilse på karakterer ved House of Nerds før spillaktiviteten starter. Engebret Café har også et kort møte ved lunsjankomst. Du kan også møte karakterer på Deichman Grünerløkka i betjent åpningstid og ved utetreningen på Furuset i spillmodellens sommersesong. Korte ankomstmøter ved Tøyenbadet og Dælenenga gir ikke billett, garderobetilgang eller banereservasjon. Ved Nasjonalmuseet og Operahuset kan du hilse på kunst- og arkitekturinteresserte karakterer i offentlige ankomstområder. Ingen museumsbillett eller forestilling følger med. Ukeaktivitetene er fiktive, ikke faktiske arrangementer eller reservasjoner når ukeplanen og spillklokken stemmer.";section.appendChild(note);
 if(feedback){const msg=doc.createElement("p");msg.setAttribute("role","status");msg.textContent=feedback;section.appendChild(msg);}
 for(const op of ops){
  const button=doc.createElement("button");button.type="button";button.className="civi-btn secondary";button.textContent="Hils på "+op.name;
  button.addEventListener("click",()=>{const r=adapter.greet(op.eventId);feedback=r.ok?"Du hilste på "+op.name+".":"Møtet er ikke tilgjengelig nå.";refresh();});section.appendChild(button);
 }
 if(new URLSearchParams(w.location?.search||"").get("cultureRehearsal")==="1"){
  const population=adapter.getCultureRehearsalPopulation?.();
  const rehearsal=population?.rows?.[0]||adapter.getCultureRehearsalStatus?.();
  const area=doc.createElement("section");area.id="civiPopulationCultureRehearsal";area.setAttribute("aria-label","Kulturliv – fiktiv test");
  const h=doc.createElement("h4");h.textContent="Kulturliv – fiktiv test";area.appendChild(h);
  const labels={scheduled:"Planlagt",outbound:"På vei til kino",attending:"På kino",returning:"På vei hjem",completed:"Gjennomført",calendar_mismatch:"Testkalenderen er ikke valgt",not_yet_scheduled:"Ikke planlagt ennå",held:"Testaktiviteten er stanset",unavailable:"Testaktiviteten er utilgjengelig"};
  const p=doc.createElement("p");p.id="civiPopulationCultureRehearsalStatus";p.textContent=labels[rehearsal?.status]||"Utilgjengelig";area.appendChild(p);
  if(rehearsal?.name){const details=doc.createElement("p");details.textContent=rehearsal.name+" – "+rehearsal.title+". Testbudsjett: "+(rehearsal.remaining_ore/100)+" kr. Gjennomført: "+rehearsal.completed+".";area.appendChild(details);}
  for(const r of (population?.rows||[]).slice(1)){
   if(!r.name)continue;
   const item=doc.createElement("p");item.dataset.cultureCandidate=r.candidate_id;
   const status=r.title==="Snøfall"&&r.status==="attending"?"På teater":r.title==="Snøfall"&&r.status==="outbound"?"På vei til teater":labels[r.status]||"Utilgjengelig";
   item.textContent=r.name+" – "+r.title+". "+status+". Testbudsjett: "+(r.remaining_ore/100)+" kr. Gjennomført: "+r.completed+".";
   area.appendChild(item);
  }
  for(const group of population?.sharedAttendance||[]){
   const shared=doc.createElement("p");shared.dataset.sharedCultureEvent=group.event_id;
   shared.textContent="Samme simulerte arrangement: "+group.members.join(" og ")+". Ingen automatisk relasjonsendring.";
   area.appendChild(shared);
  }
  if(population?.conversation?.ok){
   const chat=doc.createElement("section");chat.id="civiPopulationCultureConversation";chat.setAttribute("aria-label","Fiktiv samtale etter filmen");
   const heading=doc.createElement("h5");heading.textContent="Samtale etter filmen";chat.appendChild(heading);
   for(const line of population.conversation.dialogue){const p=doc.createElement("p");p.textContent=line.speaker+": "+line.text;chat.appendChild(p);}
   const relation=doc.createElement("p");relation.textContent="Relasjon mellom karakterene: "+population.conversation.stageLabel+". Samtaler: "+population.conversation.historyCount+".";chat.appendChild(relation);
   area.appendChild(chat);
  }
  if(population?.followup?.ok){
   const follow=doc.createElement("section");follow.id="civiPopulationCultureFollowup";
   const heading=doc.createElement("h5");heading.textContent="Dagen etter – ny samtale";follow.appendChild(heading);
   for(const line of population.followup.dialogue){const p=doc.createElement("p");p.textContent=line.speaker+": "+line.text;follow.appendChild(p);}
   const status=doc.createElement("p");status.textContent="Relasjon mellom karakterene: "+population.followup.stageLabel+". Samtaler: "+population.followup.historyCount+".";follow.appendChild(status);
   const proposal=doc.createElement("p");proposal.id="civiPopulationCultureProposal";proposal.textContent=population.followup.proposal.from+": "+population.followup.proposal.text+(population.agreement?.ok?" Simulert avtale inngått.":" Forslag – venter på arrangement og tilgjengelighet.");follow.appendChild(proposal);
   area.appendChild(follow);
  }
  if(population?.agreement?.ok){
   const agreement=doc.createElement("section");agreement.id="civiPopulationCultureAgreement";
   const h=doc.createElement("h5");h.textContent="Ny fiktiv avtale – 23. desember";agreement.appendChild(h);
   const event=doc.createElement("p");event.textContent=population.agreement.title+" · Cinemateket · kl. 19.00–21.00 (fiktivt program)";agreement.appendChild(event);
   for(const member of population.agreement.members){const p=doc.createElement("p");p.textContent=member.name+": planlagt "+member.planned_cost_ore/100+" kr av "+member.balance_ore/100+" kr.";agreement.appendChild(p);}
   const n=doc.createElement("p");n.textContent="Gjensidig testavtale. Ingen betaling eller billettbestilling.";agreement.appendChild(n);area.appendChild(agreement);
  }
  if(population?.secondActivity?.length){
   const section2=doc.createElement("section");section2.id="civiPopulationSecondCultureActivity";
   const h=doc.createElement("h5");h.textContent="Gjennomføring av den nye filmkvelden";section2.appendChild(h);
   for(const r of population.secondActivity){const p=doc.createElement("p");p.dataset.secondCultureCandidate=r.candidate_id;p.textContent=r.name+": "+(labels[r.status]||"Utilgjengelig")+(Number.isSafeInteger(r.remaining_ore)?". Gjenværende budsjett: "+r.remaining_ore/100+" kr. Gjennomført: "+r.completed+".":"");section2.appendChild(p);}
   area.appendChild(section2);
  }
  if(population?.secondConversation?.ok){
   const chat=doc.createElement("section");chat.id="civiPopulationSecondCultureConversation";
   const h=doc.createElement("h5");h.textContent="Samtale etter andre filmkveld";chat.appendChild(h);
   for(const line of population.secondConversation.dialogue){const p=doc.createElement("p");p.textContent=line.speaker+": "+line.text;chat.appendChild(p);}
   const relation=doc.createElement("p");relation.textContent="Relasjon: "+population.secondConversation.stageLabel+". Samtaler: "+population.secondConversation.historyCount+".";chat.appendChild(relation);area.appendChild(chat);
  }
  if(population?.networkOpportunities?.ok&&population?.socialNetwork?.ok){
   const net=doc.createElement("section");net.id="civiPopulationSocialNetwork";net.setAttribute("aria-label","Karakterenes sosiale nettverk – test");
   const h=doc.createElement("h5");h.textContent="Karakterenes sosiale nettverk";net.appendChild(h);
   const stats=doc.createElement("p");stats.textContent=population.networkOpportunities.profile_count+" karakterprofiler. "+population.networkOpportunities.opportunities.length+" mulige interesseforbindelser – ikke bekreftede vennskap.";net.appendChild(stats);
   for(const r of population.socialNetwork.relations){const p=doc.createElement("p");p.dataset.npcRelation="true";p.textContent=r.members.map(m=>m.name).join(" og ")+": "+r.stageLabel+". Samtaler: "+r.historyCount+".";net.appendChild(p);}
   if(population.meetingPlan?.ok){
    const plan=doc.createElement("p");plan.id="civiPopulationMeetingPlan";plan.textContent=population.meetingPlan.pairs.length+" vurderte karakterpar. "+population.meetingPlan.windows.length+" mulige møtevinduer de neste sju spilldagene. Arena, adgang og tilgjengelighet er ikke bekreftet.";net.appendChild(plan);
   }
   if(population.meetingReview?.ok){
    const p=doc.createElement("p");p.id="civiPopulationMeetingReview";p.textContent=population.meetingReview.eligible.length+" godkjente fiktive møtekandidater. "+(population.meetingReview.rows.length-population.meetingReview.eligible.length)+" holdt for videre kontroll.";net.appendChild(p);
   }
   if(population.garden){
    const p=doc.createElement("p");p.id="civiPopulationGardenInteraction";p.textContent="Botanisk hage: Perin Johansen og Elena Stokke har snakket om hagebruk. Fiktivt møte, ingen spillerhandling.";net.appendChild(p);
   }
   for(const event of population.additionalInteractions||[]){
    const line=doc.createElement("p");line.dataset.npcArrivalInteraction=event.id;
    line.textContent=(event.topic==="poesi"?"Deichman Bjørvika: Leila Strand og Sunniva Park har snakket om poesi.":event.topic==="hagebruk"?"Botanisk hage: Perin Johansen og Elena Stokke har snakket om hagebruk.":"Østensjøvannet: Samira Nystad og Eirik Salazar har utvekslet observasjoner om fugler.")+" Fiktivt møte, ingen spillerhandling.";
    net.appendChild(line);
   }
   if(population.groupPlans?.ok&&population.groupPlans.groups.length){
    const groups=doc.createElement("section");groups.id="civiPopulationGroupPlans";
    const title=doc.createElement("h5");title.textContent="Mulige sosiale grupper";groups.appendChild(title);
    for(const g of population.groupPlans.groups){
     const p=doc.createElement("p");p.dataset.npcGroupGuest=g.guest.candidate_id;
     const minute=g.start_absolute_minute%1440;
     p.textContent=g.hosts.map(x=>x.name).join(" og ")+" – mulig nytt møte med "+g.guest.name+". "+g.topic+" · "+g.game_date+" kl. "+String(Math.floor(minute/60)).padStart(2,"0")+":"+String(minute%60).padStart(2,"0")+". Forslag, ikke avtale. Samtykke, adgang og privat tilgjengelighet må avklares.";
     groups.appendChild(p);
    }
    net.appendChild(groups);
   }
   if(population.groupIntroduction?.ok){
    const intro=doc.createElement("section");intro.id="civiPopulationPoetryGroupIntroduction";
    const h=doc.createElement("h5");h.textContent="Fiktiv introduksjon i poesimiljøet";intro.appendChild(h);
    const state=doc.createElement("p");state.textContent=population.groupIntroduction.status==="completed"?"Gjennomført: Sofia Tran har snakket separat med Leila Strand og Sunniva Park.":population.groupIntroduction.status==="in_progress"?"Samtalen pågår.":"Fiktiv avtale med alle tre: 23. desember kl. 18.00. Offentlig foajé, ingen billettbestilling.";intro.appendChild(state);net.appendChild(intro);
   }
   if(population.poetryCircle?.ok){
    const circle=doc.createElement("section");circle.id="civiPopulationPoetryCircle";
    const title=doc.createElement("h5");title.textContent=population.poetryCircle.charter.name;circle.appendChild(title);
    const members=doc.createElement("p");members.textContent="Tre medlemmer: "+population.poetryCircle.charter.members.map(m=>m.name).join(", ")+". Ukentlig ønske: onsdag kl. 18.00.";circle.appendChild(members);
    const status=doc.createElement("p");status.id="civiPopulationPoetryCircleStatus";
    status.textContent=population.poetryCircle.status==="completed"?"Gjennomført: Sofia tok initiativ til nytt møte.":population.poetryCircle.status==="in_progress"?"Gruppemøtet pågår.":population.poetryCircle.status==="agreed"?"Sofia har tatt initiativ til et nytt fiktivt møte 30. desember kl. 18.00.":"Neste møte holdes tilbake for kontroll.";
    circle.appendChild(status);net.appendChild(circle);
   }
   if(population.interestCircles?.ok&&population.interestCircles.circles.length){
    const section=doc.createElement("section");section.id="civiPopulationInterestCircles";
    const heading=doc.createElement("h5");heading.textContent="Andre fiktive interessekretser";section.appendChild(heading);
    const weekdays={wednesday:"onsdag",saturday:"lørdag",sunday:"søndag"};
    for(const c of population.interestCircles.circles){
     const p=doc.createElement("p");p.dataset.npcInterestCircle=c.id;
     p.textContent=c.name+": "+c.members.map(m=>m.name).join(" og ")+". Møteønske: "+(c.weekly_preference.every_weeks===2?"annenhver ":"")+weekdays[c.weekly_preference.weekday]+" kl. "+c.weekly_preference.start+". Ingen ny avtale bekreftet.";section.appendChild(p);
    }
    net.appendChild(section);
   }
   if(population.membershipIndex?.ok&&population.membershipIndex.circle_count){
    const section=doc.createElement("section");section.id="civiPopulationMembershipIndex";
    const h=doc.createElement("h5");h.textContent="Samlet gruppemedlemskap";section.appendChild(h);
    const count=doc.createElement("p");count.textContent=population.membershipIndex.circle_count+" kretser · "+population.membershipIndex.members.length+" unike medlemmer · "+population.membershipIndex.membership_count+" medlemskap.";section.appendChild(count);
    for(const m of population.membershipIndex.bridge_members){const p=doc.createElement("p");p.dataset.npcBridgeMember=m.candidate_id;p.textContent=m.name+": "+m.circles.map(c=>c.name).join(" og ")+". Separate medlemskap.";section.appendChild(p);}
    if(population.cyclingCircle?.charter){const p=doc.createElement("p");p.textContent="Sykkelkretsen: "+population.cyclingCircle.charter.members.map(m=>m.name).join(" og ")+". Fiktivt møteønske, søndag kl. 11.30.";section.appendChild(p);}
    if(population.membershipIndex.conflicts.length){const p=doc.createElement("p");p.textContent=population.membershipIndex.conflicts.length+" avtalekonflikter krever ny vurdering.";section.appendChild(p);}
    net.appendChild(section);
   }
   if(population.socialNeeds?.ok){
    const section=doc.createElement("section");section.id="civiPopulationSocialNeeds";
    const h=doc.createElement("h5");h.textContent="Sunnivas individuelle testbehov";section.appendChild(h);
    const n=population.socialNeeds;
    const p=doc.createElement("p");p.textContent="Overskudd: "+n.energy+"/100. Sosialt behov: "+n.social_need+"/100. Registrerte sosiale erfaringer: "+n.social_count+".";section.appendChild(p);
    const i=doc.createElement("p");i.textContent=n.interests.map(x=>x.topic+": "+x.weight+"/100").join(" · ");section.appendChild(i);
    const state=doc.createElement("p");state.textContent=n.initiative==="rest_first"?"Hvile prioriteres.":n.initiative==="seek_contact"?"Ønsker sosial kontakt.":"Balanserte behov.";section.appendChild(state);
    const note=doc.createElement("p");note.textContent="Fiktive modellverdier basert på registrerte erfaringer og en definert starttilstand, ikke en psykologisk vurdering.";section.appendChild(note);net.appendChild(section);
   }
   if(population.dailyRhythm?.ok){
    const rhythm=population.dailyRhythm,section=doc.createElement("section");section.id="civiPopulationDailyRhythm";
    const h=doc.createElement("h5");h.textContent="Sunnivas simulerte mandag – 11. januar";section.appendChild(h);
    const state=doc.createElement("p");state.id="civiPopulationDailyRhythmState";
    state.textContent=(rhythm.current?"Pågår: "+rhythm.current.label:"Dagen er avsluttet.")+" Overskudd: "+rhythm.needs.energy+"/100. Sult: "+rhythm.hunger+"/100. Fullført: "+rhythm.completed_count+"/"+rhythm.journal.length+".";section.appendChild(state);
    const journal=doc.createElement("ul");
    const clock=n=>String(Math.floor((n%1440)/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
    for(const e of rhythm.journal){const li=doc.createElement("li");li.dataset.npcDailyActivity=e.id;li.textContent=clock(e.start_minute)+"–"+(e.end_minute===rhythm.day_start+1440?"24:00":clock(e.end_minute))+" "+e.label+" · "+(e.status==="simulated_completed"?"simulert fullført":e.status==="in_progress"?"pågår":"planlagt");journal.appendChild(li);}
    section.appendChild(journal);
    const note=doc.createElement("p");note.textContent="Én særskilt definert testdag. Aktiviteter beregnes fra spillklokken; ingen faktisk arbeidstid, reise, måltidskjøp eller betaling.";section.appendChild(note);net.appendChild(section);
   }
   if(population.weeklyRhythm?.ok){
    const section=doc.createElement("section");section.id="civiPopulationWeeklyRhythm";
    const h=doc.createElement("h5");h.textContent="Individuelle testuker – 11.–17. januar";section.appendChild(h);
    for(const row of population.weeklyRhythm.rows){
     const p=doc.createElement("p");p.dataset.npcWeeklyRhythm=row.candidate_id;
     const day=row.days[row.days.length-1];
     p.textContent=row.name+": "+row.days.filter(d=>d.completed_count===d.journal.length).length+"/7 avsluttede døgn. "+(day.current?"Pågår: "+day.current.label+". ":"")+"Simulerte måltidsutgifter: "+row.spent_ore/100+" kr. Rest av ukebudsjett: "+row.balance_ore/100+" kr. Overskudd: "+row.needs.energy+"/100. Sult: "+row.hunger+"/100.";section.appendChild(p);
    }
    const note=doc.createElement("p");note.textContent="Avgrensede fiktive ukeplaner og måltidspriser. Fritidsvinduer er egenaktiviteter, ikke bekreftet oppmøte. Ingen lønnsutbetaling eller reell belastning.";section.appendChild(note);net.appendChild(section);
   }
   if(population.householdReferences?.ok){
    const section=doc.createElement("section");section.id="civiPopulationHouseholdReferences";
    const h=doc.createElement("h5");h.textContent="Husholdningenes månedlige kostnadsreferanser";section.appendChild(h);
    for(const row of population.householdReferences.rows){
     const p=doc.createElement("p");p.dataset.npcHousehold=row.candidate_id;
     p.textContent=row.name+": Husleie "+row.monthly.rent_ore/100+" kr. Matreferanse "+row.monthly.food_reference_ore/100+" kr. Strøm "+row.monthly.electricity_ore/100+" kr. Transport "+row.monthly.transport_equivalent_ore/100+" kr. Delsum "+row.monthly.partial_total_ore/100+" kr. "+(row.monthly.net_salary_ore===null?"Lønnsreferanse mangler.":"Estimert nettolønn "+row.monthly.net_salary_ore/100+" kr.");section.appendChild(p);
    }
    const list=doc.createElement("p");list.textContent="Eksempler på ingrediensforbruk: "+population.householdReferences.rows[0].meals.map(m=>m.title+" "+(m.portion_cost_ore/100).toFixed(2)+" kr").join(" · ");section.appendChild(list);
    const note=doc.createElement("p");note.textContent="Separate referanseberegninger, ikke betalinger, leiekontrakter eller komplett husholdningsbudsjett. Matreferansen legges ikke oppå ukens simulerte måltidsutgifter.";section.appendChild(note);net.appendChild(section);
   }
   if(population.monthlyHouseholds?.ok){
    const section=doc.createElement("section");section.id="civiPopulationMonthlyHouseholds";
    const h=doc.createElement("h5");h.textContent="Individuell økonomijournal – januar 2027";section.appendChild(h);
    for(const row of population.monthlyHouseholds.rows){
     const p=doc.createElement("p");p.dataset.npcMonthlyHousehold=row.candidate_id;
     p.textContent=row.name+": Simulert saldo "+(row.balance_ore/100).toFixed(2)+" kr. Mottatt lønn "+(row.received_ore/100).toFixed(2)+" kr. Betalte regninger "+(row.paid_ore/100).toFixed(2)+" kr. Reservert mat "+row.food_reserved_ore/100+" kr. Disponibel øvre grense "+(row.discretionary_ceiling_ore/100).toFixed(2)+" kr.";section.appendChild(p);
     const evidence=doc.createElement("p");evidence.textContent="Lønnsgrunnlag: "+row.profile.reference_label+" (SSB 2025), "+(row.profile.reference_kind==="broader_occupation_proxy_median"?"bredere yrkesproxy":"yrkesgruppens median")+". Skattemodell "+row.reference_tax_year+".";section.appendChild(evidence);
     const list=doc.createElement("ul");for(const e of row.entries){const li=doc.createElement("li");li.dataset.npcMonthlyEntry=e.id;li.textContent=(Math.floor((e.minute-27360)/1440)+1)+". januar: "+e.label+" "+(e.amount_ore/100).toFixed(2)+" kr – "+({planned:"planlagt",simulated_paid:"simulert betalt",simulated_received:"simulert mottatt",unpaid:"ubetalt"}[e.status]||e.status);list.appendChild(li);}section.appendChild(list);
    }
    const note=doc.createElement("p");note.textContent="Fiktive startbeløp, lønningsdager og regninger. Matreservasjon er ikke en ekstra betaling; øvrige levekostnader er ikke modellert. Ingen belastning av spillerkonto.";section.appendChild(note);net.appendChild(section);
   }
   if(population.householdFood?.ok){
    const section=doc.createElement("section");section.id="civiPopulationHouseholdFood";
    const h=doc.createElement("h5");h.textContent="Individuelle matlagre og innkjøp – testuke 11.–17. januar";section.appendChild(h);
    for(const row of population.householdFood.rows){
     const p=doc.createElement("p");p.dataset.npcFoodHousehold=row.candidate_id;
     p.textContent=row.name+": "+row.completed_count+"/"+row.request_count+" simulerte måltider. Dagligvarekjøp "+(row.food_spent_ore/100).toFixed(2)+" kr. Saldo etter innkjøp og regninger "+(row.balance_ore/100).toFixed(2)+" kr. Gjenværende matreservasjon "+(row.food_remaining_ore/100).toFixed(2)+" kr.";section.appendChild(p);
     const list=doc.createElement("ul");list.dataset.npcPantry=row.candidate_id;
     for(const s of row.stock){const li=doc.createElement("li");li.textContent=s.title+": "+s.amount+" "+s.base_unit;list.appendChild(li);}section.appendChild(list);
    }
    const note=doc.createElement("p");note.textContent="Alternativ økonomiprognose med hele varepakker og datert prisgrunnlag. Erstatter ukens illustrative måltidsutgifter i denne prognosen; ikke et tillegg. Ingen fullstendig ernæringsmodell, holdbarhetskontroll eller restaurantbestilling. Ingen belastning av spillerkonto.";section.appendChild(note);net.appendChild(section);
   }
   if(population.restaurantVisit?.ok){
    const v=population.restaurantVisit,section=doc.createElement("section");section.id="civiPopulationRestaurantVisit";
    const h=doc.createElement("h5");h.textContent="Sofias fiktive restaurantinitiativ – 21. januar";section.appendChild(h);
    const p=doc.createElement("p");p.dataset.npcRestaurantStatus=v.status;p.textContent=v.status==="completed"?"Simulert gjennomført: Sofia og Sunniva.":v.status==="in_progress"?"Simulert besøk pågår: Sofia og Sunniva.":"Fiktiv avtale: Sofia inviterer Sunniva kl. 18.00–19.00.";section.appendChild(p);
    for(const order of v.plan.orders){const li=doc.createElement("p");li.textContent=(order.candidate_id==="candidate_private_b02_015"?"Sofia":"Sunniva")+": "+order.dish_name+" "+order.price_ore/100+" kr (syntetisk testpris).";section.appendChild(li);}
    if(population.restaurantFood?.ok)for(const r of population.restaurantFood.rows){const line=doc.createElement("p");line.dataset.npcRestaurantBalance=r.candidate_id;line.textContent=r.name+": Simulert restaurantutgift "+(r.restaurant_spent_ore/100).toFixed(2)+" kr. Saldo etter alle modellerte kjøp "+(r.balance_ore/100).toFixed(2)+" kr.";section.appendChild(line);}
    const note=doc.createElement("p");note.textContent="Avgrenset testscenario på Café Engebret. Ingen Fysen-pris verifisert, ingen reell meny, reservasjon, bestilling, betaling eller melding. Relasjonsvirkning først etter simulert fullføring.";section.appendChild(note);net.appendChild(section);
   }
   if(population.expandedHouseholds?.ok){
    const section=doc.createElement("section");section.id="civiPopulationExpandedHouseholds";
    const h=doc.createElement("h5");h.textContent="Fire nye individuelle husholdninger";section.appendChild(h);
    for(const row of population.expandedHouseholds.rows){
     const p=doc.createElement("p");p.dataset.npcExpandedHousehold=row.candidate_id;
     p.textContent=row.name+": Modellert bruttolønn "+row.gross_salary_ore/100+" kr. Beregnet nettolønn "+(row.net_salary_ore/100).toFixed(2)+" kr. Mottatt lønn "+(row.received_ore/100).toFixed(2)+" kr. Saldo før matkjøp "+(row.balance_ore/100).toFixed(2)+" kr. "+row.profile.reference_label+" (SSB 2025, "+(row.profile.reference_kind==="broader_occupation_proxy_median"?"yrkesproxy":"yrkesmedian")+").";section.appendChild(p);
     const food=population.expandedFood?.rows?.find(r=>r.candidate_id===row.candidate_id);
     if(food){const line=doc.createElement("p");line.dataset.npcExpandedFood=row.candidate_id;line.textContent=food.completed_count+"/"+food.request_count+" testmåltider. Dagligvarekjøp "+(food.food_spent_ore/100).toFixed(2)+" kr. Saldo etter innkjøp "+(food.balance_ore/100).toFixed(2)+" kr.";section.appendChild(line);}
    }
    const note=doc.createElement("p");note.textContent="Fiktive husholdnings- og arbeidsscenarioer, skatteparametre fra 2026. Matlageret er en separat testuke, ikke fullstendig kosthold eller bekreftet ukeplan.";section.appendChild(note);net.appendChild(section);
   }
   if(population.economicRegistry?.ok){
    const r=population.economicRegistry,section=doc.createElement("section");section.id="civiPopulationEconomicRegistry";
    const h=doc.createElement("h5");h.textContent="Økonomiregister for hele karakterbefolkningen";section.appendChild(h);
    const count=doc.createElement("p");count.id="civiPopulationEconomicRegistryCount";count.textContent=r.total+" klassifiserte karakterer. "+r.projected_count+" modellerte månedsøkonomier. "+r.unresolved_count+" uavklarte inntekts- og husholdningsprofiler.";section.appendChild(count);
    const categories={employment_reference_review:"Ordinære yrkesreferanser",training_contract_review:"Opplæring og forskerkontrakter",self_employment_review:"Selvstendig og prosjektbasert inntekt",pension_review:"Pensjon",student_finance_review:"Studiefinansiering",benefit_eligibility_review:"Arbeidssøker og stønadsgrunnlag",public_office_review:"Offentlige verv",sport_income_review:"Idrettsinntekter"};
    for(const [key,value] of Object.entries(r.counts)){const p=doc.createElement("p");p.textContent=(categories[key]||key)+": "+value;section.appendChild(p);}
    for(const row of r.new_monthly){const p=doc.createElement("p");p.dataset.npcRegistryMonthly=row.candidate_id;p.textContent=row.name+": Bruttolønn "+row.gross_salary_ore/100+" kr. Modellert nettolønn "+(row.net_salary_ore/100).toFixed(2)+" kr. "+(row.profile.reference_kind==="conditional_tariff_scenario"?"Betinget tariffscenario, ikke dokumentert arbeidskontrakt.":row.profile.reference_kind==="occupation_group_median"?"Median for yrkesgruppen (SSB 2025), ikke individuell lønn.":"Bred yrkesreferanse (SSB 2025), ikke individuell lønn.");section.appendChild(p);}
    const conditional=r.conditional_budgets;
    if(conditional){
     const heading=doc.createElement("h6");heading.textContent="Betingede finansieringsbudsjetter – ikke månedsinntekt";section.appendChild(heading);
     for(const row of conditional.rows){
      const p=doc.createElement("p");p.dataset.npcConditionalBudget=row.candidate_id;
      p.textContent=row.kind==="student_loan"?row.name+": Basislån "+row.loan_ore/100+" kr per studieår; 12-måneders budsjettekvivalent "+(row.average_budget_month_ore/100).toFixed(2)+" kr. Ingen stipendkonvertering eller faktiske utbetalinger bokført.":row.name+": Betinget pensjonsreferanse "+row.alternatives.map(a=>a.birth_year+" / "+(a.annual_gross_ore/100)+" kr brutto per år, netto månedsreferanse "+(a.monthly_net_equivalent_ore/100).toFixed(2)+" kr").join("; ")+". Enslig, full trygdetid og fullt uttak; rettighet ikke bekreftet.";
      section.appendChild(p);
     }
     for(const row of conditional.held){const p=doc.createElement("p");p.dataset.npcConditionalHeld=row.candidate_id;p.textContent=row.name+": 61 år; pensjonsgrunnlag uavklart. Ingen pensjon bokført.";section.appendChild(p);}
    }
    if(r.variable_budgets){
     const heading=doc.createElement("h6");heading.textContent="Variabel næringsøkonomi og dagpenger – kun følsomhetseksempler";section.appendChild(heading);
     for(const row of r.variable_budgets.rows){
      const p=doc.createElement("p");p.dataset.npcVariableBudget=row.candidate_id;
      if(row.kind==="business_cash_sensitivity"){
       p.textContent=row.name+": Fiktive lav/middels/høy-scenarioer (omsetning / mottatt / kostnad / disponibelt etter skattereserve): "+row.alternatives.map(a=>[a.invoiced_ore,a.received_ore,a.cost_ore,a.cash_after_reserve_ore].map(n=>(n/100).toFixed(2)+" kr").join(" / ")).join("; ")+". 40 % reserve av positivt overskudd, ikke beregnet skatt. Ingen omsetning bokført; foretaksform og MVA uavklart.";
      }else{
       p.textContent=row.name+": Betinget brutto dagpengeekvivalent per måned: "+row.alternatives.map(a=>(a.hypothetical_prior_annual_ore/100)+" kr tidligere årsinntekt / "+(a.monthly_gross_equivalent_ore/100).toFixed(2)+" kr").join("; ")+". Ingen innvilget ytelse. Faktisk inntekt og vilkår uavklart.";
      }
      section.appendChild(p);
     }
    }
    if(r.office_budgets){
     const heading=doc.createElement("h6");heading.textContent="Offentlige verv – dokumenterte godtgjøringsreferanser";section.appendChild(heading);
     for(const row of r.office_budgets.rows){
      const p=doc.createElement("p");p.dataset.npcOfficeBudget=row.candidate_id;
      p.textContent=row.name+": "+(row.annual_reference_ore/100)+" kr årlig bruttoreferanse; "+(row.monthly_gross_equivalent_ore/100).toFixed(2)+" kr brutto per måned. "+(row.kind==="municipal_oslo_comparison"?"Oslo-sats som sammenligning, kommune uavklart.":row.kind==="ordinary_state_secretary_scenario"?"Sats for ordinær statssekretær, funksjon ikke bekreftet.":"Nasjonal fast sats, faktisk vervsperiode ikke bekreftet.")+" Ingen nettoinntekt eller utbetaling bokført.";
      const link=doc.createElement("a");link.href=row.source;link.textContent=" Kilde";link.target="_blank";link.rel="noopener noreferrer";p.appendChild(link);section.appendChild(p);
     }
    }
    if(r.sport_budgets){
     const heading=doc.createElement("h6");heading.textContent="Idrettsøkonomi – betingede referanser og kostnadsscenarioer";section.appendChild(heading);
     for(const row of r.sport_budgets.rows){
      const p=doc.createElement("p");p.dataset.npcSportBudget=row.candidate_id;
      p.textContent=row.name+": "+row.role+" · "+row.discipline+". "+(row.reference?"Betinget yrkesmedian "+(row.reference.gross_monthly_ore/100)+" kr brutto per måned (SSB 2025), ikke arbeidskontrakt.":"Ingen dokumentert inntektsreferanse.")+" Fiktive idrettskostnader lav/middels/høy: "+row.scenarios.map(a=>(a.sport_cost_ore/100)+" kr").join(" / ")+". Ingen lønn, stipend, premie eller sponsorinntekt bokført.";
      if(row.reference){const link=doc.createElement("a");link.href=row.reference.source;link.textContent=" SSB";link.target="_blank";link.rel="noopener noreferrer";p.appendChild(link);}
      section.appendChild(p);
     }
    }
    if(r.training_budgets){
     const heading=doc.createElement("h6");heading.textContent="Opplærings- og forskerkontrakter – betingede lønnsreferanser";section.appendChild(heading);
     for(const row of r.training_budgets.rows){
      const p=doc.createElement("p");p.dataset.npcTrainingBudget=row.candidate_id;
      p.textContent=row.name+": "+(row.kind==="apprentice_progression"?"Vanlig lærlingprogresjon "+row.apprentice_percent_by_halfyear.join(" / ")+" % av fagarbeiderens begynnerlønn; konkret tariffgrunnlag og halvår uavklart.":row.kind==="hourly_contract"?"Timelønn × godkjente timer. Timescenarioer "+row.hourly_hours_scenarios.join(" / ")+" timer; sats og timer uavklart.":"Utlysningseksempel, full stilling "+row.full_time_annual_range_ore.map(n=>n/100).join("–")+" kr per år. "+row.comparison.map(a=>a.employment_percent+" %: "+(a.min_monthly_gross_ore/100).toFixed(2)+"–"+(a.max_monthly_gross_ore/100).toFixed(2)+" kr/mnd.").join("; ")+(row.position_code==="1017"?" Statlig kode 1017: 3 % årlig automatisk lønnsutvikling i inntil fire år.":""))+" Ingen individuell kontrakt eller utbetaling bokført.";
      const link=doc.createElement("a");link.href=row.source;link.textContent=" Kilde";link.target="_blank";link.rel="noopener noreferrer";p.appendChild(link);section.appendChild(p);
     }
    }
    if(r.review_holds){
     const heading=doc.createElement("h6");heading.textContent="Kartlagte profiler med uavklart inntektsgrunnlag";section.appendChild(heading);
     const coverage=doc.createElement("p");coverage.id="civiPopulationEconomicCoverage";coverage.textContent=r.modeled_count+" av "+r.total+" har lønns- eller betinget budsjettmodell. "+r.review_hold_count+" profiler har eksplisitt avklaringsbehov.";section.appendChild(coverage);
     for(const h of r.review_holds){const p=doc.createElement("p");p.dataset.npcReviewHold=h.candidate_id;p.textContent=h.name+": "+h.reason+" Betingede delutgifter "+(h.partial_household_cost_ore/100).toFixed(2)+" kr/mnd. Ingen inntekt bokført.";if(h.source){const a=doc.createElement("a");a.href=h.source;a.textContent=" Kilde";a.target="_blank";a.rel="noopener noreferrer";p.appendChild(a);}section.appendChild(p);}
    }
    if(r.activity_budgets){
     const heading=doc.createElement("h6");heading.textContent="Daglig kjøpekraft – mat og aktivitetsbudsjett";section.appendChild(heading);
     const count=doc.createElement("p");count.id="civiPopulationActivityBudgetCount";count.textContent=r.activity_budgets.rows.filter(x=>x.kind==="simulated_cash").length+" simulerte kontantbudsjetter; "+r.activity_budgets.rows.filter(x=>x.kind==="funding_unresolved").length+" uten avklart disponibel inntekt.";section.appendChild(count);
     for(const b of r.activity_budgets.rows){
      const p=doc.createElement("p");p.dataset.npcActivityBudget=b.candidate_id;
      p.textContent=b.name+": "+(b.kind==="simulated_cash"?"Mat tilgjengelig "+(b.food_ceiling_ore/100).toFixed(2)+" kr. Fritidsramme "+(b.leisure_ceiling_ore/100).toFixed(2)+" kr. "+b.food.completed_count+" simulerte måltider. Transportbillett "+(b.transport_ticket_paid?"simulert betalt":"ikke simulert betalt")+".":"Disponibel inntekt uavklart; betalte aktiviteter må avklares.")+" Ingen bestilling eller invitasjon sendt.";section.appendChild(p);
     }
    }
    const note=doc.createElement("p");note.textContent="Ingen antatt lønn, stønad eller pensjon for uavklarte profiler. De "+r.projected_count+" månedsøkonomiene er fiktive scenarioer. Ingen belastning av spillerkonto.";section.appendChild(note);net.appendChild(section);
   }
   if(population.agentMemory?.ok){
    const m=population.agentMemory,section=doc.createElement("section");section.id="civiPopulationAgentMemory";
    const h=doc.createElement("h5");h.textContent="Civication AI – episodisk hukommelse";section.appendChild(h);
    const count=doc.createElement("p");count.id="civiPopulationAgentMemoryCount";count.textContent=m.rows.length+" individuelle hukommelser; "+m.visible_event_count+" registrerte simulerte episoder.";section.appendChild(count);
    const note=doc.createElement("p");note.textContent="Isolert nettleserlagring. Avviste eller ubesvarte initiativ gir tre døgns pause mot samme person. Ingen nye hendelser oppdiktet.";section.appendChild(note);net.appendChild(section);
   }
   if(population.agentActionHistory?.ok){
    const r=population.agentActionHistory,section=doc.createElement("section");section.id="civiPopulationAgentActionHistory";
    const h=doc.createElement("h5");h.textContent="Civication AI – utførte interne oppgaver";section.appendChild(h);
    const count=doc.createElement("p");count.id="civiPopulationAgentActionCount";count.textContent=r.rows.length+" handlingsjournaler; "+r.completed_count+" utførte interne oppgaver.";section.appendChild(count);
    for(const row of r.rows){const p=doc.createElement("p");p.dataset.npcAgentAction=row.candidate_id;const a=row.recent_actions[0];p.textContent=row.name+": "+row.completed_count+" interne oppgaver. "+(a?(a.artifact.next_step||a.artifact.items?.join(", ")||"Intern oppgave"):"Ingen registrert intern oppgave ennå.");section.appendChild(p);}
    const note=doc.createElement("p");note.textContent="Utført internt planarbeid, ikke fysiske aktiviteter. Tidligere oppgaver påvirker neste periodes intensjoner. Ingen betaling eller invitasjon.";section.appendChild(note);net.appendChild(section);
   }
   if(population.agentDailyPlans?.ok){
    const r=population.agentDailyPlans,section=doc.createElement("section");section.id="civiPopulationAgentDailyPlans";
    const h=doc.createElement("h5");h.textContent="Civication AI – selvstendige planbeslutninger";section.appendChild(h);
    const count=doc.createElement("p");count.id="civiPopulationAgentDailyPlanCount";count.textContent=r.recorded_count+" av "+r.rows.length+" beslutninger registrert i perioden; "+r.internal_count+" interne planer, "+r.held_count+" avventer handlingsavklaring.";section.appendChild(count);
    for(const row of r.rows){
     const p=doc.createElement("p");p.dataset.npcAgentPlan=row.candidate_id;
     p.textContent=row.name+": "+(row.record?row.record.subject+" – "+(row.record.status==="internal_plan_recorded"?"intern plan registrert":"avventer handlingsavklaring"):"ingen registrert plan på dette tidspunktet")+(row.changed_since_plan?". Intensjonen har endret seg.":"");section.appendChild(p);
    }
    const note=doc.createElement("p");note.textContent="Inntil én selvstendig planbeslutning per karakter per seks spilltimer. Ingen aktivitet, betaling eller invitasjon gjennomført.";section.appendChild(note);net.appendChild(section);
   }
   if(population.agentIntelligence?.ok){
    const r=population.agentIntelligence,section=doc.createElement("section");section.id="civiPopulationAgentIntelligence";
    const h=doc.createElement("h5");h.textContent="Civication AI – individuelle intensjoner";section.appendChild(h);
    const count=doc.createElement("p");count.id="civiPopulationAgentCount";count.textContent=r.agents.length+" individuelle agenter med personlig mål, interesser og beslutningsforslag.";section.appendChild(count);
    const labels={rest:"hvile",meal_review:"måltid",routine_review:"planlagt aktivitet",contact_review:"sosial kontakt",culture_price_review:"kulturprisvurdering",finance_review:"økonomisk avklaring",goal_planning:"arbeid med eget mål",interest_planning:"planlegge interesseaktivitet"};
    for(const a of r.agents){
     const d=doc.createElement("details");d.dataset.npcAgent=a.candidate_id;
     const summary=doc.createElement("summary");summary.textContent=a.name+" – "+(labels[a.selected.kind]||a.selected.kind);d.appendChild(summary);
     const p=doc.createElement("p");p.textContent="Personlighet: "+a.identity.personality+". Mål: "+a.identity.goal+". Interesser: "+a.identity.interests.join(", ")+". Behov: "+(a.state.needs_observed?"simulerte observasjoner":"ikke observert")+". Relasjonshukommelse: "+a.memory.relations.length+" forbindelser. Episoder: "+(a.memory.episodic?.episode_count??0)+". Prioritet: "+(labels[a.selected.kind]||a.selected.kind)+". Privat tidsbegrensning må respekteres.";d.appendChild(p);section.appendChild(d);
    }
    const note=doc.createElement("p");note.textContent="Intensjonsforslag, ikke gjennomførte handlinger. Ingen nye vennskap, betalinger eller invitasjoner opprettet.";section.appendChild(note);net.appendChild(section);
   }
   if(population.culturePriceReview?.ok){
    const r=population.culturePriceReview,section=doc.createElement("section");section.id="civiPopulationCulturePriceReview";
    const h=doc.createElement("h5");h.textContent="Kulturpriser – historisk sammenligning mot individuelle budsjetter";section.appendChild(h);
    const count=doc.createElement("p");count.id="civiPopulationCulturePriceCount";count.textContent=r.matched_count+" av "+r.rows.length+" kulturrutiner har prisreferanse; "+r.unmatched_count+" mangler prisgrunnlag.";section.appendChild(count);
    const labels={within_simulated_budget:"innenfor simulert fritidsramme",insufficient_simulated_budget:"over simulert fritidsramme",funding_unresolved:"inntekt uavklart",no_price_barrier:"ingen prisbarriere for inngang"};
    for(const row of r.rows){
     const p=doc.createElement("p");p.dataset.npcCulturePrice=row.routine_id;p.textContent=row.name+" · "+row.activity+": "+(row.alternatives.length?row.alternatives.map(a=>a.title+" "+a.price_ore/100+" kr ("+(labels[a.affordability]||a.affordability)+")").join("; "):"Prisgrunnlag mangler.");
     for(const a of row.alternatives){const link=doc.createElement("a");link.href=a.source_url;link.textContent=" Kilde";link.target="_blank";link.rel="noopener noreferrer";p.appendChild(link);}section.appendChild(p);
    }
    const note=doc.createElement("p");note.textContent="Kun tidligere dokumenterte prisreferanser. Transport, aktuell pris, arrangementstilknytning og adgang er ikke bekreftet. Ingen invitasjon eller betaling.";section.appendChild(note);net.appendChild(section);
   }
   if(population.restaurantChoices?.ok){
    const section=doc.createElement("section");section.id="civiPopulationRestaurantChoices";
    const h=doc.createElement("h5");h.textContent="Historiske menyreferanser – selvstendige restaurantvalg";section.appendChild(h);
    for(const g of population.restaurantChoices.groups){
     for(const c of g.candidates){
      const line=doc.createElement("p");line.dataset.npcRestaurantChoice=c.venue_id;line.dataset.npcRestaurantGroup=g.id;
      line.textContent=(c===g.preferred?"Foretrukket priseksempel: ":"Alternativt priseksempel: ")+c.name+" · "+c.menu_period+" · "+c.orders.map(o=>o.name+": "+o.dish_name+" "+o.price_ore/100+" kr").join("; ")+" · Samlet "+c.total_ore/100+" kr.";section.appendChild(line);
      const link=doc.createElement("a");link.href=c.source_url;link.textContent="Menykilde: "+c.name;link.target="_blank";link.rel="noopener noreferrer";section.appendChild(link);
     }
     if(!g.preferred){const line=doc.createElement("p");line.textContent="Ingen felles rimelig menyreferanse.";section.appendChild(line);}
    }
    const note=doc.createElement("p");note.textContent="Fiktive matpreferanser og individuelle budsjettgrenser. Sesongmenyer fra restaurantenes egne nettsider, ikke verifiserte Fysen-priser. Ingen bekreftet januarservering, reservasjon eller ny betaling.";section.appendChild(note);net.appendChild(section);
   }
   if(population.economicSocialPriorities?.ok){
    const r=population.economicSocialPriorities,section=doc.createElement("section");section.id="civiPopulationEconomicSocialPriorities";
    const h=doc.createElement("h5");h.textContent="Avtalevalg med deltakernes simulerte kjøpekraft";section.appendChild(h);
    const labels={budget:"eget fritidsbudsjett for lavt",participant_funding_unresolved:"deltakers inntekt uavklart",participant_budget_missing:"deltakers budsjett mangler",participant_budget_insufficient:"deltakers fritidsbudsjett for lavt",participant_cumulative_budget:"samlet deltakerbudsjett overskredet",cost_scope_unverified:"prisfordeling uavklart",higher_priority_conflict:"kolliderer med prioritert aktivitet"};
    for(const d of r.decisions){const p=doc.createElement("p");p.dataset.npcEconomicPriority=d.id;p.textContent=d.topic+(d.id==="fixture_priority_free_cycling"?" (gratis testalternativ)":"")+": "+(d.status==="preferred_review_only"?"foretrukket forslag":d.reasons.map(x=>labels[x]||x).join(", "));section.appendChild(p);}
    const note=doc.createElement("p");note.textContent="Felles kontroll av alle deltakeres fritidsrammer. Fiktive testpriser, ingen betaling eller invitasjon sendt.";section.appendChild(note);net.appendChild(section);
   }
   if(population.socialPriorities?.ok){
    const section=doc.createElement("section");section.id="civiPopulationSocialPriorities";
    const h=doc.createElement("h5");h.textContent="Sunnivas fiktive avtaleprioritering";section.appendChild(h);
    const reasons={higher_priority_conflict:"kolliderer med prioritert aktivitet",budget:"over testbudsjettet",existing_commitment:"eksisterende forpliktelse",clearance_missing:"tilgjengelighet ikke avklart",rest_or_leisure_limit:"for lite fritid"};
    for(const d of population.socialPriorities.decisions){
     const p=doc.createElement("p");p.dataset.npcPriority=d.id;
     p.textContent=d.topic+": "+(d.status==="preferred_review_only"?"foretrukket forslag":d.reasons.map(r=>reasons[r]||r).join(", "));section.appendChild(p);
    }
    const b=doc.createElement("p");b.textContent="Beregnet gjenværende testbudsjett: "+population.socialPriorities.remaining_budget_ore/100+" kr. Ingen avtale eller betaling er gjennomført.";section.appendChild(b);net.appendChild(section);
   }
   area.appendChild(net);
  }
  const n=doc.createElement("p");n.textContent="Simulerte testverdier, ingen billett eller belastning av spillerens konto.";area.appendChild(n);section.appendChild(area);
 }
 const body=doc.createElement("div");body.innerHTML=card?context.card.render(card):dir.render(rows);section.appendChild(body);
 if(card){const back=doc.createElement("button");back.type="button";back.className="civi-btn secondary";back.textContent="Tilbake til bekjentskaper";back.addEventListener("click",()=>{selected=null;refresh();});section.appendChild(back);}
 else body.querySelectorAll("[data-civi-population-friend]").forEach(b=>b.addEventListener("click",()=>{selected=b.getAttribute("data-civi-population-friend");refresh();}));
 return true;
}
function start(){if(w.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true)return false;if(started)return refresh();started=true;for(const ev of ["civi:dayPhaseChanged","civi:travelStateUpdated","civi:inboxChanged","updateProfile","civi:cultureRehearsalClockChanged"])w.addEventListener(ev,refresh);return refresh();}
w.CivicationPopulationPilotUI={start,refresh};
})(window);
