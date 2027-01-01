'use strict';
const crypto = require('node:crypto');
const Decimal = require('decimal.js');
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
class AppError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const clone = value => structuredClone(value);
const now = () => new Date().toISOString();
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const uid = () => crypto.randomUUID().replaceAll('-', '');
function text(value = '', max = 3000) {
  if (typeof value !== 'string' || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) throw new AppError(`Nội dung cần là văn bản, tối đa ${max} ký tự.`);
  return value.trim();
}
function object(value) { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AppError('Dữ liệu không đúng cấu trúc.'); return value; }
function number(value, label = 'số', max = '1000000000000') {
  if (value === null || value === '' || value === undefined || typeof value === 'boolean') throw new AppError(`Chưa nhập ${label}.`);
  let n; try { n = new Decimal(value); } catch { throw new AppError(`${label} phải là số.`); }
  if (!n.isFinite() || n.lt(0) || n.gt(max) || n.decimalPlaces() > 8) throw new AppError(`${label} không hợp lệ; tối đa 8 chữ số thập phân.`);
  return n;
}
const integer = value => new Decimal(value).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
const decimalString = value => new Decimal(value).toFixed();
const money = value => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(value);
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number(value.slice(0,4)) < 1900 || Number(value.slice(0,4)) > 2200) throw new AppError('Ngày không hợp lệ.');
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== value) throw new AppError('Ngày không tồn tại.');
  return value;
}
function stable(value) { if (Array.isArray(value)) return value.map(stable); if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, stable(value[k])])); return value; }
function signature(q) { const keys = ['number','templateId','date','subject','customer','items','vatRate','selectedGroup','notes','warrantyText']; return crypto.createHash('sha256').update(JSON.stringify(stable(Object.fromEntries(keys.map(k => [k, q[k]]))))).digest('hex'); }
function calculate(q, t, requireTax = false) {
  let unknown = false;
  const items = q.items.map(item => {
    const amount = integer(number(item.quantity, 'số lượng', '1000000').mul(number(item.unitPrice, 'đơn giá')));
    if (amount > 9e15) throw new AppError('Giá trị hạng mục vượt giới hạn tính toán.');
    const rate = t.priceBasis === 'inclusive' ? item.vatRate : (item.vatOverride ?? q.vatRate);
    const selected = t.priceBasis !== 'inclusive' || item.group === q.selectedGroup;
    let net = null, tax = null;
    if (rate === null || rate === undefined || rate === '') { if (selected) unknown = true; }
    else if (t.priceBasis === 'inclusive') { net = integer(new Decimal(amount).div(number(rate, 'VAT', '100').div(100).plus(1))); tax = amount - net; }
    else { number(rate, 'VAT', '100'); net = amount; }
    return { ...item, rate: rate==null?null:decimalString(rate), amount, net, tax, selected };
  });
  const selectedItems = items.filter(x => x.selected);
  if (!selectedItems.length) throw new AppError('Phương án được chọn chưa có hạng mục.');
  const vatGroups=[];
  let beforeVat, vat, total;
  if (t.priceBasis === 'inclusive') {
    total = selectedItems.reduce((s,x) => s+x.amount,0); beforeVat = unknown ? null : selectedItems.reduce((s,x) => s+x.net,0); vat = unknown ? null : total-beforeVat;
    if (requireTax && unknown) throw new AppError('Chọn VAT cho phương án chốt trước khi lập hợp đồng.');
  } else { beforeVat = selectedItems.reduce((s,x) => s+x.amount,0); const mixed=new Set(selectedItems.map(i=>i.rate)).size>1;
    for(const i of selectedItems){
      const group=mixed?i.group:null;
      let block=vatGroups.find(b=>b.group===group&&b.rate===i.rate);
      if(!block){
        block={group,rate:i.rate,ids:[],net:0};
        vatGroups.push(block);
      }
      block.ids.push(i.id);
      block.net+=i.amount;
    }
    vat=0;
    for(const b of vatGroups){
      b.tax=integer(new Decimal(b.net).mul(b.rate).div(100));
      vat+=b.tax;
    }
    total=beforeVat+vat; }
  if (!Number.isSafeInteger(total) || total > 9e15) throw new AppError('Tổng giá trị vượt giới hạn tính toán.');
  return { beforeVat, vat, total, vatGroups, items, selectedItems, taxPending: unknown, priceBasis: t.priceBasis };
}
const customerKeys = ['name','address','phone','email','contactName','taxId','representative','role','bankAccount','bankName'];
function cleanCustomer(value) { const c = object(value); return Object.fromEntries(customerKeys.map(k => [k, text(c[k] ?? '', k === 'address' ? 600 : 180)])); }
const customerDocumentTypes=['contract','acceptance','payment','advance','competitiveQuotes'];
function customerDetails(value,original=null) {
  const v=object(value),customer=cleanCustomer(v);
  function list(key,fallback,keys,requiredKey,label){
    const values=v[key]===undefined?fallback:v[key];
    if(!Array.isArray(values)||values.length>30)throw new AppError(label+' cần là danh sách, tối đa 30 dòng.');
    return values.map(value=>{
      const row=object(value),result=Object.fromEntries(keys.map(k=>[k,text(row[k]??'',180)]));
      if(!result[requiredKey])throw new AppError('Nhập '+(key==='bankAccounts'?'số tài khoản ngân hàng.':'họ tên người đại diện.'));
      return result;
    });
  }
  const bankAccounts=list('bankAccounts',customer.bankAccount?[{accountNumber:customer.bankAccount,bankName:customer.bankName,holderName:''}]:[],['accountNumber','bankName','holderName'],'accountNumber','Tài khoản ngân hàng');
  const representatives=list('representatives',customer.representative?[{name:customer.representative,role:customer.role}]:[],['name','role'],'name','Người đại diện');
  const siteValues=v.workSites===undefined?(original?.workSites??[]):v.workSites,siteIds=new Set();
  if(!Array.isArray(siteValues)||siteValues.length>30)throw new AppError('Địa chỉ thi công cần là danh sách, tối đa 30 địa điểm.');
  const workSites=siteValues.map(value=>{
    const row=object(value),site={id:text(row.id||uid(),32),name:text(row.name??'',180),address:text(row.address??'',1000),contactName:text(row.contactName??'',180),phone:text(row.phone??'',180)};
    if(!/^[a-f0-9]{32}$/.test(site.id)||siteIds.has(site.id))throw new AppError('Mã địa điểm thi công không hợp lệ hoặc bị trùng.');
    if(!site.address)throw new AppError('Nhập địa chỉ thi công hoặc xóa dòng địa điểm còn trống.');
    siteIds.add(site.id);return site;
  });
  function selection(key,values){const index=v[key]??0;if(!Number.isInteger(index)||index<0||(values.length?index>=values.length:index!==0))throw new AppError('Lựa chọn mặc định không hợp lệ.');return index;}
  const defaultBankAccount=selection('defaultBankAccount',bankAccounts),defaultRepresentative=selection('defaultRepresentative',representatives);
  const requiredDocuments=v.requiredDocuments??[];
  if(!Array.isArray(requiredDocuments)||requiredDocuments.length>customerDocumentTypes.length||new Set(requiredDocuments).size!==requiredDocuments.length||requiredDocuments.some(k=>!customerDocumentTypes.includes(k)))throw new AppError('Loại hồ sơ khách hàng yêu cầu không hợp lệ.');
  const notes=object(v.documentNotes??{});
  const documentNotes=Object.fromEntries(customerDocumentTypes.map(k=>[k,text(notes[k]??'',1000)]));
  return {bankAccounts,representatives,workSites,defaultBankAccount,defaultRepresentative,requiredDocuments:clone(requiredDocuments),documentNotes};
}
function validateCustomer(value, original = null) {
  const v=object(value), customer=cleanCustomer(v);
  if(!customer.name)throw new AppError('Nhập tên khách hàng quen.');
  const details=customerDetails(v,original),bank=details.bankAccounts[details.defaultBankAccount],representative=details.representatives[details.defaultRepresentative];
  // Flat fields keep the selected defaults compatible with existing document templates.
  customer.bankAccount=bank?.accountNumber||(v.bankAccounts===undefined?customer.bankAccount:'');
  customer.bankName=bank?.bankName||(v.bankAccounts===undefined?customer.bankName:'');
  customer.representative=representative?.name||(v.representatives===undefined?customer.representative:'');
  customer.role=representative?.role||(v.representatives===undefined?customer.role:'');
  return {...customer,...details,id:original?.id||uid(),version:original?original.version+1:1,notes:text(v.notes??'',3000),createdAt:original?.createdAt||now(),updatedAt:now()};
}
function newQuote(t, numberValue) { return { id: uid(), version: 1, number: numberValue, templateId: t.id, date: today(), subject: t.subject || '', status: 'draft', customer: Object.fromEntries(customerKeys.map(k => [k,''])), sender: clone(t.sender), vatRate: String(t.vatRate), selectedGroup: t.groups[0].id, groups: Object.fromEntries(t.groups.map(g => [g.id,g.label])), items: t.items.map(i => ({ ...clone(i), id: uid(), quantity: decimalString(i.quantity), unitPrice: decimalString(i.unitPrice) })), notes: clone(t.notes), warrantyText: t.warrantyText || '', createdAt: now(), updatedAt: now() }; }
function validateQuote(value, t, original = null) {
  const v = object(value), groupIds = t.groups.map(g => g.id);
  const q = { id: original?.id || text(v.id,40), templateId: t.id, number: text(v.number,80), date: validDate(v.date), subject: text(v.subject,180), status: v.status || 'draft', customer: cleanCustomer(v.customer), sender: Object.fromEntries(['name','role','email','phone'].map(k => [k,text(object(v.sender)[k],180)])), vatRate: decimalString(number(v.vatRate, 'VAT','100')), selectedGroup: v.selectedGroup || groupIds[0], groups: Object.fromEntries(t.groups.map(g => [g.id,text(object(v.groups)[g.id] ?? g.label,200)])), notes: [], warrantyText: text(v.warrantyText,1000), createdAt: original?.createdAt || now(), updatedAt: now(), version: original ? original.version+1 : 1 };
  if (!q.number) throw new AppError('Chưa nhập số báo giá.');
  q.customerId=text(v.customerId??'',32);
  if(q.customerId&&!/^[a-f0-9]{32}$/.test(q.customerId))throw new AppError('Mã khách hàng không hợp lệ.');
  if (!['draft','sent','accepted','cancelled'].includes(q.status) || !groupIds.includes(q.selectedGroup)) throw new AppError('Trạng thái hoặc phương án không hợp lệ.');
  if (!Array.isArray(v.items) || v.items.length < 1 || v.items.length > t.capacity) throw new AppError(`Báo giá cần 1–${t.capacity} hạng mục.`);
  const seen = new Set();
  q.items = v.items.map(value => {
    const row = object(value), i = { id: text(row.id || uid(),40), group: row.group || groupIds[0], description: text(row.description,2500), unit: text(row.unit,40), note: text(row.note,600), quantity: decimalString(number(row.quantity,'số lượng','1000000')), unitPrice: decimalString(number(row.unitPrice,'đơn giá')), vatRate: row.vatRate === null || row.vatRate === '' || row.vatRate === undefined ? null : decimalString(number(row.vatRate,'VAT','100')) };
    if (!/^[a-f0-9]{32}$/.test(i.id) || seen.has(i.id) || !groupIds.includes(i.group) || !i.description || new Decimal(i.quantity).lte(0)) throw new AppError('Hạng mục bị trùng mã, thiếu nội dung hoặc số lượng không hợp lệ.');
    if(t.priceBasis==='exclusive'&&row.vatOverride!=null&&row.vatOverride!=='')
      i.vatOverride=decimalString(number(row.vatOverride,'VAT','100'));
    seen.add(i.id); return i;
  });
  if (t.priceBasis === 'inclusive' && t.groups.some(g => q.items.filter(i => i.group === g.id).length !== g.rows.length)) throw new AppError('Mẫu nén thử xì giữ nguyên số dòng của ba phương án.');
  if (!Array.isArray(v.notes)) throw new AppError('Ghi chú cần là danh sách.');
  q.notes = t.noteRows.map((_,i) => text(v.notes[i] || '',1000)); calculate(q,t); return q;
}
function requireQuoteExport(q) { if (!q.customer.name || !q.customer.address) throw new AppError('Nhập tên khách hàng và địa chỉ thi công trước khi xuất.'); }
function defaultScope(q,t) { return calculate(q,t,true).selectedItems.map(i => `${i.description} (Số lượng: ${i.quantity} ${i.unit}).${i.note ? ' Ghi chú: '+i.note : ''}`).join('\n'); }
function newContract(q, qt, ct, numberValue) {
  requireQuoteExport(q); if (calculate(q,qt,true).total <= 0) throw new AppError('Giá trị báo giá phải lớn hơn 0.');
  return { id:uid(), version:1, templateId:ct.id, quoteId:q.id, quoteFingerprint:signature(q), quoteNumber:q.number, number:numberValue, date:today(), customer:clone(q.customer), scope:defaultScope(q,qt), serviceName:q.subject || 'Dịch vụ kỹ thuật', siteAddress:q.customer.address, contactName:q.customer.contactName || q.customer.representative, contactPhone:q.customer.phone, startDate:'', endDate:'', workingHours:'Buổi sáng từ 09 giờ 00 đến 11 giờ 30; buổi chiều từ 14 giờ 00 đến 16 giờ 00.', frequency:'01 lần', deadline:'07 ngày sau khi hai bên ký hợp đồng', warrantyText:q.warrantyText, status:'draft', createdAt:now(), updatedAt:now() };
}
function validateContract(value, original) {
  const v = object(value), c = clone(original);
  for (const k of ['number','serviceName','siteAddress','contactName','contactPhone','scope','workingHours','frequency','deadline','warrantyText']) c[k] = text(v[k],k==='scope'?10000:1000);
  c.date=validDate(v.date); c.startDate=v.startDate?validDate(v.startDate):''; c.endDate=v.endDate?validDate(v.endDate):'';
  if (c.startDate && c.endDate && c.endDate<c.startDate) throw new AppError('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
  c.customer=cleanCustomer(v.customer); c.status=v.status || 'draft';
  if (!['draft','signed','completed','cancelled'].includes(c.status) || !c.number || !c.scope) throw new AppError('Thiếu số hợp đồng, phạm vi hoặc trạng thái không hợp lệ.');
  c.version=original.version+1; c.updatedAt=now(); return c;
}
function requireContractExport(c,q,qt) {
  if (c.quoteFingerprint !== signature(q)) throw new AppError('Báo giá đã thay đổi. Cập nhật hợp đồng từ báo giá trước khi xuất.',409);
  calculate(q,qt,true);
  const fields=[[c.customer.name,'tên bên A'],[c.customer.representative,'người đại diện'],[c.customer.role,'chức vụ'],[c.siteAddress,'địa chỉ thi công'],[c.scope,'phạm vi công việc'],[c.warrantyText,'bảo hành'],[c.startDate,'ngày bắt đầu'],[c.endDate,'ngày kết thúc']];
  for (const [value,label] of fields) if (!value) throw new AppError('Chưa nhập '+label+'.');
  if (c.templateId==='contract_inno' && (!c.contactName || !c.contactPhone)) throw new AppError('Nhập đủ tên và điện thoại đầu mối tại công trình.');
}
function numberWords(value) {
  let n=BigInt(value); if (!n) return 'Không đồng';
  const digits=['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín'],scales=['','nghìn','triệu','tỷ','nghìn tỷ','triệu tỷ'],groups=[];
  function three(x,full) { const h=Math.floor(x/100),t=Math.floor(x/10)%10,u=x%10,out=[]; if(h||full)out.push(digits[h],'trăm'); if(t>1)out.push(digits[t],'mươi');else if(t===1)out.push('mười');else if(u&&(h||full))out.push('lẻ');if(u)out.push(u===1&&t>1?'mốt':u===5&&t?'lăm':digits[u]);return out.join(' '); }
  while(n){groups.push(Number(n%1000n));n/=1000n;}const out=[];
  for(let i=groups.length-1;i>=0;i--)if(groups[i])out.push((three(groups[i],i<groups.length-1)+' '+scales[i]).trim());
  const result=out.join(' ')+' đồng';return result[0].toUpperCase()+result.slice(1);
}
const jobStatuses = { planned:'Chưa thực hiện', in_progress:'Đang thực hiện', completed:'Hoàn thành', blocked:'Vướng mắc' };
function newReport(date = today()) { validDate(date); return {id:uid(), version:1,number:'BC-'+date.replaceAll('-',''),date,reporter:'',team:'Đội kỹ thuật Thợ Việt',status:'draft',summary:'',issues:'',requests:'',tomorrowPlan:'',jobs:[],createdAt:now(),updatedAt:now()}; }
function cleanJob(value) {
  const v=object(value), j={id:text(v.id||uid(),40)};if(!/^[a-f0-9]{32}$/.test(j.id))throw new AppError('Mã công việc không hợp lệ.');
  for(const k of ['site','customer','address','technicians','workDone','materials','issues','nextPlan','reference'])j[k]=text(v[k]??'', ['workDone','issues','nextPlan','materials'].includes(k)?3000:600);
  j.status=v.status||'in_progress';if(!Object.hasOwn(jobStatuses,j.status))throw new AppError('Trạng thái công việc không hợp lệ.');
  j.progress=number(v.progress??0,'tiến độ','100').toNumber();
  for(const k of ['materialCost','laborCost','otherCost','received'])j[k]=integer(number(v[k]??0,'chi phí / tiền đã thu'));
  j.quoteId=text(v.quoteId??'',40);j.contractId=text(v.contractId??'',40);return j;
}
function calculateReport(r) { const total={sites:r.jobs.length,completed:r.jobs.filter(j=>j.status==='completed').length,blocked:r.jobs.filter(j=>j.status==='blocked').length,materialCost:0,laborCost:0,otherCost:0,received:0,cost:0};for(const j of r.jobs)for(const k of ['materialCost','laborCost','otherCost','received'])total[k]+=j[k];total.cost=total.materialCost+total.laborCost+total.otherCost;if(Object.values(total).some(n=>!Number.isSafeInteger(n)||n>9e15))throw new AppError('Số liệu báo cáo vượt giới hạn tính toán.');return total; }
function validateReport(value,original,db) {
  const v=object(value),r=clone(original);for(const k of ['number','reporter','team','summary','issues','requests','tomorrowPlan'])r[k]=text(v[k]??'', ['summary','issues','requests','tomorrowPlan'].includes(k)?6000:180);
  r.date=validDate(v.date);r.status=v.status||'draft';if(!['draft','finalized'].includes(r.status)||!r.number)throw new AppError('Số hoặc trạng thái báo cáo không hợp lệ.');
  if(!Array.isArray(v.jobs)||v.jobs.length>100)throw new AppError('Báo cáo hỗ trợ tối đa 100 công việc.');
  const ids=new Set();r.jobs=v.jobs.map(value=>{const j=cleanJob(value);if(ids.has(j.id))throw new AppError('Công việc bị trùng mã.');ids.add(j.id);if(j.quoteId&&!db.quotes.some(q=>q.id===j.quoteId))throw new AppError('Báo giá liên kết không còn tồn tại.');if(j.contractId&&!db.contracts.some(c=>c.id===j.contractId))throw new AppError('Hợp đồng liên kết không còn tồn tại.');return j;});
  r.version=original.version+1;r.updatedAt=now();calculateReport(r);if(r.status==='finalized')requireReportExport(r);return r;
}
function requireReportExport(r) { if(!r.reporter||!r.jobs.length)throw new AppError('Nhập người lập và ít nhất một công việc trước khi xuất báo cáo.');for(const j of r.jobs)if(!j.site||!j.technicians||!j.workDone)throw new AppError('Mỗi công việc cần tên công trình, thợ phụ trách và nội dung thực hiện.'); }
module.exports={AppError,Decimal,clone,now,today,uid,text,object,number,integer,decimalString,money,validDate,signature,calculate,customerKeys,cleanCustomer,validateCustomer,newQuote,validateQuote,requireQuoteExport,defaultScope,newContract,validateContract,requireContractExport,numberWords,jobStatuses,newReport,cleanJob,calculateReport,validateReport,requireReportExport};
