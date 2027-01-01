'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {Readable}=require('node:stream');
const {unzipSync,strFromU8}=require('fflate');
const D=require('../src/domain'),N=require('../src/documents'),R=require('../src/reports'),{createApplication,initialData}=require('../src/server');
const BASE=path.resolve(__dirname,'..'),T=Object.fromEntries(JSON.parse(fs.readFileSync(path.join(BASE,'templates/config.json'))).templates.map(t=>[t.id,t]));
function quote(id='quote_510',count){const q=D.newQuote(T[id],'BG-TEST-001');Object.assign(q.customer,{name:'CÔNG TY MẪU THỢ VIỆT',address:'Công trình thử nghiệm, TP.HCM',representative:'Nguyễn Văn A',role:'Giám đốc',phone:'0900000000',contactName:'Nguyễn Văn A'});q.subject='Kiểm tra và bảo trì máy lạnh';q.warrantyText='Bảo hành 03 tháng trong phạm vi đã thực hiện.';if(count)q.items=Array.from({length:count},(_,i)=>({...q.items[0],id:D.uid(),description:'Hạng mục thử nghiệm '+(i+1),quantity:String(i+1),unitPrice:String(123456+i)}));return D.validateQuote(q,T[id]);}
function contract(q,id='contract_inno'){return{...D.newContract(q,T[q.templateId],T[id],'HD-TEST-001'),startDate:'2026-12-14',endDate:'2026-12-18'};}
function report(){const r=D.newReport('2026-12-11');r.reporter='Người lập thử nghiệm';r.summary='Đội thực hiện hai công việc trong ngày.';r.issues='Công trình B đang chờ bàn giao mặt bằng.';r.tomorrowPlan='Hoàn thiện công trình B và kiểm tra sau thi công.';r.jobs=[D.cleanJob({site:'Công trình A',customer:'Khách hàng thử A',address:'TP.HCM',technicians:'Nguyễn Văn A, Trần Văn B',workDone:'Vệ sinh và kiểm tra 4 máy lạnh.\nĐã kiểm tra thoát nước sau vệ sinh.',materials:'Dung dịch vệ sinh và băng keo',status:'completed',progress:100,materialCost:150000,laborCost:800000,otherCost:50000,received:1200000}),D.cleanJob({site:'Công trình B',technicians:'Lê Văn C',workDone:'Khảo sát vị trí lắp đặt và kiểm tra nguồn điện.',status:'blocked',progress:30,materialCost:200000,laborCost:300000,otherCost:0,received:0,issues:'Chờ mặt bằng',nextPlan:'Lắp đặt sau khi nhận mặt bằng'})];return r;}
function xml(buffer,part){return N.parse(unzipSync(buffer)[part]);}
test('Tiền làm tròn chính xác, tổng 22.222.222 đồng',()=>{const q=quote('quote_510',10),prices=[2613602,2134220,378000,324000,302400,302400,1911600,540000,11880000,1836000];q.items.forEach((i,n)=>Object.assign(i,{quantity:'1',unitPrice:String(prices[n])}));q.vatRate='0';assert.equal(D.calculate(q,T[q.templateId]).total,22222222);assert.equal(D.integer('0.5'),1);});
test('Phương án nén thử xì không cộng trùng; chặn VAT thiếu',()=>{const q=quote('quote_leak');assert.equal(D.calculate(q,T.quote_leak).total,1620000);q.selectedGroup='replace';assert.equal(D.calculate(q,T.quote_leak).total,2622000);assert.throws(()=>contract(q),/Chọn VAT/);q.items.find(i=>i.vatRate===null).vatRate='8';const c=D.calculate(q,T.quote_leak,true);assert.equal(c.beforeVat+c.vat,c.total);});
test('Hợp đồng phát hiện thay đổi báo giá và đổi số',()=>{const q=quote(),c=contract(q);D.requireContractExport(c,q,T.quote_510);q.number='BG-TEST-002';assert.throws(()=>D.requireContractExport(c,q,T.quote_510),/thay đổi/);});
test('Ngày không tồn tại và số lượng âm bị từ chối',()=>{assert.throws(()=>D.validDate('2026-02-30'));const q=quote();q.items[0].quantity='-1';assert.throws(()=>D.validateQuote(q,T.quote_510));});
test('Đơn giá thập phân trong Word giữ đúng phần lẻ',()=>{const q=quote();q.items[0].unitPrice='1.23456789';q.items[0].quantity='1000000';const c=contract(q),doc=xml(N.exportContract(BASE,c,q,T.quote_510,T.contract_inno),'word/document.xml');const row=N.children(N.all(doc,N.W,'tbl')[0],N.W,'tr')[1];assert.equal(N.pText(N.children(row,N.W,'tc')[4]),'1,23456789');});
test('Báo cáo tính chi phí riêng với tiền đã thu',()=>{const c=D.calculateReport(report());assert.deepEqual([c.sites,c.completed,c.blocked,c.cost,c.received],[2,1,1,1500000,1200000]);});
test('Báo cáo chưa đủ nội dung không được chốt hoặc xuất',()=>{const r=report();r.jobs[0].workDone='';assert.throws(()=>D.requireReportExport(r));r.status='finalized';assert.throws(()=>D.validateReport(r,r,{quotes:[],contracts:[]}));});
test('Bản nguồn giữ nguyên byte theo SHA-256',()=>{for(const item of JSON.parse(fs.readFileSync(path.join(BASE,'templates/source_manifest.json'))))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(BASE,'templates/originals',item.file))).digest('hex'),item.sha256);});
test('XLSX giữ một trang, công thức có cache, hình ảnh không đổi',()=>{for(const id of ['quote_510','quote_leak','quote_maintenance']){const q=quote(id);if(id!=='quote_leak')for(const group of T[id].groups)q.items.push({...q.items.find(i=>i.group===group.id),id:D.uid(),description:'Hạng mục bổ sung\nDòng nội dung thứ hai',note:'Ghi chú thêm'});const out=unzipSync(N.exportQuote(BASE,q,T[id])),source=unzipSync(fs.readFileSync(path.join(BASE,'templates/forms',T[id].file))),sheet=N.parse(out[T[id].sheetPath]);assert.equal(N.all(N.parse(out['xl/workbook.xml']),N.S,'sheet').length,1);assert(N.all(sheet,N.S,'c').every(c=>/^[A-G]\d+$/.test(c.getAttribute('r'))));for(const c of N.all(sheet,N.S,'c').filter(c=>N.one(c,N.S,'f')))assert(N.one(c,N.S,'v'));for(const key of Object.keys(source).filter(k=>k.startsWith('xl/media/')))assert.deepEqual(out[key],source[key]);assert(strFromU8(out[T[id].sheetPath]).includes(q.customer.name));}});
function canon(n){if(n.nodeType===3)return n.data;return[n.namespaceURI,n.localName,Array.from(n.attributes||[]).filter(a=>a.namespaceURI!=='http://www.w3.org/2000/xmlns/').map(a=>[a.namespaceURI,a.localName,a.value]).sort(),Array.from(n.childNodes||[]).map(canon)];}
test('Word giữ các đoạn cố định và điền đủ bảng giá/phạm vi',()=>{const mutable={contract_inno:[4,5,10,11,12,13,14,15,16,17,30,41,42,86,87,88,94,95,96,107,111,113,114,119,133,135],contract_maintenance:[5,7,12,13,14,15,16,17,18,29,31,32,33,94,111,127,133]};for(const id of Object.keys(mutable)){const q=quote('quote_510',5),c=contract(q,id),out=xml(N.exportContract(BASE,c,q,T.quote_510,T[id]),'word/document.xml'),src=N.parse(unzipSync(fs.readFileSync(path.join(BASE,'templates/forms',T[id].file)))['word/document.xml']),original=N.all(src,N.W,'p'),result=N.all(out,N.W,'p'),priceParas=new Set(N.all(N.all(src,N.W,'tbl')[0],N.W,'p')),fixed=original.filter((p,i)=>!mutable[id].includes(i)&&!T[id].scopeParagraphs.includes(i)&&!priceParas.has(p));const produced=new Set(result.map(p=>JSON.stringify(canon(p))));for(const p of fixed)assert(produced.has(JSON.stringify(canon(p))),'Một đoạn cố định bị thay đổi');assert.equal(N.children(N.all(out,N.W,'tbl')[0],N.W,'tr').length,9);const text=result.map(N.pText).join('\n');assert(text.includes('Hạng mục thử nghiệm 5'));assert(!text.includes('Nguyễn Định Khương'));assert(text.includes(D.money(D.calculate(q,T.quote_510).total)));}});
test('Báo cáo Word và Excel thật chứa đủ hai công trình, tổng thu chi',async()=>{const r=report(),doc=await R.exportReportDocx(r),xlsx=R.exportReportsXlsx([r]);const text=N.all(xml(doc,'word/document.xml'),N.W,'t').map(n=>n.textContent).join(' ');assert(text.includes('Công trình A'));assert(text.includes('Công trình B'));assert(text.includes('1.500.000'));assert(text.includes('1.200.000'));const zip=unzipSync(xlsx);assert.equal(N.all(N.parse(zip['xl/workbook.xml']),N.S,'sheet').length,3);assert(strFromU8(zip['xl/worksheets/sheet1.xml']).includes('<f>SUM(I2:K2)</f><v>1500000</v>'));});
test('API lưu, đồng bộ, báo cáo một ngày một bản, khôi phục JSON',async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'thoviet-test-')),app=createApplication({base:BASE,dataDir:dir});const call=client(app);try{let q=await call('POST','/api/quotes',{templateId:'quote_510'},201);await call('GET',`/api/quotes/${q.id}/export?format=xlsx&preview=1`,undefined,400);q=await call('PUT','/api/quotes/'+q.id,{...quote(),id:q.id,version:q.version});await call('PUT','/api/quotes/'+q.id,{...q,version:1},409);let c=await call('POST','/api/contracts',{quoteId:q.id,templateId:'contract_inno'},201);q.items[0].description='Nội dung mới';q=await call('PUT','/api/quotes/'+q.id,q);await call('GET',`/api/contracts/${c.id}/export?format=docx&preview=1`,undefined,409);c=await call('POST',`/api/contracts/${c.id}/sync`,{version:c.version});assert(c.scope.includes('Nội dung mới'));let r=await call('POST','/api/reports',{date:'2026-12-11'},201);const existing=await call('POST','/api/reports',{date:'2026-12-11'});assert.equal(r.id,existing.id);const filled=report();filled.jobs[0].quoteId=q.id;filled.jobs[0].reference=q.number;r=await call('PUT','/api/reports/'+r.id,{...filled,id:r.id,version:r.version});await call('DELETE','/api/quotes/'+q.id,{version:q.version},400);assert.equal(r.calculation.cost,1500000);const exported=await call('GET',`/api/reports/${r.id}/export?format=xlsx&preview=1`);assert.equal(exported.subarray(0,2).toString(),'PK');await call('GET','/api/reports/export?from=2026-12-12&to=2026-12-11',undefined,400);const snapshot=await call('GET','/api/backup'),state=await call('GET','/api/state'),restored=await call('POST','/api/import',{snapshot,version:state.version});assert.equal(restored.reports.length,1);assert.equal(restored.contracts.length,1);await call('POST','/api/reports',{date:'2026-12-12'},403,'wrong');await call('GET','/../src/server.js',undefined,404);assert(fs.readdirSync(path.join(dir,'backups')).length>0);}finally{fs.rmSync(dir,{recursive:true,force:true});}});
test('Tự nâng JSON v1, giữ báo giá/hợp đồng và bản sao trước khi nâng',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'thoviet-upgrade-'));try{const q=quote(),c=contract(q),old={schemaVersion:1,version:1,quotes:[q],contracts:[c],settings:{libreOfficePath:''}};fs.writeFileSync(path.join(dir,'database.json'),JSON.stringify(old));const app=createApplication({base:BASE,dataDir:dir}),db=app.load();assert.equal(db.schemaVersion,2);assert.equal(db.quotes.length,1);assert.equal(db.contracts[0].id,c.id);assert.deepEqual(db.reports,[]);assert.equal(fs.readdirSync(path.join(dir,'backups')).length,1);}finally{fs.rmSync(dir,{recursive:true,force:true});}});
module.exports={quote,contract,report,T,BASE};

