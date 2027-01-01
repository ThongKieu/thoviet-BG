'use strict';
const {AppError,object,text,validDate,today,uid,now,clone}=require('./domain');
const DAY=86400000;
const stamp=date=>new Date(validDate(date)+'T00:00:00Z').getTime();
function addMonths(date,months){
  const start=new Date(stamp(date)),day=start.getUTCDate();
  start.setUTCDate(1);start.setUTCMonth(start.getUTCMonth()+months);
  const last=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
  start.setUTCDate(Math.min(day,last));return validDate(start.toISOString().slice(0,10));
}
function count(value,label,max){
  if(!['string','number'].includes(typeof value)||!/^[0-9]+$/.test(String(value))||!Number.isInteger(Number(value))||Number(value)<1||Number(value)>max)throw new AppError(label+' phải là số nguyên từ 1 đến '+max+'.');
  return Number(value);
}
function history(value=[],asOf=today()){
  if(!Array.isArray(value)||value.length>1000)throw new AppError('Lịch sử vệ sinh cần là danh sách, tối đa 1.000 lần.');
  let previous='';
  return value.map(value=>{
    const v=object(value),date=validDate(v.date),scheduledDate=validDate(v.scheduledDate),nextServiceDate=validDate(v.nextServiceDate);
    if(date>asOf||date<=previous||nextServiceDate<=date)throw new AppError('Ngày trong lịch sử vệ sinh không hợp lệ.');
    previous=date;return {date,scheduledDate,nextServiceDate,notes:text(v.notes??'',2000)};
  });
}
function validate(value,original=null,asOf=today()){
  validDate(asOf);const v=object(value),customerId=text(v.customerId,32);
  if(!/^[a-f0-9]{32}$/.test(customerId))throw new AppError('Chọn khách hàng cho lịch vệ sinh.');
  const result={id:original?.id||uid(),version:original?original.version+1:1,customerId,
    siteName:text(v.siteName,180),address:text(v.address,1000),contactName:text(v.contactName??'',180),phone:text(v.phone??'',180),
    addressSource:v.addressSource??'manual',workSiteId:text(v.workSiteId??'',32),contractId:text(v.contractId??'',32),addressSourceLabel:text(v.addressSourceLabel??'',200),
    machineCount:count(v.machineCount,'Số máy',10000),intervalMonths:count(v.intervalMonths,'Chu kỳ tháng',60),
    lastServiceDate:v.lastServiceDate?validDate(v.lastServiceDate):'',nextServiceDate:validDate(v.nextServiceDate),status:v.status??'active',
    notes:text(v.notes??'',3000),history:history(original?.history??v.history??[],asOf),createdAt:original?.createdAt||now(),updatedAt:now()};
  if(!result.siteName||!result.address)throw new AppError('Nhập công trình/khu vực và địa chỉ vệ sinh máy lạnh.');
  if(!['manual','workSite','contract'].includes(result.addressSource)||(result.addressSource==='workSite'&&!/^[a-f0-9]{32}$/.test(result.workSiteId))||(result.addressSource==='contract'&&!/^[a-f0-9]{32}$/.test(result.contractId)))throw new AppError('Nguồn địa chỉ thi công không hợp lệ.');
  if(result.addressSource!=='workSite')result.workSiteId='';
  if(result.addressSource!=='contract')result.contractId='';
  if(result.addressSource==='manual')result.addressSourceLabel='';
  if(!['active','paused'].includes(result.status))throw new AppError('Trạng thái lịch vệ sinh không hợp lệ.');
  if(result.lastServiceDate&&(result.lastServiceDate>asOf||result.nextServiceDate<=result.lastServiceDate))throw new AppError('Ngày đã vệ sinh không được ở tương lai; ngày hẹn tiếp theo phải sau lần vệ sinh gần nhất.');
  if(result.history.length&&(!result.lastServiceDate||result.lastServiceDate<result.history.at(-1).date))throw new AppError('Lần vệ sinh gần nhất không được trước lịch sử đã ghi nhận.');
  return result;
}
function resolveAddress(value,db,original=null){
  const v=object(value),source=v.addressSource??original?.addressSource??'manual';
  const workSiteId=v.workSiteId??original?.workSiteId??'',contractId=v.contractId??original?.contractId??'';
  const manual=()=>({...v,addressSource:'manual',workSiteId:'',contractId:'',addressSourceLabel:''});
  if(source==='manual')return manual();
  if(!['workSite','contract'].includes(source))throw new AppError('Chọn nguồn địa chỉ thi công hợp lệ.');
  const same=original&&original.customerId===v.customerId&&original.addressSource===source&&(source==='workSite'?original.workSiteId===workSiteId:original.contractId===contractId);
  if(same&&v.refreshAddressSource!==true){
    if(v.address!==original.address)return manual();
    return {...v,addressSource:source,workSiteId,contractId,addressSourceLabel:original.addressSourceLabel??''};
  }
  const customer=db.customers.find(c=>c.id===v.customerId);if(!customer)throw new AppError('Không tìm thấy khách hàng đã chọn.',404);
  if(source==='workSite'){
    const site=customer.workSites?.find(s=>s.id===workSiteId);if(!site)throw new AppError('Địa chỉ thi công không thuộc khách hàng hoặc đã bị xóa.');
    return {...v,addressSource:source,workSiteId,contractId:'',addressSourceLabel:site.name||'Địa chỉ thi công đã lưu',siteName:v.siteName||site.name||'Vệ sinh máy lạnh',address:site.address,contactName:v.contactName??(site.contactName||customer.contactName||''),phone:v.phone??(site.phone||customer.phone||'')};
  }
  const contract=db.contracts.find(c=>c.id===contractId),quote=contract&&db.quotes.find(q=>q.id===contract.quoteId);
  if(!contract||quote?.customerId!==customer.id||contract.status==='cancelled'||!contract.siteAddress)throw new AppError('Chọn hợp đồng của đúng khách hàng, có địa chỉ thi công và chưa hủy.');
  return {...v,addressSource:source,workSiteId:'',contractId,addressSourceLabel:'Hợp đồng '+contract.number,siteName:v.siteName||(contract.serviceName||'Vệ sinh máy lạnh').slice(0,180),address:contract.siteAddress,contactName:v.contactName??(contract.contactName||customer.contactName||''),phone:v.phone??(contract.contactPhone||customer.phone||'')};
}
function enrich(plan,asOf=today()){
  const daysUntil=Math.round((stamp(plan.nextServiceDate)-stamp(asOf))/DAY);
  const reminderDate=new Date(stamp(plan.nextServiceDate)-7*DAY).toISOString().slice(0,10);
  const dueStatus=plan.status==='paused'?'paused':daysUntil<0?'overdue':daysUntil===0?'today':daysUntil<=7?'upcoming':'scheduled';
  return {...plan,daysUntil,reminderDate,dueStatus,needsReminder:plan.status==='active'&&daysUntil<=7};
}
function state(plans,asOf=today()){
  const maintenancePlans=plans.map(plan=>enrich(plan,asOf));
  return {maintenancePlans,maintenanceReminders:{asOf,attention:maintenancePlans.filter(p=>p.needsReminder).length,overdue:maintenancePlans.filter(p=>p.dueStatus==='overdue').length,upcoming:maintenancePlans.filter(p=>['today','upcoming'].includes(p.dueStatus)).length}};
}
function complete(plan,value,asOf=today()){
  const v=object(value),date=validDate(v.date||asOf);
  if(plan.status!=='active')throw new AppError('Mở lại lịch đang tạm dừng trước khi ghi nhận vệ sinh.');
  if(date>asOf||(plan.lastServiceDate&&date<=plan.lastServiceDate))throw new AppError('Ngày hoàn thành phải sau lần vệ sinh gần nhất và không được ở tương lai.');
  if((plan.history??[]).length>=1000)throw new AppError('Lịch này đã có 1.000 lần vệ sinh. Tạo lịch mới để tiếp tục theo dõi.');
  const nextServiceDate=v.nextServiceDate||addMonths(date,plan.intervalMonths);
  const result=validate({...plan,lastServiceDate:date,nextServiceDate},plan,asOf);
  result.history=[...clone(plan.history??[]),{date,scheduledDate:plan.nextServiceDate,nextServiceDate:result.nextServiceDate,notes:text(v.notes??'',2000)}];
  return result;
}
module.exports={addMonths,validate,resolveAddress,enrich,state,complete};
