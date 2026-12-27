'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {Readable}=require('node:stream');
const {createApplication,serverConfig,initialData}=require('../src/server');
const base=path.resolve(__dirname,'..');

function temporary(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'thoviet-server-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return {base,dataDir:path.join(dir,'data'),exportDir:path.join(dir,'exports'),authUser:'',authPassword:''};
}
async function request(app,url,{method='GET',body,headers={}}={}){
  const req=Readable.from(body===undefined?[]:[Buffer.from(JSON.stringify(body))]);
  Object.assign(req,{url,method,headers:{host:'thoviet.example',...headers}});
  const result={};
  const res={headersSent:false,writeHead(status,headers){Object.assign(result,{status,headers});this.headersSent=true;},end(body){result.body=body;}};
  await app.handle(req,res);
  if(result.headers['Content-Type'].includes('application/json'))result.body=JSON.parse(result.body);
  return result;
}

test('Cấu hình server giữ localhost mặc định, nhận PORT/HOST và bắt buộc mật khẩu khi mở ra mạng',()=>{
  assert.deepEqual(serverConfig([],{}),{port:8765,host:'127.0.0.1',local:true,open:true});
  assert.throws(()=>serverConfig([],{PORT:'10000'}),/THOVIET_AUTH/);
  assert.throws(()=>serverConfig(['--host','192.168.1.10'],{}),/THOVIET_AUTH/);
  assert.throws(()=>serverConfig([],{PORT:'abc'}),/Cổng/);
  const env={PORT:'10000',THOVIET_AUTH_USER:'admin',THOVIET_AUTH_PASSWORD:'a-strong-test-password'};
  assert.deepEqual(serverConfig([],env),{port:10000,host:'0.0.0.0',local:false,open:false});
  assert.deepEqual(serverConfig(['--port','8766','--host','::1','--no-open'],env),{port:8766,host:'::1',local:true,open:false});
});

test('Mật khẩu bảo vệ cả giao diện, API, tải bản sao và tài liệu; health không chứa hồ sơ',async t=>{
  const options={...temporary(t),authUser:'admin',authPassword:'a-strong-test-password'};
  assert.throws(()=>createApplication({...options,authPassword:'short'}),/16 ký tự/);
  const app=createApplication(options);
  for(const url of ['/','/app.js','/assets/previews/quote_510.pdf','/api/state','/api/backup','/api/templates/quote_510']){
    const response=await request(app,url);
    assert.equal(response.status,401,url);
    assert.match(response.headers['WWW-Authenticate'],/^Basic /);
    assert.equal(response.headers['Cache-Control'],'no-store');
  }
  assert.equal((await request(app,'/api/state',{headers:{authorization:'Basic wrong'}})).status,401);
  const health=await request(app,'/api/health');
  assert.equal(health.status,200);
  assert.equal(health.body.csrfToken,undefined);
  assert.equal(health.body.quotes,undefined);
  const headers={authorization:'Basic '+Buffer.from(options.authUser+':'+options.authPassword).toString('base64')};
  const state=await request(app,'/api/state?compact',{headers});
  assert.equal(state.status,200);
  assert.equal(state.body.deployment.mode,'server');
  assert.equal((await request(app,'/api/quotes',{method:'POST',body:{templateId:'quote_510'},headers})).status,403);
  headers['x-thoviet-token']=state.body.csrfToken;
  headers.origin='https://thoviet.example';
  assert.equal((await request(app,'/api/quotes',{method:'POST',body:{templateId:'quote_510'},headers})).status,201);
  headers.origin='https://other.example';
  assert.equal((await request(app,'/api/quotes',{method:'POST',body:{templateId:'quote_510'},headers})).status,403);
});

test('Khôi phục JSON trên 8 MB theo giới hạn 128 MB, thao tác thường vẫn giới hạn 8 MB',async t=>{
  const app=createApplication(temporary(t));
  const headers={'x-thoviet-token':app.token};
  const padding='x'.repeat(8*1024*1024);
  const snapshot={...initialData(),padding};
  const imported=await request(app,'/api/import',{method:'POST',headers,body:{snapshot,version:1}});
  assert.equal(imported.status,200);
  assert.equal(imported.body.version,2);
  const oversized=await request(app,'/api/quotes',{method:'POST',headers,body:{templateId:'quote_510',padding}});
  assert.equal(oversized.status,413);
});

test('Dữ liệu và tài liệu giữ trong thư mục đã cấu hình qua lần khởi tạo lại ứng dụng',async t=>{
  const options=temporary(t),app=createApplication(options),headers={'x-thoviet-token':app.token};
  const created=await request(app,'/api/quotes',{method:'POST',headers,body:{templateId:'quote_510'}});
  assert.equal(created.status,201);
  const draft=created.body;
  draft.customer.name='Khách hàng kiểm tra';draft.customer.address='TP. Hồ Chí Minh';
  const saved=await request(app,'/api/quotes/'+draft.id,{method:'PUT',headers,body:draft});
  assert.equal(saved.status,200);
  const output=await request(app,'/api/quotes/'+draft.id+'/export?format=xlsx');
  assert.equal(output.status,200);
  const files=fs.readdirSync(options.exportDir,{recursive:true});
  assert(files.some(file=>String(file).endsWith('.xlsx')));
  const restarted=createApplication(options);
  const state=await request(restarted,'/api/state');
  assert.equal(state.body.quotes[0].customer.name,'Khách hàng kiểm tra');
  assert.equal(state.body.quotes[0].version,saved.body.version);
  assert(fs.readdirSync(path.join(options.dataDir,'backups')).length>0);
});