test('XLSX xuất có khung nhìn hợp lệ và không mang dữ liệu tính cũ của mẫu', () => {
  const workbooks = [
    N.exportQuote(BASE, quote('quote_maintenance'), T.quote_maintenance),
    N.exportQuote(BASE, quote('quote_leak'), T.quote_leak),
    R.exportReportsXlsx([report()]),
  ];
  for (const output of workbooks) {
    const parts = unzipSync(output);
    const workbook = N.parse(parts['xl/workbook.xml']);
    const views = N.all(workbook, N.S, 'workbookView');
    for (const [name, bytes] of Object.entries(parts)) {
      if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) continue;
      for (const view of N.all(N.parse(bytes), N.S, 'sheetView')) {
        assert(views[Number(view.getAttribute('workbookViewId'))]);
      }
    }
    for (const name of ['xl/calcChain.xml', 'xl/metadata']) assert(!parts[name]);
    assert.doesNotMatch(strFromU8(parts['xl/_rels/workbook.xml.rels']), /calcChain|workbookmetadata/);
    assert.doesNotMatch(strFromU8(parts['[Content_Types].xml']), /calcChain|\/xl\/metadata/);
    assert.doesNotMatch(strFromU8(parts['xl/workbook.xml']), /GoogleSheetsCustomDataVersion2/);
  }
});

