// Read-only staging preview for existing History Go place IDs. Never emits confirmed encounters or map markers.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationPlaceProposals=api;})(typeof window!=="undefined"?window:null,function factory(){
"use strict";
function proposalsForPlace(registry,placeId){
if(registry?.schema!=="civication_population_place_proposals_v1"||registry.status!=="staging_proposals_not_confirmed"||typeof placeId!=="string"||!registry.places.some(p=>p.place===placeId))return [];
return registry.rows.filter(r=>r.status==="place_proposed"&&Array.isArray(r.place_options)&&r.place_options.includes(placeId)).map(r=>({candidate_id:r.candidate_id,routine_id:r.routine_id,activity:r.activity,place_id:placeId,status:"place_proposed_not_confirmed",visible_on_map:false,contact_allowed:false}));
}
return Object.freeze({proposalsForPlace});
});
