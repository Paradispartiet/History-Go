/**
 * Experimental local PCM speech backend. A caller supplies an already loaded
 * model runtime; this module neither loads models nor sends network requests.
 * Model synthesis must honor rate/pitch itself. Playback is at native speed.
 */
(function(root){
  "use strict";
  /**
   * @typedef {{text:string, voiceId?:string, rate:number, pitch:number, language?:string}} SpeechRequest
   * @typedef {{samples:Float32Array,sampleRate:number}} PcmResult
   * @param {{synthesize:(request:SpeechRequest,signal:AbortSignal)=>Promise<PcmResult>}} model
   * @param {AudioContext} context
   */
  function createLocalPcmBackend(model,context){
    if(!model || typeof model.synthesize!=="function" || !context || typeof context.createBuffer!=="function" || typeof context.createBufferSource!=="function"){
      throw new TypeError("Local model and audio context required");
    }
    /** @type {{controller:AbortController,source:AudioBufferSourceNode|null}|null} */
    let current=null;
    function cancel(){
      const previous=current;
      current=null;
      if(!previous)return;
      previous.controller.abort();
      if(previous.source){
        previous.source.onended=null;
        try{previous.source.stop();}catch{}
        try{previous.source.disconnect();}catch{}
      }
    }
    /**
     * @param {SpeechRequest} request
     * @param {{end:()=>void,error:(reason:unknown)=>void}} events
     */
    function speak(request,events){
      cancel();
      const job={controller:new AbortController(),source:/** @type {AudioBufferSourceNode|null} */(null)};
      current=job;
      /** @param {unknown} reason */
      function fail(reason){
        if(current!==job)return;
        cancel();
        events.error(reason);
      }
      // Invoke resume synchronously from the caller's explicit gesture.
      let resumed;
      try{resumed=context.state==="running"?Promise.resolve():context.resume();}
      catch(reason){fail(reason);return;}
      Promise.resolve(resumed).then(()=>{
        if(current!==job)return null;
        if(context.state!=="running")throw new Error("Audio context unavailable");
        return model.synthesize(request,job.controller.signal);
      }).then(result=>{
        if(current!==job)return;
        if(!result || !(result.samples instanceof Float32Array) ||
           !Number.isInteger(result.sampleRate) || result.sampleRate<8000 || result.sampleRate>96000 ||
           result.samples.length<1 || result.samples.length>result.sampleRate*90){
          throw new RangeError("Invalid PCM segment");
        }
        // Snapshot model output into an ordinary ArrayBuffer. Web Audio's
        // copyToChannel cannot accept a SharedArrayBuffer-backed view.
        const samples=new Float32Array(result.samples);
        for(const value of samples){
          if(!Number.isFinite(value) || value < -1 || value > 1)throw new RangeError("Invalid PCM sample");
        }
        const buffer=context.createBuffer(1,samples.length,result.sampleRate);
        buffer.copyToChannel(samples,0);
        const source=context.createBufferSource();
        job.source=source;
        source.buffer=buffer;
        source.connect(context.destination);
        source.onended=()=>{
          if(current!==job)return;
          current=null;
          source.onended=null;
          source.disconnect();
          events.end();
        };
        source.start();
      }).catch(fail);
    }
    return {speak,cancel};
  }
  root.CivicationLocalPcmBackend={createLocalPcmBackend};
})(typeof window!=="undefined"?window:globalThis);
