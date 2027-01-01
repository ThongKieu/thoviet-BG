'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const D = require('./domain');
const Maintenance = require('./maintenance');
const Suppliers = require('./suppliers');
const Imports = require('./imports');
const { exportQuote, exportContract, findSoffice, convertPdf } = require('./documents');
const { exportReportDocx, exportReportsXlsx } = require('./reports');
const { AppError, clone, now, today, uid, validDate } = D;
const BASE = path.resolve(__dirname, '..');
const ID = /^[a-f0-9]{32}$/;
const initialData = () => ({ schemaVersion: 2, version: 1, quotes: [], contracts: [], reports: [], customers: [], maintenancePlans: [], suppliers: [], presets: [], wordForms: [], settings: { libreOfficePath: '' } });
const safeName = (s, ext) => String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').slice(0, 145) + ext;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.pdf': 'application/pdf', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
function createApplication({ base = BASE, dataDir = process.env.THOVIET_DATA_DIR || path.join(base, 'data'), exportDir = process.env.THOVIET_EXPORT_DIR || path.join(base, 'exports'), authUser = process.env.THOVIET_AUTH_USER || '', authPassword = process.env.THOVIET_AUTH_PASSWORD || '' } = {}) {
  if ((authUser || authPassword) && (!authUser || authPassword.length < 16 || authUser.includes(':'))) throw new AppError('Cấu hình THOVIET_AUTH_USER và THOVIET_AUTH_PASSWORD (ít nhất 16 ký tự); tên đăng nhập không chứa dấu hai chấm.');
  const credential = authUser ? Buffer.from(authUser + ':' + authPassword).toString('base64') : null;
  const credentialHash = credential ? crypto.createHash('sha256').update('Basic ' + credential).digest() : null;
  const catalog = JSON.parse(fs.readFileSync(path.join(base, 'templates/config.json'), 'utf8')), templates = Object.fromEntries(catalog.templates.map(t => [t.id, t])), token = crypto.randomBytes(32).toString('base64url');
  const database = path.join(dataDir, 'database.json');
  const supplierImages = Suppliers.imageStore(dataDir);
  function template(id, kind) { const t = templates[id]; if (!t || t.kind !== kind) throw new AppError('Không tìm thấy mẫu.', 404); return t; }
  function atomic(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = file + '.tmp', fd = fs.openSync(tmp, 'w'); try { fs.writeFileSync(fd, JSON.stringify(value, null, 2) + '\n', 'utf8'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } fs.renameSync(tmp, file); }
  function backup() { if (!fs.existsSync(database)) return; const dir = path.join(dataDir, 'backups'); fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(database, path.join(dir, 'database-' + Date.now() + '-' + uid().slice(0, 6) + '.json')); const names = fs.readdirSync(dir).filter(n => /^database-.*\.json$/.test(n)).sort(); for (const n of names.slice(0, -50)) fs.unlinkSync(path.join(dir, n)); }
  function save(db) { backup(); db.version = Number(db.version || 0) + 1; atomic(database, db); }
  function load() { if (!fs.existsSync(database)) atomic(database, initialData()); let db; try { db = JSON.parse(fs.readFileSync(database, 'utf8')); if (![1, 2].includes(db.schemaVersion) || !Array.isArray(db.quotes) || !Array.isArray(db.contracts) || (db.schemaVersion === 2 && !Array.isArray(db.reports))) throw Error(); } catch { throw new AppError('Không đọc được database.json. Khôi phục bản sao trong data/backups; dữ liệu lỗi sẽ không bị ghi đè.', 503); } if (db.schemaVersion === 1) { db.schemaVersion = 2; db.reports = []; save(db); } db.suppliers ??= []; if (!Array.isArray(db.suppliers)) throw new AppError('Danh sách nhà cung cấp trong dữ liệu không hợp lệ.',503); db.maintenancePlans ??= []; if (!Array.isArray(db.maintenancePlans)) throw new AppError('Danh sách lịch vệ sinh trong dữ liệu không hợp lệ.', 503); db.customers ??= []; if (!Array.isArray(db.customers)) throw new AppError('Danh sách khách hàng trong dữ liệu không hợp lệ.', 503); db.presets ??= []; db.wordForms ??= []; db.settings ??= { libreOfficePath: '' }; return db; }
  function find(db, kind, id) { if (!ID.test(id || '')) throw new AppError('Mã hồ sơ không hợp lệ.', 404); const item = db[kind].find(x => x.id === id); if (!item) throw new AppError('Không tìm thấy hồ sơ.', 404); return item; }
  const enrichQuote = q => ({ ...q, calculation: D.calculate(q, template(q.templateId, 'quote')) });
  function enrichContract(c, db) { const q = find(db, 'quotes', c.quoteId); return { ...c, quoteChanged: c.quoteFingerprint !== D.signature(q), calculation: D.calculate(q, template(q.templateId, 'quote')) }; }
  const enrichReport = r => ({ ...r, calculation: D.calculateReport(r) });
  function formPath(hash) {
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new AppError('Mã tệp không hợp lệ.');
    return path.join(dataDir, 'forms', hash + '.docx');
  }
  function storeWord(db, name, data, id = uid()) {
    if (!ID.test(id) || db.wordForms.some(t => t.id === id || t.name === name)) throw new AppError('Tên hoặc mã mẫu đã dùng.');
    const { tags } = Imports.inspect(data, 'docx');
    const bytes = Buffer.from(data, 'base64'), hash = crypto.createHash('sha256').update(bytes).digest('hex');
    fs.mkdirSync(path.join(dataDir, 'forms'), { recursive: true });
    const file = formPath(hash);
    if (!fs.existsSync(file)) fs.writeFileSync(file, bytes, { flag: 'wx' });
    const form = { id, name, hash, tags, kind: 'contract', custom: true, subtitle: tags.length + ' trường tự điền' };
    db.wordForms.push(form); return form;
  }
  const contractForm = (db, id) => db.wordForms.find(t => t.id === id) || template(id, 'contract');
  const priceCache = new Map();
  function listTotal(q) {
    const cached = priceCache.get(q.id);
    if (cached && cached.version === q.version && cached.updated === q.updatedAt) return cached.total;
    const total = enrichQuote(q).calculation.total;
    priceCache.set(q.id, { version: q.version, updated: q.updatedAt, total });
    return total;
  }
  function publicState(db, compact = false) {
    const office = findSoffice(db.settings);
    const quotes = db.quotes.map(q => {
      if (!compact) return enrichQuote(q);
      const { id, number, date, status, subject, templateId, customer, customerId, updatedAt } = q;
      return { id, number, date, status, subject, templateId, customer, customerId, updatedAt, calculation: { total: listTotal(q) } };
    });
    return {
      ...db, ...Maintenance.state(db.maintenancePlans), quotes, contracts: db.contracts.map(c => enrichContract(c, db)), reports: db.reports.map(enrichReport),
      templates: [...catalog.templates, ...db.wordForms], wordTags: Imports.keys, pdf: { available: !!office, engine: office ? 'LibreOffice' : 'Chưa cài LibreOffice' }, csrfToken: token, runtime: 'JavaScript / Node.js', deployment: { mode: credential ? 'server' : 'local' }
    };
  }
  function checkVersion(record, v) { if (record.version !== v.version) throw new AppError('Hồ sơ đã đổi ở cửa sổ khác. Tải lại trước khi lưu để tránh mất dữ liệu.', 409); }
  function checkCustomerLink(db, q) { if (q.customerId) find(db, 'customers', q.customerId); return q; }
  function unique(db, kind, record) { if (db[kind].some(r => r.id !== record.id && r.number.toLowerCase() === record.number.toLowerCase())) throw new AppError('Số hồ sơ này đã được sử dụng.'); if (kind === 'reports' && db.reports.some(r => r.id !== record.id && r.date === record.date)) throw new AppError('Ngày này đã có báo cáo chung của cả đội. Mở báo cáo hiện có để bổ sung.', 409); }
  function nextNumber(db, kind) { const prefix = (kind === 'quotes' ? 'BG' : 'HD') + '-' + today().replaceAll('-', '') + '-'; const used = new Set(db[kind].map(r => r.number.toUpperCase())); let i = 1; while (used.has(prefix + String(i).padStart(3, '0'))) i++; return prefix + String(i).padStart(3, '0'); }
  function addPreset(db, name, source, id = uid()) {
    name = D.text(name, 100);
    if (!name || db.presets.some(p => p.name.toLowerCase() === name.toLowerCase())) throw new AppError('Nhập tên mẫu mới, không trùng tên đã có.');
    const t = template(source.templateId, 'quote');
    const base = D.newQuote(t, 'Mẫu');
    const { subject, groups, selectedGroup, vatRate, notes, warrantyText, items } = source;
    const content = { subject, groups, selectedGroup, vatRate, notes, warrantyText, items };
    const validated = D.validateQuote({ ...base, ...content }, t);
    const preset = { id, name, templateId: t.id, content: Object.fromEntries(Object.keys(content).map(k => [k, validated[k]])) };
    db.presets.push(preset);
    return preset;
  }
  function appendQuotes(db, r, quotes) {
    if (r.status === 'finalized') throw new AppError('Báo cáo đã chốt. Mở lại bản nháp trước khi bổ sung.');
    const jobs = [...r.jobs];
    let reporter = r.reporter;
    for (const q of quotes) {
      if (jobs.some(j => j.quoteId === q.id && !j.contractId)) continue;
      const c = enrichQuote(q).calculation;
      const lines = c.selectedItems.map(i => i.description + ' — ' + i.quantity + ' ' + i.unit + ' × ' + D.money(i.unitPrice) + ' đ');
      const details = lines.join('\n');
      const header = 'Lập báo giá ' + q.number + ' · Giá trị ' + D.money(c.total) + ' đ' + (c.priceBasis === 'inclusive' ? ' · ' + q.groups[q.selectedGroup] : '');
      const workDone = header + '\n' + (details.length > 2500 ? details.slice(0, 2450) + '… (xem đầy đủ trong báo giá)' : details);
      reporter ||= q.sender.name;
      jobs.push(D.cleanJob({
        quoteId: q.id, reference: q.number, customer: q.customer.name, address: q.customer.address,
        site: 'Lập báo giá · ' + (q.subject || q.number), technicians: q.sender.name, workDone, status: 'completed', progress: 100
      }));
    }
    return jobs.length === r.jobs.length ? r : D.validateReport({ ...r, reporter, jobs }, r, db);
  }
  function importSnapshot(snapshot) {
    const pendingSupplierImages=[];
    D.object(snapshot); if (![1, 2].includes(snapshot.schemaVersion) || !Array.isArray(snapshot.quotes) || !Array.isArray(snapshot.contracts)) throw new AppError('JSON không đúng định dạng Thợ Việt.'); const db = initialData(), reports = snapshot.reports || []; if (!Array.isArray(reports) || snapshot.quotes.length + snapshot.contracts.length + reports.length > 10000) throw new AppError('Tệp vượt 10.000 hồ sơ hoặc thiếu danh sách báo cáo.');
    function identity(v, kind) { D.object(v); if (!ID.test(v.id || '') || db[kind].some(x => x.id === v.id)) throw new AppError('Mã hồ sơ không hợp lệ hoặc bị trùng.'); if (!Number.isSafeInteger(v.version) || v.version < 1) throw new AppError('Phiên bản hồ sơ không hợp lệ.'); }
    if (!Array.isArray(snapshot.presets ?? [])) throw new AppError('Danh sách mẫu không hợp lệ.');
    for (const p of snapshot.presets ?? []) {
      D.object(p);
      if (!ID.test(p.id) || db.presets.some(x => x.id === p.id)) throw new AppError('Mã mẫu không hợp lệ.');
      addPreset(db, p.name, { ...D.object(p.content), templateId: p.templateId }, p.id);
    }
    if (!Array.isArray(snapshot.wordForms ?? [])) throw new AppError('Danh sách mẫu Word không hợp lệ.');
    for (const f of snapshot.wordForms ?? []) {
      const data = f.data ?? (fs.existsSync(formPath(f.hash)) ? fs.readFileSync(formPath(f.hash), 'base64') : null);
      if (!data) throw new AppError('Thiếu mẫu Word. Khôi phục thư mục data/forms hoặc dùng tệp Sao lưu JSON.');
      storeWord(db, D.text(f.name, 100), data, f.id);
    }
    if (!Array.isArray(snapshot.customers ?? []) || (snapshot.customers ?? []).length > 10000) throw new AppError('Danh sách khách hàng không hợp lệ hoặc vượt 10.000 khách.');
    for (const v of snapshot.customers ?? []) { identity(v, 'customers'); const c = D.validateCustomer(v, v); c.version = v.version; c.updatedAt = v.updatedAt || now(); db.customers.push(c); }
    if(!Array.isArray(snapshot.suppliers??[])||(snapshot.suppliers??[]).length>10000)throw new AppError('Danh sách nhà cung cấp không hợp lệ hoặc vượt 10.000 đơn vị.');
    for(const v of snapshot.suppliers??[]){
      identity(v,'suppliers');const supplier=Suppliers.validate(v,v),prepared=supplierImages.prepare(v.identityImages,{},true);
      supplier.identityImages=prepared.images;supplier.version=v.version;supplier.updatedAt=v.updatedAt||now();
      db.suppliers.push(supplier);pendingSupplierImages.push(...prepared.pending);
    }
    if (!Array.isArray(snapshot.maintenancePlans ?? []) || (snapshot.maintenancePlans ?? []).length + snapshot.quotes.length + snapshot.contracts.length + reports.length > 10000) throw new AppError('Danh sách lịch vệ sinh không hợp lệ hoặc tổng số hồ sơ vượt 10.000.');
    for (const v of snapshot.maintenancePlans ?? []) { identity(v, 'maintenancePlans'); const plan = Maintenance.validate(v, v); find(db, 'customers', plan.customerId); plan.version = v.version; plan.updatedAt = v.updatedAt || now(); db.maintenancePlans.push(plan); }
    for (const v of snapshot.quotes) { identity(v, 'quotes'); const q = checkCustomerLink(db, D.validateQuote(v, template(v.templateId, 'quote'), v)); q.version = v.version; q.updatedAt = v.updatedAt || now(); unique(db, 'quotes', q); db.quotes.push(q); }
    for (const v of snapshot.contracts) { identity(v, 'contracts'); contractForm(db, v.templateId); const q = find(db, 'quotes', v.quoteId), original = { ...v, customer: q.customer }; const c = D.validateContract(v, original); c.version = v.version; c.updatedAt = v.updatedAt || now(); unique(db, 'contracts', c); db.contracts.push(c); }
    for (const v of reports) { identity(v, 'reports'); const r = D.validateReport(v, v, db); r.version = v.version; r.updatedAt = v.updatedAt || now(); unique(db, 'reports', r); db.reports.push(r); }
    if (typeof snapshot.settings?.libreOfficePath === 'string' && snapshot.settings.libreOfficePath.length <= 1000) db.settings.libreOfficePath = snapshot.settings.libreOfficePath;
    supplierImages.write(pendingSupplierImages);return db;
  }
  function send(res, status, body, ctype = 'application/json; charset=utf-8', extra = {}) { if (!Buffer.isBuffer(body) && typeof body !== 'string') body = JSON.stringify(body); const data = Buffer.isBuffer(body) ? body : Buffer.from(body); res.writeHead(status, { 'Content-Type': ctype, 'Content-Length': data.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-src 'self' blob:; object-src 'self' blob:; connect-src 'self'; base-uri 'self'; frame-ancestors 'self'", ...extra }); res.end(data); }
  async function readJson(req, limit = 8) { const chunks = []; let size = 0; for await (const chunk of req) { size += chunk.length; if (size > limit * 1024 * 1024) throw new AppError('Dữ liệu gửi lên phải nhỏ hơn ' + limit + ' MB.', 413); chunks.push(chunk); } let v; try { v = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new AppError('Dữ liệu JSON không hợp lệ.'); } return D.object(v); }
  function attachment(res, content, number, format, preview = false) { send(res, 200, content, types['.' + format] || 'application/octet-stream', { 'Content-Disposition': (preview ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(safeName(number, '.' + format)) }); }
  async function handle(req, res) {
    try {
      const url = new URL(req.url, 'http://127.0.0.1'), pathname = decodeURIComponent(url.pathname), method = req.method;
      if (method === 'GET' && pathname === '/api/health') return send(res, 200, { ok: true, app: 'ThoVietLocalJS', version: '2.0.0' });
      if (credentialHash && !crypto.timingSafeEqual(crypto.createHash('sha256').update(req.headers.authorization || '').digest(), credentialHash)) return send(res, 401, { error: 'Đăng nhập để mở hồ sơ Thợ Việt.' }, undefined, { 'WWW-Authenticate': 'Basic realm="Tho Viet", charset="UTF-8"' });
      if (!pathname.startsWith('/api/')) { if (method !== 'GET') throw new AppError('Không hỗ trợ thao tác.', 405); const publicDir = path.resolve(base, 'public'), file = path.resolve(publicDir, pathname === '/' ? 'index.html' : '.' + pathname); if (!file.startsWith(publicDir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) throw new AppError('Không tìm thấy trang.', 404); return send(res, 200, fs.readFileSync(file), types[path.extname(file)] || 'application/octet-stream'); }
      if (method !== 'GET') { if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) throw new AppError('Yêu cầu ngoài ứng dụng bị từ chối.', 403); if (req.headers['x-thoviet-token'] !== token) throw new AppError('Phiên làm việc đã đổi. Tải lại trang.', 403); }
      let db = method === 'GET' ? load() : null;
      if (method === 'GET' && pathname === '/api/state') return send(res, 200, publicState(db, url.searchParams.has('compact')));
      if (method === 'GET' && pathname === '/api/backup') return send(res, 200, JSON.stringify({ ...db, suppliers: db.suppliers.map(supplierImages.backup), wordForms: db.wordForms.map(f => ({ ...f, data: fs.readFileSync(formPath(f.hash), 'base64') })), exportedAt: now() }), 'application/json; charset=utf-8', { 'Content-Disposition': 'attachment; filename="ThoViet-' + today() + '.json"' });
      if (method === 'GET' && pathname.startsWith('/api/templates/')) {
        const id = pathname.split('/')[3], form = db.wordForms.find(f => f.id === id);
        if (form) return attachment(res, fs.readFileSync(formPath(form.hash)), form.name, 'docx');
        const t = templates[id]; if (!t) throw new AppError('Không tìm thấy mẫu.', 404); return attachment(res, fs.readFileSync(path.join(base, 'templates/forms', t.file)), t.name, path.extname(t.file).slice(1));
      }
      if (method === 'GET' && pathname === '/api/reports/export') { const from = url.searchParams.get('from') || '1900-01-01', to = url.searchParams.get('to') || '2200-12-31'; validDate(from); validDate(to); if (from > to) throw new AppError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.'); const records = db.reports.filter(r => r.date >= from && r.date <= to).sort((a, b) => a.date.localeCompare(b.date)); if (!records.length) throw new AppError('Khoảng ngày này chưa có báo cáo.'); return attachment(res, exportReportsXlsx(records), 'Tong_hop_bao_cao_' + from + '_' + to, 'xlsx'); }
      let match = pathname.match(/^\/api\/(quotes|contracts|reports)\/([a-f0-9]{32})\/export$/);
      if (method === 'GET' && match) {
        const [, kind, id] = match, record = find(db, kind, id), format = url.searchParams.get('format') || 'pdf', preview = url.searchParams.get('preview') === '1'; let native, suffix;
        if (kind === 'quotes') { if (!['pdf', 'xlsx'].includes(format)) throw new AppError('Chỉ hỗ trợ PDF hoặc Excel.'); native = exportQuote(base, record, template(record.templateId, 'quote')); suffix = '.xlsx'; }
        else if (kind === 'contracts') {
          if (!['pdf', 'docx'].includes(format)) throw new AppError('Chỉ hỗ trợ PDF hoặc Word.'); const q = find(db, 'quotes', record.quoteId); const qt = template(q.templateId, 'quote'), ct = contractForm(db, record.templateId);
          if (ct.custom) {
            D.requireContractExport(record, q, qt);
            native = Imports.word(fs.readFileSync(formPath(ct.hash)), Imports.fields(record, D.calculate(q, qt, true)));
          } else native = exportContract(base, record, q, qt, ct); suffix = '.docx';
        }
        else { D.requireReportExport(record); if (!['pdf', 'docx', 'xlsx'].includes(format)) throw new AppError('Chỉ hỗ trợ PDF, Word hoặc Excel.'); native = format === 'xlsx' ? exportReportsXlsx([record]) : await exportReportDocx(record); suffix = format === 'xlsx' ? '.xlsx' : '.docx'; }
        const content = format === 'pdf' ? await convertPdf(base, native, suffix, db.settings) : native;
        const [year, month] = validDate(record.date).split('-');
        const folder = { quotes: 'Bao-gia', contracts: 'Hop-dong', reports: 'Bao-cao' }[kind];
        const stem = [record.date, Array.from(record.number).slice(0, 26).join(''), Array.from(record.customer?.name || '').slice(0, 25).join(''), record.id.slice(0, 8), 'v' + record.version].filter(Boolean).join('_');
        const file = safeName(stem, '.' + format);
        if (!preview) {
          const dir = path.join(exportDir, folder, year, month);
          fs.mkdirSync(dir, { recursive: true });
          let target = path.join(dir, file), n = 1;
          while (fs.existsSync(target) && !fs.readFileSync(target).equals(content))
            target = path.join(dir, safeName(stem + '-' + (++n), '.' + format));
          if (!fs.existsSync(target)) fs.writeFileSync(target, content, { flag: 'wx' });
          res.setHeader?.('X-Export-Path', encodeURIComponent(path.join('exports', path.relative(exportDir, target))));
        }
        return attachment(res, content, stem, format, preview);
      }
      const v = method === 'GET' ? {} : await readJson(req, pathname === '/api/import' ? 128 : pathname.startsWith('/api/suppliers') ? 16 : 8);
      if (method !== 'GET') db = load();
      const supplierImageMatch=pathname.match(/^\/api\/suppliers\/([a-f0-9]{32})\/identity\/(front|back)$/);
      if(method==='GET'&&supplierImageMatch){
        const supplier=find(db,'suppliers',supplierImageMatch[1]),metadata=supplier.identityImages?.[supplierImageMatch[2]];
        if(!metadata)throw new AppError('Hồ sơ chưa có ảnh CCCD ở mặt này.',404);
        const {bytes}=supplierImages.read(metadata),ext=Suppliers.mimeExtensions[metadata.mimeType];
        return send(res,200,bytes,metadata.mimeType,{'Content-Disposition':'inline; filename="CCCD-'+supplierImageMatch[2]+'.'+ext+'"','Cross-Origin-Resource-Policy':'same-origin'});
      }
      if(method==='POST'&&pathname==='/api/suppliers'){
        if(db.suppliers.length>=10000)throw new AppError('Danh sách hỗ trợ tối đa 10.000 nhà cung cấp.');
        const supplier=Suppliers.validate(v),prepared=supplierImages.prepare(v.identityImages);
        supplier.identityImages=prepared.images;supplierImages.write(prepared.pending);db.suppliers.push(supplier);save(db);return send(res,201,supplier);
      }
      const supplierMatch=pathname.match(/^\/api\/suppliers\/([a-f0-9]{32})$/);
      if(supplierMatch){
        const supplier=find(db,'suppliers',supplierMatch[1]);if(method==='GET')return send(res,200,supplier);
        checkVersion(supplier,v);
        if(method==='PUT'){
          const updated=Suppliers.validate(v,supplier),prepared=supplierImages.prepare(v.identityImages,supplier.identityImages??{});
          updated.identityImages=prepared.images;supplierImages.write(prepared.pending);db.suppliers[db.suppliers.indexOf(supplier)]=updated;save(db);return send(res,200,updated);
        }
        if(method==='DELETE'){db.suppliers.splice(db.suppliers.indexOf(supplier),1);save(db);return send(res,200,{deleted:supplier.id});}
        throw new AppError('Không hỗ trợ thao tác này.',405);
      }
      if (method === 'GET' && pathname === '/api/maintenance-reminders') return send(res, 200, Maintenance.state(db.maintenancePlans));
      if (method === 'POST' && pathname === '/api/maintenance-plans') {
        if (db.maintenancePlans.length >= 10000) throw new AppError('Danh sách hỗ trợ tối đa 10.000 lịch vệ sinh.');
        const plan = Maintenance.validate(Maintenance.resolveAddress(v,db)); find(db, 'customers', plan.customerId); db.maintenancePlans.push(plan); save(db); return send(res, 201, Maintenance.enrich(plan));
      }
      const maintenanceMatch = pathname.match(/^\/api\/maintenance-plans\/([a-f0-9]{32})(?:\/(complete))?$/);
      if (maintenanceMatch) {
        const plan = find(db, 'maintenancePlans', maintenanceMatch[1]), action = maintenanceMatch[2];
        if (method === 'GET' && !action) return send(res, 200, Maintenance.enrich(plan));
        checkVersion(plan, v); let updated;
        if (method === 'PUT' && !action) { updated = Maintenance.validate(Maintenance.resolveAddress(v,db,plan), plan); find(db, 'customers', updated.customerId); }
        else if (method === 'POST' && action === 'complete') updated = Maintenance.complete(plan, v);
        else if (method === 'DELETE' && !action) { db.maintenancePlans.splice(db.maintenancePlans.indexOf(plan), 1); save(db); return send(res, 200, { deleted: plan.id }); }
        else throw new AppError('Không hỗ trợ thao tác này.', 405);
        db.maintenancePlans[db.maintenancePlans.indexOf(plan)] = updated; save(db); return send(res, 200, Maintenance.enrich(updated));
      }
      if (method === 'POST' && pathname === '/api/customers') {
        if (db.customers.length >= 10000) throw new AppError('Danh bạ hỗ trợ tối đa 10.000 khách hàng.');
        const customer = D.validateCustomer(v); db.customers.push(customer); save(db); return send(res, 201, customer);
      }
      const customerMatch = pathname.match(/^\/api\/customers\/([a-f0-9]{32})$/);
      if (customerMatch) {
        const customer = find(db, 'customers', customerMatch[1]);
        if (method === 'GET') return send(res, 200, customer);
        checkVersion(customer, v);
        if (method === 'PUT') { const updated = D.validateCustomer(v, customer); db.customers[db.customers.indexOf(customer)] = updated; save(db); return send(res, 200, updated); }
        if (method === 'DELETE') {
          if (db.maintenancePlans.some(p => p.customerId === customer.id)) throw new AppError('Khách hàng còn lịch vệ sinh máy lạnh. Xóa lịch liên kết trước khi xóa khách.');
          if (db.quotes.some(q => q.customerId === customer.id)) throw new AppError('Khách hàng còn báo giá liên kết. Bỏ liên kết trong báo giá trước khi xóa.');
          db.customers.splice(db.customers.indexOf(customer), 1); save(db); return send(res, 200, { deleted: customer.id });
        }
        throw new AppError('Không hỗ trợ thao tác này.', 405);
      }
      if (method === 'POST' && pathname === '/api/forms') {
        const name = D.text(v.name, 100);
        if (!name) throw new AppError('Nhập tên mẫu.');
        const result = Imports.inspect(v.data, v.ext, template, name, v.mapping);
        if (!v.save) return send(res, 200, result.quote ? result : { tags: result.tags });
        const form = result.quote ? addPreset(db, name, result.quote) : storeWord(db, name, result.data || v.data);
        save(db); return send(res, 201, form);
      }
      if (method === 'DELETE' && pathname === '/api/forms') {
        const form = find(db, 'wordForms', v.id);
        if (db.contracts.some(c => c.templateId === v.id)) throw new AppError('Mẫu đang dùng trong hợp đồng.');
        db.wordForms.splice(db.wordForms.indexOf(form), 1); save(db); return send(res, 200, { deleted: v.id });
      }
      if (method === 'PUT' && pathname === '/api/settings') { const value = D.text(v.libreOfficePath, 1000); if (value && (!fs.existsSync(value) || !fs.statSync(value).isFile())) throw new AppError('Không tìm thấy công cụ tại đường dẫn đã nhập.'); db.settings.libreOfficePath = value; save(db); return send(res, 200, publicState(db)); }
      if (method === 'POST' && pathname === '/api/import') { if (v.version !== db.version) throw new AppError('Dữ liệu đã thay đổi. Tải lại trước khi khôi phục.', 409); const imported = importSnapshot(v.snapshot); imported.version = db.version; save(imported); priceCache.clear(); return send(res, 200, publicState(imported)); }
      if (method === 'POST' && pathname === '/api/presets') {
        const q = find(db, 'quotes', v.quoteId); checkVersion(q, v);
        const preset = addPreset(db, v.name, q); save(db); return send(res, 201, preset);
      }
      if (method === 'DELETE' && pathname === '/api/presets') {
        const preset = find(db, 'presets', v.id);
        db.presets.splice(db.presets.indexOf(preset), 1); save(db); return send(res, 200, { deleted: preset.id });
      }
      if (method === 'POST' && pathname === '/api/quotes') {
        const preset = v.presetId ? find(db, 'presets', v.presetId) : null;
        const t = template(preset?.templateId || v.templateId, 'quote');
        const q = D.newQuote(t, nextNumber(db, 'quotes'));
        if (preset) {
          Object.assign(q, clone(preset.content));
          for (const item of q.items) item.id = uid();
        }
        if (v.customerId) { const customer = find(db, 'customers', v.customerId); q.customerId = customer.id; q.customer = D.cleanCustomer(customer); }
        db.quotes.push(q); save(db); return send(res, 201, enrichQuote(q));
      }
      if (method === 'POST' && pathname === '/api/contracts') { const q = find(db, 'quotes', v.quoteId), c = D.newContract(q, template(q.templateId, 'quote'), contractForm(db, v.templateId), nextNumber(db, 'contracts')); db.contracts.push(c); save(db); return send(res, 201, enrichContract(c, db)); }
      if (method === 'POST' && pathname === '/api/reports') {
        const date = validDate(v.date || today()), existing = db.reports.find(r => r.date === date);
        const base = existing || D.newReport(date);
        let r = base;
        if (v.quoteId) {
          const q = find(db, 'quotes', v.quoteId); checkVersion(q, v);
          if (q.date !== date || !q.customer.name || q.status === 'cancelled') throw new AppError('Kiểm tra ngày, tên khách hàng và trạng thái báo giá.');
          r = appendQuotes(db, base, [q]);
        } else if (v.includeQuotes && base.status === 'draft') {
          r = appendQuotes(db, base, db.quotes.filter(q => q.date === date && q.customer.name && q.status !== 'cancelled'));
        }
        if (!existing || r !== base) {
          unique(db, 'reports', r);
          if (existing) db.reports[db.reports.indexOf(existing)] = r;
          else db.reports.push(r);
          save(db);
        }
        return send(res, existing ? 200 : 201, { ...enrichReport(r), existing: !!existing, added: r.jobs.length - base.jobs.length });
      }
      match = pathname.match(/^\/api\/(quotes|contracts|reports)\/([a-f0-9]{32})(?:\/(duplicate|sync))?$/); if (!match) throw new AppError('Không tìm thấy thao tác.', 404); const [, kind, id, action] = match, record = find(db, kind, id), enrich = r => kind === 'quotes' ? enrichQuote(r) : kind === 'contracts' ? enrichContract(r, db) : enrichReport(r);
      if (method === 'GET' && !action) return send(res, 200, enrich(record)); checkVersion(record, v); let result;
      if (method === 'POST' && action === 'duplicate' && kind === 'quotes') { result = clone(record); Object.assign(result, { id: uid(), version: 1, number: nextNumber(db, 'quotes'), date: today(), status: 'draft', createdAt: now(), updatedAt: now() }); for (const i of result.items) i.id = uid(); db.quotes.push(result); }
      else if (method === 'POST' && action === 'sync' && kind === 'contracts') { const q = find(db, 'quotes', record.quoteId); result = { ...record, scope: D.defaultScope(q, template(q.templateId, 'quote')), serviceName: q.subject || 'Dịch vụ kỹ thuật', quoteFingerprint: D.signature(q), quoteNumber: q.number, warrantyText: q.warrantyText || record.warrantyText, version: record.version + 1, updatedAt: now() }; db.contracts[db.contracts.indexOf(record)] = result; }
      else if (method === 'PUT' && !action) { result = kind === 'quotes' ? checkCustomerLink(db, D.validateQuote(v, template(record.templateId, 'quote'), record)) : kind === 'contracts' ? D.validateContract(v, record) : D.validateReport(v, record, db); unique(db, kind, result); db[kind][db[kind].indexOf(record)] = result; }
      else if (method === 'DELETE' && !action) { if (kind === 'quotes' && (db.contracts.some(c => c.quoteId === id) || db.reports.some(r => r.jobs.some(j => j.quoteId === id)))) throw new AppError('Báo giá đang được liên kết. Chuyển trạng thái Hủy hoặc bỏ liên kết trước.'); if (kind === 'contracts' && db.reports.some(r => r.jobs.some(j => j.contractId === id))) throw new AppError('Hợp đồng đang liên kết với báo cáo ngày. Bỏ liên kết trước khi xóa.'); db[kind].splice(db[kind].indexOf(record), 1); save(db); return send(res, 200, { deleted: id }); }
      else throw new AppError('Không hỗ trợ thao tác này.', 405);
      save(db); return send(res, 200, enrich(result));
    } catch (error) { if (!(error instanceof AppError)) console.error(error); if (!res.headersSent) send(res, error.status || 500, { error: error instanceof AppError ? error.message : 'Không xử lý được thao tác. Dữ liệu gốc được giữ lại; kiểm tra cửa sổ chạy ứng dụng.' }); else res.end(); }
  }
  return { handle, load, save, initialData, token, base, dataDir, exportDir, publicState, importSnapshot };
}
function serverConfig(args = process.argv.slice(2), env = process.env) {
  const get = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
  const port = Number(get('--port', env.PORT || '8765')), host = get('--host', env.HOST || (env.PORT ? '0.0.0.0' : '127.0.0.1'));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new AppError('Cổng không hợp lệ.');
  const local = ['127.0.0.1', 'localhost', '::1'].includes(host);
  if (!local && (!env.THOVIET_AUTH_USER || !env.THOVIET_AUTH_PASSWORD || env.THOVIET_AUTH_PASSWORD.length < 16)) throw new AppError('Chạy trên server cần THOVIET_AUTH_USER và THOVIET_AUTH_PASSWORD ít nhất 16 ký tự.');
  return { port, host, local, open: local && !args.includes('--no-open') };
}
function main() {
  const { port, host, open } = serverConfig(), app = createApplication(); app.load();
  const server = http.createServer(app.handle);
  server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Cổng ${port} đang được dùng. Kiểm tra ứng dụng đã mở: http://127.0.0.1:${port}` : e.message); process.exitCode = 1; });
  server.listen(port, host, () => {
    const url = 'http://' + (host === '::1' ? '[::1]' : host) + ':' + port;
    console.log('Tho Viet Local JS: ' + url); console.log('Du lieu: ' + app.dataDir); console.log('Nhan Ctrl+C de dong ung dung.');
    if (open) { if (process.platform === 'win32') execFile('cmd.exe', ['/c', 'start', '', url], () => { }); else execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], () => { }); }
  }); return server;
}
if (require.main === module) { try { main(); } catch (e) { console.error(e.message); process.exitCode = 1; } }
module.exports = { createApplication, initialData, serverConfig, main };
