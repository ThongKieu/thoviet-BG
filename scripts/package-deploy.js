'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const base=path.resolve(__dirname,'..');
require('./build');
const files=['Dockerfile','compose.yaml','.dockerignore','.gitignore','.env.example',
  'deploy','package.json','package-lock.json','src','scripts','dist','public','templates',
  'README.md','HUONG_DAN_DEPLOY.md','THIRD_PARTY_NOTICES.txt'];
for(const file of files)if(!fs.existsSync(path.join(base,file)))throw Error('Thiếu tệp: '+file);
const output=path.join(base,'release','thoviet-server.tar.gz');
fs.mkdirSync(path.dirname(output),{recursive:true});
execFileSync('tar',['--exclude=.DS_Store','-czf',output,'-C',base,...files],{stdio:'inherit',env:{...process.env,COPYFILE_DISABLE:'1'}});
console.log('Đã tạo '+output+' — không chứa data, exports hoặc .env.');
