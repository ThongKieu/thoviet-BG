'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {Readable}=require('node:stream');
const D=require('../src/domain'),M=require('../src/maintenance'),{createApplication,initialData}=require('../src/server');
const base=path.resolve(__dirname,'..');
const plan=(extra={})=>({customerId:'a'.repeat(32),siteName:'Công trình A',address:'TP. HCM',machineCount:2,intervalMonths:3,lastServiceDate:'',nextServiceDate:'2027-01-08',status:'active',...extra});
async function request(app,url,method='GET',body,expected=200,authorized=true){
  const req=Readable.from(body===undefined?[]:[Buffer.from(JSON.stringify(body))]);
  Object.assign(req,{url,method,headers:{host:'localhost',...(authorized?{'x-thoviet-token':app.token}:{})}});
  const result={},res={headersSent:false,writeHead(status,headers){result.status=status;result.headers=headers;this.headersSent=true;},end(body){result.body=JSON.parse(body);}};
  await app.handle(req,res);assert.equal(result.status,expected,JSON.stringify(result.body));return result.body;
}
function temporary(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'thoviet-maintenance-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return {base,dataDir:path.join(root,'data'),exportDir:path.join(root,'exports'),authUser:'',authPassword:''};}

test('Nhắc đúng mốc 7 ngày, gồm hôm nay và quá hạn; lịch tạm dừng không nhắc',()=>{
  const asOf='2027-01-01';
  const cases=[['2027-01-09','scheduled',false,8],['2027-01-08','upcoming',true,7],['2027-01-02','upcoming',true,1],['2027-01-01','today',true,0],['2026-12-31','overdue',true,-1]];
  for(const [nextServiceDate,status,reminder,days]of cases){const enriched=M.enrich(plan({nextServiceDate}),asOf);assert.equal(enriched.dueStatus,status);assert.equal(enriched.needsReminder,reminder);assert.equal(enriched.daysUntil,days);}
  assert.equal(M.enrich(plan(),asOf).reminderDate,'2027-01-01');
  assert.equal(M.enrich(plan({status:'paused',nextServiceDate:'2026-12-01'}),asOf).needsReminder,false);
  const state=M.state(cases.map(([nextServiceDate])=>plan({nextServiceDate})),asOf);
  assert.deepEqual(state.maintenanceReminders,{asOf,attention:4,overdue:1,upcoming:3});
  assert.equal(M.enrich(plan(), '2027-01-02').daysUntil,6);
});

test('Chu kỳ theo tháng giữ đúng cuối tháng, năm nhuận và tính kỳ mới từ ngày thực hiện',()=>{
  for(const [date,months,expected]of [['2027-01-31',1,'2027-02-28'],['2028-01-31',1,'2028-02-29'],['2028-02-29',12,'2029-02-28'],['2026-11-30',3,'2027-02-28'],['2026-12-31',1,'2027-01-31']])assert.equal(M.addMonths(date,months),expected);
  const original=M.validate(plan({nextServiceDate:'2026-12-15'}),null,'2027-01-31');
  const completed=M.complete(original,{date:'2027-01-31',notes:'Đã vệ sinh đủ hai máy'},'2027-01-31');
  assert.equal(completed.nextServiceDate,'2027-04-30');assert.equal(completed.lastServiceDate,'2027-01-31');assert.equal(completed.version,2);
  assert.deepEqual(completed.history,[{date:'2027-01-31',scheduledDate:'2026-12-15',nextServiceDate:'2027-04-30',notes:'Đã vệ sinh đủ hai máy'}]);
  assert.equal(original.history.length,0);assert.equal(M.enrich(completed,'2027-01-31').needsReminder,false);
  const edited=M.validate({...completed,history:[]},completed,'2027-01-31');assert.equal(edited.history.length,1);
  assert.throws(()=>M.complete(completed,{date:'2027-01-31'},'2027-01-31'),/sau lần/);
  assert.throws(()=>M.complete(original,{date:'2027-02-01'},'2027-01-31'),/tương lai/);
  assert.throws(()=>M.complete({...original,status:'paused'},{date:'2027-01-31'},'2027-01-31'),/tạm dừng/);
});

test('Kiểm tra lịch chặn ngày sai, chu kỳ không hợp lệ và lịch sử giả định sai',()=>{
  for(const invalid of [{customerId:'bad'},{siteName:''},{address:''},{machineCount:0},{machineCount:true},{intervalMonths:0},{intervalMonths:1.5},{intervalMonths:61},{nextServiceDate:'2027-02-30'},{status:'done'},{lastServiceDate:'2027-01-02'},{lastServiceDate:'2027-01-01',nextServiceDate:'2027-01-01'},{history:{}},{history:[{date:'2027-02-01',scheduledDate:'2027-02-01',nextServiceDate:'2027-05-01'}]}])assert.throws(()=>M.validate(plan(invalid),null,'2027-01-01'),D.AppError,JSON.stringify(invalid));
});

test('API lịch định kỳ giữ khách liên kết, chống ghi đè, hoàn thành và sao lưu khôi phục đủ lịch sử',async t=>{
  const options=temporary(t),app=createApplication(options),customer=await request(app,'/api/customers','POST',{name:'Khách vệ sinh',address:'TP. HCM'},201);
  const asOf=D.today(),p=await request(app,'/api/maintenance-plans','POST',plan({customerId:customer.id,nextServiceDate:asOf}),201);
  const reminders=await request(app,'/api/maintenance-reminders');assert.equal(reminders.maintenanceReminders.attention,1);assert.equal(reminders.maintenancePlans[0].dueStatus,'today');
  const saved=await request(app,'/api/maintenance-plans/'+p.id,'PUT',{...p,phone:'0900000000'});
  await request(app,'/api/maintenance-plans/'+p.id,'PUT',p,409);
  await request(app,'/api/maintenance-plans/'+p.id+'/complete','POST',{version:saved.version,date:asOf},403,false);
  const done=await request(app,'/api/maintenance-plans/'+p.id+'/complete','POST',{version:saved.version,date:asOf,notes:'Đã vệ sinh'});
  assert.equal(done.history[0].notes,'Đã vệ sinh');assert.equal(done.nextServiceDate,M.addMonths(asOf,3));
  assert.equal((await request(app,'/api/maintenance-reminders')).maintenanceReminders.attention,0);
  await request(app,'/api/customers/'+customer.id,'DELETE',{version:customer.version},400);
  const snapshot=await request(app,'/api/backup');
  const restored=await request(app,'/api/import','POST',{snapshot,version:snapshot.version});assert.deepEqual(restored.maintenancePlans[0].history,done.history);
  assert.equal(createApplication(options).load().maintenancePlans[0].phone,'0900000000');
  const current=restored.maintenancePlans[0];
  const paused=await request(app,'/api/maintenance-plans/'+p.id,'PUT',{...current,status:'paused'});
  await request(app,'/api/maintenance-plans/'+p.id+'/complete','POST',{version:paused.version,date:asOf},400);
  await request(app,'/api/maintenance-plans/'+p.id,'DELETE',{version:current.version},409);
  await request(app,'/api/maintenance-plans/'+p.id,'DELETE',{version:paused.version});
  await request(app,'/api/customers/'+customer.id,'DELETE',{version:customer.version});
});

test('JSON cũ vẫn đọc được, dữ liệu lịch lỗi hoặc khách thiếu bị chặn trước khi thay dữ liệu',async t=>{
  const app=createApplication(temporary(t)),legacy=initialData();delete legacy.maintenancePlans;
  app.save(legacy);assert.deepEqual(app.load().maintenancePlans,[]);assert.deepEqual(app.importSnapshot(legacy).maintenancePlans,[]);
  const before=app.load(),orphan={...before,maintenancePlans:[{...plan(),id:'b'.repeat(32),version:1}]};
  await request(app,'/api/import','POST',{snapshot:orphan,version:before.version},404);assert.deepEqual(app.load(),before);
  await request(app,'/api/import','POST',{snapshot:{...before,maintenancePlans:{}},version:before.version},400);assert.deepEqual(app.load(),before);
  await request(app,'/api/maintenance-plans','POST',plan(),404);assert.deepEqual(app.load(),before);
});

test('Danh sách vệ sinh tìm không dấu, lọc lịch cần nhắc, giữ riêng công trình và hiển thị an toàn',()=>{
  const context=vm.createContext({assert,plans:M.state([plan({id:'one',siteName:'Tầng <script>A</script>',nextServiceDate:'2027-01-08'}),plan({id:'two',siteName:'Tầng B',status:'paused',nextServiceDate:'2026-12-01'}),plan({id:'three',siteName:'Tầng C',nextServiceDate:'2027-02-01'})],'2027-01-01').maintenancePlans});
  const code=fs.readFileSync(path.join(base,'public/maintenance.js'),'utf8').replace(/^export /gm,'');
  vm.runInContext(code+`
    const state={customers:[{id:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',name:'Nguyễn Ánh'}],maintenancePlans:plans,maintenanceReminders:{overdue:0,upcoming:1}};
    const filters={search:'nguyen anh',status:'attention',customerId:''};
    assert.equal(filtered(state,filters).length,1);
    const html=rows(state,filters,()=> '');assert.ok(html.includes('Tầng &lt;script&gt;A&lt;/script&gt;'));assert.ok(!html.includes('<script>'));assert.ok(!html.includes('Tầng B'));
    assert.ok(status(plans[0]).includes('Còn 7 ngày'));
    assert.equal(filtered(state,{...filters,status:'paused'}).length,1);
    assert.ok(form(state,null,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa').includes('value="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" selected'));
    assert.ok(list(state,filters,()=> '',()=> '').includes('Nhắc hẹn được cập nhật'));
    assert.equal(addMonths('2028-01-31',1),'2028-02-29');assert.equal(addMonths('2027-01-31',1),'2027-02-28');
  `,context);
});

test('Tự cập nhật nhắc hẹn giữ nguyên hồ sơ đang sửa, bỏ kết quả cũ và không làm mất form lịch',async()=>{
  const handlers={},elements={};
  const document={visibilityState:'visible',addEventListener(type,handler){handlers[type]=handler;},querySelectorAll(){return [];},getElementById(id){return elements[id]??={addEventListener(){},setAttribute(key,value){this[key]=value;}};}};
  const context=vm.createContext({assert,document,window:{addEventListener(){}},elements});
  const code=fs.readFileSync(path.join(base,'public/app.js'),'utf8').replace(/^import .*$/gm,'').replace(/start\(\);\s*$/,'');
  vm.runInContext(code+`
    let rendered=0;renderMaintenance=()=>{rendered++;};
    const reminderResponse={maintenancePlans:[{id:'new'}],maintenanceReminders:{attention:2,overdue:1}};
    state={maintenancePlans:[]};current={customer:{name:'Nội dung chưa lưu'}};dirty=true;page='quotes';
    api=async()=>reminderResponse;
  `,context);
  await vm.runInContext('checkMaintenanceReminders()',context);
  vm.runInContext(`assert.equal(elements['maintenance-alert'].hidden,false);assert.equal(elements['maintenance-alert-label'].textContent,'2 lịch cần nhắc');assert.equal(current.customer.name,'Nội dung chưa lưu');assert.equal(dirty,true);assert.equal(rendered,0);page='maintenance';$('modal').open=true;`,context);
  await vm.runInContext('checkMaintenanceReminders()',context);
  vm.runInContext(`assert.equal(rendered,0);$('modal').open=false;let pending;api=()=>new Promise(resolve=>{pending=resolve;});`,context);
  const pending=vm.runInContext('checkMaintenanceReminders()',context);
  vm.runInContext(`state={maintenancePlans:[{id:'saved-later'}]};pending(reminderResponse);`,context);
  await pending;
  vm.runInContext(`assert.equal(state.maintenancePlans[0].id,'saved-later');assert.equal(rendered,0);api=async()=>({maintenancePlans:[],maintenanceReminders:{attention:0,overdue:0}});`,context);
  await vm.runInContext('checkMaintenanceReminders()',context);
  vm.runInContext(`assert.equal(elements['maintenance-alert'].hidden,true);assert.equal(rendered,1);`,context);
});
