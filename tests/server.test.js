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

test('Khách quen có lịch sử theo mã riêng, báo giá giữ thông tin cũ và sao lưu khôi phục đầy đủ',async t=>{
  const options=temporary(t),app=createApplication(options),headers={'x-thoviet-token':app.token};
  const call=async(url,method,body,status=200)=>{const r=await request(app,url,{method,body,headers});assert.equal(r.status,status,JSON.stringify(r.body));return r.body;};
  const customer=await call('/api/customers','POST',{name:'Công ty quen',address:'Địa chỉ ban đầu',phone:'0900000000',notes:'Liên hệ trước khi đến'},201);
  const sameName=await call('/api/customers','POST',{name:customer.name,address:'Chi nhánh khác'},201);
  const q=await call('/api/quotes','POST',{templateId:'quote_510',customerId:customer.id},201);
  assert.equal(q.customer.name,customer.name);assert.equal(q.customer.notes,undefined);
  const changed=await call('/api/customers/'+customer.id,'PUT',{...customer,address:'Địa chỉ mới',notes:'Ghi chú mới'});
  await call('/api/customers/'+customer.id,'PUT',customer,409);
  assert.equal((await call('/api/quotes/'+q.id,'GET')).customer.address,'Địa chỉ ban đầu');
  const next=await call('/api/quotes','POST',{templateId:'quote_510',customerId:customer.id},201);
  assert.equal(next.customer.address,'Địa chỉ mới');
  const duplicate=await call('/api/quotes/'+q.id+'/duplicate','POST',{version:q.version});
  assert.equal(duplicate.customerId,customer.id);
  const legacy=await call('/api/quotes','POST',{templateId:'quote_510'},201);
  const linked=await call('/api/quotes/'+legacy.id,'PUT',{...legacy,customerId:sameName.id,customer:{...legacy.customer,name:customer.name,address:'Công trình riêng'}});
  const compact=await call('/api/state?compact','GET');
  assert.equal(compact.quotes.filter(q=>q.customerId===customer.id).length,3);
  assert.equal(compact.quotes.filter(q=>q.customerId===sameName.id).length,1);
  const snapshot=await call('/api/backup','GET');
  const fresh=createApplication(temporary(t));
  const restored=await request(fresh,'/api/import',{method:'POST',headers:{'x-thoviet-token':fresh.token},body:{version:1,snapshot}});
  assert.equal(restored.status,200);assert.equal(restored.body.customers.length,2);
  assert.equal(restored.body.quotes.find(x=>x.id===q.id).customerId,customer.id);
  assert.equal(restored.body.customers.find(c=>c.id===customer.id).notes,'Ghi chú mới');
  const restarted=createApplication(options);
  assert.equal(restarted.load().customers.find(c=>c.id===customer.id).address,'Địa chỉ mới');
  await call('/api/customers/'+customer.id,'DELETE',{version:changed.version},400);
  const unlinked=await call('/api/quotes/'+linked.id,'PUT',{...linked,customerId:''});
  assert.equal(unlinked.customer.address,'Công trình riêng');
  await call('/api/customers/'+sameName.id,'DELETE',{version:sameName.version});
});