function client(app){return async function call(method,url,value,status=200,token=app.token){const req=Readable.from(value===undefined?[]:[Buffer.from(JSON.stringify(value))]);req.method=method;req.url=url;req.headers={host:'127.0.0.1:8765',origin:'http://127.0.0.1:8765','x-thoviet-token':token};let result={};const res={headersSent:false,writeHead(code,headers){result.code=code;result.headers=headers;this.headersSent=true;},end(body){result.body=body;}};await app.handle(req,res);let body=result.body;if(result.headers['Content-Type'].includes('application/json'))body=JSON.parse(body);assert.equal(result.code,status,Buffer.isBuffer(body)?body.subarray(0,60).toString():JSON.stringify(body));return body;}}
test('Mẫu riêng và báo cáo tự động ghép công việc thủ công',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'thoviet-auto-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const call=client(createApplication({base:BASE,dataDir:dir}));
  const draft=await call('POST','/api/quotes',{templateId:'quote_510'},201);
  const q=await call('PUT','/api/quotes/'+draft.id,{...quote(),date:'2026-12-11',version:1});
  const source={quoteId:q.id,version:q.version,date:q.date};
  const p=await call('POST','/api/presets',{...source,name:'Bảo trì'},201);
  const copy=await call('POST','/api/quotes',{presetId:p.id},201);
  assert.equal(copy.customer.name,'');
  assert.equal(copy.calculation.total,q.calculation.total);
  assert.notEqual(copy.items[0].id,q.items[0].id);
  let r=await call('POST','/api/reports',source,201);
  assert.equal(r.added,1);
  assert.equal(r.calculation.received,0);
  assert.ok(r.jobs[0].workDone.includes(D.money(q.calculation.total)));
  await call('GET','/api/reports/'+r.id+'/export?format=xlsx&preview=1');
  r.jobs.push(report().jobs[0]);
  await call('PUT','/api/reports/'+r.id,r);
  r=await call('POST','/api/reports',{date:q.date,includeQuotes:true});
  assert.equal(r.jobs.length,2);
  assert.equal(r.added,0);
  const doc=await call('GET','/api/reports/'+r.id+'/export?format=docx&preview=1');
  const content=strFromU8(unzipSync(doc)['word/document.xml']);
  assert.ok(content.includes(q.number)&&content.includes('Công trình A'));
  await call('PUT','/api/reports/'+r.id,{...r,status:'finalized'});
  await call('POST','/api/reports',source,400);
  const snapshot=await call('GET','/api/backup');
  const restored=await call('POST','/api/import',{snapshot,version:snapshot.version});
  assert.equal(restored.presets[0].name,p.name);
  await call('DELETE','/api/presets',{id:p.id});
});

