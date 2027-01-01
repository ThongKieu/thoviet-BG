'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {Readable}=require('node:stream');
const D=require('../src/domain'),M=require('../src/maintenance'),{createApplication}=require('../src/server');
const base=path.resolve(__dirname,'..');
async function call(app,url,method='GET',body,status=200){
  const req=Readable.from(body===undefined?[]:[Buffer.from(JSON.stringify(body))]);Object.assign(req,{url,method,headers:{host:'localhost','x-thoviet-token':app.token}});
  const result={},res={headersSent:false,writeHead(status){result.status=status;this.headersSent=true;},end(body){result.body=JSON.parse(body);}};
  await app.handle(req,res);assert.equal(result.status,status,JSON.stringify(result.body));return result.body;
}
function temporary(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'thoviet-addresses-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return {base,dataDir:path.join(root,'data'),exportDir:path.join(root,'exports'),authUser:'',authPassword:''};}

test('Khách quen lưu nhiều địa chỉ thi công với mã ổn định, tách địa chỉ trụ sở và giữ JSON cũ',()=>{
  const customer=D.validateCustomer({name:'Khách A',address:'Địa chỉ trụ sở',workSites:[{name:'Tầng 1',address:'Địa chỉ công trình A',contactName:'Anh A',phone:'0901'},{name:'Tầng 2',address:'Địa chỉ công trình B'}]});
  assert.equal(customer.workSites.length,2);assert.match(customer.workSites[0].id,/^[a-f0-9]{32}$/);
  assert.notEqual(customer.workSites[0].id,customer.workSites[1].id);assert.equal(customer.address,'Địa chỉ trụ sở');
  const updated=D.validateCustomer({...customer,workSites:[{...customer.workSites[1],address:'Địa chỉ cập nhật'}]},customer);
  assert.equal(updated.workSites[0].id,customer.workSites[1].id);
  const legacy={...updated};delete legacy.workSites;assert.deepEqual(D.validateCustomer(legacy,updated).workSites,updated.workSites);
  assert.deepEqual(D.validateCustomer({name:'Khách cũ',address:'Địa chỉ cũ'}).workSites,[]);
  for(const workSites of [{},[{address:''}],[{id:'bad',address:'A'}],[customer.workSites[0],customer.workSites[0]],Array.from({length:31},()=>({address:'A'})),[{address:'a'.repeat(1001)}]])assert.throws(()=>D.validateCustomer({name:'A',workSites}),D.AppError);
});

test('Lịch vệ sinh chọn địa điểm của khách hoặc đúng địa chỉ thi công hợp đồng, giữ snapshot và khôi phục đủ nguồn',async t=>{
  const options=temporary(t),app=createApplication(options);
  let customer=await call(app,'/api/customers','POST',{name:'Khách A',address:'Trụ sở công ty',phone:'0900',workSites:[{name:'Chi nhánh 1',address:'Địa chỉ thi công 1',phone:'0901'},{name:'Chi nhánh 2',address:'Địa chỉ thi công 2'}]},201);
  const other=await call(app,'/api/customers','POST',{name:'Khách A',address:'Trụ sở khác',workSites:[{address:'Công trình khác'}]},201);
  const quote=await call(app,'/api/quotes','POST',{templateId:'quote_510',customerId:customer.id},201);
  let contract=await call(app,'/api/contracts','POST',{quoteId:quote.id,templateId:'contract_inno'},201);
  contract=await call(app,'/api/contracts/'+contract.id,'PUT',{...contract,siteAddress:'Địa chỉ thi công theo hợp đồng',contactName:'Đầu mối hợp đồng',contactPhone:'0902',serviceName:'Bảo trì công trình'});
  const fields={customerId:customer.id,siteName:'',address:'',machineCount:2,intervalMonths:3,nextServiceDate:M.addMonths(D.today(),3),status:'active'};
  let savedSite=await call(app,'/api/maintenance-plans','POST',{...fields,addressSource:'workSite',workSiteId:customer.workSites[0].id},201);
  let savedContract=await call(app,'/api/maintenance-plans','POST',{...fields,addressSource:'contract',contractId:contract.id},201);
  assert.equal(savedSite.address,'Địa chỉ thi công 1');assert.equal(savedSite.phone,'0901');assert.equal(savedSite.workSiteId,customer.workSites[0].id);
  const custom=M.resolveAddress({...fields,addressSource:'workSite',workSiteId:customer.workSites[0].id,siteName:'Khu vực riêng',contactName:'Đầu mối riêng',phone:'0999'},app.load());
  assert.equal(custom.siteName,'Khu vực riêng');assert.equal(custom.contactName,'Đầu mối riêng');assert.equal(custom.phone,'0999');assert.equal(custom.address,'Địa chỉ thi công 1');
  assert.equal(savedContract.address,'Địa chỉ thi công theo hợp đồng');assert.notEqual(savedContract.address,customer.address);assert.equal(savedContract.phone,'0902');assert.equal(savedContract.addressSourceLabel,'Hợp đồng '+contract.number);
  const before=app.load();
  await call(app,'/api/maintenance-plans','POST',{...fields,addressSource:'workSite',workSiteId:other.workSites[0].id},400);
  await call(app,'/api/maintenance-plans','POST',{...fields,customerId:other.id,addressSource:'contract',contractId:contract.id},400);
  assert.deepEqual(app.load(),before);
  customer=await call(app,'/api/customers/'+customer.id,'PUT',{...customer,workSites:customer.workSites.map((s,i)=>i? s:{...s,address:'Địa chỉ mới của chi nhánh'})});
  assert.equal((await call(app,'/api/maintenance-plans/'+savedSite.id)).address,'Địa chỉ thi công 1');
  savedSite=await call(app,'/api/maintenance-plans/'+savedSite.id,'PUT',{...savedSite,intervalMonths:6});assert.equal(savedSite.address,'Địa chỉ thi công 1');
  savedSite=await call(app,'/api/maintenance-plans/'+savedSite.id,'PUT',{...savedSite,refreshAddressSource:true});assert.equal(savedSite.address,'Địa chỉ mới của chi nhánh');
  const manual=await call(app,'/api/maintenance-plans/'+savedSite.id,'PUT',{...savedSite,address:'Địa chỉ thỏa thuận riêng'});assert.equal(manual.addressSource,'manual');assert.equal(manual.workSiteId,'');
  contract=await call(app,'/api/contracts/'+contract.id,'PUT',{...contract,siteAddress:'Địa chỉ hợp đồng đã chỉnh'});
  savedContract=await call(app,'/api/maintenance-plans/'+savedContract.id,'PUT',{...savedContract,notes:'Bổ sung ghi chú'});assert.equal(savedContract.address,'Địa chỉ thi công theo hợp đồng');
  savedContract=await call(app,'/api/maintenance-plans/'+savedContract.id,'PUT',{...savedContract,refreshAddressSource:true});assert.equal(savedContract.address,'Địa chỉ hợp đồng đã chỉnh');
  await call(app,'/api/contracts/'+contract.id,'DELETE',{version:contract.version});
  savedContract=await call(app,'/api/maintenance-plans/'+savedContract.id,'PUT',{...savedContract,intervalMonths:4});assert.equal(savedContract.address,'Địa chỉ hợp đồng đã chỉnh');
  const snapshot=await call(app,'/api/backup'),restored=await call(app,'/api/import','POST',{snapshot,version:snapshot.version});
  assert.deepEqual(restored.customers.find(c=>c.id===customer.id).workSites,customer.workSites);
  const preserved=restored.maintenancePlans.find(p=>p.id===savedContract.id);assert.equal(preserved.contractId,contract.id);assert.equal(preserved.address,'Địa chỉ hợp đồng đã chỉnh');
  assert.equal(createApplication(options).load().maintenancePlans.find(p=>p.id===manual.id).address,'Địa chỉ thỏa thuận riêng');
});

test('Bộ chọn chỉ hiện địa điểm/hợp đồng của khách đã chọn, dùng siteAddress và giữ địa chỉ đã lưu khi mở lại',()=>{
  const customer={id:'a'.repeat(32),name:'A',address:'Trụ sở',workSites:[{id:'b'.repeat(32),name:'Công trình <A>',address:'Địa chỉ <A>',phone:'0901'}]};
  const contract={id:'c'.repeat(32),number:'HD-1',quoteId:'q-a',siteAddress:'Thi công hợp đồng',customer:{address:'Địa chỉ pháp nhân'},serviceName:'Bảo trì',contactPhone:'0902'};
  const state={customers:[customer,{id:'other',workSites:[{id:'other-site',address:'Nơi khác'}]}],quotes:[{id:'q-a',customerId:customer.id},{id:'q-other',customerId:'other'}],contracts:[contract,{...contract,id:'other-contract',quoteId:'q-other'},{...contract,id:'cancelled',status:'cancelled'}]};
  const context=vm.createContext({assert,state,customer,contract});
  const code=fs.readFileSync(path.join(base,'public/maintenance.js'),'utf8').replace(/^export /gm,'');
  vm.runInContext(code+`
    const choices=addressChoices(state,customer.id);assert.equal(choices.length,2);
    assert.equal(choices[1].address,'Thi công hợp đồng');assert.equal(choices[1].phone,'0902');
    const picker=addressPicker(state,customer.id,{addressSource:'contract',contractId:contract.id});
    assert.ok(picker.includes(contract.id+String.fromCharCode(34)+' selected'));assert.ok(picker.includes('Địa chỉ &lt;A&gt;'));assert.ok(!picker.includes('other-contract'));assert.ok(!picker.includes('cancelled'));
    const html=form(state,{id:'plan',version:1,customerId:customer.id,siteName:'Đã lưu',address:'Địa chỉ lịch cũ',addressSource:'contract',contractId:contract.id,machineCount:1,intervalMonths:3,status:'active',nextServiceDate:'2027-03-01'});
    assert.ok(html.includes('Địa chỉ lịch cũ</textarea>'));assert.ok(html.includes('maintenance-address-choice'));
    assert.ok(addressPicker({...state,contracts:[]},customer.id,{addressSource:'contract',contractId:contract.id,addressSourceLabel:'Hợp đồng cũ'}).includes('giữ địa chỉ đã lưu'));
  `,context);
});

test('Form khách hiển thị/đọc nhiều địa điểm với mã cũ và tìm theo địa chỉ thi công',()=>{
  const row={dataset:{siteId:'b'.repeat(32)},querySelectorAll:()=>[{dataset:{rowKey:'name'},value:'Công trình A'},{dataset:{rowKey:'address'},value:'Đường Nguyễn Huệ'},{dataset:{rowKey:'phone'},value:'0901'}]};
  const fakeForm={querySelectorAll:selector=>selector.includes('workSites')?[row]:[]};
  class FormDataStub{get(key){return key==='name'?'Khách A':'';}getAll(){return [];}}
  const context=vm.createContext({assert,fakeForm,FormData:FormDataStub});
  const code=fs.readFileSync(path.join(base,'public/customers.js'),'utf8').replace(/^export /gm,'');
  vm.runInContext(code+`
    const body=readForm(fakeForm);assert.equal(body.workSites.length,1);assert.equal(body.workSites[0].id,'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');assert.equal(body.workSites[0].address,'Đường Nguyễn Huệ');
    const customer={...body,id:'customer',bankAccounts:[],representatives:[]};
    assert.ok(form(customer).includes('data-kind="workSites"'));assert.ok(form(customer).includes('data-site-id="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"'));
    const state={customers:[customer],quotes:[]};assert.ok(rows(state,'nguyen hue',()=> '').includes('data-id="customer"'));
    assert.ok(profileDetails(customer).includes('Đường Nguyễn Huệ'));
  `,context);
});

test('Đổi khách trong form xóa nguồn địa chỉ cũ; chọn địa điểm/hợp đồng điền đúng và gõ sửa chuyển sang nhập riêng',()=>{
  const moduleContext=vm.createContext({});
  const moduleCode=fs.readFileSync(path.join(base,'public/maintenance.js'),'utf8').replace(/^export /gm,'');
  vm.runInContext(moduleCode+'\nglobalThis.Maintenance={addressChoices,addressPicker};',moduleContext);
  const elements={},handlers={};
  const document={addEventListener(type,handler){handlers[type]=handler;},querySelectorAll(){return [];},getElementById(id){return elements[id]??={addEventListener(){},dataset:{},value:'',innerHTML:''};}};
  const context=vm.createContext({assert,document,window:{addEventListener(){}},Maintenance:moduleContext.Maintenance,handlers});
  const code=fs.readFileSync(path.join(base,'public/app.js'),'utf8').replace(/^import .*$/gm,'').replace(/start\(\);\s*$/,'');
  vm.runInContext(code+`
    state={customers:[{id:'a',address:'Trụ sở A',workSites:[{id:'site-a',name:'Công trình A',address:'Nơi thi công A',phone:'0901'}]},{id:'b',address:'Trụ sở B',phone:'0902'}],quotes:[{id:'q-a',customerId:'a'}],contracts:[{id:'contract-a',number:'HD-A',quoteId:'q-a',siteAddress:'Thi công theo hợp đồng',contactName:'Liên hệ HĐ',contactPhone:'0903'}]};
    $('maintenance-customerId').value='a';$('maintenance-address-choice').value='workSite:site-a';$('maintenance-intervalMonths').value='6';
    applyMaintenanceAddress();assert.equal($('maintenance-address').value,'Nơi thi công A');assert.equal($('maintenance-addressSource').value,'workSite');assert.equal($('maintenance-phone').value,'0901');
    $('maintenance-address-choice').value='contract:contract-a';applyMaintenanceAddress();assert.equal($('maintenance-address').value,'Thi công theo hợp đồng');assert.equal($('maintenance-phone').value,'0903');
    handlers.input({target:{id:'maintenance-address'}});assert.equal($('maintenance-addressSource').value,'manual');assert.equal($('maintenance-contractId').value,'');assert.equal($('maintenance-form').dataset.refreshAddressSource,'false');
    $('maintenance-customerId').value='b';changeMaintenanceCustomer();assert.equal($('maintenance-address').value,'Trụ sở B');assert.equal($('maintenance-phone').value,'0902');assert.equal($('maintenance-workSiteId').value,'');assert.ok(!$('maintenance-address-picker').innerHTML.includes('contract-a'));assert.equal($('maintenance-intervalMonths').value,'6');
  `,context);
});
