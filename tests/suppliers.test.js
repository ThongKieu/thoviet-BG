'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {Readable}=require('node:stream');
const S=require('../src/suppliers'),{createApplication,initialData}=require('../src/server');
const base=path.resolve(__dirname,'..');
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j1f8AAAAASUVORK5CYII=';
const jpeg=fs.readFileSync(path.join(base,'public/assets/tho-viet-logo.jpeg')).toString('base64');
const profile=()=>({name:'Cửa hàng kiểm tra',address:'TP. Hồ Chí Minh',phone:'0900000000',contactName:'Người liên hệ',vatStatus:'noVat',bankAccounts:[{accountNumber:'00001234',bankName:'Ngân hàng A',holderName:'Chủ tài khoản A'},{accountNumber:'00005678',bankName:'Ngân hàng B',holderName:'Chủ tài khoản B'}],defaultBankAccount:1});
function temporary(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'thoviet-suppliers-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return {base,dataDir:path.join(root,'data'),exportDir:path.join(root,'exports'),authUser:'',authPassword:''};}
async function call(app,url,{method='GET',body,status=200,headers={},token=true}={}){
  const req=Readable.from(body===undefined?[]:[Buffer.from(JSON.stringify(body))]);
  Object.assign(req,{url,method,headers:{host:'localhost',...(token?{'x-thoviet-token':app.token}:{}),...headers}});
  const result={},res={headersSent:false,writeHead(status,headers){result.status=status;result.headers=headers;this.headersSent=true;},end(body){result.body=body;}};
  await app.handle(req,res);
  if(result.headers['Content-Type'].includes('application/json'))result.body=JSON.parse(result.body);
  assert.equal(result.status,status,Buffer.isBuffer(result.body)?result.body.toString('utf8',0,120):JSON.stringify(result.body));return result;
}

test('Nhà cung cấp lưu đủ liên hệ, nhiều tài khoản và ảnh CCCD; danh sách chỉ trả thông tin ảnh',async t=>{
  const options=temporary(t),app=createApplication(options);
  const created=(await call(app,'/api/suppliers',{method:'POST',status:201,body:{...profile(),identityImages:{front:{name:'mat-truoc.png',data:png},back:{name:'mat-sau.jpg',data:jpeg}}}})).body;
  assert.equal(created.bankAccounts[0].accountNumber,'00001234');assert.equal(created.defaultBankAccount,1);
  assert.equal(created.identityImages.front.mimeType,'image/png');assert.equal(created.identityImages.back.mimeType,'image/jpeg');
  assert.equal(created.identityImages.front.data,undefined);
  const state=(await call(app,'/api/state?compact')).body;assert.equal(state.suppliers[0].identityImages.front.data,undefined);
  const image=await call(app,'/api/suppliers/'+created.id+'/identity/front?v=1');
  assert.equal(image.headers['Content-Type'],'image/png');assert.equal(image.headers['Cache-Control'],'no-store');
  assert.equal(image.headers['X-Content-Type-Options'],'nosniff');assert.equal(image.headers['Cross-Origin-Resource-Policy'],'same-origin');
  assert.deepEqual(image.body,Buffer.from(png,'base64'));
  assert(fs.existsSync(path.join(options.dataDir,'supplier-images',created.identityImages.front.hash)));
  await call(app,'/data/supplier-images/'+created.identityImages.front.hash,{status:404});
  await call(app,'/api/suppliers/'+created.id+'/identity/unknown',{status:404});
  const changed=(await call(app,'/api/suppliers/'+created.id,{method:'PUT',body:{...created,contactName:'Liên hệ mới'}})).body;
  assert.equal(changed.identityImages.front.hash,created.identityImages.front.hash);
  await call(app,'/api/suppliers/'+created.id,{method:'PUT',body:{...created,identityImages:{front:{data:jpeg}}},status:409});
  assert.equal(fs.readdirSync(path.join(options.dataDir,'supplier-images')).length,2);
  const without=(await call(app,'/api/suppliers/'+created.id,{method:'PUT',body:{...changed,identityImages:{front:null}}})).body;
  assert.equal(without.identityImages.front,undefined);assert.equal(without.identityImages.back.hash,created.identityImages.back.hash);
  await call(app,'/api/suppliers/'+created.id+'/identity/front',{status:404});
  assert(fs.existsSync(path.join(options.dataDir,'supplier-images',created.identityImages.front.hash)));
  assert.equal(createApplication(options).load().suppliers[0].contactName,'Liên hệ mới');
});

test('Sao lưu JSON mang theo ảnh, khôi phục sang thư mục mới và giữ ảnh khi thay/xóa hồ sơ',async t=>{
  const options=temporary(t),app=createApplication(options);
  const supplier=(await call(app,'/api/suppliers',{method:'POST',status:201,body:{...profile(),identityImages:{front:{name:'front.png',data:png},back:{name:'back.jpg',data:jpeg}}}})).body;
  const snapshot=(await call(app,'/api/backup')).body;
  assert.equal(snapshot.suppliers[0].identityImages.front.data,png);
  const fresh=createApplication(temporary(t));
  const restored=(await call(fresh,'/api/import',{method:'POST',body:{snapshot,version:1}})).body;
  assert.equal(restored.suppliers[0].bankAccounts[1].holderName,'Chủ tài khoản B');
  assert.deepEqual((await call(fresh,'/api/suppliers/'+supplier.id+'/identity/front')).body,Buffer.from(png,'base64'));
  const updated=(await call(app,'/api/suppliers/'+supplier.id,{method:'PUT',body:{...supplier,identityImages:{front:{name:'replacement.jpg',data:jpeg}}}})).body;
  assert.equal(updated.identityImages.front.mimeType,'image/jpeg');
  const localSnapshot={...snapshot,suppliers:[{...snapshot.suppliers[0],identityImages:{...supplier.identityImages}}]};
  const current=(await call(app,'/api/state')).body;
  const original=(await call(app,'/api/import',{method:'POST',body:{snapshot:localSnapshot,version:current.version}})).body.suppliers[0];
  assert.equal(original.identityImages.front.hash,supplier.identityImages.front.hash);
  await call(app,'/api/suppliers/'+supplier.id,{method:'DELETE',body:{version:original.version}});
  await call(app,'/api/suppliers/'+supplier.id+'/identity/back',{status:404});
  assert(fs.existsSync(path.join(options.dataDir,'supplier-images',supplier.identityImages.back.hash)));
});

test('Tệp không đúng định dạng, quá lớn và metadata giả bị từ chối trước khi ghi',async t=>{
  const options=temporary(t),app=createApplication(options),before=app.load();
  for(const invalid of [{data:Buffer.from('<svg onload="alert(1)"></svg>').toString('base64')},{data:'not-base64'},{data:png,hash:'0'.repeat(64)},{data:png,mimeType:'image/jpeg'},{data:png,size:1},{hash:'../outside'}]){
    await call(app,'/api/suppliers',{method:'POST',body:{...profile(),identityImages:{front:invalid}},status:400});
    assert.deepEqual(app.load(),before);assert.equal(fs.existsSync(path.join(options.dataDir,'supplier-images')),false);
  }
  assert.throws(()=>S.inspect(Buffer.alloc(S.MAX_IMAGE_BYTES+1).toString('base64')),/5 MB/);
  for(const invalid of [{name:''},{vatStatus:'invalid'},{bankAccounts:{}},{bankAccounts:[{accountNumber:''}]},{defaultBankAccount:5},{bankAccounts:[{accountNumber:'123',holderName:'x'.repeat(181)}]}])await call(app,'/api/suppliers',{method:'POST',body:{...profile(),...invalid},status:400});
  await call(app,'/api/suppliers',{method:'POST',body:{...profile(),identityImages:{other:{data:png}}},status:400});
});

test('Khôi phục lỗi không lưu ảnh hoặc thay dữ liệu; JSON cũ chưa có nhà cung cấp vẫn đọc được',async t=>{
  const options=temporary(t),app=createApplication(options),before=app.load(),id='a'.repeat(32);
  const supplier={...profile(),id,version:1,identityImages:{front:{name:'front.png',data:png}}};
  await call(app,'/api/import',{method:'POST',status:400,body:{version:before.version,snapshot:{...before,suppliers:[supplier,{...supplier,id:'b'.repeat(32),name:''}]}}});
  assert.deepEqual(app.load(),before);assert.equal(fs.existsSync(path.join(options.dataDir,'supplier-images')),false);
  await call(app,'/api/import',{method:'POST',status:404,body:{version:before.version,snapshot:{...before,suppliers:[supplier],quotes:[{id:'c'.repeat(32),version:1,templateId:'missing'}]}}});
  assert.deepEqual(app.load(),before);assert.equal(fs.existsSync(path.join(options.dataDir,'supplier-images')),false);
  const metadata=S.inspect(png).metadata;
  await call(app,'/api/import',{method:'POST',status:503,body:{version:before.version,snapshot:{...before,suppliers:[{...supplier,identityImages:{front:metadata}}]}}});
  const old=initialData();delete old.suppliers;app.save(old);assert.deepEqual(app.load().suppliers,[]);assert.deepEqual(app.importSnapshot(old).suppliers,[]);
});

test('Ảnh CCCD và danh sách nhà cung cấp tuân theo đăng nhập/CSRF hiện có',async t=>{
  const app=createApplication({...temporary(t),authUser:'admin',authPassword:'a-strong-test-password'});
  const headers={authorization:'Basic '+Buffer.from('admin:a-strong-test-password').toString('base64')};
  const supplier=(await call(app,'/api/suppliers',{method:'POST',status:201,headers,body:{...profile(),identityImages:{front:{data:png}}}})).body;
  for(const url of ['/api/state','/api/suppliers/'+supplier.id,'/api/suppliers/'+supplier.id+'/identity/front','/api/backup'])await call(app,url,{status:401});
  await call(app,'/api/suppliers',{method:'POST',headers,token:false,body:profile(),status:403});
  assert.equal((await call(app,'/api/suppliers/'+supplier.id+'/identity/front',{headers})).headers['Content-Type'],'image/png');
});

test('Danh sách nhà cung cấp tìm theo tài khoản, lọc VAT và không tải ảnh CCCD khi liệt kê',()=>{
  const supplier={...S.validate(profile()),identityImages:{front:S.inspect(png).metadata},version:1};
  const context=vm.createContext({assert,supplier,repeatRow:()=>'<div data-customer-row="bankAccounts"></div>'});
  const code=fs.readFileSync(path.join(base,'public/suppliers.js'),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'');
  vm.runInContext(code+`
    const state={suppliers:[supplier]},filters={search:'cua hang 00005678',vatStatus:'noVat'};
    assert.equal(filtered(state,filters).length,1);assert.equal(filtered(state,{...filters,vatStatus:'vat'}).length,0);
    const listing=rows(state,filters,()=> '');assert.ok(listing.includes('00005678'));assert.ok(!listing.includes('<img'));assert.ok(!listing.includes('/identity/'));
    const unsafe={...supplier,name:'<script>alert(1)</script>',address:'<img src=x>'};
    assert.ok(detail({suppliers:[unsafe]},unsafe.id,()=> '').includes('&lt;script&gt;'));
    const html=form(supplier);assert.ok(html.includes('data-supplier-image="front"'));assert.ok(html.includes('data-supplier-image="back"'));
    assert.ok(html.includes('Chủ tài khoản')||html.includes('tên chủ tài khoản'));
    assert.equal(imagePreview(supplier,'front',null).includes('<img'),false);
    assert.ok(imagePreview(supplier,'front').includes('/api/suppliers/'));
    assert.throws(()=>validateFile({size:6*1024*1024,type:'image/png',name:'a.png'}),/5 MB/);
    assert.throws(()=>validateFile({size:100,type:'image/svg+xml',name:'a.svg'}),/JPG/);
  `,context);
});

test('Đóng form hoặc bỏ ảnh trong lúc đang đọc không khôi phục ảnh đã hủy',async()=>{
  const elements={},readers=[],revoked=[],saveButton={};
  const form={querySelector:()=>saveButton};elements['supplier-form']=form;
  const document={addEventListener(){},querySelectorAll(){return [];},getElementById(id){return elements[id]??={addEventListener(){},innerHTML:''};}};
  class Reader{readAsDataURL(){readers.push(this);}}
  const context=vm.createContext({assert,document,window:{addEventListener(){}},FileReader:Reader,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:url=>revoked.push(url)},Suppliers:{validateFile(){},imagePreview:(supplier,side,pending)=>pending?'new-image':'no-image'},readers,revoked,saveButton});
  const code=fs.readFileSync(path.join(base,'public/app.js'),'utf8').replace(/^import .*$/gm,'').replace(/start\(\);\s*$/,'');
  vm.runInContext(code+`const uploadInput={files:[{name:'front.png'}],dataset:{supplierImage:'front'},value:'',disabled:false};`,context);
  const first=vm.runInContext('readSupplierPhoto(uploadInput)',context);
  vm.runInContext(`assert.equal(saveButton.disabled,true);removeSupplierPhoto('front');readers[0].result='data:image/png;base64,test';readers[0].onload();`,context);
  await first;
  vm.runInContext(`assert.equal(supplierDraftImages.front,null);assert.equal(supplierImageLoads,0);assert.equal(saveButton.disabled,false);`,context);
  const second=vm.runInContext('readSupplierPhoto(uploadInput)',context);
  vm.runInContext(`clearSupplierPhotos();readers[1].result='data:image/png;base64,test';readers[1].onload();`,context);await second;
  vm.runInContext(`assert.equal(Object.keys(supplierDraftImages).length,0);assert.equal(supplierImageLoads,0);`,context);
  const third=vm.runInContext('readSupplierPhoto(uploadInput)',context);
  vm.runInContext(`readers[2].result='data:image/png;base64,test';readers[2].onload();`,context);await third;
  vm.runInContext(`assert.equal(supplierDraftImages.front.data,'test');clearSupplierPhotos();assert.equal(revoked[0],'blob:test');`,context);
});
