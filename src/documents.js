'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {pathToFileURL}=require('node:url');
const {zipSync,unzipSync,strToU8,strFromU8}=require('fflate');
const {DOMParser,XMLSerializer}=require('@xmldom/xmldom');
const {AppError,Decimal,calculate,decimalString,integer,money,numberWords,requireQuoteExport,requireContractExport}=require('./domain');
const S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const elements=n=>Array.from(n.childNodes||[]).filter(n=>n.nodeType===1);
const all=(n,ns,name)=>Array.from(n.getElementsByTagNameNS(ns,name));
const children=(n,ns,name)=>elements(n).filter(n=>n.namespaceURI===ns&&n.localName===name);
const one=(n,ns,name)=>children(n,ns,name)[0];
function parse(data){let error;const doc=new DOMParser({errorHandler:{warning(){},error:m=>error=m,fatalError:m=>error=m}}).parseFromString(typeof data==='string'?data:strFromU8(data),'application/xml');if(error)throw new AppError('Mẫu XML không hợp lệ.');return doc;}
const serialize=doc=>strToU8(new XMLSerializer().serializeToString(doc));
function add(parent,ns,name,attrs={},text){const doc=parent.ownerDocument||parent,el=doc.createElementNS(ns,(ns===W?'w:':'')+name);for(const [k,v]of Object.entries(attrs))el.setAttribute(k,String(v));if(text!==undefined)el.textContent=String(text);parent.appendChild(el);return el;}
function remove(n){n.parentNode.removeChild(n);}
function templateParts(base,t){const file=fs.readFileSync(path.join(base,'templates/forms',t.file));if(crypto.createHash('sha256').update(file).digest('hex')!==t.sha256)throw new AppError('Mẫu đã bị thay đổi. Khôi phục mẫu gốc trước khi xuất.',409);return unzipSync(file);}
const pack=parts=>Buffer.from(zipSync(parts,{level:6}));
function cleanQuoteWorkbook(parts, workbook){
  const relsPath='xl/_rels/workbook.xml.rels',typesPath='[Content_Types].xml';
  const rels=parse(parts[relsPath]),types=parse(parts[typesPath]),removed=new Set();
  // The template's calculation chain describes formulas before we replace or move them.
  for(const rel of elements(rels.documentElement)){
    const type=rel.getAttribute('Type');
    if(!type.endsWith('/calcChain')&&type!=='http://customschemas.google.com/relationships/workbookmetadata')continue;
    const target=rel.getAttribute('Target');
    const part=target.startsWith('/')?target.slice(1):path.posix.join('xl',target);
    delete parts[part];
    removed.add('/'+part);
    remove(rel);
  }
  for(const node of elements(types.documentElement)){
    if(removed.has(node.getAttribute('PartName')))remove(node);
  }
  for(const name of Object.keys(parts)){
    const source=name.replace(/\/(_rels)\/([^/]+)\.rels$/,'/$2');
    if(source!==name&&!parts[source])delete parts[name];
  }
  parts[relsPath]=serialize(rels);
  parts[typesPath]=serialize(types);
  const root=workbook.documentElement;
  const extensions=one(root,S,'extLst');
  if(extensions&&removed.has('/xl/metadata')){
    for(const extension of children(extensions,S,'ext')){
      if(extension.getAttribute('uri')==='GoogleSheetsCustomDataVersion2')remove(extension);
    }
    if(!elements(extensions).length)remove(extensions);
  }
  if(!one(root,S,'bookViews')){
    const views=workbook.createElementNS(S,'bookViews');
    root.insertBefore(views,one(root,S,'sheets'));
    add(views,S,'workbookView',{activeTab:0});
  }
  const calc=one(root,S,'calcPr');
  calc.setAttribute('calcMode','auto');
  calc.setAttribute('fullCalcOnLoad','1');
}
const rowNumber=a=>Number(a.match(/\d+$/)[0]);
function colNumber(a){let n=0;for(const c of a.match(/^[A-Z]+/)[0])n=n*26+c.charCodeAt(0)-64;return n;}
const moveRef=(a,shift)=>a.replace(/([A-Z]+\$?)(\d+)/g,(_,c,r)=>c+shift(Number(r)));
function wrap(value,width){const lines=[];for(const line of String(value).split(/\r?\n/)){let current='';for(let word of line.split(/\s+/)){if(current&&current.length+word.length+1>width){lines.push(current);current='';}while(word.length>width){if(current){lines.push(current);current='';}lines.push(word.slice(0,width));word=word.slice(width);}current+=(current?' ':'')+word;}lines.push(current);}return lines;}
function exportQuote(base,q,t){
  requireQuoteExport(q);const parts=templateParts(base,t),doc=parse(parts[t.sheetPath]),root=doc.documentElement,data=one(root,S,'sheetData');
  const oldRows=Object.fromEntries(children(data,S,'row').map(r=>[Number(r.getAttribute('r')),r.cloneNode(true)]));
  const amounts=calculate(q,t),split=amounts.vatGroups.length>1;
  const grouped=Object.fromEntries(t.groups.map(g=>[g.id,q.items.filter(i=>i.group===g.id)])),inserts=[];
  const layout={};
  for(const g of t.groups){
    layout[g.id]=grouped[g.id];
    if(!split||!grouped[g.id].length)continue;
    const blocks=amounts.vatGroups.filter(b=>b.group===g.id);
    const lines=[];
    for(const block of blocks){
      lines.push(...grouped[g.id].filter(i=>block.ids.includes(i.id)));
      lines.push({summary:0,block},{summary:1,block});
    }
    if(t.groups.length>1)lines.push({summary:2,blocks});
    layout[g.id]=lines;
  }
  for(const g of t.groups){const count=Math.max(0,layout[g.id].length-g.rows.length);if(count){if(!g.insertAt)throw new AppError('Phương án này không hỗ trợ thêm dòng.');inserts.push({point:g.insertAt,count,prototype:g.rows.at(-1),group:g.id});}}
  inserts.sort((a,b)=>a.point-b.point);const shift=r=>r+inserts.filter(i=>r>=i.point).reduce((s,i)=>s+i.count,0),shiftFormula=f=>f.replace(/(\$?[A-Z]{1,3}\$?)(\d+)/g,(_,c,r)=>c+shift(Number(r)));
  for(const row of children(data,S,'row')){const nr=shift(Number(row.getAttribute('r')));row.setAttribute('r',nr);for(const cell of children(row,S,'c')){cell.setAttribute('r',cell.getAttribute('r').replace(/\d+$/,nr));const f=one(cell,S,'f');if(f)f.textContent=shiftFormula(f.textContent);}}
  const extraRows={};for(const ins of inserts){const prior=inserts.filter(i=>i.point<ins.point).reduce((s,i)=>s+i.count,0);extraRows[ins.group]=[];for(let i=0;i<ins.count;i++){const row=oldRows[ins.prototype].cloneNode(true),nr=ins.point+prior+i;row.setAttribute('r',nr);row.setAttribute('ht','16.5');row.setAttribute('customHeight','1');for(const c of children(row,S,'c'))c.setAttribute('r',c.getAttribute('r').replace(/\d+$/,nr));data.appendChild(row);extraRows[ins.group].push(nr);}}
  for(const row of children(data,S,'row').sort((a,b)=>Number(a.getAttribute('r'))-Number(b.getAttribute('r'))))data.appendChild(row);
  for(const m of all(root,S,'mergeCell'))m.setAttribute('ref',moveRef(m.getAttribute('ref'),shift));const dim=one(root,S,'dimension');if(dim)dim.setAttribute('ref',moveRef(dim.getAttribute('ref'),shift));
  for(const b of all(root,S,'brk'))b.setAttribute('id',shift(Number(b.getAttribute('id'))));
  const rows=Object.fromEntries(children(data,S,'row').map(r=>[Number(r.getAttribute('r')),r])),cells=Object.fromEntries(all(data,S,'c').map(c=>[c.getAttribute('r'),c]));
  function span(a,end){const merges=one(root,S,'mergeCells');if(merges&&!children(merges,S,'mergeCell').some(m=>m.getAttribute('ref').split(':')[0]===a)){add(merges,S,'mergeCell',{ref:a+':'+end+rowNumber(a)});merges.setAttribute('count',elements(merges).length);}}
  for(const [k,a]of Object.entries(t.fields)){if(['customerName','address','email','phone'].includes(k))span(moveRef(a,shift),t.id==='quote_510'?'D':'C');else if(k.startsWith('sender')||k==='recipient')span(moveRef(a,shift),'G');}
  for(const n of t.noteRows)span('A'+shift(n),'G');
  const styles=parse(parts['xl/styles.xml']),xfs=one(styles.documentElement,S,'cellXfs'),fonts=children(one(styles.documentElement,S,'fonts'),S,'font'),wrapped={};
  function cell(a){if(cells[a])return cells[a];const r=rowNumber(a);if(!rows[r]){rows[r]=add(data,S,'row',{r});for(const node of children(data,S,'row').sort((a,b)=>Number(a.getAttribute('r'))-Number(b.getAttribute('r'))))data.appendChild(node);}const c=add(rows[r],S,'c',{r:a});cells[a]=c;for(const n of children(rows[r],S,'c').sort((a,b)=>colNumber(a.getAttribute('r'))-colNumber(b.getAttribute('r'))))rows[r].appendChild(n);return c;}
  function put(a,value,formula){const c=cell(a);for(const n of elements(c))if(['v','f','is'].includes(n.localName))remove(n);c.removeAttribute('t');if(formula)add(c,S,'f',{},formula.replace(/^=/,''));if(typeof value==='number'||Decimal.isDecimal(value))add(c,S,'v',{},decimalString(value));else if(value!==null&&value!==undefined&&value!==''){c.setAttribute('t','inlineStr');add(add(c,S,'is'),S,'t',{'xml:space':'preserve'},value);}}
  function fit(a,value){if(!value)return;const c=cell(a),style=Number(c.getAttribute('s')||0),xf=children(xfs,S,'xf')[style],font=fonts[Number(xf.getAttribute('fontId')||0)],size=Number(one(font,S,'sz')?.getAttribute('val')||13);
    const merge=all(root,S,'mergeCell').find(m=>m.getAttribute('ref').split(':')[0]===a)?.getAttribute('ref'),start=a.match(/^[A-Z]+/)[0],end=merge?merge.split(':').at(-1).match(/^[A-Z]+/)[0]:start;
    let width=0;for(let i=start.charCodeAt(0);i<=end.charCodeAt(0);i++)width+=(t.columns[String.fromCharCode(i)]||12)*5.25;
    const lines=wrap(value,Math.max(8,Math.floor(width/(size*.49)))).length,r=rowNumber(a);let desired=lines===1?size*1.15+1:lines*size*1.25+3;
    if(merge&&rowNumber(merge.split(':').at(-1))>r){let current=0;for(let n=r;n<=rowNumber(merge.split(':').at(-1));n++)current+=Number(rows[n]?.getAttribute('ht')||16.5);desired=Math.max(Number(rows[r].getAttribute('ht')||16.5),desired-current+Number(rows[r].getAttribute('ht')||16.5));}
    if(desired>409)throw new AppError('Nội dung một dòng quá dài. Chia thành nhiều hạng mục hoặc rút ngắn ghi chú.');rows[r].setAttribute('ht',Math.max(Number(rows[r].getAttribute('ht')||16.5),Math.ceil(desired)));rows[r].setAttribute('customHeight','1');
    if(one(xf,S,'alignment')?.getAttribute('wrapText')!=='1'){if(wrapped[style]===undefined){const n=xf.cloneNode(true),al=one(n,S,'alignment')||add(n,S,'alignment');al.setAttribute('wrapText','1');n.setAttribute('applyAlignment','1');wrapped[style]=children(xfs,S,'xf').length;xfs.appendChild(n);xfs.setAttribute('count',children(xfs,S,'xf').length);}c.setAttribute('s',wrapped[style]);}}
  const cust=q.customer,sender=q.sender,[y,m,d]=q.date.split('-'),fields={customerName:'Đến: '+cust.name,recipient:'Kính gửi: '+cust.name,address:'Địa chỉ: '+cust.address,email:'Email: '+cust.email,phone:'ĐT: '+cust.phone,senderName:'Từ: '+sender.name,senderRole:'Chức vụ: '+sender.role,senderEmail:'Email: '+sender.email,senderPhone:'ĐT: '+sender.phone,date:`TP. Hồ Chí Minh, ngày ${d} Tháng ${m} năm ${y}`,subject:wrap('(V/v: '+q.subject+')',42).join('\n')};
  for(const [k,old]of Object.entries(t.fields)){const a=moveRef(old,shift);put(a,fields[k]);if(k!=='date')fit(a,fields[k]);}
  function summaryRow(r,line,g){
    const {summary,block,blocks}=line;
    for(const col of 'ABCDEF'){
      put(col+r,null);
      cell(col+r).setAttribute('s',cell(col+shift(t.totals[summary])).getAttribute('s')||'0');
    }
    if(t.id==='quote_510')put('G'+r,null);
    span('C'+r,'E');
    rows[r].setAttribute('ht','21');
    if(summary===0){
      block.row=r;
      put('C'+r,'Cộng');
      put('F'+r,block.net,'SUM('+block.ids.map(id=>'F'+positions[id]).join(',')+')');
    }else if(summary===1){
      put('C'+r,'VAT '+block.rate+'%');
      put('F'+r,block.tax,`ROUND(F${r-1}*${block.rate}/100,0)`);
    }else{
      const label='Tổng cộng '+(q.groups[g.id].match(/^[IVX]+(?=\.)/)?.[0]||q.groups[g.id]);
      put('C'+r,label);fit('C'+r,label);
      put('F'+r,blocks.reduce((sum,b)=>sum+b.net+b.tax,0),'SUM('+blocks.map(b=>'F'+b.row+':F'+(b.row+1)).join(',')+')');
    }
  }
  const byId=Object.fromEntries(amounts.items.map(i=>[i.id,i])),positions={};let seq=0;
  for(const g of t.groups){const target=[...g.rows.map(shift),...(extraRows[g.id]||[])];if(g.titleCell){const a=moveRef(g.titleCell,shift);put(a,q.groups[g.id]);fit(a,q.groups[g.id]);}for(let index=0;index<target.length;index++){const r=target[index],i=layout[g.id][index];if(i?.summary!==undefined){summaryRow(r,i,g);continue;}if(i){seq=t.priceBasis==='inclusive'?index+1:seq+1;['A','B','C','D','E'].forEach((c,k)=>put(c+r,[seq,i.description,i.unit,new Decimal(i.quantity),new Decimal(i.unitPrice)][k]));put('F'+r,byId[i.id].amount,`ROUND(D${r}*E${r},0)`);positions[i.id]=r;fit('B'+r,i.description);}else for(const c of 'ABCDEF')put(c+r,null);}if(g.subtotal){const refs=grouped[g.id].map(i=>'F'+positions[i.id]);put('F'+shift(g.subtotal),grouped[g.id].reduce((s,i)=>s+byId[i.id].amount,0),'SUM('+refs.join(',')+')');}}
  const covered=new Set(),sourceItems=Object.fromEntries(t.items.map(i=>[i.sourceRow,i]));
  for(const [anchor,sourceRows]of Object.entries(t.mergedNotes||{})){const notes=[];if(t.id==='quote_maintenance')for(const i of q.items){covered.add(i.id);if(i.note)notes.push(i.note);}for(const r of sourceRows){const src=sourceItems[r];if(src){const index=t.groups.find(g=>g.id===src.group).rows.indexOf(r),i=grouped[src.group][index];if(i){covered.add(i.id);if(i.note)notes.push(i.note);}}}const a=moveRef(anchor,shift),content=[...new Set(notes)].join('\n');put(a,content);fit(a,content);}
  for(const i of q.items)if(!covered.has(i.id)){const a='G'+positions[i.id];put(a,i.note);fit(a,i.note);}
  if(t.totals){
    const [before,tax,total]=t.totals.map(shift),rate=amounts.vatGroups[0].rate;
    put('F'+before,amounts.beforeVat,'SUM('+Object.values(positions).map(r=>'F'+r).join(',')+')');
    put('C'+tax,split?'Tổng VAT':'VAT '+rate+'%');
    put('F'+tax,amounts.vat,split?'SUM('+amounts.vatGroups.map(b=>'F'+(b.row+1)).join(',')+')':`ROUND(F${before}*${rate}/100,0)`);
    put('F'+total,amounts.total,`SUM(F${before}:F${tax})`);
  }
  t.noteRows.forEach((r,index)=>{let note=q.notes[index]||'';if(t.priceBasis==='inclusive'&&index===0)note+='\nPhương án chốt dùng để lập hợp đồng: '+q.groups[q.selectedGroup];if(t.id==='quote_maintenance'&&index===3)note='_'+q.warrantyText;const a='A'+shift(r);put(a,note);fit(a,note);});
  parts[t.sheetPath]=serialize(doc);if(Object.keys(wrapped).length)parts['xl/styles.xml']=serialize(styles);
  const wb=parse(parts['xl/workbook.xml']);for(const n of all(wb,S,'definedName'))n.textContent=shiftFormula(n.textContent);
  if(inserts.length){const names=one(wb.documentElement,S,'definedNames');if(names&&!children(names,S,'definedName').some(n=>n.getAttribute('name')==='_xlnm.Print_Titles'))add(names,S,'definedName',{name:'_xlnm.Print_Titles',localSheetId:0},"'"+t.sheet.replaceAll("'","''")+"'!$1:$19");for(const name of Object.keys(parts).filter(n=>/^xl\/drawings\/drawing\d+\.xml$/.test(n))){const drawing=parse(parts[name]);for(const node of Array.from(drawing.getElementsByTagName('*')))if(node.localName==='row'&&/^\d+$/.test(node.textContent))node.textContent=String(shift(Number(node.textContent)+1)-1);parts[name]=serialize(drawing);}}
  cleanQuoteWorkbook(parts,wb);
  parts['xl/workbook.xml']=serialize(wb);return pack(parts);
}
const pText=p=>all(p,W,'t').map(t=>t.textContent).join('');
function setP(p,value){let ts=all(p,W,'t');if(!ts.length){const r=one(p,W,'r')||add(p,W,'r');ts=[add(r,W,'t')];}for(const t of ts)t.textContent='';for(const r of all(p,W,'r'))for(const n of elements(r))if(n.localName==='br'||n.localName==='tab')remove(n);const [first,...rest]=String(value).split('\n');ts[0].setAttribute('xml:space','preserve');ts[0].textContent=first;const parent=ts[0].parentNode,next=ts[0].nextSibling;for(const line of rest){const br=p.ownerDocument.createElementNS(W,'w:br'),text=p.ownerDocument.createElementNS(W,'w:t');text.setAttribute('xml:space','preserve');text.textContent=line;parent.insertBefore(br,next);parent.insertBefore(text,next);}}
function replaceText(p,old,value){const nodes=all(p,W,'t'),full=nodes.map(n=>n.textContent).join(''),positions=[];let from=0,index;while((index=full.indexOf(old,from))!==-1){positions.push(index);from=index+old.length;}for(const start of positions.reverse()){let offset=0,inserted=false;for(const n of nodes){const v=n.textContent,a=offset,b=offset+v.length;offset=b;if(b<=start||a>=start+old.length)continue;n.textContent=v.slice(0,Math.max(0,start-a))+(inserted?'':value)+(start+old.length<b?v.slice(start+old.length-a):'');n.setAttribute('xml:space','preserve');inserted=true;}}}
function setCell(tc,value){let ps=children(tc,W,'p');if(!ps.length)ps=[add(tc,W,'p')];setP(ps[0],value);for(const p of ps.slice(1))setP(p,'');}
function fitNumber(tc,value,bodyWidth){const cellProps=one(tc,W,'tcPr');if(!cellProps)return;const noWrap=one(cellProps,W,'noWrap')||add(cellProps,W,'noWrap');noWrap.setAttributeNS(W,'w:val','1');const width=one(cellProps,W,'tcW');if(!width)return;const raw=Number(width.getAttribute('w:w')),available=(width.getAttribute('w:type')==='pct'?bodyWidth*raw/5000:raw/20)-10.8;if(available<=0)return;const weight=Array.from(String(value)).reduce((s,c)=>s+(/[0-9]/.test(c)?.5:/[.,]/.test(c)?.25:.6),0);for(const run of all(tc,W,'r')){let props=one(run,W,'rPr');if(!props){props=tc.ownerDocument.createElementNS(W,'w:rPr');run.insertBefore(props,run.firstChild);}const original=Number(one(props,W,'sz')?.getAttribute('w:val')||26)/2,size=Math.max(9,Math.min(original,Math.floor(available*.82/Math.max(1,weight)*2)/2));if(size<original){const sz=one(props,W,'sz')||add(props,W,'sz');sz.setAttributeNS(W,'w:val',size*2);const cs=one(props,W,'szCs');if(cs)cs.setAttributeNS(W,'w:val',size*2);}}}
function exportContract(base,c,q,qt,ct){
  requireContractExport(c,q,qt);const parts=templateParts(base,ct),doc=parse(parts['word/document.xml']),root=doc.documentElement,paras=all(root,W,'p'),amounts=calculate(q,qt,true),cust=c.customer,[year,month,day]=c.date.split('-'),dateText=v=>v.split('-').reverse().join('/'),put=(n,v)=>setP(paras[n],v);
  const intro=`Bên A đồng ý thuê Bên B cung cấp dịch vụ ${c.serviceName.toLowerCase()} tại địa chỉ: ${c.siteAddress}. Khối lượng và giá trị theo bảng tại Điều 2, căn cứ báo giá ${q.number} ngày ${dateText(q.date)}.`;
  let mapping;
  if(ct.id==='contract_inno'){
    mapping={4:c.serviceName.toUpperCase(),5:'Số: '+c.number,10:`Hôm nay, ngày ${day} tháng ${month} năm ${year}, hai bên gồm:`,11:'BÊN SỬ DỤNG DỊCH VỤ (BÊN A): '+cust.name,12:'Đại diện: '+cust.representative,13:'Chức vụ: '+cust.role,15:'Số tài khoản: '+cust.bankAccount,16:'Tại: '+cust.bankName,17:'Đầu mối tại công trình: '+c.contactName+' – Điện thoại: '+c.contactPhone+'.',30:intro,86:'Bằng chữ: '+numberWords(amounts.total)+'.',87:c.warrantyText,88:`Số lượng tính theo thực tế thi công. Đơn giá và VAT theo báo giá ${q.number} ngày ${dateText(q.date)}; địa chỉ thi công áp dụng theo Điều 1 của Hợp đồng này.`,94:'ĐIỀU 4. THỰC HIỆN DỊCH VỤ:',95:`Thời gian thi công: từ ngày ${dateText(c.startDate)} đến ngày ${dateText(c.endDate)} theo lịch hai bên thống nhất. Khung giờ thi công: ${c.workingHours} Bên B sắp xếp và thông báo lịch cho ${c.contactName} (${c.contactPhone}) trước ít nhất 01 ngày để phối hợp thủ tục thi công và ra vào cổng.`,114:'- '+c.warrantyText,133:'ĐẠI DIỆN BÊN A\n'+cust.role.toUpperCase(),135:cust.representative};
    for(const [old,value]of [['180/45E Nguyễn Hữu Cảnh, phường Thạnh Mỹ Tây, Thành phố Hồ Chí Minh, Việt Nam.',cust.address],['0313980406',cust.taxId],['0389989652',cust.phone],['thietkenka2019@gmail.com',cust.email]])replaceText(paras[14],old,value);
    for(const n of [107,111]){replaceText(paras[n],'Chị Dung',c.contactName);replaceText(paras[n],'0967499092',c.contactPhone);replaceText(paras[n],'tại hai căn hộ','tại công trình');}
    replaceText(paras[41],'ngoài phạm vi vệ sinh như bơm gas, sửa chữa, thay vật tư hoặc linh kiện','ngoài phạm vi công việc quy định tại Điều 1');for(const n of [42,113,119])replaceText(paras[n],'dịch vụ vệ sinh','dịch vụ');replaceText(paras[96],'nội dung vệ sinh','nội dung công việc');
  }else mapping={5:c.serviceName.toUpperCase(),7:'Số: '+c.number,12:`Hôm nay, ngày ${day} tháng ${month} năm ${year}, chúng tôi gồm:`,13:'BÊN A: '+cust.name,14:'Đại diện: '+cust.representative,15:'Chức vụ: '+cust.role,16:'Điện thoại: '+cust.phone,17:'Địa chỉ: '+cust.address,18:cust.taxId?'Mã số thuế: '+cust.taxId:'',29:intro,31:c.serviceName+': '+c.frequency+'.',32:`Thời gian thực hiện: từ ${dateText(c.startDate)} đến ${dateText(c.endDate)}. ${c.deadline}.`,33:'Khung giờ thực hiện: '+c.workingHours,94:c.warrantyText,111:'- '+c.warrantyText,127:'Đại Diện Bên A\n'+cust.role,133:cust.representative};
  for(const [n,value]of Object.entries(mapping))put(Number(n),value);
  const scopeNodes=ct.scopeParagraphs.map(i=>paras[i]),parent=scopeNodes[0].parentNode,prototype=scopeNodes[0].cloneNode(true),next=scopeNodes.at(-1).nextSibling;scopeNodes.forEach(remove);for(const line of c.scope.split(/\r?\n/).map(s=>s.trim().replace(/^[*-]\s+/, '')).filter(Boolean)){const node=prototype.cloneNode(true);setP(node,line);parent.insertBefore(node,next);}
  const section=all(root,W,'sectPr').at(-1),pageSize=section&&one(section,W,'pgSz'),margins=section&&one(section,W,'pgMar'),bodyWidth=(Number(pageSize?.getAttribute('w:w')||11906)-Number(margins?.getAttribute('w:left')||1440)-Number(margins?.getAttribute('w:right')||1440))/20;
  const table=all(root,W,'tbl')[ct.tableIndex],tableRows=children(table,W,'tr'),prototypes=tableRows.slice(1,1+ct.itemRows),insertion=tableRows[1+ct.itemRows];prototypes.forEach(remove);
  for(const [index,item]of amounts.selectedItems.entries()){const row=prototypes[Math.min(index,prototypes.length-1)].cloneNode(true),cells=children(row,W,'tc'),net=qt.priceBasis==='inclusive'?item.net:item.amount,unit=qt.priceBasis==='inclusive'?new Decimal(net).div(item.quantity):new Decimal(item.unitPrice),price=unit.isInteger()?money(unit.toNumber()):(()=>{const [whole,fraction]=unit.toDecimalPlaces(8).toFixed().split('.');return money(Number(whole))+(fraction?','+fraction:'');})();const fields=[String(index+1),item.description,item.unit,String(item.quantity),price,money(net),item.note];cells.forEach((cell,i)=>{for(const merge of all(cell,W,'vMerge'))remove(merge);setCell(cell,fields[i]??'');if([3,4,5].includes(i))fitNumber(cell,fields[i],bodyWidth);});table.insertBefore(row,insertion);}
  const totals=children(table,W,'tr').slice(1+amounts.selectedItems.length);
  function contractTotal(row,label,value){
    const cells=children(row,W,'tc').filter(c=>pText(c).trim());
    if(cells.length>=2){
      setCell(cells[0],label);
      setCell(cells.at(-1),money(value));
    }
  }
  contractTotal(totals[0],'Cộng trước thuế',amounts.beforeVat);
  const rates=[...new Set(amounts.selectedItems.map(i=>i.rate))];
  for(const rate of rates){
    const row=totals[1].cloneNode(true);
    const tax=qt.priceBasis==='inclusive'
      ?amounts.selectedItems.filter(i=>i.rate===rate).reduce((s,i)=>s+i.tax,0)
      :amounts.vatGroups.filter(b=>b.rate===rate).reduce((s,b)=>s+b.tax,0);
    contractTotal(row,'VAT '+rate+'%',tax);
    table.insertBefore(row,totals[1]);
  }
  remove(totals[1]);
  contractTotal(totals[2],'Tổng cộng sau thuế',amounts.total);
  parts['word/document.xml']=serialize(doc);return pack(parts);
}
function findSoffice(settings={}){
  const candidates=[settings.libreOfficePath];
  const windows=process.platform==='win32';
  const names=windows?['soffice.exe','libreoffice.exe']:['soffice','libreoffice'];
  for(const folder of (process.env.PATH||'').split(path.delimiter).filter(Boolean)){
    for(const name of names)candidates.push(path.join(folder,name));
  }
  if(process.platform==='darwin'){
    for(const folder of ['/Applications',path.join(os.homedir(),'Applications')]){
      candidates.push(path.join(folder,'LibreOffice.app','Contents','MacOS','soffice'));
    }
  }
  if(windows){
    for(const key of ['ProgramFiles','ProgramFiles(x86)','LOCALAPPDATA']){
      if(process.env[key])candidates.push(path.join(process.env[key],'LibreOffice/program/soffice.exe'));
    }
  }
  return candidates.find(candidate=>{
    if(!candidate)return false;
    try{
      if(!fs.statSync(candidate).isFile())return false;
      fs.accessSync(candidate,fs.constants.X_OK);
      return true;
    }catch{return false;}
  })||null;
}
let officeQueue=Promise.resolve();
function convertPdf(base,content,suffix,settings={}){const task=officeQueue.then(async()=>{const office=findSoffice(settings);if(!office)throw new AppError('Để xuất PDF trong Thợ Việt, hãy cài LibreOffice hoặc chọn đường dẫn soffice trong Cài đặt & dữ liệu. Bạn cũng có thể tải tệp Excel/Word rồi lưu dưới dạng PDF trong ứng dụng Office.',503);const dir=fs.mkdtempSync(path.join(os.tmpdir(),'thoviet-pdf-'));try{const source=path.join(dir,'document'+suffix),target=path.join(dir,'document.pdf');fs.writeFileSync(source,content);try{await promisify(execFile)(office,['-env:UserInstallation='+pathToFileURL(path.join(dir,'profile')).href,'--headless','--convert-to','pdf','--outdir',dir,source],{timeout:150000,maxBuffer:4*1024*1024,windowsHide:true});}catch(error){if(!fs.existsSync(target))throw new AppError(error.killed?'LibreOffice chưa phản hồi. Kiểm tra hộp thoại đang chờ rồi thử lại.':'Không xuất được PDF. Kiểm tra đường dẫn LibreOffice trong Cài đặt.',503);}if(!fs.existsSync(target))throw new AppError('LibreOffice không tạo được PDF.',503);const data=fs.readFileSync(target);if(data.subarray(0,5).toString()!=='%PDF-')throw new AppError('Tệp PDF không hợp lệ.',503);return data;}finally{fs.rmSync(dir,{recursive:true,force:true});}});officeQueue=task.catch(()=>{});return task;}
module.exports={S,W,elements,all,children,one,parse,serialize,add,pText,pack,wrap,exportQuote,exportContract,findSoffice,convertPdf};
