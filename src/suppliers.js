'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {AppError,object,text,uid,now}=require('./domain');
const MAX_IMAGE_BYTES=5*1024*1024;
const slots=['front','back'];
const mimeExtensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
function validate(value,original=null){
  const v=object(value),name=text(v.name,180),vatStatus=v.vatStatus??'noVat';
  if(!name)throw new AppError('Nhập tên công ty, cửa hàng hoặc nhà cung cấp.');
  if(!['noVat','vat','unknown'].includes(vatStatus))throw new AppError('Tình trạng cung cấp hóa đơn VAT không hợp lệ.');
  if(!Array.isArray(v.bankAccounts??[])||(v.bankAccounts??[]).length>30)throw new AppError('Tài khoản ngân hàng cần là danh sách, tối đa 30 dòng.');
  const bankAccounts=(v.bankAccounts??[]).map(value=>{
    const v=object(value),account={accountNumber:text(v.accountNumber??'',180),bankName:text(v.bankName??'',180),holderName:text(v.holderName??'',180)};
    if(!account.accountNumber)throw new AppError('Nhập số tài khoản hoặc xóa dòng tài khoản còn trống.');return account;
  });
  const defaultBankAccount=v.defaultBankAccount??0;
  if(!Number.isInteger(defaultBankAccount)||defaultBankAccount<0||(bankAccounts.length?defaultBankAccount>=bankAccounts.length:defaultBankAccount!==0))throw new AppError('Tài khoản mặc định không hợp lệ.');
  return {id:original?.id||uid(),version:original?original.version+1:1,name,address:text(v.address??'',600),phone:text(v.phone??'',180),contactName:text(v.contactName??'',180),taxId:text(v.taxId??'',180),vatStatus,bankAccounts,defaultBankAccount,notes:text(v.notes??'',3000),createdAt:original?.createdAt||now(),updatedAt:now()};
}
function inspect(data,name=''){
  if(typeof data!=='string'||!data||data.length>Math.ceil(MAX_IMAGE_BYTES/3)*4||data.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(data))throw new AppError('Ảnh CCCD cần là JPG, PNG hoặc WebP, tối đa 5 MB mỗi mặt.');
  const bytes=Buffer.from(data,'base64');
  if(bytes.toString('base64')!==data||!bytes.length||bytes.length>MAX_IMAGE_BYTES)throw new AppError('Ảnh CCCD không hợp lệ hoặc vượt 5 MB.');
  let mimeType;
  if(bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.lastIndexOf(Buffer.from([255,217]))>=3)mimeType='image/jpeg';
  else if(bytes.length>=45&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.readUInt32BE(8)===13&&bytes.toString('ascii',12,16)==='IHDR'&&bytes.toString('ascii',bytes.length-8,bytes.length-4)==='IEND'){
    const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
    if(!width||!height||width>20000||height>20000||width*height>80000000)throw new AppError('Kích thước ảnh CCCD quá lớn hoặc không hợp lệ.');
    mimeType='image/png';
  }else if(bytes.length>=20&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.readUInt32LE(4)+8===bytes.length&&bytes.toString('ascii',8,12)==='WEBP'&&['VP8 ','VP8L','VP8X'].includes(bytes.toString('ascii',12,16)))mimeType='image/webp';
  else throw new AppError('Chỉ nhận ảnh JPG, PNG hoặc WebP có nội dung đúng định dạng.');
  const hash=crypto.createHash('sha256').update(bytes).digest('hex');
  return {bytes,metadata:{hash,mimeType,size:bytes.length,name:text(name||('CCCD.'+mimeExtensions[mimeType]),180).split(/[\\/]/).at(-1)}};
}
function imageStore(dataDir){
  const directory=path.join(dataDir,'supplier-images');
  function imagePath(hash){if(typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))throw new AppError('Mã ảnh CCCD không hợp lệ.');return path.join(directory,hash);}
  function read(metadata){
    const file=imagePath(object(metadata).hash);
    if(!fs.existsSync(file))throw new AppError('Thiếu ảnh CCCD. Dùng bản Sao lưu JSON có ảnh hoặc khôi phục thư mục data/supplier-images.',503);
    if(fs.statSync(file).size>MAX_IMAGE_BYTES)throw new AppError('Ảnh CCCD đã lưu vượt kích thước cho phép.',503);
    const bytes=fs.readFileSync(file),checked=inspect(bytes.toString('base64'),metadata.name);
    if(checked.metadata.hash!==metadata.hash||checked.metadata.mimeType!==metadata.mimeType||checked.metadata.size!==metadata.size)throw new AppError('Ảnh CCCD không khớp hồ sơ đã lưu.',503);
    return checked;
  }
  function prepare(incoming,original={},restore=false){
    if(incoming===undefined)return {images:{...original},pending:[]};
    const values=object(incoming),images={},pending=[];
    if(Object.keys(values).some(k=>!slots.includes(k)))throw new AppError('Ảnh CCCD chỉ có mặt trước và mặt sau.');
    for(const slot of slots){
      if(values[slot]===undefined){if(original[slot])images[slot]=original[slot];continue;}
      if(values[slot]===null)continue;
      const value=object(values[slot]);let image;
      if(value.data!==undefined){
        image=inspect(value.data,value.name);
        for(const key of ['hash','mimeType','size'])if(value[key]!==undefined&&value[key]!==image.metadata[key])throw new AppError('Thông tin ảnh CCCD không khớp nội dung tệp.');
      }else if(restore)image=read(value);
      else if(original[slot]&&value.hash===original[slot].hash){images[slot]=original[slot];continue;}
      else throw new AppError('Chọn tệp ảnh CCCD để tải lên.');
      images[slot]=image.metadata;pending.push(image);
    }
    return {images,pending};
  }
  function write(pending){
    for(const {bytes,metadata}of pending){
      const file=imagePath(metadata.hash);fs.mkdirSync(directory,{recursive:true});
      if(fs.existsSync(file)){if(!fs.readFileSync(file).equals(bytes))throw new AppError('Ảnh CCCD đã lưu bị thay đổi. Kiểm tra bản sao lưu.',503);}
      else fs.writeFileSync(file,bytes,{flag:'wx',mode:0o600});
    }
  }
  function backup(supplier){return {...supplier,identityImages:Object.fromEntries(Object.entries(supplier.identityImages??{}).map(([slot,metadata])=>[slot,{...metadata,data:read(metadata).bytes.toString('base64')}]))};}
  return {prepare,write,read,backup};
}
module.exports={validate,imageStore,inspect,MAX_IMAGE_BYTES,mimeExtensions};
