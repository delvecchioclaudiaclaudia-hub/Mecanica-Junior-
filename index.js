import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const app = express();
const port = Number(process.env.PORT || 3000);
const uploadsDir = path.join(root, 'private_uploads');
const dataDir = path.join(root, 'data');
fs.mkdirSync(uploadsDir, { recursive: true });
fs.mkdirSync(dataDir, { recursive: true });
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(root, 'public')));
const upload = multer({ dest: uploadsDir, limits: { fileSize: 15 * 1024 * 1024, files: 15 } });

function authorized(req, res, next) {
  const expected = process.env.EMPLOYEE_PIN;
  if (!expected || expected === 'troque-por-um-pin-forte') return res.status(503).json({ error: 'Configure EMPLOYEE_PIN no servidor antes de usar.' });
  if (req.get('x-employee-pin') !== expected) return res.status(401).json({ error: 'PIN inválido ou sessão expirada.' });
  next();
}
app.post('/api/session', (req, res) => {
  const expected = process.env.EMPLOYEE_PIN;
  if (!expected || expected === 'troque-por-um-pin-forte') return res.status(503).json({ error: 'O acesso ainda não foi configurado pelo administrador.' });
  if (req.body?.pin !== expected) return res.status(401).json({ error: 'PIN incorreto.' });
  res.json({ ok: true });
});
app.get('/api/status', (_req, res) => res.json({ transcription: Boolean(process.env.OPENAI_API_KEY), whatsapp: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ADMIN_TO) }));

app.post('/api/transcribe', authorized, upload.single('audio'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Áudio não recebido.' });
  if (!process.env.OPENAI_API_KEY) { fs.unlink(req.file.path, () => {}); return res.status(503).json({ error: 'Transcrição no servidor não configurada. Use a digitação ou habilite o reconhecimento de fala do aparelho.' }); }
  try {
    const form = new FormData();
    form.append('file', new Blob([fs.readFileSync(req.file.path)], { type: req.file.mimetype || 'audio/webm' }), req.file.originalname || 'gravacao.webm');
    form.append('model', process.env.OPENAI_TRANSCRIPTION_MODEL || 'gpt-4o-mini-transcribe');
    form.append('language', 'pt');
    const response = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: form });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message || 'Falha no serviço de transcrição.');
    res.json({ text: result.text || '' });
  } catch (e) { res.status(502).json({ error: e.message || 'Não foi possível transcrever o áudio.' }); }
  finally { fs.unlink(req.file.path, () => {}); }
});

async function sendWhatsAppText(text) {
  const { WHATSAPP_ACCESS_TOKEN: token, WHATSAPP_PHONE_NUMBER_ID: id, WHATSAPP_ADMIN_TO: to, WHATSAPP_GRAPH_VERSION: version = 'v23.0' } = process.env;
  if (!token || !id || !to) return { sent: false, reason: 'WhatsApp Cloud API ainda não configurada.' };
  const response = await fetch(`https://graph.facebook.com/${version}/${id}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: false, body: text } })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'WhatsApp recusou o envio.');
  return { sent: true, messageId: data.messages?.[0]?.id || null };
}
app.post('/api/submit', authorized, upload.fields([{ name: 'front', maxCount: 1 }, { name: 'side', maxCount: 1 }, { name: 'rear', maxCount: 1 }, { name: 'damage', maxCount: 10 }, { name: 'audio', maxCount: 1 }]), async (req, res) => {
  const id = `MJ-${new Date().toISOString().slice(0,10).replaceAll('-','')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  let payload;
  try { payload = JSON.parse(req.body.payload || '{}'); } catch { return res.status(400).json({ error: 'Dados do atendimento inválidos.' }); }
  const files = req.files || {};
  const summary = [
    '🚗 NOVO VEÍCULO RECEBIDO — MECÂNICA JUNIOR', `Atendimento: ${id}`,
    `CLIENTE: ${payload.client?.name || 'Não informado'}`, `Contato: ${payload.client?.contact || '—'}`,
    `WhatsApp: ${payload.client?.phone || '—'}`, `CPF: ${payload.client?.cpf || '—'}`,
    `CEP: ${payload.client?.cep || '—'}`, `Número: ${payload.client?.number || '—'}`,
    `VEÍCULO: ${payload.vehicle?.plate || '—'} | ${payload.vehicle?.model || '—'} | ${payload.vehicle?.color || '—'}`,
    `AVARIAS APARENTES: ${payload.damage?.hasDamage ? 'SIM' : 'NÃO'}`,
    `Descrição: ${payload.damage?.description || '—'}`, `Fotos de avarias: ${(files.damage || []).length}`,
    `PROBLEMA RELATADO: ${payload.report || 'Não informado'}`, `OBSERVAÇÕES: ${payload.notes || '—'}`,
    `Fotos de vistoria recebidas: frente ${(files.front || []).length}, lateral ${(files.side || []).length}, traseira ${(files.rear || []).length}`,
    `Áudio original recebido: ${(files.audio || []).length ? 'SIM' : 'NÃO'}`
  ].join('\n');
  const record = { id, createdAt: new Date().toISOString(), payload, files: Object.fromEntries(Object.entries(files).map(([k,v]) => [k, v.map(f => ({ name: f.originalname, storedName: f.filename, mimeType: f.mimetype, size: f.size }))])) };
  fs.writeFileSync(path.join(dataDir, `${id}.json`), JSON.stringify(record, null, 2));
  try {
    const delivery = await sendWhatsAppText(summary);
    res.json({ ok: true, id, delivery, warning: delivery.sent ? 'Texto enviado. Fotos e áudio permanecem anexados ao registro no servidor; o envio automático de mídia precisa ser habilitado na etapa de configuração da Cloud API.' : delivery.reason });
  } catch (e) { res.status(502).json({ ok: false, id, error: e.message, saved: true }); }
});

app.use((err, _req, res, _next) => { console.error(err); res.status(400).json({ error: err.message || 'Erro ao processar solicitação.' }); });
app.listen(port, () => console.log(`Mecânica Junior Recepção disponível em http://localhost:${port}`));
