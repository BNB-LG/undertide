// Materialize a fresh, runtime-only directory for Cloudflare Pages Direct Upload.
// Keep tests, build artifacts, local account state and source documentation private.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const files = [
  'index.html', 'src/style.css',
  ...['levels','world','audio','machines','courier','scenery','render','game'].map(name => 'src/'+name+'.js'),
  ...['light','wood','harbor','pumps','elm','name'].map(name => 'assets/'+name+'.webp')
];
const out=path.join(__dirname,'output');
fs.mkdirSync(out,{recursive:true});
const site=fs.mkdtempSync(path.join(out,'pages-'));
for (const file of files) {
  const source=path.join(__dirname,file);
  if (!fs.lstatSync(source).isFile()) throw new Error('Expected regular file: '+file);
  const target=path.join(site,file);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.copyFileSync(source,target,fs.constants.COPYFILE_EXCL);
}
fs.writeFileSync(path.join(site,'_headers'),[
  '/*',
  '  X-Content-Type-Options: nosniff',
  '  Referrer-Policy: no-referrer',
  '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
  ''
].join('\n'));
fs.writeFileSync(path.join(site,'404.html'),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>沉潮 · 404</title><body style="background:#080e13;color:#f6efe3;text-align:center;padding-top:30vh;font:20px serif">潮水淹没了这条路。<p><a style="color:#ffd396" href="/">返回沉潮</a></p></body></html>');
console.log(site);
