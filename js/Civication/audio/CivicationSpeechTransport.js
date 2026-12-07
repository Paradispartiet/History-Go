/**
 * Experimental speech transport. Not loaded by the game, no provider selected.
 * A backend receives only a spoken segment and presentation parameters.
 * The player retains ownership of game state, checkpoints and microphone.
 */
(function (root) {
  "use strict";
  /**
   * @typedef {{text:string, voiceId?:string, rate:number, pitch:number, language?:string}} SpeechRequest
   * @typedef {{speak:(request:SpeechRequest, events:{end:()=>void,error:(reason:unknown)=>void})=>void,cancel:()=>void}} SpeechBackend
   */
  /** @param {SpeechBackend} backend */
  function createTransport(backend) {
    if (!backend || typeof backend.speak !== "function" || typeof backend.cancel !== "function") {
      throw new TypeError("Invalid speech backend");
    }
    let generation = 0;
    let active = false;

    function cancel() {
      generation++;
      const wasActive = active;
      active = false;
      if (wasActive) {
        try { backend.cancel(); } catch { /* stale callbacks remain invalid */ }
      }
    }

    /**
     * A user gesture must be supplied by the calling player. No automatic
     * fallback or retries: they could repeat a partial utterance.
     * @param {SpeechRequest} request
     * @param {{end:()=>void,error:(reason:unknown)=>void}} events
     */
    function speak(request, events) {
      if (!request || typeof request.text !== "string" || !request.text.trim()
          || !Number.isFinite(request.rate) || request.rate <= 0
          || !Number.isFinite(request.pitch) || request.pitch <= 0
          || !events || typeof events.end !== "function" || typeof events.error !== "function") {
        throw new TypeError("Invalid speech request");
      }
      cancel();
      const token = generation;
      active = true;
      /** @param {boolean} success @param {unknown} [reason] */
      function finish(success, reason) {
        if (!active || generation !== token) return;
        active = false;
        if (success) events.end();
        else events.error(reason);
      }
      // Explicit projection prevents accidental forwarding of account, scene
      // identifiers or other player-owned data to a future backend.
      const segment = {
        text: request.text,
        voiceId: typeof request.voiceId === "string" ? request.voiceId : "",
        language: typeof request.language === "string" ? request.language : "nb-NO",
        rate: request.rate,
        pitch: request.pitch
      };
      try {
        backend.speak(segment, {end: () => finish(true), error: reason => finish(false, reason)});
      } catch (reason) {
        if (active && generation === token) finish(false, reason);
        else throw reason;
      }
    }
    return {speak, cancel, isActive: () => active};
  }

  /**
   * Existing Web Speech transport, explicitly supplied by the caller.
   * No new voice engine, fetch, playback files or provider authorization.
   * @param {SpeechSynthesis} synthesis
   * @param {typeof SpeechSynthesisUtterance} Utterance
   */
  function createSystemBackend(synthesis, Utterance) {
    if (!synthesis || typeof synthesis.speak !== "function"
        || typeof synthesis.cancel !== "function" || typeof Utterance !== "function") {
      throw new TypeError("System speech unavailable");
    }
    return {
      /** @param {SpeechRequest} request @param {{end:()=>void,error:(reason:unknown)=>void}} events */
      speak(request, events) {
        const utterance = new Utterance(request.text);
        utterance.lang = request.language || "nb-NO";
        utterance.rate = request.rate;
        utterance.pitch = request.pitch;
        const voice = synthesis.getVoices?.().find(v => v.voiceURI === request.voiceId);
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang;
        }
        utterance.onend = events.end;
        utterance.onerror = event => events.error(event.error);
        synthesis.speak(utterance);
      },
      cancel() { synthesis.cancel(); }
    };
  }

  // Exposed only when explicitly loaded by a future integration.
  root.CivicationSpeechTransport = {createTransport, createSystemBackend};
})(typeof window !== "undefined" ? window : globalThis);
