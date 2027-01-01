import { mkdir, cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.dirname(here),dist=path.join(here,'dist');
await rm(dist,{recursive:true,force:true});await mkdir(dist,{recursive:true});
for(const file of ['index.html','programs.html','about.html','discovery.html','discovery.js','styles.css'])await cp(path.join(root,file),path.join(dist,file));
await cp(path.join(root,'assets'),path.join(dist,'assets'),{recursive:true});
await cp(path.join(here,'portal'),path.join(dist,'workspace'),{recursive:true});
console.log('Built public site and protected workspace into cloudflare/dist');