test('Kiểm tra khách hàng, liên kết và JSON cũ không làm mất dữ liệu đang có',async t=>{
  const app=createApplication(temporary(t)),headers={'x-thoviet-token':app.token};
  const write=(url,method,body)=>request(app,url,{method,body,headers});
  assert.equal((await write('/api/customers','POST',{name:''})).status,400);
  assert.equal((await write('/api/customers','POST',{name:'A',notes:'a'.repeat(3001)})).status,400);
  assert.equal((await write('/api/quotes','POST',{templateId:'quote_510',customerId:'a'.repeat(32)})).status,404);
  const q=(await write('/api/quotes','POST',{templateId:'quote_510'})).body;
  assert.equal((await write('/api/quotes/'+q.id,'PUT',{...q,customerId:'invalid'})).status,400);
  assert.equal((await write('/api/quotes/'+q.id,'PUT',{...q,customerId:'b'.repeat(32)})).status,404);
  const before=app.load();
  const malformed={...before,customers:{}};
  assert.equal((await write('/api/import','POST',{version:before.version,snapshot:malformed})).status,400);
  assert.deepEqual(app.load(),before);
  const orphan={...before,quotes:[{...q,customerId:'c'.repeat(32)}]};
  assert.equal((await write('/api/import','POST',{version:before.version,snapshot:orphan})).status,404);
  assert.deepEqual(app.load(),before);
  const legacy={...before};delete legacy.customers;
  assert.deepEqual(app.importSnapshot(legacy).customers,[]);
  app.save(legacy);assert.deepEqual(app.load().customers,[]);
});
test('Khách quen lưu nhiều tài khoản, đại diện và yêu cầu hồ sơ; mặc định điền đúng báo giá và hợp đồng',async t=>{
  const options=temporary(t),app=createApplication(options),headers={'x-thoviet-token':app.token};
  const call=async(url,method,body,status=200)=>{const r=await request(app,url,{method,body,headers});assert.equal(r.status,status,JSON.stringify(r.body));return r.body;};
  const payload={name:'Khách nhiều thông tin',address:'Công trình A',
    bankAccounts:[{accountNumber:'0012345',bankName:'Ngân hàng A',holderName:'Công ty A'},{accountNumber:'0098765',bankName:'Ngân hàng B',holderName:'Công ty B'}],defaultBankAccount:1,
    representatives:[{name:'Nguyễn A',role:'Giám đốc'},{name:'Trần B',role:'Phó giám đốc'}],defaultRepresentative:1,
    requiredDocuments:['contract','acceptance','payment','advance','competitiveQuotes'],documentNotes:{competitiveQuotes:'Cần 2 đơn vị báo giá khác',advance:'Tạm ứng theo thỏa thuận'}};
  let c=await call('/api/customers','POST',payload,201);
  assert.equal(c.bankAccount,'0098765');assert.equal(c.bankName,'Ngân hàng B');
  assert.equal(c.representative,'Trần B');assert.equal(c.role,'Phó giám đốc');
  const q=await call('/api/quotes','POST',{templateId:'quote_510',customerId:c.id},201);
  assert.equal(q.customer.bankAccount,'0098765');assert.equal(q.customer.representative,'Trần B');
  assert.equal(q.customer.bankAccounts,undefined);assert.equal(q.customer.requiredDocuments,undefined);
  const contract=await call('/api/contracts','POST',{quoteId:q.id,templateId:'contract_inno'},201);
  assert.equal(contract.customer.role,'Phó giám đốc');assert.equal(contract.customer.bankName,'Ngân hàng B');
  c=await call('/api/customers/'+c.id,'PUT',{...c,defaultBankAccount:0,defaultRepresentative:0});
  const old=await call('/api/quotes/'+q.id,'GET');assert.equal(old.customer.representative,'Trần B');
  const fresh=await call('/api/quotes','POST',{templateId:'quote_510',customerId:c.id},201);
  assert.equal(fresh.customer.representative,'Nguyễn A');assert.equal(fresh.customer.bankAccount,'0012345');
  const snapshot=await call('/api/backup','GET'),restored=await call('/api/import','POST',{snapshot,version:snapshot.version});
  assert.deepEqual(restored.customers[0].bankAccounts,payload.bankAccounts);
  assert.deepEqual(restored.customers[0].representatives,payload.representatives);
  assert.deepEqual(restored.customers[0].requiredDocuments,payload.requiredDocuments);
  assert.equal(restored.customers[0].documentNotes.competitiveQuotes,'Cần 2 đơn vị báo giá khác');
  assert.deepEqual(createApplication(options).load().customers[0],restored.customers[0]);
  c=await call('/api/customers/'+c.id,'PUT',{...restored.customers[0],bankAccounts:[],representatives:[],defaultBankAccount:0,defaultRepresentative:0,requiredDocuments:[],documentNotes:{}});
  assert.equal(c.bankAccount,'');assert.equal(c.bankName,'');assert.equal(c.representative,'');assert.equal(c.role,'');
  assert.deepEqual(c.requiredDocuments,[]);assert.equal(c.documentNotes.advance,'');
});

test('Dữ liệu khách cũ chuyển sang danh sách, cấu trúc mới không hợp lệ bị từ chối trước khi ghi',async t=>{
  const app=createApplication(temporary(t)),headers={'x-thoviet-token':app.token};
  const legacy=(await request(app,'/api/customers',{method:'POST',headers,body:{name:'Khách cũ',bankAccount:'000123',bankName:'Ngân hàng cũ',representative:'Đại diện cũ',role:'Giám đốc'}})).body;
  assert.deepEqual(legacy.bankAccounts,[{accountNumber:'000123',bankName:'Ngân hàng cũ',holderName:''}]);
  assert.deepEqual(legacy.representatives,[{name:'Đại diện cũ',role:'Giám đốc'}]);
  const before=app.load();
  for(const invalid of [
    {bankAccounts:{}},{bankAccounts:[{accountNumber:''}]},{representatives:[{name:''}]},
    {bankAccounts:Array.from({length:31},()=>({accountNumber:'1'}))},{defaultBankAccount:2},{defaultRepresentative:-1},{defaultRepresentative:'0'},
    {requiredDocuments:['unknown']},{requiredDocuments:['contract','contract']},{requiredDocuments:'contract'},
    {documentNotes:{payment:'a'.repeat(1001)}},{representatives:[{name:'A',role:'a'.repeat(181)}]}
  ]){
    const r=await request(app,'/api/customers/'+legacy.id,{method:'PUT',headers,body:{...legacy,...invalid}});
    assert.equal(r.status,400,JSON.stringify(invalid));assert.deepEqual(app.load(),before);
  }
  const snapshot={...before,customers:[{...legacy}]};
  for(const key of ['bankAccounts','representatives','defaultBankAccount','defaultRepresentative','requiredDocuments','documentNotes'])delete snapshot.customers[0][key];
  const imported=app.importSnapshot(snapshot).customers[0];
  assert.equal(imported.bankAccounts[0].accountNumber,'000123');assert.equal(imported.representatives[0].role,'Giám đốc');
});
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
