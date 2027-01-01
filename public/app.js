import * as Reports from './reports.js';
import * as Customers from './customers.js';
import * as Maintenance from './maintenance.js';
import * as Suppliers from './suppliers.js';
const paths={report:'<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 2v4M16 2v4M4 9h16M8 13h3M8 17h8"/>',quote:'<path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8l-5-5H8Z"/><path d="M15 3v6h6M7 13h10M7 17h7"/>',contract:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z"/><path d="M14 2v6h6M8 12h8M8 16h5M8 19l2-2 2 2 3-2"/>',layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',settings:'<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="m9 3 1-1h4l1 3 3 1 3-1 2 4-2 2v3l2 2-2 4-3-1-3 1-1 2h-4l-1-2-3-1-2 1-2-4 2-2v-3L2 9l2-4 2 1 3-1V3Z"/>',computer:'<rect x="3" y="3" width="18" height="13" rx="2"/><path d="M8 21h8M12 16v5"/>',folder:'<path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z"/>',archive:'<rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"/>',plus:'<path d="M12 5v14M5 12h14"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',check:'<path d="m5 12 4 4L19 6"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',trash:'<path d="M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',save:'<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2Z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/>',copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',alert:'<path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v5M12 17v.2"/>',refresh:'<path d="M20 7a8 8 0 0 0-14-2L3 8M3 3v5h5M4 17a8 8 0 0 0 14 2l3-3M21 21v-5h-5"/>',shield:'<path d="M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6l-9-4Z"/><path d="m8 12 3 3 5-6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',coins:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 2 4 3 8 3s8-1 8-3V5M4 12v6c0 2 4 3 8 3s8-1 8-3v-6"/>',edit:'<path d="m16 3 5 5-12 12-6 1 1-6L16 3Z"/><path d="m13 6 5 5"/>'};
const icon=(name)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.quote}</svg>`;
const $=(id)=>document.getElementById(id);
const esc=(v='')=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const copy=(x)=>structuredClone(x);
const uid=()=>crypto.randomUUID().replaceAll('-','');
const normalize=(s)=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase();
const currency=(v)=>v===null||v===undefined?'Chưa xác nhận':new Intl.NumberFormat('vi-VN',{maximumFractionDigits:0}).format(v)+' ₫';
const date=(v)=>v?String(v).slice(0,10).split('-').reverse().join('/'):'—';
const quoteStatuses={draft:['Bản nháp',''],sent:['Đã gửi','blue'],accepted:['Đã chốt','green'],cancelled:['Đã hủy','red']};
const contractStatuses={draft:['Bản nháp',''],signed:['Đã ký','green'],completed:['Hoàn tất','blue'],cancelled:['Đã hủy','red']};
let state=null,page='quotes',current=null,currentKind=null,dirty=false,listFilter='all',listSearch='',busy=false,pdfUrl=null,confirmResolve=null,editRevision=0;
const template=(id)=>state.templates.find(t=>t.id===id);
let reportFilters={from:'',to:'',search:'',status:'all'};
let customerSearch='',selectedCustomerId='';
let maintenanceFilters={search:'',status:'all',customerId:''},maintenancePoll=null,maintenanceChecking=false;
let supplierFilters={search:'',vatStatus:'all'},selectedSupplierId='',supplierEditing={},supplierDraftImages={},supplierImageUrls={},supplierImageLoads=0,supplierPhotoSession=0,supplierPhotoRevisions={};
const badge=(status,kind='quotes')=>{const [label,color]=(kind==='quotes'?quoteStatuses:contractStatuses)[status]||['Bản nháp',''];return `<span class="badge ${color}">${label}</span>`;};

function paintIcons(root=document){root.querySelectorAll('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon));}
function syncBusyControls(){
  $('page').setAttribute('aria-busy',String(busy));
  document.querySelectorAll('button[data-action],button[data-nav]').forEach(button=>{
    if(['confirm-yes','confirm-no','close-modal'].includes(button.dataset.action))return;
    if(busy&&!button.disabled){button.dataset.busyDisabled='true';button.disabled=true;}
    else if(!busy&&button.dataset.busyDisabled){delete button.dataset.busyDisabled;button.disabled=false;}
  });
}
function toast(message,error=false){const region=$('toast-region');region.querySelectorAll('.toast:not(.error)').forEach(el=>el.remove());while(region.children.length>=2)region.firstElementChild.remove();const el=document.createElement('div');el.className='toast'+(error?' error':'');if(error)el.setAttribute('role','alert');el.innerHTML=icon(error?'alert':'check')+`<span>${esc(message)}</span>`;region.append(el);setTimeout(()=>el.remove(),error?11000:5000);}
async function api(path,method='GET',body){let r;try{r=await fetch(path,{method,headers:body?{'Content-Type':'application/json','X-ThoViet-Token':state?.csrfToken||''}:{},body:body?JSON.stringify(body):undefined});}catch{throw Error('Mất kết nối. Nội dung đang nhập vẫn được giữ trên trang; kiểm tra kết nối rồi thử lại.');}let value;try{value=await r.json();}catch{throw Error('Không đọc được phản hồi của ứng dụng.');}if(!r.ok)throw Error(value.error||'Không thực hiện được thao tác.');return value;}
async function refresh(){state=await api('/api/state?compact');updateMaintenanceIndicator();$('workspace-date').textContent=new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());$('quote-count').textContent=state.quotes.length;$('customer-count').textContent=state.customers.length;$('contract-count').textContent=state.contracts.length;$('report-count').textContent=state.reports.length;const remote=state.deployment?.mode==='server';$('connection-status').textContent=remote?'Đã kết nối máy chủ Thợ Việt':'Dữ liệu đã kết nối trên máy này';$('storage-title').textContent=remote?'Hồ sơ dùng chung trên server':'Chạy trên máy của bạn';$('storage-description').textContent=remote?'Dữ liệu lưu trên máy chủ. Tải bản sao JSON định kỳ.':'Hồ sơ được lưu tại thư mục ứng dụng.';}
function markDirty(){dirty=true;editRevision++;const el=$('saved-state');if(el){el.className='saved-line dirty';el.innerHTML=icon('edit')+'Có thay đổi chưa lưu';}if($('dock-status'))$('dock-status').textContent='Có thay đổi chưa lưu';updateTotals();}
function getPath(obj,path){return path.split('.').reduce((o,k)=>o?.[k],obj);}
function setPath(obj,path,value){const keys=path.split('.');let target=obj;for(const key of keys.slice(0,-1))target=target[key];target[keys.at(-1)]=value;}
function input(label,path,value,type='text',extra=''){return `<div class="field ${extra.includes('data-wide')?'wide':''}"><label for="field-${path.replaceAll('.','-')}">${label}</label><input id="field-${path.replaceAll('.','-')}" data-field="${path}" type="${type}" value="${esc(value)}" ${extra.replace('data-wide','')}></div>`;}
function textarea(label,path,value,extra=''){return `<div class="field wide"><label for="field-${path.replaceAll('.','-')}">${label}</label><textarea id="field-${path.replaceAll('.','-')}" data-field="${path}" ${extra}>${esc(value)}</textarea></div>`;}
function select(label,path,value,options){return `<div class="field"><label for="field-${path}">${label}</label><select id="field-${path}" data-field="${path}">${options.map(([v,l])=>`<option value="${v}" ${String(v)===String(value)?'selected':''}>${esc(l)}</option>`).join('')}</select></div>`;}
function card(title,body,meta=''){return `<section class="card"><div class="card-header"><h2>${title}</h2>${meta}</div><div class="card-body">${body}</div></section>`;}
function collectionHeading(title,description,action,label,kind){return `<div class="page-heading collection-hero"><div class="hero-copy"><span class="page-eyebrow">KHÔNG GIAN HỒ SƠ</span><h1>${title}<span class="heading-dot" aria-hidden="true">.</span></h1><p>${description}</p><button class="button primary" data-action="${action}">${icon('plus')}${label}</button></div><div class="hero-visual" aria-hidden="true"><div class="hero-orbit"></div><div class="hero-document back"></div><div class="hero-document"><span class="hero-doc-icon">${icon(kind)}</span><i></i><i></i><i></i><div class="hero-doc-table"><i></i><i></i><i></i></div></div><span class="hero-seal">${icon('check')}</span></div></div>`;}
function savedLine(){if(dirty)return `<div class="saved-line dirty" id="saved-state">${icon('edit')}Có thay đổi chưa lưu</div>`;return `<div class="saved-line" id="saved-state">${icon('check')}Đã lưu ${current?.updatedAt?new Date(current.updatedAt).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}):''}</div>`;}
function openModal(content){if($('modal').open)$('modal').close();$('modal-content').innerHTML=content;const title=$('modal-content').querySelector('h2');if(title)title.id='modal-title';$('modal').showModal();paintIcons($('modal'));}
function closeModal(){clearSupplierPhotos();if(confirmResolve){const r=confirmResolve;confirmResolve=null;r(false);}$('modal').close();}
function confirmDialog(title,description,accept='Tiếp tục',danger=false){return new Promise(resolve=>{openModal(`<div class="modal-header"><div><h2>${esc(title)}</h2></div><button class="icon-button" data-action="close-modal" aria-label="Đóng">${icon('close')}</button></div><div class="modal-body"><p class="confirm-text">${esc(description)}</p></div><div class="modal-actions"><button class="button" data-action="confirm-no">Quay lại</button><button class="button ${danger?'danger':'primary'}" data-action="confirm-yes">${esc(accept)}</button></div>`);confirmResolve=resolve;});}
async function mayLeave(){return !dirty||await confirmDialog('Bỏ thay đổi chưa lưu?','Những nội dung đang sửa chưa được lưu vào hồ sơ.','Bỏ thay đổi',true);}
async function navigate(destination,force=false){if(!force&&!await mayLeave())return;rememberList();page=destination;selectedCustomerId='';selectedSupplierId='';current=null;currentKind=null;dirty=false;restoreList();history.replaceState(null,'','#'+page);renderPage();window.scrollTo(0,0);$('page').focus({preventScroll:true});}
function navigation(){document.querySelectorAll('.nav-item').forEach(n=>{n.classList.toggle('active',(n.dataset.nav===page||(['maintenance','suppliers'].includes(page)&&n.dataset.nav==='customers')));if(n.dataset.nav===page||(['maintenance','suppliers'].includes(page)&&n.dataset.nav==='customers'))n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});$('breadcrumb').textContent=({quotes:'Báo giá',contracts:'Hợp đồng',reports:'Báo cáo hằng ngày',customers:'Khách hàng quen',maintenance:'Vệ sinh máy lạnh định kỳ',suppliers:'Nhà cung cấp',templates:'Mẫu tài liệu',settings:'Cài đặt & dữ liệu'})[page];}
function renderPage(){navigation();if(page==='quotes'||page==='contracts')renderList();else if(page==='reports')renderReports();else if(page==='customers')renderCustomers();else if(page==='maintenance')renderMaintenance();else if(page==='suppliers')renderSuppliers();else if(page==='templates')renderTemplates();else renderSettings();paintIcons();}
const listMemory={},pageSize=25;
const blankList=()=>({month:'',from:'',to:'',order:'date',index:0});
let filters=blankList();
function rememberList(){listMemory[page]={listSearch,listFilter,filters};}
function restoreList(){
  const saved=listMemory[page];
  listSearch=saved?.listSearch||'';listFilter=saved?.listFilter||'all';filters=saved?.filters||blankList();
}
function filteredRecords(){
  const words=normalize(listSearch).trim().split(/\s+/).filter(Boolean);
  const {month,from,to,order}=filters;
  return state[page].filter(r=>(!month||r.date.startsWith(month))&&(!from||r.date>=from)&&(!to||r.date<=to)&&
    (listFilter==='all'||r.status===listFilter)&&words.every(w=>normalize([r.date,r.number,r.subject,r.serviceName,r.customer.name,r.customer.address,r.customer.phone,r.customer.taxId].join(' ')).includes(w)))
    .sort((a,b)=>(order==='price'?b.calculation.total-a.calculation.total:order==='old'?a.date.localeCompare(b.date):order==='date'?b.date.localeCompare(a.date):0)||b.updatedAt.localeCompare(a.updatedAt));
}
function listTools(){
  const expanded=filters.month||filters.from||filters.to||(window.matchMedia?.('(min-width: 761px)')?.matches??true);
  return `<details class="archive-filter-panel" ${expanded?'open':''}><summary>Thời gian & sắp xếp</summary><div class="archive-tools">${[['month','Tháng','month'],['from','Từ ngày','date'],['to','Đến ngày','date']].map(([key,label,type])=>`<label class="field">${label}<input type="${type}" data-list-key="${key}" value="${esc(filters[key])}"></label>`).join('')}
  <label class="field">Sắp xếp<select data-list-key="order">${[['date','Ngày lập mới nhất'],['old','Ngày lập cũ nhất'],['updated','Vừa cập nhật'],['price','Giá trị cao nhất']].map(([v,title])=>`<option value="${v}" ${filters.order===v?'selected':''}>${title}</option>`).join('')}</select></label>
  <button class="button" data-action="this-month">Tháng này</button><button class="text-button" data-action="reset-list">Xóa bộ lọc</button></div></details>`;
}
function tableRows(records=filteredRecords()){
  const isQuote=page==='quotes';
  filters.index=Math.min(filters.index,Math.max(0,Math.ceil(records.length/pageSize)-1));
  if(!records.length){const active=listSearch||listFilter!=='all'||filters.month||filters.from||filters.to;return `<tr><td colspan="7"><div class="empty-state"><div class="empty-icon">${icon(isQuote?'quote':'contract')}</div><h3>${active?'Chưa có hồ sơ phù hợp':isQuote?'Bắt đầu báo giá đầu tiên':'Lập hợp đồng từ báo giá'}</h3><p>${active?'Thử từ khóa khác hoặc xóa bộ lọc để xem toàn bộ hồ sơ.':isQuote?'Chọn mẫu, điền khách hàng và hạng mục, sau đó lưu để xuất tài liệu.':'Chọn báo giá đã có khách hàng để lấy phạm vi và giá trị hợp đồng.'}</p><button class="button primary" data-action="${active?'reset-list':isQuote?'new-quote':'new-contract'}">${icon(active?'refresh':'plus')}${active?'Xóa bộ lọc':isQuote?'Tạo báo giá':'Tạo hợp đồng'}</button></div></td></tr>`;}
  return records.slice(filters.index*pageSize,(filters.index+1)*pageSize).map(r=>`<tr data-open="${r.id}">
    <td><div class="record-label"><span class="record-icon">${icon(isQuote?'quote':'contract')}</span><div><strong>${esc(r.number)}</strong><small>${esc(isQuote?r.subject||template(r.templateId).name:r.serviceName)}</small></div></div></td>
    <td data-label="Khách hàng">${r.customer.name?esc(r.customer.name):'<span class="muted">Chưa nhập khách hàng</span>'}</td>
    <td data-label="Ngày lập"><span class="muted">${date(r.date)}</span></td>
    <td data-label="Giá trị" class="amount">${currency(r.calculation.total)}</td>
    <td data-label="Trạng thái"><div>${badge(r.status,page)}${r.quoteChanged?'<span class="badge yellow">Báo giá đã đổi</span>':''}</div></td>
    <td data-label="Mẫu tài liệu"><span class="muted">${esc(template(r.templateId).name)}</span></td>
    <td><button class="icon-button record-open" data-action="open-record" data-id="${r.id}" aria-label="Mở ${esc(r.number)}">${icon('edit')}<span class="record-action-text">Mở hồ sơ</span></button></td>
  </tr>`).join('');}
let upload=null;
function importPanel(){
  return card('Nhập mẫu từ máy tính',`<div class="field-grid">
    <div class="field"><label for="form-file">Báo giá XLS, XLSX hoặc hợp đồng DOCX · tối đa 5 MB</label><input type="file" id="form-file" accept=".xls,.xlsx,.docx"></div>
    <div class="field"><label for="form-name">Tên mẫu</label><input id="form-name" maxlength="100" placeholder="Ví dụ: Lắp đặt máy lạnh"></div></div>
    <p class="hint">Excel lấy bảng hạng mục đầu tiên có cột Tên hoặc Nội dung, Số lượng và Đơn giá trước VAT. Khi xuất sẽ dùng bố cục Thợ Việt. Word giữ bố cục và thay các trường trong dấu ngoặc nhọn bên dưới. Chỉ nhập tệp đáng tin cậy.</p>
    <details class="details-field" id="word-mapping" hidden><summary>Đánh dấu nội dung cần thay trong Word</summary>
    <p>Dán nguyên văn nội dung cũ vào ô tương ứng. Ví dụ, điền tên công ty cũ vào ô khach_hang. Mọi vị trí khớp trong từng đoạn sẽ được thay. Bỏ trống các ô không dùng. Kiểm tra số tiền và điều khoản còn lại trước khi xuất.</p>
    <div class="field-grid">${state.wordTags.map(k=>`<label class="field">${k}<input maxlength="500" data-word-field="${k}" placeholder="Nội dung cũ trong Word"></label>`).join('')}</div></details>
    <details class="details-field"><summary>Cách chuẩn bị mẫu hợp đồng Word</summary><p>Trong Word, thay phần thay đổi bằng mã tương ứng. Ví dụ “Bên A: {{khach_hang}}”. Các nội dung khác, kể cả bảng giá gõ sẵn, được giữ nguyên. Dùng {{pham_vi}} cho danh sách công việc.</p><p class="word-tags">${state.wordTags.map(k=>'<code>{{'+k+'}}</code>').join(' ')}</p></details>
    <button class="button primary space-top" data-action="inspect-form">Đọc và kiểm tra mẫu</button>`);
}
async function inspectForm(){
  const file=$('form-file').files[0],name=$('form-name').value.trim();
  if(!file||!name)throw Error('Chọn tệp và đặt tên mẫu.');
  if(file.size>5*1024*1024)throw Error('Mỗi mẫu tối đa 5 MB.');
  const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(Error('Không đọc được tệp.'));
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(file);
  });
  upload={data,name,ext:file.name.split('.').pop().toLowerCase()};
  if(upload.ext==='docx')upload.mapping=Object.fromEntries([...document.querySelectorAll('[data-word-field]')].filter(e=>e.value.trim()).map(e=>[e.dataset.wordField,e.value]));
  const info=await api('/api/forms','POST',upload),q=info.quote;
  const result=q?`<p>Trang ${esc(info.sheet)} · ${q.items.length} hạng mục · ${esc(template(q.templateId).name)}</p>
    <p class="hint">${q.templateId==='quote_leak'?'Giá đã gồm VAT. Kiểm tra VAT từng phương án.':'Đơn giá trước VAT, làm tròn đến đồng. Dòng thiếu VAT dùng 8% mặc định.'} ${info.skipped?'Có '+info.skipped+' dòng thiếu giá hoặc số lượng đã bỏ qua.':''} ${info.flattened?'Các phần được gộp thành một bảng.':''}</p>
    <div class="table-scroll"><table class="records-table"><thead><tr><th>Hạng mục</th><th>SL</th><th>Đơn giá</th><th>VAT</th></tr></thead><tbody>${q.items.map(i=>`<tr><td>${esc(i.description)}</td><td>${esc(i.quantity)} ${esc(i.unit)}</td><td>${currency(i.unitPrice)}</td><td>${q.templateId==='quote_leak'?(i.vatRate===null?'Cần chọn':esc(i.vatRate)+'%'):esc(i.vatOverride??q.vatRate)+'%'}</td></tr>`).join('')}</tbody></table></div>`:
    `<p>Các trường sẽ tự điền</p><p class="word-tags">${info.tags.map(k=>'<code>{{'+esc(k)+'}}</code>').join(' ')}</p><p>Các phần khác giữ nguyên. Kiểm tra dữ liệu khách hàng cũ và bảng giá trước khi dùng.</p>`;
  openModal(`<div class="modal-header"><h2>${esc(name)}</h2></div><div class="modal-body">${result}<p id="form-error" role="alert"></p></div><div class="modal-actions"><button class="button" data-action="close-modal">Quay lại</button><button class="button primary" data-action="import-form">Lưu mẫu</button></div>`);
}
function templateCard(t,large=false){
  if(t.custom)return `<article class="template-card"><div class="template-info"><span class="badge">DOCX</span><h3>${esc(t.name)}</h3><p>${esc(t.subtitle)}</p><div class="template-actions"><button class="button" data-action="new-contract" data-template="${t.id}">Lập hợp đồng</button><a class="text-button" href="/api/templates/${t.id}">Tải mẫu</a><button class="icon-button danger" data-action="delete-form" data-id="${t.id}" aria-label="Xóa mẫu">${icon('trash')}</button></div></div></article>`;
  return `<article class="template-card"><div class="template-cover"><img src="/assets/previews/${t.id}.png" alt="Bản mẫu ${esc(t.name)}" loading="lazy" decoding="async"><span class="badge">${t.kind==='quote'?'XLSX':'DOCX'}</span></div><div class="template-info"><span class="template-kicker">${t.kind==='quote'?'MẪU BÁO GIÁ':'MẪU HỢP ĐỒNG'}</span><h3>${esc(t.name)}</h3><p>${esc(t.subtitle)}</p><div class="template-actions"><button class="button" data-action="${t.kind==='quote'?'create-quote':'new-contract'}" data-template="${t.id}">${t.kind==='quote'?'Dùng mẫu này':'Lập hợp đồng'}</button><button class="text-button" data-action="view-template" data-template="${t.id}">Xem mẫu</button></div></div></article>`;}
function renderList(){const isQuote=page==='quotes',records=filteredRecords();const accepted=records.filter(r=>r.status===(isQuote?'accepted':'signed')).length;const total=records.filter(r=>r.status!=='cancelled').reduce((s,r)=>s+r.calculation.total,0);const statuses=isQuote?quoteStatuses:contractStatuses;
$('page').innerHTML=collectionHeading(isQuote?'Báo giá':'Hợp đồng',isQuote?'Từ hạng mục đầu tiên đến báo giá sẵn sàng gửi khách.':'Kết nối báo giá, hoàn thiện thỏa thuận cùng khách hàng.',isQuote?'new-quote':'new-contract',isQuote?'Tạo báo giá':'Tạo hợp đồng',isQuote?'quote':'contract')+`<div class="stats"><div class="stat"><div><label>Tổng ${isQuote?'báo giá':'hợp đồng'}</label><strong><span id="list-count">${records.length}</span><small>hồ sơ</small></strong></div><div class="stat-icon">${icon(isQuote?'quote':'contract')}</div></div><div class="stat"><div><label>${isQuote?'Báo giá đã chốt':'Hợp đồng đã ký'}</label><strong><span id="list-accepted">${accepted}</span><small>hồ sơ</small></strong></div><div class="stat-icon">${icon('check')}</div></div><div class="stat"><div><label>Giá trị ${isQuote?'báo giá':'hợp đồng'} sau VAT</label><strong id="list-value">${currency(total)}</strong></div><div class="stat-icon">${icon('coins')}</div></div></div><section class="card collection-card"><div class="collection-card-head"><div><span class="section-icon">${icon(isQuote?'quote':'contract')}</span><h2>${isQuote?'Danh sách báo giá':'Danh sách hợp đồng'}</h2></div><span class="collection-caption">Chọn hồ sơ để xem chi tiết</span></div>${listTools()}<div class="list-toolbar"><div class="tabs"><button class="tab active" data-action="filter" data-filter="all">Tất cả</button>${Object.entries(statuses).map(([k,[l]])=>`<button class="tab" data-action="filter" data-filter="${k}">${l}</button>`).join('')}</div><div class="search-box"><span>${icon('search')}</span><input id="list-search" placeholder="Tìm số hồ sơ, khách hàng…" aria-label="Tìm hồ sơ" value="${esc(listSearch)}"></div></div><div class="table-scroll"><table class="records-table"><thead><tr><th>Hồ sơ</th><th>Khách hàng</th><th>Ngày lập</th><th class="right">Giá trị</th><th>Trạng thái</th><th>Mẫu tài liệu</th><th></th></tr></thead><tbody id="records-body"></tbody></table></div><div class="table-footer" id="records-footer"></div></section><div class="section-heading"><div><h2>${isQuote?'Mẫu báo giá có sẵn':'Mẫu hợp đồng Thợ Việt'}</h2><p>${isQuote?'Chọn đúng loại công việc để bắt đầu.':'Các vị trí thay đổi được tách riêng để nhập liệu.'}</p></div><button class="text-button" data-nav="templates">Nhập mẫu / Tất cả mẫu</button></div><div class="template-grid">${state.templates.filter(t=>t.kind===(isQuote?'quote':'contract')).map(t=>templateCard(t)).join('')}</div>`;
document.querySelectorAll('[data-filter]').forEach(n=>n.classList.toggle('active',n.dataset.filter===listFilter));refreshRows(records);}
function refreshRows(records=filteredRecords()){
  $('records-body').innerHTML=tableRows(records);
  $('list-count').textContent=records.length;
  $('list-accepted').textContent=records.filter(r=>r.status===(page==='quotes'?'accepted':'signed')).length;
  $('list-value').textContent=currency(records.reduce((sum,r)=>sum+(r.status==='cancelled'?0:r.calculation.total),0));
  const n=filters.index,pages=Math.ceil(records.length/pageSize);
  $('records-footer').innerHTML=`<div class="archive-pages"><span>${records.length} hồ sơ · Trang ${n+1}/${pages||1}</span><button class="button small" data-action="prev-list" ${n?'':'disabled'}>Trước</button><button class="button small" data-action="next-list" ${n+1<pages?'':'disabled'}>Sau</button></div>`;
}
document.addEventListener('change',event=>{
  const key=event.target.dataset.listKey;
  if(!key)return;
  filters[key]=event.target.value;filters.index=0;
  if(key==='month')filters.from=filters.to='';
  if(key==='from'||key==='to')filters.month='';
  if(filters.from&&filters.to&&filters.from>filters.to){filters[key]='';toast('Từ ngày phải trước hoặc bằng đến ngày.',true);}
  renderList();paintIcons();
});


function presetOptions(manage=false){
  return state.presets.map(p=>`<div class="heading-actions"><button class="template-option" data-action="use-preset" data-id="${p.id}"><span class="option-icon">${icon('quote')}</span><span><strong>${esc(p.name)}</strong><small>${esc(template(p.templateId).name)} · ${p.content.items.length} hạng mục</small></span><span class="option-end">Dùng mẫu</span></button>${manage?`<button class="icon-button danger" data-action="delete-preset" data-id="${p.id}" aria-label="Xóa mẫu ${esc(p.name)}">${icon('trash')}</button>`:''}</div>`).join('');
}
function chooseQuoteTemplate(customerId=''){openModal(`<div class="modal-header"><div><h2>Tạo báo giá</h2><p>Chọn form phù hợp. Chọn khách quen để dùng lại thông tin đã lưu.</p></div><button class="icon-button" data-action="close-modal" aria-label="Đóng">${icon('close')}</button></div><div class="modal-body"><div class="field space-bottom"><label for="new-quote-customer">Khách hàng quen</label><select id="new-quote-customer"><option value="">Khách mới</option>${state.customers.map(c=>`<option value="${c.id}" ${c.id===customerId?'selected':''}>${esc(c.name)}</option>`).join('')}</select></div><div class="template-options">${presetOptions()}${state.templates.filter(t=>t.kind==='quote').map(t=>`<button class="template-option" data-action="create-quote" data-template="${t.id}"><span class="option-icon">${icon('quote')}</span><span><strong>${esc(t.name)}</strong><small>${esc(t.subtitle)}</small></span><span class="option-end">Dùng mẫu</span></button>`).join('')}</div></div>`);}
async function createQuote(id,presetId){if(!await mayLeave())return;const result=await api('/api/quotes','POST',{templateId:id,presetId,customerId:$('new-quote-customer')?.value||''});closeModal();await refresh();await openRecord('quotes',result.id,true);toast('Đã tạo bản nháp. Điền khách hàng và kiểm tra đơn giá trước khi xuất.');}
async function openRecord(kind,id,force=false){if(!force&&!await mayLeave())return;if(kind!==page){rememberList();page=kind;restoreList();}currentKind=kind;const record=state[kind].find(x=>x.id===id);if(!record)throw Error('Không tìm thấy hồ sơ.');current=kind==='quotes'?await api('/api/quotes/'+id):copy(record);dirty=false;history.replaceState(null,'','#'+kind+'/'+id);navigation();renderEditor();window.scrollTo(0,0);}
function editorHeading(){const isQuote=currentKind==='quotes';return `<div class="editor-heading"><button class="breadcrumb-link" data-nav="${currentKind}">Danh sách ${isQuote?'báo giá':'hợp đồng'}</button><div class="page-heading"><div><h1>${esc(current.number)}</h1><div class="template-label">${icon('layers')}<strong>${esc(template(current.templateId).name)}</strong><span> — ${esc(template(current.templateId).subtitle)}</span></div>${savedLine()}</div><div class="heading-actions"><button class="button" data-action="preview-current">${icon('eye')}Xem bản in</button><button class="button" data-action="export" data-format="${isQuote?'xlsx':'docx'}">${icon(isQuote?'quote':'contract')}${isQuote?'Excel (WPS)':'Word'}</button><button class="button" data-action="export" data-format="pdf">${icon('quote')}PDF</button><button class="button primary" data-action="save">${icon('save')}Lưu thay đổi</button></div></div></div>`;}
function customerFields(contract=false){const c=current.customer;return Customers.documentChoices(state,current)+`<div class="field-grid">${input(contract?'Tên bên A':'Tên khách hàng / công ty','customer.name',c.name,'text','data-wide maxlength="180"')}${textarea(contract?'Địa chỉ bên A':'Địa chỉ thi công','customer.address',c.address,'rows="2" maxlength="600"')}${input('Điện thoại','customer.phone',c.phone,'tel','maxlength="80"')}${input('Email','customer.email',c.email,'email','maxlength="180"')}${contract?`${input('Người đại diện bên A','customer.representative',c.representative,'text','maxlength="180"')}${input('Chức vụ','customer.role',c.role,'text','maxlength="180"')}${input('Mã số thuế','customer.taxId',c.taxId,'text','maxlength="80"')}`:input('Người liên hệ tại công trình','customer.contactName',c.contactName,'text','data-wide maxlength="180"')}</div>${contract?(current.templateId==='contract_inno'?`<details class="details-field"><summary>Thông tin tài khoản bên A</summary><div class="field-grid">${input('Số tài khoản','customer.bankAccount',c.bankAccount)}${input('Ngân hàng / chi nhánh','customer.bankName',c.bankName)}</div></details>`:''):`<details class="details-field"><summary>Thông tin pháp nhân để lập hợp đồng</summary><div class="field-grid">${input('Mã số thuế','customer.taxId',c.taxId)}${input('Người đại diện','customer.representative',c.representative)}${input('Chức vụ','customer.role',c.role)}${input('Số tài khoản','customer.bankAccount',c.bankAccount)}${input('Ngân hàng / chi nhánh','customer.bankName',c.bankName,'text','data-wide')}</div></details>`}`;}
function itemTable(group,t){const items=current.items.filter(i=>i.group===group.id),inclusive=t.priceBasis==='inclusive';return `<div class="group-heading ${inclusive&&current.selectedGroup===group.id?'selected':''}"><label>${inclusive?`<input type="radio" name="selectedGroup" data-field="selectedGroup" value="${group.id}" ${current.selectedGroup===group.id?'checked':''}>`:''}<input class="group-name" data-field="groups.${group.id}" value="${esc(current.groups[group.id])}" aria-label="Tên nhóm ${esc(group.label)}"></label>${inclusive?`<span class="badge ${current.selectedGroup===group.id?'green':''}">${current.selectedGroup===group.id?'Chọn lập hợp đồng':'Phương án tham khảo'}</span>`:''}</div><div class="table-scroll"><table class="item-table"><thead><tr><th>Nội dung công việc</th><th>ĐVT</th><th>Số lượng</th><th>Đơn giá ${inclusive?'đã gồm VAT':''}</th><th>VAT</th><th style="text-align:right">Thành tiền</th>${!inclusive?'<th></th>':''}</tr></thead><tbody>${items.map((it,i)=>`<tr><td data-label="Nội dung"><textarea data-item="${it.id}" data-key="description" aria-label="Nội dung hạng mục ${i+1}" rows="3" maxlength="2500">${esc(it.description)}</textarea><input class="item-note" data-item="${it.id}" data-key="note" value="${esc(it.note)}" placeholder="Ghi chú hạng mục" aria-label="Ghi chú hạng mục ${i+1}" maxlength="600"></td><td data-label="Đơn vị"><input class="unit" data-item="${it.id}" data-key="unit" value="${esc(it.unit)}" aria-label="Đơn vị hạng mục ${i+1}"></td><td data-label="Số lượng"><input class="qty" data-item="${it.id}" data-key="quantity" type="number" min="0.00000001" step="any" value="${esc(it.quantity)}" aria-label="Số lượng hạng mục ${i+1}"></td><td data-label="Đơn giá"><input class="price" data-item="${it.id}" data-key="unitPrice" type="number" min="0" step="any" value="${esc(it.unitPrice)}" aria-label="Đơn giá hạng mục ${i+1}"></td>${inclusive?`<td data-label="VAT"><select class="rate" data-item="${it.id}" data-key="vatRate" aria-label="VAT hạng mục ${i+1}"><option value="" ${it.vatRate===null?'selected':''}>Chọn VAT</option>${[0,5,8,10].map(r=>`<option value="${r}" ${String(r)===String(it.vatRate)?'selected':''}>${r}%</option>`).join('')}</select></td>`:`<td data-label="VAT"><select class="rate" data-item="${it.id}" data-key="vatOverride" aria-label="VAT hạng mục ${i+1}"><option value="" data-default-vat>Mặc định (${esc(current.vatRate)}%)</option>${[...new Set(['0','5','8','10',it.vatOverride].filter(Boolean))].map(r=>`<option value="${esc(r)}" ${r===it.vatOverride?'selected':''}>${esc(r)}%</option>`).join('')}</select></td>`}<td data-label="Thành tiền"><span class="line-total" data-total-item="${it.id}"></span></td>${!inclusive?`<td><button class="icon-button danger" data-action="delete-item" data-id="${it.id}" aria-label="Xóa hạng mục ${i+1}">${icon('trash')}</button></td>`:''}</tr>`).join('')}</tbody></table></div>${!inclusive?`<div class="vat-breakdown" id="vat-${group.id}"></div><div class="add-row"><button class="button subtle small" data-action="add-item" data-group="${group.id}">${icon('plus')}Thêm hạng mục</button></div>`:''}`;}
function quoteItems(){const t=template(current.templateId);return `<section class="card"><div class="card-header"><div><h2>Hạng mục báo giá</h2><p>${t.priceBasis==='inclusive'?'Giữ ba phương án trên bản in. Chọn một phương án để lấy giá trị lập hợp đồng.':'Chọn VAT riêng từng dòng hoặc dùng mức mặc định bên dưới. Bản in gom các dòng cùng mức VAT trong từng phần.'}</p></div></div>${t.groups.map(g=>itemTable(g,t)).join('')}<div class="card-footer">${t.priceBasis==='exclusive'?`<div class="field"><label for="vat-rate">VAT mặc định (%)</label><input id="vat-rate" data-field="vatRate" type="number" min="0" max="100" step="0.01" value="${esc(current.vatRate)}"></div>`:'<span class="hint">VAT được xác nhận riêng cho từng hạng mục.</span>'}<button class="button" data-action="new-contract-current">${icon('contract')}Lập hợp đồng từ báo giá</button></div></section>`;}
function totalsCard(){return `<section class="card"><div class="card-body"><h2 class="aside-title">${currentKind==='quotes'&&template(current.templateId).priceBasis==='inclusive'?'Giá trị phương án chốt':'Giá trị hồ sơ'}</h2><div class="totals"><div class="total-line"><span>Giá trước VAT</span><strong id="summary-net">—</strong></div><div class="total-line"><span>Thuế VAT</span><strong id="summary-vat">—</strong></div><div class="total-line grand"><span>Tổng cộng<br><small>Đã bao gồm VAT</small></span><strong id="summary-total">—</strong></div></div><p class="hint" id="summary-hint"></p></div></section>`;}
function previewCard(){const t=template(current.templateId);
  if(t.custom)return card('Mẫu Word đã nhập',`<p>${esc(t.name)}</p><p class="word-tags">${t.tags.map(k=>'<code>{{'+esc(k)+'}}</code>').join(' ')}</p><a class="button" href="/api/templates/${t.id}">Tải mẫu gốc</a>`);
  return `<section class="card preview-card"><div class="card-body"><h2 class="aside-title">Form ${currentKind==='quotes'?'báo giá':'hợp đồng'}</h2><img class="preview-image" src="/assets/previews/${t.id}.png" alt="Form gốc Thợ Việt"><div class="preview-buttons"><button class="button" data-action="preview-current">${icon('eye')}Xem hồ sơ đã điền</button><button class="button subtle small" data-action="view-template" data-template="${t.id}">Xem mẫu gốc</button><span class="hint">Ảnh trên là mẫu gốc. Bản in lấy nội dung đã lưu của hồ sơ.</span></div></div></section>`;}
function renderQuote(){const q=current,t=template(q.templateId);$('page').innerHTML=editorHeading()+`<div class="editor-grid"><div class="editor-main">${card('Thông tin báo giá',`<div class="field-grid three">${input('Số báo giá','number',q.number,'text','maxlength="80"')}${input('Ngày lập','date',q.date,'date')}${select('Trạng thái','status',q.status,Object.entries(quoteStatuses).map(([k,[v]])=>[k,v]))}</div><div class="space-top">${input('Nội dung dịch vụ','subject',q.subject,'text','maxlength="180"')}</div>`)}${card('Khách hàng',Customers.picker(state,current)+customerFields())}${quoteItems()}${card('Ghi chú & bảo hành',`<div class="field-grid">${textarea('Nội dung bảo hành dùng cho hợp đồng','warrantyText',q.warrantyText,'rows="2" maxlength="1000"')}${q.notes.map((note,i)=>t.id==='quote_maintenance'&&i===3?'':textarea('Ghi chú trên báo giá '+(i+1),'notes.'+i,note,'rows="2" maxlength="1000"')).join('')}</div><details class="details-field"><summary>Thông tin người lập báo giá</summary><div class="field-grid">${input('Họ tên','sender.name',q.sender.name)}${input('Chức vụ','sender.role',q.sender.role)}${input('Email','sender.email',q.sender.email,'email')}${input('Điện thoại','sender.phone',q.sender.phone,'tel')}</div></details>`)}<div class="action-stack"><button class="button subtle" data-action="duplicate">${icon('copy')}Nhân bản báo giá</button><button class="button subtle" data-action="delete-record">${icon('trash')}Xóa báo giá</button></div></div><aside class="editor-aside">${totalsCard()}${card('Dùng lại báo giá',`<button class="button full-width" data-action="save-preset">${icon('copy')}Lưu làm mẫu</button><button class="button full-width space-top" data-action="quote-report">${icon('report')}Mở báo cáo ngày</button><button class="button primary full-width space-top" data-action="quote-report-excel">Xuất báo cáo ngày Excel</button><p class="hint">Tự thêm công việc lập báo giá vào ngày lập. Excel gồm cả công việc khác của đội trong ngày. Dòng đã liên kết được giữ nguyên.</p>`)}${previewCard()}<div class="aside-note">${icon('shield')}<span>Logo, cột bảng và kiểu chữ lấy từ mẫu Thợ Việt. Dòng nội dung giãn để hiển thị đầy đủ khi in.</span></div></aside></div>`;updateTotals();paintIcons();}
function renderContract(){const c=current,t=template(c.templateId);const warning=c.quoteChanged?`<div class="inline-notice">${icon('alert')}<div><strong>Báo giá liên kết đã thay đổi</strong><p>Cập nhật phạm vi và giá trị từ báo giá trước khi xuất hợp đồng.</p><button class="button small" data-action="sync-contract">${icon('refresh')}Cập nhật từ báo giá</button></div></div>`:'';
$('page').innerHTML=editorHeading()+warning+`<div class="editor-grid"><div class="editor-main">${card('Thông tin hợp đồng',`<div class="field-grid three">${input('Số hợp đồng','number',c.number)}${input('Ngày ký','date',c.date,'date')}${select('Trạng thái','status',c.status,Object.entries(contractStatuses).map(([k,[v]])=>[k,v]))}</div><div class="space-top">${input('Tên dịch vụ trên hợp đồng','serviceName',c.serviceName)}</div><div class="quote-link-card space-top"><div><button class="text-button" data-action="open-quote" data-id="${c.quoteId}">${esc(c.quoteNumber)}</button><p>Báo giá liên kết với phạm vi và giá trị hợp đồng</p></div><button class="button small" data-action="sync-contract">${icon('refresh')}Cập nhật</button></div>`)}${card('Thông tin bên A',customerFields(true))}${card('Phạm vi công việc',`<div class="field-grid">${textarea('Nội dung lấy từ các hạng mục báo giá','scope',c.scope,'class="scope-textarea" maxlength="10000"')}${textarea('Địa chỉ thực hiện công việc','siteAddress',c.siteAddress,'rows="2" maxlength="1000"')}</div><p class="hint">Bạn có thể điều chỉnh phạm vi cho phù hợp. Bảng giá vẫn lấy từ báo giá liên kết.</p>`)}${card('Lịch thực hiện & đầu mối',`<div class="field-grid">${input('Ngày bắt đầu','startDate',c.startDate,'date')}${input('Ngày kết thúc','endDate',c.endDate,'date')}${input('Đầu mối tại công trình','contactName',c.contactName)}${input('Điện thoại đầu mối','contactPhone',c.contactPhone,'tel')}${textarea('Khung giờ thi công','workingHours',c.workingHours,'rows="2"')}${t.id==='contract_maintenance'?input('Tần suất thực hiện','frequency',c.frequency)+input('Thời hạn theo thỏa thuận','deadline',c.deadline):''}${textarea('Nội dung bảo hành','warrantyText',c.warrantyText,'rows="3" maxlength="1000"')}</div>`)}<div class="fixed-terms"><strong>Điều khoản cố định theo mẫu</strong>${esc(t.fixedTerms)} ${esc(t.paymentSummary)}<br><button class="text-button" data-action="view-template" data-template="${t.id}">${t.custom?'Tải mẫu Word':'Xem đầy đủ mẫu hợp đồng'}</button></div><div class="action-stack"><button class="button subtle" data-action="delete-record">${icon('trash')}Xóa hợp đồng</button></div></div><aside class="editor-aside">${totalsCard()}${previewCard()}<div class="aside-note">${icon('shield')}<span>Chỉ thông tin thay đổi, phạm vi công việc và bảng giá được cập nhật. Các điều khoản cố định được giữ theo mẫu đã chọn.</span></div></aside></div>`;updateTotals();paintIcons();}
function renderEditor(){if(currentKind==='reports'){$('page').innerHTML=Reports.editor(current,state,{icon,input,textarea,select,card,savedLine});updateTotals();paintIcons();}else if(currentKind==='quotes')renderQuote();else renderContract();
  $('page').insertAdjacentHTML('beforeend',`<div class="editor-dock" role="region" aria-label="Lưu hồ sơ"><div><strong>${esc(current.number)}</strong><span id="dock-status" role="status">${dirty?'Có thay đổi chưa lưu':'Đã lưu hồ sơ'}</span></div><button class="button" data-action="preview-current">${icon('eye')}<span>Xem bản in</span></button><button class="button primary" data-action="save" title="Ctrl+S hoặc ⌘S">${icon('save')}Lưu thay đổi</button></div>`);
  syncBusyControls();
}

// Decimal money math agrees with Decimal(ROUND_HALF_UP) on the local server.
function fraction(value){let s=String(value??'').trim();if(!s)throw Error('Chưa nhập đủ số lượng hoặc đơn giá.');if(/[eE]/.test(s)){const n=Number(s);if(!Number.isFinite(n))throw Error('Số không hợp lệ.');s=n.toFixed(8).replace(/0+$/,'').replace(/\.$/,'');}if(!/^\d+(?:\.\d{0,8})?$/.test(s))throw Error('Số lượng, đơn giá và VAT phải là số không âm.');const [a,b='']=s.split('.');return [BigInt(a+b),10n**BigInt(b.length)];}
const rounded=(n,d)=>(n*2n+d)/(d*2n);
function quoteMath(q){const t=template(q.templateId),inclusive=t.priceBasis==='inclusive';let before=0n,tax=0n,total=0n,pending=false;const lines={},blocks=[];for(const i of q.items){const [qn,qd]=fraction(i.quantity),[pn,pd]=fraction(i.unitPrice),amount=rounded(qn*pn,qd*pd);lines[i.id]=Number(amount);const selected=!inclusive||i.group===q.selectedGroup;if(!selected)continue;if(inclusive){total+=amount;if(i.vatRate===null||i.vatRate===''){pending=true;continue;}const [rn,rd]=fraction(i.vatRate);const net=rounded(amount*100n*rd,100n*rd+rn);before+=net;tax+=amount-net; }else{
    before+=amount;
    const rate=i.vatOverride||q.vatRate;
    fraction(rate);
    if(Number(rate)>100)throw Error('VAT tối đa 100%.');
    const group=i.group;
    let b=blocks.find(b=>b.group===group&&b.rate===rate);
    if(!b){b={group,rate,net:0n};blocks.push(b);}
    b.net+=amount;
  }}
  if(!inclusive){
    const mixed=new Set(blocks.map(b=>b.rate)).size>1;
    for(const b of blocks){
      const [rn,rd]=fraction(b.rate);
      b.tax=rounded(b.net*rn,100n*rd);
      tax+=b.tax;
    }
    if(!mixed&&blocks.length){
      const [rn,rd]=fraction(blocks[0].rate);
      tax=rounded(before*rn,100n*rd);
      blocks.length=0;
    }
    total=before+tax;
  }if(total>9000000000000000n)throw Error('Giá trị vượt giới hạn tính toán.');return {blocks,beforeVat:pending?null:Number(before),vat:pending?null:Number(tax),total:Number(total),lines,taxPending:pending};}
function updateTotals(){if(!current)return;if(currentKind==='reports'){updateReportTotals();return;}document.querySelectorAll('[data-default-vat]').forEach(el=>el.textContent='Mặc định ('+current.vatRate+'%)');
  document.querySelectorAll('.vat-breakdown').forEach(el=>el.replaceChildren());
  let a;try{a=currentKind==='quotes'?quoteMath(current):current.calculation;}catch(error){for(const id of ['summary-net','summary-vat','summary-total'])if($(id))$(id).textContent='—';if($('summary-hint'))$('summary-hint').textContent=error.message;return;}for(const [key,id] of [['beforeVat','summary-net'],['vat','summary-vat'],['total','summary-total']])if($(id))$(id).textContent=currency(a[key]);if($('summary-hint'))$('summary-hint').textContent=a.taxPending?'Cần chọn VAT cho phương án chốt trước khi lập hợp đồng.':currentKind==='contracts'&&current.quoteChanged?'Giá trị báo giá hiện tại. Hợp đồng cần cập nhật trước khi xuất.':'';if(a.blocks?.length){
    for(const g of template(current.templateId).groups){
      const blocks=a.blocks.filter(b=>b.group===g.id);
      if(!blocks.length)continue;
      $('vat-'+g.id).innerHTML=blocks.map(b=>`<div class="summary-row"><span>Cộng trước thuế</span><strong>${currency(Number(b.net))}</strong></div><div class="summary-row"><span>VAT ${esc(b.rate)}%</span><strong>${currency(Number(b.tax))}</strong></div>`).join('')+`<div class="summary-row"><strong>Tổng sau thuế</strong><strong>${currency(Number(blocks.reduce((sum,b)=>sum+b.net+b.tax,0n)))}</strong></div>`;
    }
  }
  if(a.lines)document.querySelectorAll('[data-total-item]').forEach(n=>n.textContent=currency(a.lines[n.dataset.totalItem]));}

async function saveCurrent(showToast=true){
  if(!current)throw Error('Chưa mở hồ sơ.');
  const revision=editRevision,kind=currentKind,id=current.id;
  const result=await api('/api/'+kind+'/'+id,'PUT',copy(current));
  if(current?.id!==id||currentKind!==kind)return result;
  const changed=editRevision!==revision;
  current=changed?{...current,version:result.version,updatedAt:result.updatedAt}:copy(result);dirty=changed;
  if(!changed)renderEditor();
  else if($('dock-status'))$('dock-status').textContent='Còn thay đổi mới chưa lưu';
  if(showToast)toast(changed?'Đã lưu bản vừa gửi. Bấm Lưu để giữ các thay đổi mới.':'Đã lưu hồ sơ.');
  try{await refresh();}catch{toast('Hồ sơ đã lưu. Chưa cập nhật được danh sách; kiểm tra kết nối trước thao tác tiếp theo.',true);}
  return current;
}
async function ensureSaved(){if(dirty)await saveCurrent(false);if(dirty)throw Error('Có nội dung mới trong lúc lưu. Lưu thêm một lần trước khi xuất tài liệu.');return current;}
async function chooseContract(quoteId=null,preferred=null){if(quoteId&&currentKind==='quotes')await ensureSaved();const quotes=state.quotes.filter(q=>q.customer.name);if(!quotes.length){toast('Tạo báo giá và nhập khách hàng trước khi lập hợp đồng.',true);return;}const selected=quoteId||quotes[0].id;openModal(`<div class="modal-header"><div><h2>Lập hợp đồng từ báo giá</h2><p>Phạm vi, hạng mục và giá trị sẽ được lấy từ báo giá được chọn.</p></div><button class="icon-button" data-action="close-modal" aria-label="Đóng">${icon('close')}</button></div><div class="modal-body"><div class="modal-form"><div class="field"><label for="contract-source">Báo giá liên kết</label><select id="contract-source">${quotes.map(q=>`<option value="${q.id}" ${q.id===selected?'selected':''}>${esc(q.number+' — '+q.customer.name+' — '+currency(q.calculation.total))}</option>`).join('')}</select></div><div class="field"><label for="contract-template">Mẫu hợp đồng</label><select id="contract-template">${state.templates.filter(t=>t.kind==='contract').map(t=>`<option value="${t.id}" ${t.id===preferred?'selected':''}>${esc(t.name+' — '+t.subtitle)}</option>`).join('')}</select><small>Điều khoản giữ theo mẫu. Chỉ các phần thay đổi được cập nhật.</small></div></div></div><div class="modal-actions"><button class="button" data-action="close-modal">Quay lại</button><button class="button primary" data-action="create-contract">${icon('contract')}Tạo hợp đồng</button></div>`);}
async function createContract(){const result=await api('/api/contracts','POST',{quoteId:$('contract-source').value,templateId:$('contract-template').value});closeModal();await refresh();await openRecord('contracts',result.id,true);toast('Đã lấy phạm vi và bảng giá. Bổ sung đại diện, lịch thực hiện và bảo hành.');}
function showWpsPdfInstructions(){
  const format=currentKind==='quotes'?'xlsx':'docx';
  const label=format==='xlsx'?'Excel':'Word';
  openModal(`<div class="modal-header"><div><h2>Xuất PDF bằng WPS</h2><p>Tải tệp ${label} rồi mở bằng WPS Office.</p></div><button class="icon-button" data-action="close-modal" aria-label="Đóng">${icon('close')}</button></div>
    <div class="modal-body"><p>Trong WPS, chọn <strong>File → Export to PDF</strong>. Trên Mac, bạn cũng có thể nhấn <strong>⌘P</strong>, rồi chọn <strong>PDF → Save as PDF</strong> trong hộp thoại in.</p></div>
    <div class="modal-actions"><button class="button" data-action="close-modal">Đóng</button><button class="button primary" data-action="export" data-format="${format}">Tải tệp ${label}</button></div>`);
}
async function exportDocument(format,preview=false){if(format==='pdf'&&!state.pdf.available){showWpsPdfInstructions();return;}await ensureSaved();const r=await fetch(`/api/${currentKind}/${current.id}/export?format=${format}${preview?'&preview=1':''}`);if(!r.ok){const e=await r.json();throw Error(e.error||'Không xuất được tài liệu.');}const blob=await r.blob();if(preview){showPDF(URL.createObjectURL(blob),current.number,true);}else{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;const savedPath=decodeURIComponent(r.headers.get('X-Export-Path')||'').replaceAll('\\','/');a.download=savedPath.split('/').pop()||current.number.replace(/[<>:"/\\|?*]/g,'_')+'.'+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);toast(savedPath?'Đã lưu tại '+savedPath:'Đã xuất '+(format==='xlsx'?'Excel tương thích WPS':format==='pdf'?'PDF':'Word')+'.');}}
function showPDF(url,title,blob=false){if(pdfUrl)URL.revokeObjectURL(pdfUrl);pdfUrl=blob?url:null;$('pdf-title').textContent=title;$('pdf-frame').src=url+'#view=FitH';$('pdf-modal').showModal();}
function renderTemplates(){$('page').innerHTML=`<div class="page-heading"><div><span class="page-eyebrow">THƯ VIỆN THỢ VIỆT</span><h1>Mẫu tài liệu<span class="heading-dot" aria-hidden="true">.</span></h1><p>Các mẫu Thợ Việt được giữ cùng dự án để dùng lại.</p></div><span class="badge green">${state.templates.length+state.presets.length} mẫu có sẵn</span></div>${importPanel()}${card('Báo giá mẫu của tôi',`<p>Chọn form gốc hoặc mở báo giá đã có, chỉnh hạng mục rồi bấm Lưu làm mẫu.</p><button class="button primary" data-action="new-quote">${icon('plus')}Thêm báo giá mẫu</button><div class="template-options space-top">${presetOptions(true)}</div>`)}<div class="section-heading"><div><h2>Báo giá</h2><p>Giữ logo, cột bảng, kiểu chữ và phần ghi chú.</p></div></div><div class="template-grid large">${state.templates.filter(t=>t.kind==='quote').map(t=>templateCard(t,true)).join('')}</div><div class="section-heading"><div><h2>Hợp đồng</h2><p>Thông tin khách hàng và phạm vi được tách riêng để chỉnh sửa.</p></div></div><div class="template-grid large">${state.templates.filter(t=>t.kind==='contract').map(t=>templateCard(t,true)).join('')}</div>`;}
function renderSettings(){$('page').innerHTML=`<div class="page-heading"><div><span class="page-eyebrow">KHÔNG GIAN CỦA BẠN</span><h1>Cài đặt & dữ liệu<span class="heading-dot" aria-hidden="true">.</span></h1><p>Hồ sơ được lưu tại ${state.deployment?.mode==='server'?'máy chủ Thợ Việt':'máy đang chạy ứng dụng'}.</p></div></div><div class="setting-grid"><div class="setting-stack">${card('Xuất PDF',`<div class="status-line">${icon(state.pdf.available?'check':'alert')}<span>Công cụ: <strong>${esc(state.pdf.engine)}</strong></span></div><p class="setting-instructions">Ứng dụng dùng <strong>LibreOffice</strong> để xuất PDF từ đúng file Excel/Word đã điền. Dữ liệu và tài liệu được xử lý tại máy chạy ứng dụng. File Excel xuất ra mở được bằng WPS.</p><div class="field"><label for="office-path">Đường dẫn LibreOffice <span class="optional">(để trống để tự nhận)</span></label><input id="office-path" value="${esc(state.settings.libreOfficePath)}" placeholder="C:\\Program Files\\LibreOffice\\program\\soffice.exe"></div><div class="space-top"><button class="button primary" data-action="save-settings">${icon('save')}Lưu cài đặt</button></div><p class="setting-note">Nếu chưa có công cụ, tải từ <a href="https://www.libreoffice.org/download/download-libreoffice/" target="_blank" rel="noreferrer">trang LibreOffice</a>, cài một lần rồi mở lại ứng dụng.</p>`)}${card('Cách lưu hồ sơ',`<p class="setting-instructions">Mỗi lần bấm <strong>Lưu thay đổi</strong>, hồ sơ được ghi vào tệp:</p><div class="storage-location">data/database.json</div><p class="setting-instructions no-margin">Ứng dụng giữ tối đa 50 bản sao gần nhất trong <strong>data/backups</strong>. Các tài liệu đã xuất được lưu theo loại, năm và tháng lập tại <strong>exports</strong>.</p>`)}</div><div class="setting-stack">${card('Sao lưu & khôi phục',`<p class="setting-instructions">Tải một bản JSON để giữ lại hồ sơ hoặc chuyển sang máy khác.</p><div class="action-stack"><button class="button primary" data-action="backup">${icon('archive')}Tải bản sao JSON</button><button class="button" data-action="import-json">${icon('folder')}Khôi phục từ JSON</button></div><input class="input-file" type="file" id="import-file" accept=".json,application/json"><p class="setting-note">Khôi phục sẽ thay thế danh sách hồ sơ hiện tại. Một bản sao sẽ được giữ trước khi thay thế.</p>`)}${card('Thư mục ứng dụng',`<p class="setting-instructions no-margin"><strong>templates</strong> giữ form gốc và bản dùng để xuất.<br><strong>data</strong> giữ hồ sơ JSON.<br><strong>exports</strong> giữ PDF, Excel và Word đã xuất.</p><p class="setting-note">Khi chuyển máy, sao chép nguyên thư mục ứng dụng để giữ cả mẫu và hồ sơ.</p>`)}</div></div>`;}
async function downloadBackup(){const r=await fetch('/api/backup');if(!r.ok)throw Error('Không tạo được bản sao dữ liệu.');const blob=await r.blob();const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ThoViet-'+Reports.today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);toast('Đã tải bản sao JSON.');}

document.addEventListener('input',event=>{const e=event.target;if(e.id==='maintenance-address'){setMaintenanceSource();$('maintenance-address-choice').value='manual';$('maintenance-form').dataset.refreshAddressSource='false';return;}if(e.id==='supplier-search'){supplierFilters.search=e.value;refreshSupplierRows();return;}if(e.id==='maintenance-search'){maintenanceFilters.search=e.value;refreshMaintenanceRows();return;}if(e.id==='customer-search'){customerSearch=e.value;$('customer-rows').innerHTML=Customers.rows(state,customerSearch,icon);return;}if(e.id==='report-search'){reportFilters.search=e.value;refreshReportRows();return;}if(e.id==='list-search'){listSearch=e.value;filters.index=0;refreshRows();return;}if(!current)return;if(e.dataset.reportJob){const job=current.jobs.find(j=>j.id===e.dataset.reportJob);if(job){job[e.dataset.key]=e.value;if(e.dataset.key==='status'&&e.value==='completed'){job.progress=100;const field=document.getElementById('job-'+job.id+'-progress');if(field)field.value='100';}markDirty();}return;}if(e.dataset.field){if(e.type==='radio'&&!e.checked)return;setPath(current,e.dataset.field,e.value);markDirty();if(e.dataset.field==='selectedGroup'){document.querySelectorAll('.group-heading').forEach(n=>{const radio=n.querySelector('input[type=radio]');if(radio){n.classList.toggle('selected',radio.checked);const b=n.querySelector('.badge');b.textContent=radio.checked?'Chọn lập hợp đồng':'Phương án tham khảo';b.classList.toggle('green',radio.checked);}});}}else if(e.dataset.item){const i=current.items.find(i=>i.id===e.dataset.item);if(i){i[e.dataset.key]=e.dataset.key==='vatRate'&&e.value===''?null:e.value;markDirty();}}});
document.addEventListener('change',async event=>{const e=event.target;if(e.dataset.supplierImage){await readSupplierPhoto(e);return;}if(e.id==='supplier-vat-filter'){supplierFilters.vatStatus=e.value;refreshSupplierRows();return;}if(e.id==='maintenance-customer-filter'||e.id==='maintenance-status-filter'){maintenanceFilters[e.id==='maintenance-customer-filter'?'customerId':'status']=e.value;refreshMaintenanceRows();return;}
if(e.id==='maintenance-customerId'){changeMaintenanceCustomer();return;}if(e.id==='maintenance-address-choice'){applyMaintenanceAddress();return;}
if(e.id==='maintenance-intervalMonths'||e.id==='maintenance-lastServiceDate'){const months=Number($('maintenance-intervalMonths').value),last=$('maintenance-lastServiceDate').value;if(last&&Number.isInteger(months)&&months>=1&&months<=60)$('maintenance-nextServiceDate').value=Maintenance.addMonths(last,months);return;}
if(e.id==='maintenance-completion-date'){const form=$('maintenance-completion-form');if(e.value)$('maintenance-completion-next').value=Maintenance.addMonths(e.value,Number(form.dataset.interval));return;}
if(e.dataset.customerChoice&&current){
  if(e.value==='')return;
  const profile=state.customers.find(c=>c.id===e.dataset.customerId),kind=e.dataset.customerChoice;
  if(!profile)return;
  const value=Customers.profileLists(profile)[kind]?.[Number(e.value)];if(!value)return;
  if(kind==='representatives'){current.customer.representative=value.name;current.customer.role=value.role;}
  else if(kind==='bankAccounts'){current.customer.bankAccount=value.accountNumber;current.customer.bankName=value.bankName;}
  markDirty();renderEditor();return;
}if(e.id==='quote-customer'&&currentKind==='quotes'){const customer=state.customers.find(c=>c.id===e.value);current.customerId=customer?.id||'';if(customer)current.customer=Object.fromEntries(Object.keys(current.customer).map(k=>[k,customer[k]||'']));markDirty();renderEditor();return;}if(e.id==='form-file'){upload=null;
    const mapping=$('word-mapping');
    mapping.hidden=!/\.docx$/i.test(e.files[0]?.name||'');
    mapping.open=!mapping.hidden;
    mapping.querySelectorAll('input').forEach(i=>i.value='');
    $('form-name').value=(e.files[0]?.name||'').replace(/\.[^.]+$/,'').slice(0,100);return;}if(e.dataset.reportLink){applyReportLink(e.dataset.reportLink,e.value);return;}if(e.id!=='import-file'||!e.files?.[0])return;try{const file=e.files[0];if(file.size>128*1024*1024)throw Error('Tệp JSON cần nhỏ hơn 128 MB.');const snapshot=JSON.parse(await file.text());const yes=await confirmDialog('Khôi phục hồ sơ?',`Tệp có ${snapshot.quotes?.length??0} báo giá và ${snapshot.contracts?.length??0} hợp đồng và ${snapshot.reports?.length??0} báo cáo ngày, ${snapshot.suppliers?.length??0} nhà cung cấp và ảnh đính kèm. Danh sách hiện tại sẽ được thay thế và sao lưu trước.`, 'Khôi phục',true);if(!yes)return;await refresh();state=await api('/api/import','POST',{snapshot,version:state.version});renderPage();toast('Đã khôi phục dữ liệu từ JSON.');}catch(error){toast(error.message,true);}finally{e.value='';}});
document.addEventListener('click',async event=>{const target=event.target.closest('[data-action],[data-nav],[data-open]');if(!target||target.disabled)return;event.preventDefault();const action=target.dataset.action;
if(action==='confirm-yes'||action==='confirm-no'){const r=confirmResolve;confirmResolve=null;$('modal').close();r?.(action==='confirm-yes');return;}if(action==='close-modal'){closeModal();return;}if(action==='filter'){filters.index=0;listFilter=target.dataset.filter;document.querySelectorAll('[data-filter]').forEach(n=>n.classList.toggle('active',n===target));refreshRows();return;}
if(busy)return;
const old=target.innerHTML;
try{busy=true;syncBusyControls();target.disabled=true;if(target.dataset.nav){if(target.id==='maintenance-alert')maintenanceFilters={search:'',status:'attention',customerId:''};await navigate(target.dataset.nav);return;}if(target.dataset.open&&!target.dataset.action){await openRecord(page,target.dataset.open);return;}if(['save','export','preview-current','create-quote','create-contract','sync-contract','create-report','export-report-range'].includes(action))target.innerHTML='<span class="spinner"></span>Đang xử lý';
 switch(action){
  case 'new-report':if(await mayLeave())chooseReportDate();break;
  case 'create-report':await createReport();break;
  case 'add-report-job':if(current.jobs.length>=100)throw Error('Một báo cáo hỗ trợ tối đa 100 công việc.');current.jobs.push(Reports.newJob());markDirty();renderEditor();document.getElementById('job-'+current.jobs.at(-1).id+'-site')?.focus();break;
  case 'delete-report-job':current.jobs=current.jobs.filter(j=>j.id!==target.dataset.id);markDirty();renderEditor();break;
  case 'filter-report-dates':{const from=$('report-from').value,to=$('report-to').value;if(from&&to&&from>to)throw Error('Từ ngày phải trước hoặc bằng đến ngày.');Object.assign(reportFilters,{from,to});renderReports();break;}
  case 'clear-report-dates':Object.assign(reportFilters,{from:'',to:''});renderReports();break;
  case 'filter-report-status':reportFilters.status=target.dataset.status;renderReports();break;
  case 'export-report-range':await exportReportRange();break;
  case 'inspect-form':await inspectForm();break;
  case 'import-form':
    try{await api('/api/forms','POST',{...upload,save:true});}
    catch(error){$('form-error').textContent=error.message;break;}
    upload=null;closeModal();await refresh();renderPage();toast('Đã lưu mẫu.');break;
  case 'delete-form':
    if(await confirmDialog('Xóa mẫu Word?','Mẫu sẽ được gỡ khỏi danh sách.','Xóa mẫu',true)){
      await api('/api/forms','DELETE',{id:target.dataset.id});await refresh();renderPage();
    }break;
  case 'next-list':filters.index++;refreshRows();break;
  case 'prev-list':filters.index=Math.max(0,filters.index-1);refreshRows();break;
  case 'reset-list':filters=blankList();listSearch='';listFilter='all';renderPage();break;
  case 'this-month':Object.assign(filters,{month:Reports.today().slice(0,7),from:'',to:'',index:0});renderPage();break;
  case 'save-preset':
    openModal(`<div class="modal-header"><h2>Lưu làm mẫu báo giá</h2></div><div class="modal-body"><div class="field"><label for="preset-name">Tên mẫu</label><input id="preset-name" maxlength="100" value="${esc(current.subject.slice(0,100))}"></div><p>Báo giá hiện tại sẽ được lưu. Mẫu giữ hạng mục, đơn giá, VAT, ghi chú và bảo hành. Kiểm tra thông tin riêng trong nội dung trước khi lưu.</p></div><div class="modal-actions"><button class="button" data-action="close-modal">Quay lại</button><button class="button primary" data-action="confirm-preset">Lưu mẫu</button></div>`);
    $('preset-name').select();break;
  case 'confirm-preset':{
    const name=$('preset-name').value.trim();
    if(!name){$('preset-name').focus();break;}
    await ensureSaved();
    try{await api('/api/presets','POST',{name,quoteId:current.id,version:current.version});}
    catch(error){$('preset-name').setCustomValidity(error.message);$('preset-name').reportValidity();$('preset-name').setCustomValidity('');break;}
    closeModal();await refresh();toast('Đã lưu mẫu trong Mẫu tài liệu và Tạo báo giá.');break;
  }
  case 'delete-preset':
    if(await confirmDialog('Xóa mẫu báo giá?','Các báo giá đã tạo vẫn được giữ nguyên.','Xóa mẫu',true)){
      await api('/api/presets','DELETE',{id:target.dataset.id});await refresh();renderPage();
    }break;
  case 'use-preset':await createQuote(null,target.dataset.id);break;
  case 'quote-report':
  case 'quote-report-excel':{
    await ensureSaved();
    const r=await api('/api/reports','POST',{date:current.date,quoteId:current.id,version:current.version});
    await refresh();await openRecord('reports',r.id,true);
    if(!r.added)toast('Đã giữ nội dung liên kết trước đó. Kiểm tra lại nếu báo giá đã thay đổi.');
    if(action==='quote-report-excel')await exportDocument('xlsx');
    break;
  }
  case 'new-supplier':showSupplierForm();break;
  case 'supplier-detail':await showSupplier(target.dataset.id);break;
  case 'edit-supplier':showSupplierForm(target.dataset.id);break;
  case 'save-supplier':await saveSupplier();break;
  case 'remove-supplier-image':removeSupplierPhoto(target.dataset.side);break;
  case 'delete-supplier':{const supplier=state.suppliers.find(s=>s.id===target.dataset.id);if(!await confirmDialog('Xóa nhà cung cấp?',supplier.name+' sẽ được xóa khỏi danh sách.','Xóa nhà cung cấp',true))break;await api('/api/suppliers/'+supplier.id,'DELETE',{version:supplier.version});await refresh();await navigate('suppliers',true);toast('Đã xóa nhà cung cấp.');break;}
  case 'new-maintenance':showMaintenanceForm();break;
  case 'edit-maintenance':showMaintenanceForm(target.dataset.id);break;
  case 'customer-maintenance':maintenanceFilters={search:'',status:'all',customerId:target.dataset.id};await navigate('maintenance');break;
  case 'save-maintenance':await saveMaintenance();break;
  case 'refresh-maintenance-address':applyMaintenanceAddress();break;
  case 'complete-maintenance':{const plan=state.maintenancePlans.find(p=>p.id===target.dataset.id);openModal(Maintenance.completionForm(state,plan));break;}
  case 'confirm-maintenance-completion':await completeMaintenance();break;
  case 'delete-maintenance':{const form=$('maintenance-form'),plan=state.maintenancePlans.find(p=>p.id===target.dataset.id),draft={...plan,...Object.fromEntries(new FormData(form)),version:Number(form.dataset.version)};const yes=await confirmDialog('Xóa lịch vệ sinh?',plan.siteName+' và lịch sử vệ sinh của lịch này sẽ được xóa.','Xóa lịch',true);if(!yes){openModal(Maintenance.form(state,draft));break;}await api('/api/maintenance-plans/'+plan.id,'DELETE',{version:draft.version});closeModal();await refresh();renderMaintenance();toast('Đã xóa lịch vệ sinh.');break;}
  case 'new-customer':openModal(Customers.form());break;
  case 'edit-customer':openModal(Customers.form(state.customers.find(c=>c.id===target.dataset.id)));break;
  case 'save-customer':await saveCustomer();break;
  case 'add-customer-row':case 'remove-customer-row':Customers.editRow(target,target.closest('form'));break;
  case 'customer-detail':case 'linked-customer':await showCustomer(target.dataset.id);break;
  case 'customer-new-quote':chooseQuoteTemplate(target.dataset.id);break;
  case 'open-customer-quote':await openRecord('quotes',target.dataset.id);break;
  case 'customer-from-quote':if(!current.customer.name.trim())throw Error('Nhập tên khách hàng trước khi lưu vào danh bạ.');await ensureSaved();openModal(Customers.form(current.customer,true));break;
  case 'delete-customer':{const c=state.customers.find(c=>c.id===target.dataset.id);if(!await confirmDialog('Xóa khách hàng quen?',c.name+' sẽ được xóa khỏi danh bạ.','Xóa khách hàng',true))break;await api('/api/customers/'+c.id,'DELETE',{version:c.version});await refresh();await navigate('customers',true);toast('Đã xóa khách hàng.');break;}
  case 'new-quote':chooseQuoteTemplate();break;
  case 'create-quote':await createQuote(target.dataset.template);break;
  case 'open-record':await openRecord(page,target.dataset.id);break;
  case 'save':await saveCurrent();break;
  case 'preview-current':await exportDocument('pdf',true);break;
  case 'export':await exportDocument(target.dataset.format);break;
  case 'view-template':{const t=template(target.dataset.template);if(t.custom){location.href='/api/templates/'+t.id;break;}showPDF('/assets/previews/'+t.id+'.pdf','Mẫu gốc — '+t.name);break;}
  case 'new-contract':if(await mayLeave())await chooseContract(null,target.dataset.template);break;
  case 'new-contract-current':await chooseContract(current.id);break;
  case 'create-contract':await createContract();break;
  case 'open-quote':await openRecord('quotes',target.dataset.id);break;
  case 'add-item':{const t=template(current.templateId);if(current.items.length>=t.capacity)throw Error('Một báo giá hỗ trợ tối đa '+t.capacity+' hạng mục.');const id=uid();current.items.push({id,group:target.dataset.group,description:'',unit:'Gói',quantity:'1',unitPrice:'0',note:'',vatRate:current.vatRate});markDirty();renderEditor();document.querySelector(`[data-item="${id}"][data-key="description"]`)?.focus();break;}
  case 'delete-item':if(current.items.length<=1)throw Error('Giữ ít nhất một hạng mục.');current.items=current.items.filter(i=>i.id!==target.dataset.id);markDirty();renderEditor();break;
  case 'duplicate':{await ensureSaved();const result=await api('/api/quotes/'+current.id+'/duplicate','POST',{version:current.version});await refresh();await openRecord('quotes',result.id,true);toast('Đã nhân bản báo giá.');break;}
  case 'delete-record':{const yes=await confirmDialog('Xóa hồ sơ này?',`Hồ sơ ${current.number} sẽ được xóa khỏi danh sách. Mẫu gốc được giữ nguyên.`, 'Xóa hồ sơ',true);if(!yes)break;await api('/api/'+currentKind+'/'+current.id,'DELETE',{version:current.version});const kind=currentKind;dirty=false;await refresh();await navigate(kind,true);toast('Đã xóa hồ sơ.');break;}
  case 'sync-contract':{await ensureSaved();const yes=await confirmDialog('Cập nhật từ báo giá?','Phạm vi, tên dịch vụ, giá trị và nội dung bảo hành sẽ lấy theo báo giá hiện tại. Các phần bạn đã chỉnh trong phạm vi sẽ được thay thế.','Cập nhật');if(!yes)break;current=await api('/api/contracts/'+current.id+'/sync','POST',{version:current.version});dirty=false;await refresh();renderEditor();toast('Đã cập nhật hợp đồng theo báo giá.');break;}
  case 'backup':await downloadBackup();break;
  case 'retry-connection':await start();break;
  case 'import-json':$('import-file').click();break;
  case 'save-settings':state=await api('/api/settings','PUT',{libreOfficePath:$('office-path').value.trim()});renderSettings();toast('Đã lưu công cụ xuất PDF.');break;
 }
}catch(error){toast(error.message,true);}finally{busy=false;syncBusyControls();if(target.isConnected){target.disabled=false;target.innerHTML=old;}}});
$('close-pdf').addEventListener('click',()=>{$('pdf-modal').close();$('pdf-frame').src='about:blank';if(pdfUrl){URL.revokeObjectURL(pdfUrl);pdfUrl=null;}});
$('modal').addEventListener('cancel',event=>{event.preventDefault();closeModal();});
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
window.addEventListener('error',()=>{$('connection-status').textContent='Có lỗi giao diện. Tải lại trang để tiếp tục.';});
window.addEventListener('offline',()=>{$('connection-status').textContent='Mất mạng · giữ trang mở để không mất nội dung đang nhập';});
window.addEventListener('focus',checkMaintenanceReminders);
document.addEventListener('visibilitychange',checkMaintenanceReminders);
window.addEventListener('online',()=>{$('connection-status').textContent='Đã có mạng · bạn có thể thử lưu lại';});
document.addEventListener('submit',event=>{const actions={'customer-form':'save-customer','supplier-form':'save-supplier','maintenance-form':'save-maintenance','maintenance-completion-form':'confirm-maintenance-completion'};const action=actions[event.target.id];if(action){event.preventDefault();if(!busy)event.target.querySelector('[data-action="'+action+'"]').click();}});
document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'&&current&&!$('modal').open&&!$('pdf-modal').open){event.preventDefault();if(!busy)document.querySelector('[data-action="save"]')?.click();}});
async function start(){paintIcons();try{await refresh();if(!maintenancePoll)maintenancePoll=setInterval(checkMaintenanceReminders,60000);const [section,id]=location.hash.slice(1).split('/');page=['quotes','contracts','reports','customers','maintenance','suppliers','templates','settings'].includes(section)?section:'quotes';if(page==='suppliers'&&id&&state.suppliers.some(s=>s.id===id))selectedSupplierId=id;if(page==='customers'&&id&&state.customers.some(c=>c.id===id))selectedCustomerId=id;if(id&&['quotes','contracts','reports'].includes(page)&&state[page].some(r=>r.id===id)){await openRecord(page,id,true);}else renderPage();}catch(error){$('page').innerHTML=`<div class="empty-state"><div class="empty-icon">${icon('alert')}</div><h1>Chưa mở được ứng dụng</h1><p>${esc(error.message)}</p><p>Kiểm tra kết nối tới máy chạy ứng dụng rồi thử lại.</p><button class="button primary" data-action="retry-connection">${icon('refresh')}Kết nối lại</button></div>`;$('connection-status').textContent='Chưa kết nối được dữ liệu';}}
function renderReports(){$('page').innerHTML=Reports.list(state,reportFilters,icon);paintIcons();}
function renderCustomers(){
  $('page').innerHTML=Maintenance.tabs('customers')+(selectedCustomerId?Customers.detail(state,selectedCustomerId,icon,badge):Customers.list(state,customerSearch,icon,collectionHeading));
}
function renderMaintenance(){$('page').innerHTML=Maintenance.list(state,maintenanceFilters,icon,collectionHeading);}
function renderSuppliers(){$('page').innerHTML=Maintenance.tabs('suppliers')+(selectedSupplierId?Suppliers.detail(state,selectedSupplierId,icon):Suppliers.list(state,supplierFilters,icon,collectionHeading));}
function refreshSupplierRows(){$('supplier-rows').innerHTML=Suppliers.rows(state,supplierFilters,icon);$('supplier-footer').textContent=Suppliers.filtered(state,supplierFilters).length+' nhà cung cấp đang hiển thị';}
async function showSupplier(id){if(!await mayLeave())return;await navigate('suppliers',true);selectedSupplierId=id;history.replaceState(null,'','#suppliers/'+id);renderSuppliers();}
function clearSupplierPhotos(){supplierPhotoSession++;for(const url of Object.values(supplierImageUrls))URL.revokeObjectURL(url);supplierDraftImages={};supplierImageUrls={};supplierImageLoads=0;supplierEditing={};supplierPhotoRevisions={};}
function showSupplierForm(id=''){
  const supplier=id?state.suppliers.find(s=>s.id===id):{};
  if(!supplier)throw Error('Không tìm thấy nhà cung cấp. Tải lại trang để kiểm tra.');
  clearSupplierPhotos();supplierEditing=supplier;openModal(Suppliers.form(supplier));
}
function updateSupplierSaveButton(){const button=$('supplier-form')?.querySelector('[data-action="save-supplier"]');if(button)button.disabled=busy||supplierImageLoads>0;}
async function readSupplierPhoto(input){
  const file=input.files?.[0];if(!file)return;
  const session=supplierPhotoSession,form=$('supplier-form'),side=input.dataset.supplierImage;
  try{Suppliers.validateFile(file);}catch(error){input.value='';toast(error.message,true);return;}
  const revision=(supplierPhotoRevisions[side]||0)+1;supplierPhotoRevisions[side]=revision;supplierImageLoads++;input.disabled=true;updateSupplierSaveButton();
  try{
    const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Không đọc được ảnh. Chọn lại tệp rồi thử lại.'));reader.onabort=()=>reject(Error('Đã dừng đọc ảnh.'));reader.readAsDataURL(file);});
    if(session!==supplierPhotoSession||revision!==supplierPhotoRevisions[side]||form!==$('supplier-form'))return;
    if(supplierImageUrls[side])URL.revokeObjectURL(supplierImageUrls[side]);
    supplierDraftImages[side]={name:file.name.slice(0,180),data};supplierImageUrls[side]=URL.createObjectURL(file);
    $('supplier-preview-'+side).innerHTML=Suppliers.imagePreview(supplierEditing,side,{...supplierDraftImages[side],previewUrl:supplierImageUrls[side]});
  }catch(error){if(session===supplierPhotoSession)toast(error.message,true);}
  finally{if(session===supplierPhotoSession&&form===$('supplier-form')){supplierImageLoads--;input.disabled=false;updateSupplierSaveButton();}}
}
function removeSupplierPhoto(side){
  if(!['front','back'].includes(side))return;supplierPhotoRevisions[side]=(supplierPhotoRevisions[side]||0)+1;
  if(supplierImageUrls[side]){URL.revokeObjectURL(supplierImageUrls[side]);delete supplierImageUrls[side];}
  supplierDraftImages[side]=null;$('supplier-image-'+side).value='';$('supplier-preview-'+side).innerHTML=Suppliers.imagePreview(supplierEditing,side,null);
}
async function saveSupplier(){
  const form=$('supplier-form');if(supplierImageLoads)throw Error('Đang đọc ảnh CCCD. Chờ đọc xong rồi bấm lưu.');if(!form.reportValidity())return;
  const body=Suppliers.readForm(form),id=form.dataset.id;body.identityImages={...supplierDraftImages};if(id)body.version=Number(form.dataset.version);
  const inputs=Array.from(form.querySelectorAll('input,select,textarea'));inputs.forEach(input=>input.disabled=true);
  try{
    const supplier=await api('/api/suppliers'+(id?'/'+id:''),id?'PUT':'POST',body);
    closeModal();await refresh();selectedSupplierId=supplier.id;history.replaceState(null,'','#suppliers/'+supplier.id);renderSuppliers();toast('Đã lưu nhà cung cấp và ảnh CCCD đính kèm.');
  }finally{if(form===$('supplier-form'))inputs.forEach(input=>input.disabled=false);}
}
function refreshMaintenanceRows(){
  $('maintenance-rows').innerHTML=Maintenance.rows(state,maintenanceFilters,icon);
  $('maintenance-footer').textContent=Maintenance.filtered(state,maintenanceFilters).length+' lịch đang hiển thị';
}
function updateMaintenanceIndicator(){
  const reminder=state?.maintenanceReminders,button=$('maintenance-alert');if(!button)return;
  const count=reminder?.attention||0;button.hidden=!count;
  $('maintenance-alert-label').textContent=count+' lịch cần nhắc';
  button.setAttribute('aria-label',count+' lịch vệ sinh cần nhắc, '+(reminder?.overdue||0)+' lịch quá hạn');
}
async function checkMaintenanceReminders(){
  if(!state||busy||maintenanceChecking||document.visibilityState==='hidden')return;
  maintenanceChecking=true;
  try{
    const requestedState=state,result=await api('/api/maintenance-reminders');if(state!==requestedState||busy)return;
    state.maintenancePlans=result.maintenancePlans;state.maintenanceReminders=result.maintenanceReminders;updateMaintenanceIndicator();
    if(page==='maintenance'&&!$('modal').open&&!document.activeElement?.matches('input,select,textarea'))renderMaintenance();
  }catch{/* The existing connection indicator handles offline state; the next check retries. */}
  finally{maintenanceChecking=false;}
}
function showMaintenanceForm(id='',customerId=''){
  if(!state.customers.length)throw Error('Thêm khách trong mục Khách quen trước khi lập lịch vệ sinh.');
  const plan=id?state.maintenancePlans.find(p=>p.id===id):null;
  if(id&&!plan)throw Error('Lịch không còn trong danh sách. Tải lại trang để kiểm tra.');
  openModal(Maintenance.form(state,plan,customerId||maintenanceFilters.customerId));
}
function setMaintenanceSource(values={}){
  for(const key of ['addressSource','workSiteId','contractId','addressSourceLabel'])$('maintenance-'+key).value=values[key]||(key==='addressSource'?'manual':'');
}
function changeMaintenanceCustomer(){
  const customerId=$('maintenance-customerId').value,c=state.customers.find(c=>c.id===customerId);
  for(const key of ['address','contactName','phone'])$('maintenance-'+key).value=c?.[key]||'';
  $('maintenance-siteName').value='Vệ sinh máy lạnh';setMaintenanceSource();
  $('maintenance-address-picker').innerHTML=Maintenance.addressPicker(state,customerId);
  $('maintenance-form').dataset.refreshAddressSource='false';
}
function applyMaintenanceAddress(){
  const selected=$('maintenance-address-choice').value;
  if(selected==='manual'){setMaintenanceSource();$('maintenance-form').dataset.refreshAddressSource='false';return;}
  const choice=Maintenance.addressChoices(state,$('maintenance-customerId').value).find(c=>c.value===selected);
  if(!choice){toast('Nguồn địa chỉ không còn trong hồ sơ. Chọn địa chỉ khác hoặc giữ địa chỉ đang nhập.',true);return;}
  for(const key of ['siteName','address','contactName','phone'])$('maintenance-'+key).value=choice[key]||'';
  setMaintenanceSource(choice);$('maintenance-form').dataset.refreshAddressSource='true';
}
async function saveMaintenance(){
  const form=$('maintenance-form');if(!form.reportValidity())return;
  const body=Object.fromEntries(new FormData(form)),id=form.dataset.id;
  body.machineCount=Number(body.machineCount);body.intervalMonths=Number(body.intervalMonths);
  body.refreshAddressSource=form.dataset.refreshAddressSource==='true';
  if(id)body.version=Number(form.dataset.version);
  await api('/api/maintenance-plans'+(id?'/'+id:''),id?'PUT':'POST',body);
  closeModal();await refresh();renderMaintenance();toast('Đã lưu lịch vệ sinh. Nhắc hẹn bắt đầu trước ngày hẹn 7 ngày.');
}
async function completeMaintenance(){
  const form=$('maintenance-completion-form');if(!form.reportValidity())return;
  await api('/api/maintenance-plans/'+form.dataset.id+'/complete','POST',{version:Number(form.dataset.version),date:$('maintenance-completion-date').value,nextServiceDate:$('maintenance-completion-next').value,notes:$('maintenance-completion-notes').value});
  closeModal();await refresh();renderMaintenance();toast('Đã ghi nhận vệ sinh và chuyển sang kỳ tiếp theo.');
}
async function showCustomer(id){
  if(!await mayLeave())return;
  await navigate('customers',true);selectedCustomerId=id;
  history.replaceState(null,'','#customers/'+id);renderCustomers();
}
async function saveCustomer(){
  const form=$('customer-form');if(!form.reportValidity())return;
  const body=Customers.readForm(form);
  const id=form.dataset.id,fromQuote=form.dataset.fromQuote==='true';
  if(id)body.version=Number(form.dataset.version);
  const customer=await api('/api/customers'+(id?'/'+id:''),id?'PUT':'POST',body);
  closeModal();await refresh();
  if(fromQuote&&currentKind==='quotes'){
    current.customerId=customer.id;markDirty();await saveCurrent(false);
  }else{selectedCustomerId=customer.id;history.replaceState(null,'','#customers/'+customer.id);renderCustomers();}
  toast('Đã lưu khách hàng quen.');
}
function refreshReportRows(){$('report-rows').innerHTML=Reports.rows(state,reportFilters,icon);const records=Reports.filteredReports(state,reportFilters);$('report-footer').textContent=records.length+' báo cáo đang hiển thị';$('report-list-count').textContent=records.length;$('report-list-done').textContent=records.reduce((s,r)=>s+r.calculation.completed,0);$('report-list-cost').textContent=currency(records.reduce((s,r)=>s+r.calculation.cost,0));}
function updateReportTotals(){try{const totals={sites:current.jobs.length,completed:current.jobs.filter(j=>j.status==='completed').length,blocked:current.jobs.filter(j=>j.status==='blocked').length,materialCost:0,laborCost:0,otherCost:0,received:0,cost:0};for(const j of current.jobs)for(const key of ['materialCost','laborCost','otherCost','received']){const [n,d]=fraction(j[key]);totals[key]+=Number(rounded(n,d));}totals.cost=totals.materialCost+totals.laborCost+totals.otherCost;for(const [key,value]of Object.entries(totals)){const el=$('report-'+key);if(el)el.textContent=['sites','completed','blocked'].includes(key)?value:currency(value);}$('report-summary-hint').textContent='Chỉ tính số tiền ghi nhận trong báo cáo này.';}catch(error){if($('report-summary-hint'))$('report-summary-hint').textContent=error.message;}}
function chooseReportDate(){openModal(`<div class="modal-header"><div><h2>Tạo báo cáo ngày</h2><p>Mỗi ngày một báo cáo chung của cả đội. Nếu đã có, ứng dụng mở lại báo cáo để bổ sung.</p></div><button class="icon-button" data-action="close-modal" aria-label="Đóng">${icon('close')}</button></div><div class="modal-body"><div class="field"><label for="new-report-date">Ngày báo cáo</label><input type="date" id="new-report-date" value="${Reports.today()}"></div><label><input type="checkbox" id="include-quotes" checked> Tự thêm các báo giá cùng ngày có khách hàng, trừ báo giá đã hủy. Giữ nguyên báo cáo đã chốt.</label></div><div class="modal-actions"><button class="button" data-action="close-modal">Quay lại</button><button class="button primary" data-action="create-report">${icon('report')}Mở báo cáo ngày</button></div>`);}
async function createReport(){const result=await api('/api/reports','POST',{date:$('new-report-date').value,includeQuotes:$('include-quotes').checked});closeModal();await refresh();await openRecord('reports',result.id,true);toast(result.added?'Đã thêm '+result.added+' công việc lập báo giá.':result.existing?'Đã mở báo cáo có sẵn của ngày này.':'Đã tạo báo cáo chung cho cả đội.');}
function applyReportLink(id,value){if(currentKind!=='reports')return;const job=current.jobs.find(j=>j.id===id);if(!job)return;job.quoteId='';job.contractId='';job.reference='';if(value){const [kind,rid]=value.split('/'),r=state[kind]?.find(r=>r.id===rid);if(!r)return;job.reference=r.number;job.quoteId=kind==='quotes'?r.id:r.quoteId;job.contractId=kind==='contracts'?r.id:'';job.site=r.subject||r.serviceName||r.customer.address||r.customer.name;job.customer=r.customer.name;job.address=r.siteAddress||r.customer.address;}markDirty();renderEditor();}
async function exportReportRange(){const from=$('report-from').value,to=$('report-to').value;if(from&&to&&from>to)throw Error('Từ ngày phải trước hoặc bằng đến ngày.');const params=new URLSearchParams();if(from)params.set('from',from);if(to)params.set('to',to);const r=await fetch('/api/reports/export?'+params);if(!r.ok){const e=await r.json();throw Error(e.error||'Không xuất được tổng hợp.');}const url=URL.createObjectURL(await r.blob()),a=document.createElement('a');a.href=url;a.download='Tong_hop_bao_cao_'+(from||'tat_ca')+'_'+(to||'tat_ca')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);toast('Đã xuất Excel tổng hợp theo khoảng ngày.');}
start();
