import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {restoreRegister,exportRegister} from '../scripts/portable-fagverk-register.mjs';
import {registerExtension} from '../scripts/register-fagverk-knowledge-extension.mjs';
import {writeFileSync} from 'node:fs';
const [source,db,target]=process.argv.slice(2);
const archive=JSON.parse(readFileSync(source,'utf8'));
restoreRegister(archive,db);
const {extensionDigest,...extension}=JSON.parse(archive.receipts[0].extension_json);
// Synthetic second revision of the actual package, not new factual content.
extension.packageDigest=createHash('sha256').update('synthetic-continuation-v57:'+extension.packageDigest).digest('hex');
extension.extensionDigest=createHash('sha256').update(JSON.stringify(extension)).digest('hex');
registerExtension(extension,{database:db});
writeFileSync(target,JSON.stringify(exportRegister(db)),{flag:'wx',mode:0o600});