test('VAT 10% và 8% theo phần, công thức Excel và tổng hợp đồng',()=>{
  const t=T.quote_maintenance,source=quote(t.id);
  source.groups={chiller:'II. VẬT TƯ LẮP ĐẶT',local:'III. NHÂN CÔNG'};
  [6210000,14275000,780000,3400000].forEach((price,i)=>{
    Object.assign(source.items[i],{quantity:'1',unitPrice:String(price),vatOverride:i%2?'':'10'});
  });
  const q=D.validateQuote(source,t),a=D.calculate(q,t);
  assert.deepEqual(a.vatGroups.map(b=>[b.net,b.tax]),[[6990000,699000],[14275000,1142000],[3400000,272000]]);
  assert.equal(a.total,26778000);
  const sheet=xml(N.exportQuote(BASE,q,t),t.sheetPath);
  const cells=Object.fromEntries(N.all(sheet,N.S,'c').map(c=>[c.getAttribute('r'),c]));
  const value=id=>N.one(cells[id],N.S,'v')?.textContent;
  assert.equal(cells.C24.textContent,'VAT 10%');
  assert.equal(cells.C27.textContent,'VAT 8%');
  assert.equal(value('F28'),'23106000');
  assert.equal(value('F33'),'3672000');
  assert.equal(value('F36'),'26778000');
  assert.equal(N.one(cells.F35,N.S,'f').textContent,'SUM(F24,F27,F32)');
  const doc=xml(N.exportContract(BASE,contract(q),q,t,T.contract_inno),'word/document.xml');
  assert.ok(doc.documentElement.textContent.includes('26.778.000'));
  for(const text of ['VAT 10%','699.000','VAT 8%','1.414.000'])assert.ok(doc.documentElement.textContent.includes(text));
});

