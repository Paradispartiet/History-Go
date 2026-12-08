/** Experimental one-segment RAM lookahead, no autoplay or persistence.
 * Caller may prepare only a committed next segment during current playback.
 * Clear on stop, scene/choice boundary, or voice/tempo change.
 */
(function(root){
  "use strict";
  /** @typedef {{text:string,voiceId?:string,language?:string,rate:number,pitch:number}} SpeechRequest */
  /** @typedef {{samples:Float32Array,sampleRate:number}} PcmResult */
  /** @param {{synthesize:(request:SpeechRequest,signal:AbortSignal)=>Promise<PcmResult>}} model */
  function createSpeechLookahead(model){
    if(!model || typeof model.synthesize!=="function")throw new TypeError("Local model required");
    /** @type {{key:string,controller:AbortController,promise:Promise<PcmResult>}|null} */
    let prepared=null;
    /** @type {Promise<unknown>} */
    let tail=Promise.resolve();
    /** @param {SpeechRequest} request */
    function project(request){
      return {text:request.text,voiceId:request.voiceId||"",language:request.language||"nb-NO",rate:request.rate,pitch:request.pitch};
    }
    function clear(){
      const stale=prepared;
      prepared=null;
      stale?.controller.abort();
    }
    /** @param {SpeechRequest} request @param {AbortSignal} signal */
    function enqueue(request,signal){
      const promise=tail.then(()=>{
        if(signal.aborted)throw new DOMException("Speech cancelled","AbortError");
        return model.synthesize(request,signal);
      });
      // Even an uncooperative model must finish before another job starts.
      tail=promise.then(()=>undefined,()=>undefined);
      return promise;
    }
    /** @param {SpeechRequest} request */
    function prepareNext(request){
      if(typeof request?.text!=="string"||!request.text.trim()||request.text.length>500||!Number.isFinite(request.rate)||request.rate<=0||!Number.isFinite(request.pitch)||request.pitch<=0){
        clear();return Promise.resolve(false);
      }
      const segment=project(request), key=JSON.stringify(segment);
      if(prepared?.key===key)return prepared.promise.then(()=>true,()=>false);
      clear();
      const controller=new AbortController();
      const promise=enqueue(segment,controller.signal).then(result=>{
        if(controller.signal.aborted)throw new DOMException("Speech cancelled","AbortError");
        if(!result||!(result.samples instanceof Float32Array)||!Number.isInteger(result.sampleRate)||result.sampleRate<8000||result.sampleRate>96000||!result.samples.length||result.samples.length>result.sampleRate*15)throw new RangeError("Prepared PCM exceeds limits");
        const samples=new Float32Array(result.samples);
        for(const value of samples)if(!Number.isFinite(value)||Math.abs(value)>1)throw new RangeError("Invalid prepared PCM");
        return {samples,sampleRate:result.sampleRate};
      });
      const entry={key,controller,promise};
      prepared=entry;
      return promise.then(()=>true,()=>{if(prepared===entry)prepared=null;return false;});
    }
    /** @param {SpeechRequest} request @param {AbortSignal} signal */
    function synthesize(request,signal){
      if(signal.aborted){clear();return Promise.reject(new DOMException("Speech cancelled","AbortError"));}
      const segment=project(request), key=JSON.stringify(segment);
      const entry=prepared?.key===key?prepared:null;
      if(entry)prepared=null;
      else clear();
      const controller=entry?.controller||new AbortController();
      const promise=entry?.promise||enqueue(segment,controller.signal);
      return new Promise((resolve,reject)=>{
        const abort=()=>{controller.abort();reject(new DOMException("Speech cancelled","AbortError"));};
        signal.addEventListener("abort",abort,{once:true});
        if(signal.aborted)abort();
        promise.then(value=>{signal.removeEventListener("abort",abort);if(!signal.aborted)resolve(value);},reason=>{signal.removeEventListener("abort",abort);reject(reason);});
      });
    }
    return {prepareNext,synthesize,clear};
  }
  root.CivicationSpeechLookahead={createSpeechLookahead};
})(typeof window!=="undefined"?window:globalThis);
