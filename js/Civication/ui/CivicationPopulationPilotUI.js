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
 const note=doc.createElement("p");note.textContent="Fiktive karakterer. Du kan møte dem i St. Hanshaugen park og ved Sognsvann når ukeplanen og spillklokken stemmer.";section.appendChild(note);
 const plans=adapter.getPublicDayPlans?.()||[];
 const agenda=doc.createElement("section");agenda.setAttribute("aria-label","Planlagte aktiviteter i byen");
 const agendaHeading=doc.createElement("h4");agendaHeading.textContent="Byliv i dag – planlagte aktiviteter";agenda.appendChild(agendaHeading);
 const disclaimer=doc.createElement("p");disclaimer.textContent="Simulerte, offentlige ukeplaner. Planene bekrefter ikke at karakterene har ankommet.";agenda.appendChild(disclaimer);
 if(!plans.length){const empty=doc.createElement("p");empty.textContent="Ingen flere planlagte pilotaktiviteter i dag.";agenda.appendChild(empty);}
 else{
  const list=doc.createElement("ul");
  const time=n=>String(Math.floor(n/60)%24).padStart(2,"0")+":"+String(n%60).padStart(2,"0")+(n>=1440?" (+1 dag)":"");
  for(const p of plans){const li=doc.createElement("li");li.textContent=time(p.startMinute)+"–"+time(p.endMinute)+" · "+p.placeName+" · "+p.activity+" · "+(p.status==="planned_window"?"Planlagt tidsrom nå":"Planlagt senere");list.appendChild(li);}
  agenda.appendChild(list);
 }
 section.appendChild(agenda);
 if(feedback){const msg=doc.createElement("p");msg.setAttribute("role","status");msg.textContent=feedback;section.appendChild(msg);}
 for(const op of ops){
  const button=doc.createElement("button");button.type="button";button.className="civi-btn secondary";button.textContent="Hils på "+op.name;
  button.addEventListener("click",()=>{const r=adapter.greet(op.eventId);feedback=r.ok?"Du hilste på "+op.name+".":"Møtet er ikke tilgjengelig nå.";refresh();});section.appendChild(button);
 }
 const body=doc.createElement("div");body.innerHTML=card?context.card.render(card):dir.render(rows);section.appendChild(body);
 if(card){const back=doc.createElement("button");back.type="button";back.className="civi-btn secondary";back.textContent="Tilbake til bekjentskaper";back.addEventListener("click",()=>{selected=null;refresh();});section.appendChild(back);}
 else body.querySelectorAll("[data-civi-population-friend]").forEach(b=>b.addEventListener("click",()=>{selected=b.getAttribute("data-civi-population-friend");refresh();}));
 return true;
}
function start(){if(w.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true)return false;if(started)return refresh();started=true;for(const ev of ["civi:dayPhaseChanged","civi:travelStateUpdated","civi:inboxChanged","updateProfile"])w.addEventListener(ev,refresh);return refresh();}
w.CivicationPopulationPilotUI={start,refresh};
})(window);
