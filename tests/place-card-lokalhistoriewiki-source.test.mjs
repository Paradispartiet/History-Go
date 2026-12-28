import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
const root=process.env.HG_REPO_ROOT||process.cwd();
const source=fs.readFileSync(process.env.HG_VIEWER_SOURCE||path.join(root,'js/ui/place-card-image-viewer.js'),'utf8');
const actual=JSON.parse(fs.readFileSync(path.join(root,'data/places/historie/vestland/etne/skanevik_kyrkjestad.json')));
const baseURI='https://example.test/History-Go/';
const start=source.indexOf('  function originalCredit(image)');
const end=source.indexOf('  function updateCaption(image)',start);
assert.ok(start>=0&&end>start);
function evaluate(place,field='image',overrides={},cardId=place.id){
 const context={URL,document:{baseURI},window:{HGPlaceUnifiedSurface:{currentPlace:()=>place}},card:{dataset:{currentPlaceId:cardId}}};
 vm.createContext(context);vm.runInContext(source.slice(start,end),context);
 const image={id:field==='image'?'pcHeaderImage':'pcFrontImage',src:new URL(place[field],baseURI).href,...overrides};
 return JSON.parse(JSON.stringify(context.originalCredit(image)));
}
test('actual archival photo gets its exact original file link',()=>assert.deepEqual(evaluate(actual),{source:actual.imageMeta.sourcePage}));
test('existing Commons portrait still exposes source, license and transformation',()=>assert.deepEqual(evaluate(actual,'frontImage'),{source:actual.frontImageMeta.sourcePage,license:actual.frontImageMeta.license,licenseUrl:actual.frontImageMeta.licenseUrl,transformation:actual.frontImageMeta.transformation}));
test('verified National Library public domain source remains supported',()=>{
 const id='721afe097bc88e9f2d86f7d0d9f5f55e';
 assert.deepEqual(evaluate({...actual,imageMeta:{source:'nasjonalbiblioteket',license:'Public domain',assetType:'documentary_photo',credit:'Nasjonalbiblioteket',sourcePage:'https://www.nb.no/items/'+id,licenseUrl:'https://api.nb.no/catalog/v1/items/'+id}}),{source:'https://www.nb.no/items/'+id});
});
const meta=actual.imageMeta;
for(const [label,change] of Object.entries({
 'wrong license':{license:'Unknown'},'missing source hash':{sourceSha256:''},'missing asset hash':{assetSha256:''},
 'wrong license evidence':{licenseUrl:'https://lokalhistoriewiki.no/wiki/Skånevik'},
 'non-photo':{assetType:'illustration'},'missing creator':{creator:''},
 'credit mismatch':{credit:'Other'},'non-string credit':{credit:{}},'missing transformation':{transformation:''},
 'wrong source':{source:'other'}
})){
 test('reject '+label,()=>assert.equal(evaluate({...actual,imageMeta:{...meta,...change}}),null));
}
for(const [label,url] of Object.entries({
 'wrong host':'https://lokalhistoriewiki.no.evil.example/wiki/Fil:photo.jpg',
 'insecure HTTP':'http://lokalhistoriewiki.no/wiki/Fil:photo.jpg',
 'script URL':'javascript:alert(1)','credentials':'https://user@lokalhistoriewiki.no/wiki/Fil:photo.jpg',
 'query':'https://lokalhistoriewiki.no/wiki/Fil:photo.jpg?x=y','fragment':'https://lokalhistoriewiki.no/wiki/Fil:photo.jpg#x',
 'wiki article':'https://lokalhistoriewiki.no/wiki/Skånevik',
 'encoded slash':'https://lokalhistoriewiki.no/wiki/Fil:folder%2Fphoto.jpg',
 'nonphoto file':'https://lokalhistoriewiki.no/wiki/Fil:book.pdf',
 'malformed escape':'https://lokalhistoriewiki.no/wiki/Fil:photo%zz.jpg'
})){
 test('reject '+label,()=>assert.equal(evaluate({...actual,imageMeta:{...meta,sourcePage:url,licenseUrl:url}}),null));
}
test('reject stale place and wrong image',()=>{
 assert.equal(evaluate(actual,'image',{},'another_place'),null);
 assert.equal(evaluate(actual,'image',{src:'https://example.test/other.webp'}),null);
});
