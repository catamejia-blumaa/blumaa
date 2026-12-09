// Correr con: node --test tests/send-result.node-test.mjs
import test from 'node:test';
import assert from 'node:assert';
import handler from '../api/send-result.js';

const PDF = 'JVBERi0xLjQK'; // "%PDF-1.4" en base64
const call = async (body, headers = {}) => {
  const out = {};
  const res = { status(c) { out.status = c; return this; }, json(j) { out.json = j; return this; } };
  await handler({ method: 'POST', headers: { host: 'quiz.test', ...headers }, body }, res);
  return out;
};
const ok = { email: 'a@b.co', firstName: 'Ana <i>', brandName: 'Bloom <b>', primaryArchetype: 'Sage', pdfBase64: PDF };

test('envía a Resend con adjunto, bcc y marca escapada', async () => {
  process.env.RESEND_API_KEY = 'k';
  let sent;
  global.fetch = async (url, init) => { sent = { url, init }; return { ok: true }; };
  const out = await call(ok);
  const body = JSON.parse(sent.init.body);
  assert.equal(out.status, 200);
  assert.equal(sent.url, 'https://api.resend.com/emails');
  assert.deepEqual(body.to, ['a@b.co']);
  assert.deepEqual(body.bcc, ['hello@blumaagrowth.com']);
  assert.equal(body.attachments[0].content, PDF);
  assert.ok(body.html.includes('Bloom &lt;b&gt;') && !body.html.includes('<b>Bloom'));
  assert.ok(body.subject.includes('El Sabio'));
  assert.ok(body.html.includes('Hola Ana &lt;i&gt;, aquí') && body.text.includes('Hola Ana <i>, aquí'));
});

test('rechaza correo inválido, arquetipo falso y PDF falso', async () => {
  global.fetch = async () => { throw new Error('no debe llamarse'); };
  assert.equal((await call({ ...ok, email: 'nope' })).status, 400);
  assert.equal((await call({ ...ok, primaryArchetype: 'Hacker' })).status, 400);
  assert.equal((await call({ ...ok, pdfBase64: 'AAAA' })).status, 400);
});

test('rechaza otro origen y reporta error de Resend', async () => {
  assert.equal((await call(ok, { origin: 'https://evil.com' })).status, 403);
  global.fetch = async () => ({ ok: false, status: 422, text: async () => 'x' });
  assert.equal((await call(ok)).status, 502);
});
