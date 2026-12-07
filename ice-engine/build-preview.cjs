'use strict';
// Export one no-network match for browser playtesting, separate from the career.
const fs=require('node:fs'),path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const inline=name=>'<script>'+src(name).replace(/<\/script/gi,'<\\/script')+'</script>';
const html=src('index.html').replace('<link rel="stylesheet" href="lab.css">','<style>'+src('lab.css')+'</style>')
 .replace('<script defer src="match.js"></script><script defer src="season.js"></script><script defer src="demo-rosters.js"></script><script defer src="lab.js"></script>','')
 .replace('</body>',['match.js','season.js','demo-rosters.js','lab.js'].map(inline).join('')+'</body>');
if(!process.argv[2])throw Error('Ange sökväg för testfilen');
fs.writeFileSync(process.argv[2],html);
