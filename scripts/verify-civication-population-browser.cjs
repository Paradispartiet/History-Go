// Real browser boot and UI; only game calendar and arrival state are seeded.
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const fs=require("node:fs");
const origin=process.env.CIVICATION_TEST_ORIGIN||"http://127.0.0.1:8765";
(async()=>{
 const browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:1024,height:768}});
 const page=await context.newPage();
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 const output="reports/civication-population-browser";
 fs.mkdirSync(output,{recursive:true});
 const url=origin+"/Civication.html?populationPilot=1";
 const ready=async()=>{
  await page.waitForFunction(()=>window.CIVICATION_POPULATION_INVITATIONS_ENABLED===true&&window.CivicationPopulationRuntimeAdapter?.getPilotStatus?.().candidates===55,{},{timeout:90000});
  await page.locator("#civiPopulationPilot").waitFor({timeout:15000});
 };
 const arrive=async(day,minute=600,place="st_hanshaugen_park",phase="forenoon")=>page.evaluate(({d,minute,place,phase})=>{
  window.CivicationCalendar.setClock({startDateISO:"2026-01-05",dayIndex:d,currentMinutes:minute,phase,isLoggedIn:false});
  window.CivicationTravelState.setState({currentLocation:{placeId:place,status:"arrived",dayIndex:d,calendarMinute:minute-5}});
  window.CivicationPopulationPilotUI.refresh();
 },{d:day,minute,place,phase});
 const section=page.locator("#civiPopulationPilot");
 const greet=section.getByRole("button",{name:"Hils på Anita Novak",exact:true});
 try{
  await page.goto(origin+"/Civication.html",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>!!window.CivicationFriendMessages&&!!window.CivicationCalendar,{},{timeout:90000});
  assert.equal(await page.locator("#civiPopulationPilot").count(),0,"default boot has no pilot UI");
  await page.goto(url,{waitUntil:"domcontentloaded"});await ready();
  await arrive(6);
  await greet.click();
  await section.getByRole("button",{name:"Anita Novak",exact:true}).waitFor();
  assert.equal(await greet.count(),0,"duplicate greeting unavailable");
  const relation=()=>page.evaluate(()=>window.CivicationFriendMessages.getSocialRelationship("npc:candidate_health_b04_010"));
  assert.equal((await relation()).relationshipLevel,1);
  await page.reload({waitUntil:"domcontentloaded"});await ready();
  assert.equal((await relation()).relationshipLevel,1,"persisted after reload");
  await arrive(6);assert.equal(await greet.count(),0);
  await arrive(13);await greet.click();assert.equal((await relation()).relationshipLevel,2);
  await section.getByRole("button",{name:"Anita Novak",exact:true}).click();
  await section.getByRole("heading",{name:"Anita Novak",exact:true}).waitFor();
  assert.match(await section.innerText(),/langrenn/i);
  await page.screenshot({path:output+"/acquaintance.png",fullPage:true});
  await section.getByRole("button",{name:"Tilbake til bekjentskaper",exact:true}).click();
  await arrive(14,630,"sognsvann");
  await section.getByRole("button",{name:"Hils på Janne Okoye",exact:true}).click();
  await section.getByRole("button",{name:"Janne Okoye",exact:true}).waitFor();
  // Tuesday in week three: verify the finite departure window at Myraløkka.
  const isak=section.getByRole("button",{name:"Hils på Isak Farah",exact:true});
  await arrive(16,660,"kuba_parken");assert.equal(await isak.count(),0,"wrong river area");
  await arrive(16,659,"myralokka");assert.equal(await isak.count(),0,"before departure");
  await arrive(16,660,"myralokka");await isak.waitFor();
  await arrive(16,669,"myralokka");await isak.waitFor();
  await arrive(16,670,"myralokka");assert.equal(await isak.count(),0,"departure window ended");
  // Next weekly occurrence can be greeted normally and persists in the same register.
  await arrive(23,660,"myralokka");await isak.click();
  await section.getByRole("button",{name:"Isak Farah",exact:true}).waitFor();
  assert.equal(await isak.count(),0,"river greeting cannot repeat");
  const mikkel=section.getByRole("button",{name:"Hils på Mikkel Okafor",exact:true});
  await arrive(24,989,"vigelandsparken","afternoon");assert.equal(await mikkel.count(),0);
  await arrive(24,990,"vigelandsparken","afternoon");await mikkel.waitFor();
  await arrive(24,1000,"vigelandsparken","afternoon");assert.equal(await mikkel.count(),0);
  await arrive(31,990,"vigelandsparken","afternoon");await mikkel.click();
  await section.getByRole("button",{name:"Mikkel Okafor",exact:true}).waitFor();
  assert.equal(await mikkel.count(),0,"Vigeland greeting cannot repeat");
  const kari=section.getByRole("button",{name:"Hils på Kari Dervishi",exact:true});
  await arrive(32,1080,"botanisk_hage","evening");assert.equal(await kari.count(),0,"winter closing");
  await arrive(88,1080,"botanisk_hage","evening");await kari.click();
  await section.getByRole("button",{name:"Kari Dervishi",exact:true}).waitFor();
  const rania=section.getByRole("button",{name:"Hils på Rania Vik",exact:true});
  await arrive(91,540,"ostensjovannet");assert.equal(await rania.count(),0,"whole wetland not meeting point");
  await arrive(91,540,"ostensjovannet_fugletarn");await rania.click();
  await section.getByRole("button",{name:"Rania Vik",exact:true}).waitFor();
  assert.equal(await rania.count(),0,"quiet greeting cannot repeat");
  const nora=section.getByRole("button",{name:"Hils på Nora Bakke",exact:true});
  await arrive(93,1080,"st_hanshaugen_park","evening");assert.equal(await nora.count(),0);
  await arrive(93,1079,"deichman_bjorvika","evening");assert.equal(await nora.count(),0);
  await arrive(93,1080,"deichman_bjorvika","evening");await nora.waitFor();
  await arrive(93,1090,"deichman_bjorvika","evening");assert.equal(await nora.count(),0);
  await arrive(100,1080,"deichman_bjorvika","evening");await nora.click();
  await section.getByRole("button",{name:"Nora Bakke",exact:true}).waitFor();
  assert.equal(await nora.count(),0,"library greeting cannot repeat");
  // Anita is the same NPC in park and library, not a new identity.
  await arrive(106,1140,"deichman_bjorvika","evening");await greet.click();
  assert.equal((await relation()).relationshipLevel,3,"same relation across venues");
  const hanna=section.getByRole("button",{name:"Hils på Hanna Iversen",exact:true});
  await arrive(107,1079,"house_of_nerds","evening");assert.equal(await hanna.count(),0);
  await arrive(107,1080,"house_of_nerds","evening");await hanna.click();
  await section.getByRole("button",{name:"Hanna Iversen",exact:true}).waitFor();
  assert.equal(await hanna.count(),0,"games greeting cannot repeat");
  await arrive(111,600,"house_of_nerds","forenoon");
  assert.equal(await section.getByRole("button",{name:"Hils på Rafael Hovland",exact:true}).count(),0,"before opening");
  const sander=section.getByRole("button",{name:"Hils på Sander Okafor",exact:true});
  await arrive(117,749,"cafe_engebret","lunch");assert.equal(await sander.count(),0);
  await arrive(117,750,"cafe_engebret","lunch");await sander.click();
  await section.getByRole("button",{name:"Sander Okafor",exact:true}).waitFor();
  assert.equal(await sander.count(),0,"restaurant greeting cannot repeat");
  await arrive(119,720,"cafe_engebret","lunch");
  assert.equal(await section.getByRole("button",{name:"Hils på Yusuf Lind",exact:true}).count(),0,"Sunday closed");
  await arrive(118,720,"salt_oslo","lunch");
  assert.equal(await section.getByRole("button",{name:"Hils på Markus Karimi",exact:true}).count(),0,"SALT suspended");
  await page.goto(origin+"/Civication.html",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>!!window.CivicationFriendMessages,{},{timeout:90000});
  assert.equal(await page.locator("#civiPopulationPilot").count(),0);
  console.log("Population browser pilot passed: default off, first encounter, reload, duplicate guard, second encounter and character card.");
 }catch(e){await page.screenshot({path:output+"/failure.png",fullPage:true}).catch(()=>{});throw e;}
 finally{fs.writeFileSync(output+"/page-errors.json",JSON.stringify(errors,null,2));await context.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
