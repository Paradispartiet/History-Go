// Browser-serializable predicate used only by the Grini acceptance gate.
// The round owns the canonical image identity. In editorial mode it is
// intentionally CSS-hidden, and its lazy image may still be pending.
export function collectionPreviewEvidence({iconId, selector, editorial}) {
  const source = document.getElementById(iconId);
  const sourceImage = source?.querySelector(':scope > img.pc-person-img');
  const action = document.querySelector(selector);
  const image = editorial ? action?.querySelector('img') : sourceImage;
  const rect = action?.getBoundingClientRect();
  const imageRect = image?.getBoundingClientRect();
  if (!(sourceImage instanceof HTMLImageElement) || !(action instanceof HTMLElement) ||
      action.hidden || action.getAttribute('aria-hidden') === 'true' ||
      !rect || rect.width <= 0 || rect.height <= 0 ||
      getComputedStyle(action).visibility === 'hidden' ||
      (editorial && (!(action instanceof HTMLButtonElement) || action.closest('[data-pc-editorial-round]')?.dataset.pcEditorialRound !== iconId)) ||
      !(image instanceof HTMLImageElement) || !image.complete || image.naturalWidth <= 0 ||
      !imageRect || imageRect.width <= 0 || imageRect.height <= 0 || getComputedStyle(image).visibility === 'hidden') return null;
  const src = image.getAttribute('src');
  if (!src || src !== sourceImage.getAttribute('src')) return null;
  // A completed canonical request with zero pixels is a genuine broken
  // source, not the pending hidden-image case. Keep that error fail-closed.
  if (sourceImage.complete && sourceImage.naturalWidth <= 0) return null;
  return {loaded:true,src,naturalWidth:image.naturalWidth,representation:editorial?'editorial':'canonical'};
}
