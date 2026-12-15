import {readFileSync,writeFileSync} from 'node:fs';
const template=new URL('../tools/fagverk-knowledge-review.html',import.meta.url);
const output=new URL('../tools/fagverk-knowledge-review-online.html',import.meta.url);
const source=readFileSync(template,'utf8');
const old="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'",next="default-src 'none'; style-src 'unsafe-inline'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; connect-src https://history-go-backend.onrender.com https://wshmybqyksrwkawqleiz.supabase.co; base-uri 'none'; form-action 'none'";
if(!source.includes(old)||!source.includes('</head>'))throw Error('Panel template changed');
const result=source.replace(old,next).replace('</head>',"<meta name=\"editorial-online\" content=\"true\"><meta name=\"robots\" content=\"noindex\"><meta name=\"referrer\" content=\"no-referrer\"><script src=\"../js/aha.js\"></script><script src=\"fagverk-editorial-web.js\"></script></head>");
if(process.argv.includes('--check')){
 if(readFileSync(output,'utf8')!==result)throw Error('Generated online panel is stale');
}else writeFileSync(output,result);
