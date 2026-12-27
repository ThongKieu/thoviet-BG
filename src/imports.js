'use strict';
const X=require('xlsx');
const {unzipSync}=require('fflate');
const D=require('./domain'),N=require('./documents');
const fail=message=>{throw new D.AppError(message);};
const normal=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9]/g,'');
function unpack(bytes,word){
  let size=0,count=0;
  const parts=unzipSync(bytes,{filter:e=>{
    size+=e.originalSize;
    if(++count>2000||size>32000000||/vbaProject|activeX|embeddings|^\/|\.\.\//i.test(e.name))fail('Mẫu quá lớn hoặc chứa đối tượng nhúng không hỗ trợ.');
    return word;
  }});
  return parts;
}
function excel(bytes,template,name){
  if(bytes[0]===80)unpack(bytes,false);
  else if(bytes.readUInt32LE(0)!==0xe011cfd0)fail('Cần tệp Excel XLS hoặc XLSX.');
  const book=X.read(bytes,{type:'buffer',sheetRows:1001,cellHTML:false,cellText:false});
  for(const sheet of book.SheetNames){
    const ws=book.Sheets[sheet];
    if(!ws?.['!ref'])continue;
    const range=X.utils.decode_range(ws['!fullref']||ws['!ref']);
    const rows=X.utils.sheet_to_json(ws,{header:1,range:{s:{r:0,c:0},e:{r:Math.min(range.e.r,1000),c:Math.min(range.e.c,99)}}});
    let cols;
    const start=rows.findIndex(row=>{
      const col=re=>row.findIndex(x=>re.test(normal(x)));
      cols={description:col(/^(ten|noidung|hangmuc|diengiai|mota|sanpham|congviec)/),unit:col(/^(dvt|donvi)/),quantity:col(/^(soluong|sl$|khoiluong)/),price:col(/^dongia/),note:col(/^ghichu/),tax:col(/^(vat|thuesuat|thuegtgt)/)};
      return Math.min(cols.description,cols.quantity,cols.price)>=0;
    });
    if(start<0)continue;
    if(rows[1000]?.some(x=>x!=null))fail("Tách bảng báo giá dưới 1.001 dòng.");
    const items=[],titles=[],pending=[];
    const leak=normal(rows[start+1]?.[cols.description]).includes('nenthuxi')&&rows[start+4]?.[0]==='A'&&rows[start+7]?.[0]==='B';
    let group=0,skipped=0;
    const num=v=>typeof v==='number'?v:Number(String(v??'').trim().replace(/^[0-9]{1,3}([.,][0-9]{3})+$/,s=>s.replace(/[.,]/g,'')).replace(',','.'));
    for(const r of rows.slice(start+1)){
      const desc=String(r[cols.description]??'').trim();
      const label=r.filter(x=>typeof x==='string').join(' ').trim();
      const tax=label.match(/^(?:VAT|thuế(?: GTGT)?)\s*([0-9]+(?:[.,]\d+)?)\s*%/i);
      if(tax&&r[cols.quantity]==null){
        for(const i of pending.splice(0))i.vatOverride=String(num(tax[1]));
        continue;
      }
      if(/^[IVX]+[.)]\s*/i.test(desc)&&!r[cols.quantity]){
        titles.push(desc);group=titles.length-1;pending.length=0;continue;
      }
      if(!desc||/^(cộng|tổng|vat\b|thuế\b)/i.test(desc))continue;
      const quantity=num(r[cols.quantity]),price=num(r[cols.price]);
      if(!(quantity>0&&Number.isFinite(quantity)&&price>=0&&Number.isFinite(price))||r[cols.price]==null||r[cols.price]===''){
        if(typeof r[cols.price]==='number'||typeof r[cols.quantity]==='number')skipped++;
        continue;
      }
      const item={id:D.uid(),description:desc,quantity:String(quantity),unit:String(r[cols.unit]??''),unitPrice:String(Math.round(price)),note:String(r[cols.note]??''),group};
      const vat=r[cols.tax];
      if(vat!=null&&vat!==''){
        let rate=num(String(vat).replace('%',''));
        if(rate>0&&rate<1)rate*=100;
        item.vatOverride=String(rate);
      }else pending.push(item);
      items.push(item);
    }
    if(!items.length)continue;
    const t=template(leak?'quote_leak':titles.length===2?'quote_maintenance':'quote_510','quote');
    const q=D.newQuote(t,'Mẫu');
    q.subject=name;q.notes=q.notes.map(()=>'');q.warrantyText='';
    if(titles.length===2)t.groups.forEach((g,i)=>q.groups[g.id]=titles[i]);
    q.items=items.map((i,index)=>{
      if(leak){
        const match=i.note.match(/(\d+)\s*%\s*VAT/i);
        return {...i,group:t.items[index]?.group,vatRate:match?.[1]??null};
      }
      return {...i,group:(t.groups[i.group]||t.groups[0]).id};
    });
    return {quote:D.validateQuote(q,t),sheet,skipped,flattened:titles.length>2};
  }
  fail('Không tìm thấy bảng có tiêu đề Tên sản phẩm hoặc Nội dung, Số lượng, Đơn giá và ít nhất một dòng có giá. Hãy lưu lại công thức bằng Excel.');
}
const date=s=>s.split('-').reverse().join('/');
function fields(c,a){
  const u=c.customer;
  return {so_hd:c.number,ngay:date(c.date),so_bg:c.quoteNumber,khach_hang:u.name,dia_chi:u.address,mst:u.taxId,dai_dien:u.representative,chuc_vu:u.role,dien_thoai:c.contactPhone,email:u.email,lien_he:c.contactName,dich_vu:c.serviceName,cong_trinh:c.siteAddress,pham_vi:c.scope,bat_dau:date(c.startDate),ket_thuc:date(c.endDate),bao_hanh:c.warrantyText,truoc_thue:D.money(a.beforeVat),vat:D.money(a.vat),tong_tien:D.money(a.total),bang_chu:D.numberWords(a.total)};
}
const keys=Object.keys(fields({customer:{},date:'',startDate:'',endDate:''},{total:1}));
function word(bytes,values,mapping){
  const replacements=new Map(),matched=new Set();
  for(const [key,raw] of Object.entries(mapping||{})){
    if(!keys.includes(key))fail('Trường thay thế không hợp lệ.');
    const literal=D.text(raw,500);
    if(!literal)continue;
    if(replacements.has(literal)||/[{}]/.test(literal))fail('Mỗi nội dung cũ chỉ được dùng một lần và không chứa ngoặc nhọn.');
    replacements.set(literal,key);
  }
  const literals=[...replacements.keys()].sort((a,b)=>b.length-a.length);
  const escape=s=>Array.from(s,c=>'\\^$.*+?()[]{}|'.includes(c)?'\\'+c:c).join('');
  const pattern=new RegExp(['\\{\\{([^{}]+)\\}\\}',...literals.map(escape)].join('|'),'g');
  const parts=unpack(bytes,true),found=new Set();
  if(!parts['word/document.xml']||!parts['[Content_Types].xml'])fail('Tệp không đúng định dạng DOCX.');
  for(const path of Object.keys(parts)){
    if(!/^word\/(document|header\d+|footer\d+)\.xml$/.test(path))continue;
    const doc=N.parse(parts[path]);
    for(const p of N.all(doc,N.W,'p')){
      const nodes=N.all(p,N.W,'t').filter(n=>{let a=n.parentNode;while(a&&a.localName!=='p')a=a.parentNode;return a===p;});
      let text='';
      const runs=nodes.map(n=>{const start=text.length;text+=n.textContent;return {n,start,end:text.length};});
      for(const m of [...text.matchAll(pattern)].reverse()){
        const key=m[1]?.trim()??replacements.get(m[0]);
        if(m[1]===undefined)matched.add(m[0]);
        if(!keys.includes(key))fail('Trường chưa hỗ trợ: '+key);
        found.add(key);
        if(!values&&m[1]!==undefined)continue;
        const end=m.index+m[0].length;
        for(const {n,start,end:stop} of runs){
          if(stop<=m.index||start>=end)continue;
          const s=n.textContent;
          n.textContent=s.slice(0,Math.max(0,m.index-start))+(start<=m.index?(values?values[key]:'{{'+key+'}}'):'')+s.slice(end-start);
          n.setAttribute('xml:space','preserve');
        }
      }
      if(values)for(const n of nodes){
        const lines=n.textContent.split(/\r?\n/);
        if(lines.length===1)continue;
        n.textContent=lines.shift();
        const next=n.nextSibling;
        for(const line of lines){
          n.parentNode.insertBefore(doc.createElementNS(N.W,'w:br'),next);
          const copy=n.cloneNode(false);copy.textContent=line;n.parentNode.insertBefore(copy,next);
        }
      }
    }
    if(values||literals.length)parts[path]=N.serialize(doc);
  }
  for(const literal of literals)if(!matched.has(literal))fail('Không tìm thấy nội dung trong Word: '+literal);
  if(!found.size)fail('Mẫu chưa có trường tự điền. Thay nội dung cần điền bằng {{so_hd}}, {{khach_hang}}, {{tong_tien}}… trong Word rồi nhập lại.');
  if(mapping)return {data:(literals.length?N.pack(parts):bytes).toString('base64'),tags:[...found]};
  return values?N.pack(parts):[...found];
}
function inspect(data,ext,template,name,mapping){
  try{
    const bytes=Buffer.from(data,'base64');
    if(!bytes.length||bytes.length>5*1024*1024)fail('Chọn tệp tối đa 5 MB.');
    if(ext==='docx')return mapping?word(bytes,null,D.object(mapping)):{tags:word(bytes)};
    if(['xls','xlsx'].includes(ext))return excel(bytes,template,name);
    fail('Chọn XLS, XLSX hoặc DOCX.');
  }catch(e){if(e instanceof D.AppError)throw e;fail('Không đọc được mẫu. Kiểm tra định dạng và mật khẩu bảo vệ tệp.');}
}
module.exports={inspect,word,fields,keys};