test('Đọc XLS, XLSX, áp dụng mẫu và lưu file theo tháng lập',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tv-month-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.cpSync(path.join(BASE,'templates'),path.join(dir,'templates'),{recursive:true});
  const call=client(createApplication({base:dir}));
  for(const file of ['quote_510.xls','quote_maintenance.xlsx','quote_leak.xlsx']){
    const input={name:file,ext:path.extname(file).slice(1),data:fs.readFileSync(path.join(BASE,'templates/originals',file),'base64')};
    const result=await call('POST','/api/forms',input);
    assert.equal(result.quote.templateId,file.split('.')[0]);
    assert.ok(result.quote.items.length);
    const preset=await call('POST','/api/forms',{...input,save:true},201);
    const q=await call('POST','/api/quotes',{presetId:preset.id},201);
    assert.equal(q.customer.name,'');
    if(input.ext!=='xls')continue;
    assert.equal(q.items.length,2);
    await call('PUT','/api/quotes/'+q.id,{...q,date:'2025-01-03',customer:{name:'Công ty A/B',address:'HCM'}});
    await call('GET','/api/quotes/'+q.id+'/export?format=xlsx');
    const files=fs.readdirSync(path.join(dir,'exports','Bao-gia','2025','01'));
    assert.match(files[0],/^2025-01-03_.*Công ty A_B_.*v2.xlsx$/);
    assert.equal((await call('GET','/api/state?compact')).quotes[0].items,undefined);
    assert.equal((await call('GET','/api/quotes/'+q.id)).items.length,2);
  }
});
test('DOCX giữ chữ cố định, điền mã qua nhiều đoạn định dạng, khôi phục JSON',async t=>{
  const {Document,Packer,Paragraph,TextRun}=require('docx');
  const bytes=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph({children:[new TextRun('Bên A {{khach_'),new TextRun('hang}} · {{tong_tien}} · {{pham_vi}}')]})]}]}));
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tv-doc-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const call=client(createApplication({base:BASE,dataDir:dir}));
  const f=await call('POST','/api/forms',{ext:'docx',name:'Mẫu kiểm tra',data:bytes.toString('base64'),save:true},201);
  const draft=await call('POST','/api/quotes',{templateId:'quote_510'},201);
  const q=await call('PUT','/api/quotes/'+draft.id,{...quote(),version:1});
  const c=await call('POST','/api/contracts',{quoteId:q.id,templateId:f.id},201);
  await call('PUT','/api/contracts/'+c.id,{...c,startDate:'2026-01-01',endDate:'2026-01-04'});
  const snapshot=await call('GET','/api/backup');
  const restore=client(createApplication({base:BASE,dataDir:path.join(dir,'restore')}));
  await restore('POST','/api/import',{snapshot,version:1});
  const doc=await restore('GET','/api/contracts/'+c.id+'/export?format=docx&preview=1');
  const text=xml(doc,'word/document.xml').documentElement.textContent;
  assert.ok(text.includes('Bên A '+q.customer.name));
  assert.ok(text.includes(D.money(q.calculation.total)));
  assert.ok(!text.includes('{{'));
  await restore('DELETE','/api/forms',{id:f.id},400);
});
test('Đánh dấu chữ trong mẫu DOCX cũ và báo lỗi nếu không khớp',async()=>{
  const {Document,Packer,Paragraph,TextRun}=require('docx');
  const data=(await Packer.toBuffer(new Document({sections:[{children:[new Paragraph({children:[new TextRun('Bên A: Công ty (A)'),new TextRun(' + B') ]})]}]}))).toString('base64');
  const I=require('../src/imports');
  const mapped=I.inspect(data,'docx',null,null,{khach_hang:'Công ty (A) + B'});
  const output=I.word(Buffer.from(mapped.data,'base64'),{khach_hang:'Khách mới'});
  assert.ok(xml(output,'word/document.xml').documentElement.textContent.includes('Bên A: Khách mới'));
  assert.throws(()=>I.inspect(data,'docx',null,null,{so_hd:'Nội dung sai'}),/Không tìm thấy/);
});
test('Lọc và phân trang 1.200 hồ sơ, giữ bộ lọc khi đổi màn hình',()=>{
  const vm=require('node:vm'),elements={};
  const document={addEventListener(){},querySelectorAll(){return [];},getElementById(id){return elements[id]??={addEventListener(){}};}};
  const context=vm.createContext({document,window:{addEventListener(){}},assert,templates:Object.values(T)});
  const code=fs.readFileSync(path.join(BASE,'public/app.js'),'utf8').replace(/^import .*$/gm,'').replace(/start\(\);\s*$/,'');
  vm.runInContext(code+`
    state={templates,wordTags:['so_hd'],presets:[],quotes:Array.from({length:1200},(_,i)=>({
      id:String(i),date:i%2?'2026-01-01':'2025-12-10',status:i%3?'draft':'accepted',
      updatedAt:String(i),customer:{name:'Nguyễn Ánh'},number:'BG-'+i,calculation:{total:100},templateId:'quote_510'
    }))};
    renderList();
    assert.equal($('list-count').textContent,1200);
    assert.equal(($('records-body').innerHTML.match(/data-open=/g)||[]).length,25);
    filters.month='2026-01';filters.index=2;listSearch='nguyen anh';listFilter='accepted';
    rememberList();page='templates';restoreList();renderTemplates();
    assert.ok($('page').innerHTML.includes('id="form-file"'));
    page='quotes';restoreList();renderList();
    assert.equal($('list-count').textContent,200);
    assert.equal(filters.index,2);
    assert.equal($('list-value').textContent,currency(20000));
    filters.month='';filters.from='2025-12-10';filters.to='2025-12-10';
    assert.ok(filteredRecords().every(r=>r.date==='2025-12-10'));
  `,context);
});
test('Danh bạ tìm không dấu, lịch sử tách khách trùng tên và nội dung khách được hiển thị an toàn',()=>{
  const vm=require('node:vm'),context=vm.createContext({assert});
  const code=fs.readFileSync(path.join(BASE,'public/customers.js'),'utf8').replace(/^export /gm,'');
  vm.runInContext(code+`
    const customers=[{id:'a',name:'Nguyễn Ánh',phone:'0901',address:'<script>địa chỉ</script>',notes:'<img src=x>'},{id:'b',name:'Nguyễn Ánh',phone:'0902'}];
    const state={customers,quotes:[{id:'q1',customerId:'a',number:'BG-1',date:'2026-12-01',updatedAt:'',subject:'Sửa chữa',status:'sent',calculation:{total:100}},{id:'q2',customerId:'a',number:'BG-2',date:'2026-12-02',updatedAt:'',subject:'Bảo trì',status:'cancelled',calculation:{total:200}},{id:'q3',customerId:'b',number:'BG-3',date:'2026-12-03',updatedAt:'',subject:'Khác',status:'draft',calculation:{total:300}}]};
    const results=rows(state,'nguyen anh 0901',()=> '');
    assert.ok(results.includes('data-id="a"'));assert.ok(!results.includes('data-id="b"'));
    assert.ok(results.includes('&lt;script&gt;'));assert.ok(!results.includes('<script>'));
    const history=detail(state,'a',()=> '',()=> '');
    assert.ok(history.includes('BG-1'));assert.ok(history.includes('BG-2'));assert.ok(!history.includes('BG-3'));
    assert.ok(history.indexOf('BG-2')<history.indexOf('BG-1'));
    assert.ok(history.includes(money(100)));assert.ok(history.includes('&lt;img src=x&gt;'));
    assert.ok(picker(state,{customerId:'b'}).includes('value="b" selected'));
    assert.ok(form(customers[0]).includes('name="notes"'));
  `,context);
});
test('Form khách quen giữ nhiều dòng, lựa chọn mặc định và ghi chú của từng loại hồ sơ',()=>{
  const vm=require('node:vm');
  const row=(values,checked)=>({querySelectorAll:()=>Object.entries(values).map(([rowKey,value])=>({dataset:{rowKey},value})),querySelector:()=>({checked})});
  const bankRows=[row({accountNumber:'0001',bankName:'A',holderName:'Chủ A'},false),row({accountNumber:'0002',bankName:'B',holderName:'Chủ B'},true)];
  const repRows=[row({name:'Người A',role:'Giám đốc'},true),row({name:'Người B',role:'Kế toán'},false)];
  const fakeForm={querySelectorAll(selector){if(selector.includes('bankAccounts'))return bankRows;if(selector.includes('representatives'))return repRows;if(selector.includes('workSites'))return [];return [{dataset:{documentNote:'competitiveQuotes'},value:'Cần hai báo giá khác'}];}};
  class FormDataStub{get(key){return ({name:'Khách A',address:'TP. HCM',notes:'Ghi chú'})[key]||'';}getAll(){return ['contract','competitiveQuotes'];}}
  const context=vm.createContext({assert,FormData:FormDataStub,fakeForm});
  const code=fs.readFileSync(path.join(BASE,'public/customers.js'),'utf8').replace(/^export /gm,'');
  vm.runInContext(code+`
    const profile=readForm(fakeForm);
    assert.equal(profile.bankAccounts.length,2);assert.equal(profile.representatives.length,2);
    assert.equal(profile.bankAccounts[1].accountNumber,'0002');
    assert.equal(profile.defaultBankAccount,1);assert.equal(profile.defaultRepresentative,0);
    assert.equal(profile.requiredDocuments.length,2);assert.equal(profile.documentNotes.competitiveQuotes,'Cần hai báo giá khác');
    const html=form({...profile,id:'customer-a'});
    assert.equal((html.match(/data-customer-row="bankAccounts"/g)||[]).length,2);
    assert.equal((html.match(/data-customer-row="representatives"/g)||[]).length,2);
    assert.ok(html.includes('name="defaultBankAccount" checked'));
    assert.ok(html.includes('value="competitiveQuotes" checked'));
    for(const label of ['Biên bản nghiệm thu','Đề nghị thanh toán','Đề nghị tạm ứng'])assert.ok(html.includes(label));
    assert.ok(profileDetails(profile).includes('Cần hai báo giá khác'));
    const legacy=form({representative:'Đại diện cũ',role:'Chức vụ cũ',bankAccount:'0000',bankName:'Ngân hàng cũ'});
    assert.ok(legacy.includes('value="Đại diện cũ"'));assert.ok(legacy.includes('value="0000"'));
    const state={customers:[{...profile,id:'customer-a'}],quotes:[{id:'quote-a',customerId:'customer-a'}]};
    const choices=documentChoices(state,{quoteId:'quote-a',customer:{representative:'Người B',role:'Kế toán',bankAccount:'0001',bankName:'A'}});
    assert.ok(choices.includes('value="1" selected>Người B'));
    assert.ok(choices.includes('value="0" selected>0001'));
    const changed=documentChoices(state,{customerId:'customer-a',customer:{representative:'Người ngoài danh sách'}});
    assert.ok(changed.includes('value="" selected>Giữ thông tin đang nhập'));
  `,context);
});

