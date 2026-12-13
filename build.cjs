// Produce a portable offline build using only the Node.js standard library.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8');
const data = {};
for (const file of fs.readdirSync(path.join(__dirname,'assets')).filter(s=>s.endsWith('.webp'))){
  data[path.basename(file,'.webp')]='data:image/webp;base64,'+fs.readFileSync(path.join(__dirname,'assets',file)).toString('base64');
}
let source=read('index.html').replace(/  <link rel="preload"[^>]+>\n/g,'')
  .replace('<link rel="stylesheet" href="src/style.css">',()=>'<style>\n'+read('src/style.css')+'\n</style>')
  .replace('src="assets/name.webp"',()=>'src="'+data.name+'"')
  .replace(/<script src="(src\/[^"]+)"><\/script>/g,(_,file)=>'<script>\n'+read(file)+'\n</script>');
delete data.name;
source=source.replace('</head>',()=>'<script>window.TIDE_EMBED='+JSON.stringify(data)+'</script>\n</head>');
fs.mkdirSync(path.join(__dirname,'output'),{recursive:true});
fs.writeFileSync(path.join(__dirname,'output','沉潮.html'),source);
console.log('output/沉潮.html',Buffer.byteLength(source),'bytes');
