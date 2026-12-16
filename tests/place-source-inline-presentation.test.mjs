import test from "node:test";
import assert from "node:assert/strict";
import {JSDOM} from "jsdom";
import {syncInlineSourcePresentation, restoreInlineSourcePresentation} from "../js/ui/place-sheet/sections/source-inline-presentation.ts";

function fixture(){
  const dom=new JSDOM(`<div id="placeCard">
    <section id="root" data-place-id="p">
      <section data-hg-place-sheet-owner="stories"><article data-story-id="s"><footer class="pc-story-sources"><a class="pc-story-source" href="https://example.org/story">Arkiv</a><span class="pc-story-source">Bok</span></footer></article>
      <article data-story-id="unmatched"><footer class="pc-story-sources"><span class="pc-story-source">Bok</span></footer></article></section>
      <section data-hg-place-sheet-owner="chronology"><div class="hg-place-timeline-copy"><p id="source"><a href="https://example.org/event">Kilde</a></p><p id="narrative">Historie <a href="https://example.org/event">Kilde</a></p></div></section>
      <section data-hg-place-sheet-owner="news"><a class="hg-place-news-source" href="https://example.org/news">Kilde</a><a id="read" href="https://example.org/news">Les nyheten</a></section>
      <section data-hg-place-sheet-owner="before-after"><figure><figcaption><span id="credit">Fotograf · CC BY 4.0</span><a id="photo" href="https://example.org/photo">Bildekilde ↗</a></figcaption></figure></section>
      <section data-hg-place-sheet-owner="language"><div class="hg-language-sources"><a href="https://example.org/lang">Språkkilde</a></div></section>
    </section>
    <dialog data-hg-place-sheet-sources="1" data-place-id="p"><section id="owner">
      <section data-source-context-kind="story" data-source-context-id="s"><ul class="hg-place-source-list"><li><a href="https://example.org/story">Arkiv ↗</a></li><li>Bok<small> · 1900</small></li></ul></section>
      <section data-source-context-kind="chronology"><a href="https://example.org/event">Kilde</a></section>
      <section data-source-context-kind="article"><a href="https://example.org/news">Kilde</a></section>
      <section class="hg-place-image-credits"><a href="https://example.org/photo">Originalkilde</a></section>
      <section data-source-context-kind="language"><a href="https://example.org/lang">Språkkilde</a></section>
    </section></dialog>
  </div>`);
  const doc=dom.window.document;
  return {dom,doc,root:doc.querySelector("#root"),owner:doc.querySelector("#owner")};
}
test("only covered inline references are suppressed; preserve credit, navigation and narrative",()=>{
  const {dom,doc,root,owner}=fixture();
  syncInlineSourcePresentation(root,owner,"p");
  const marked=sel=>doc.querySelector(sel).hasAttribute("data-hg-source-in-popup");
  for(const selector of ['[data-story-id="s"] footer','#source','.hg-place-news-source','#photo','.hg-language-sources']) assert.equal(marked(selector),true,selector);
  for(const selector of ['[data-story-id="unmatched"] footer','#narrative','#read','#credit']) assert.equal(marked(selector),false,selector);
  restoreInlineSourcePresentation(root);
  assert.equal(root.querySelectorAll("[data-hg-source-in-popup]").length,0);
  dom.window.close();
});
test("different place identity never suppresses references",()=>{
  const {dom,root,owner}=fixture();
  syncInlineSourcePresentation(root,owner,"p");
  owner.closest("dialog").dataset.placeId="other";
  syncInlineSourcePresentation(root,owner,"p");
  assert.equal(root.querySelectorAll("[data-hg-source-in-popup]").length,0);
  dom.window.close();
});
test("a partial source list remains visible until complete",()=>{
  const {dom,doc,root,owner}=fixture();
  owner.querySelector('[data-source-context-kind="story"] li:last-child').remove();
  syncInlineSourcePresentation(root,owner,"p");
  assert.equal(doc.querySelector('[data-story-id="s"] footer').hasAttribute("data-hg-source-in-popup"),false);
  dom.window.close();
});
