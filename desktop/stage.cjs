'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(__dirname,'game');
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
for(const name of fs.readdirSync(root))if(name==='index.html' || /\.(js|css)$/.test(name))fs.copyFileSync(path.join(root,name),path.join(out,name));
fs.cpSync(path.join(root,'assets'),path.join(out,'assets'),{recursive:true});
const iceRuntime=['release.js','match.js','season.js','round.js','round-worker.js','career-pilot.js','career-pilot.css'];
fs.mkdirSync(path.join(out,'ice-engine'));
for(const name of iceRuntime)fs.copyFileSync(path.join(root,'ice-engine',name),path.join(out,'ice-engine',name));
require('../scripts/build-identity.cjs').writeIdentity(root,out);
// Stage only the runtime. No tests, dependency tree, user saves or repository metadata.
console.log('Staged offline game: '+fs.readdirSync(out).length+' root files.');