test('Chọn đại diện và tài khoản cho hồ sơ chỉ thay các trường tương ứng',async()=>{
  const vm=require('node:vm'),handlers={},elements={};
  const document={addEventListener(type,handler){handlers[type]=handler;},querySelectorAll(){return [];},getElementById(id){return elements[id]??={addEventListener(){}};}};
  const profile={id:'customer-a',bankAccounts:[{accountNumber:'001',bankName:'A'},{accountNumber:'002',bankName:'B'}],representatives:[{name:'Người A',role:'Giám đốc'},{name:'Người B',role:'Phó giám đốc'}]};
  const context=vm.createContext({document,window:{addEventListener(){}},assert,profile,handlers,Customers:{profileLists:c=>c}});
  const code=fs.readFileSync(path.join(BASE,'public/app.js'),'utf8').replace(/^import .*$/gm,'').replace(/start\(\);\s*$/,'');
  vm.runInContext(code+`
    state={customers:[profile]};currentKind='contracts';current={customer:{name:'Công ty cũ',address:'Công trình riêng'}};
    let edits=0;markDirty=()=>{edits++;};renderEditor=()=>{};
  `,context);
  await vm.runInContext(`handlers.change({target:{dataset:{customerChoice:'representatives',customerId:'customer-a'},value:'1'}})`,context);
  await vm.runInContext(`handlers.change({target:{dataset:{customerChoice:'bankAccounts',customerId:'customer-a'},value:'1'}})`,context);
  await vm.runInContext(`handlers.change({target:{dataset:{customerChoice:'representatives',customerId:'customer-a'},value:''}})`,context);
  vm.runInContext(`assert.equal(current.customer.name,'Công ty cũ');assert.equal(current.customer.address,'Công trình riêng');assert.equal(current.customer.representative,'Người B');assert.equal(current.customer.role,'Phó giám đốc');assert.equal(current.customer.bankAccount,'002');assert.equal(current.customer.bankName,'B');assert.equal(edits,2);`,context);
});
