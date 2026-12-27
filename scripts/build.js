'use strict';
const path=require('node:path');
require('esbuild').buildSync({entryPoints:[path.resolve(__dirname,'../src/server.js')],bundle:true,platform:'node',format:'cjs',target:'node22',outfile:path.resolve(__dirname,'../dist/server.cjs'),legalComments:'linked',minify:false});
console.log('Đã tạo dist/server.cjs — chạy trực tiếp bằng Node.js, không cần node_modules.');
