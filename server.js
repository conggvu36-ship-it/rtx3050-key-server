'use strict';
const express = require('express');
const crypto = require('crypto');
const { Pool } = require('pg');
const rateLimit = require('express-rate-limit');

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '20kb' }));
app.use(express.static('public'));
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false } });
const PORT = process.env.PORT || 10000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN;

const hash = value => crypto.createHash('sha256').update(String(value).trim().toUpperCase()).digest('hex');
const adminOnly = (req, res, next) => {
  const supplied = req.get('x-admin-token') || '';
  if (!ADMIN_TOKEN || !crypto.timingSafeEqual(Buffer.from(supplied.padEnd(128).slice(0,128)), Buffer.from(ADMIN_TOKEN.padEnd(128).slice(0,128)))) {
    return res.status(401).json({ ok: false, message: 'Sai mã quản trị.' });
  }
  next();
};

async function init() {
  if (!process.env.DATABASE_URL) throw new Error('Missing DATABASE_URL');
  if (!ADMIN_TOKEN || ADMIN_TOKEN.length < 24) throw new Error('Set ADMIN_TOKEN to a random string of at least 24 characters');
  await pool.query(`CREATE TABLE IF NOT EXISTS licenses (
    id BIGSERIAL PRIMARY KEY,
    key_hash CHAR(64) UNIQUE NOT NULL,
    key_hint VARCHAR(16) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    device_id VARCHAR(128) NULL,
    note VARCHAR(200) NOT NULL DEFAULT ''
  )`);
}

app.get('/health', (_req, res) => res.status(200).send('ok'));
app.get('/api/status', (_req, res) => res.json({ service: 'RTX 3050 License Server', status: 'online' }));

app.post('/api/activate', rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false }), async (req, res) => {
  const key = String(req.body?.key || '').trim();
  const device = String(req.body?.device_id || '').trim();
  if (key.length < 8 || key.length > 100 || !/^[a-zA-Z0-9_-]{8,128}$/.test(device)) return res.status(400).json({ ok: false, message: 'Dữ liệu kích hoạt không hợp lệ.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query('SELECT * FROM licenses WHERE key_hash=$1 FOR UPDATE', [hash(key)]);
    if (!result.rowCount) { await client.query('ROLLBACK'); return res.status(403).json({ ok: false, message: 'KEY không tồn tại.' }); }
    const lic = result.rows[0];
    if (lic.revoked) { await client.query('ROLLBACK'); return res.status(403).json({ ok: false, message: 'KEY đã bị khóa.' }); }
    if (lic.expires_at && new Date(lic.expires_at).getTime() <= Date.now()) { await client.query('ROLLBACK'); return res.status(403).json({ ok: false, message: 'KEY đã hết hạn.' }); }
    if (lic.device_id && lic.device_id !== device) { await client.query('ROLLBACK'); return res.status(403).json({ ok: false, message: 'KEY đã được kích hoạt trên thiết bị khác.' }); }
    if (!lic.device_id) await client.query('UPDATE licenses SET device_id=$1 WHERE id=$2', [device, lic.id]);
    await client.query('COMMIT');
    return res.json({ ok: true, message: 'Kích hoạt thành công.', expires_at: lic.expires_at });
  } catch (e) { await client.query('ROLLBACK').catch(()=>{}); console.error(e); return res.status(500).json({ ok: false, message: 'Lỗi máy chủ. Vui lòng thử lại.' }); }
  finally { client.release(); }
});

app.use('/admin/api', adminOnly);
app.get('/admin/api/licenses', async (_req, res) => {
  try { const q = await pool.query('SELECT id,key_hint,created_at,expires_at,revoked,device_id,note FROM licenses ORDER BY id DESC LIMIT 500'); res.json({ ok:true, licenses:q.rows }); }
  catch(e) { console.error(e); res.status(500).json({ok:false,message:'Không tải được danh sách.'}); }
});
app.post('/admin/api/licenses', async (req, res) => {
  const days = req.body?.days === 'forever' ? null : Number(req.body?.days);
  const note = String(req.body?.note || '').slice(0,200);
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > 36500)) return res.status(400).json({ok:false,message:'Số ngày không hợp lệ.'});
  const key = 'RTX3050-' + crypto.randomBytes(10).toString('hex').toUpperCase().match(/.{1,5}/g).join('-');
  const exp = days === null ? null : new Date(Date.now() + days*86400000).toISOString();
  try {
    await pool.query('INSERT INTO licenses(key_hash,key_hint,expires_at,note) VALUES($1,$2,$3,$4)', [hash(key), key.slice(-9), exp, note]);
    res.json({ok:true,key,expires_at:exp});
  } catch(e) { console.error(e); res.status(500).json({ok:false,message:'Không tạo được KEY.'}); }
});
app.post('/admin/api/licenses/:id/revoke', async (req,res) => {
  try { const q=await pool.query('UPDATE licenses SET revoked=TRUE WHERE id=$1 RETURNING id',[req.params.id]); if(!q.rowCount) return res.status(404).json({ok:false,message:'Không tìm thấy KEY.'}); res.json({ok:true}); }
  catch(e){ console.error(e); res.status(500).json({ok:false,message:'Không khóa được KEY.'}); }
});
app.post('/admin/api/licenses/:id/reset-device', async (req,res) => {
  try { const q=await pool.query('UPDATE licenses SET device_id=NULL WHERE id=$1 AND revoked=FALSE RETURNING id',[req.params.id]); if(!q.rowCount) return res.status(404).json({ok:false,message:'Không tìm thấy KEY hoặc KEY đã khóa.'}); res.json({ok:true}); }
  catch(e){ console.error(e); res.status(500).json({ok:false,message:'Không đặt lại được thiết bị.'}); }
});
app.post('/admin/api/licenses/:id/unrevoke', async (req,res) => {
  try { const q=await pool.query('UPDATE licenses SET revoked=FALSE WHERE id=$1 RETURNING id',[req.params.id]); if(!q.rowCount) return res.status(404).json({ok:false,message:'Không tìm thấy KEY.'}); res.json({ok:true}); }
  catch(e){ console.error(e); res.status(500).json({ok:false,message:'Không mở khóa được KEY.'}); }
});

app.get('*', (_req,res) => res.sendFile(require('path').join(__dirname,'public','index.html')));
init().then(() => app.listen(PORT, '0.0.0.0', () => console.log(`RTX3050 license server listening on ${PORT}`))).catch(e => { console.error(e); process.exit(1); });
