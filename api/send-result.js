// Envía el resultado del quiz por correo (Resend) con el PDF adjunto.
// Env vars en Vercel: RESEND_API_KEY (obligatoria), MAIL_FROM, MAIL_BCC (opcionales).

const NOMBRES = {
  Innocent: 'El Inocente', Sage: 'El Sabio', Explorer: 'El Explorador', Outlaw: 'El Rebelde',
  Magician: 'El Mago', Hero: 'El Héroe', Lover: 'El Amante', Jester: 'El Bufón',
  Everyman: 'El Todos', Caregiver: 'El Cuidador', Ruler: 'El Gobernante', Creator: 'El Creador',
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export default async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  // shortcut: solo un chequeo de origen, sin rate limit; añadir límite por IP si llega spam.
  const origin = req.headers.origin;
  if (origin && new URL(origin).host !== req.headers.host) return res.status(403).json({ error: 'forbidden' });

  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const email = text(b.email, 254);
  const first = text(b.firstName, 60);
  const brand = text(b.brandName, 80) || 'tu marca';
  const arch = b.primaryArchetype;
  const pdf = typeof b.pdfBase64 === 'string' ? b.pdfBase64 : '';
  if (!EMAIL_RE.test(email) || !NOMBRES[arch]) return res.status(400).json({ error: 'invalid_input' });
  if (!pdf.startsWith('JVBER') || pdf.length > 4.4e6) return res.status(400).json({ error: 'invalid_pdf' }); // "%PDF" en base64

  const key = process.env.RESEND_API_KEY;
  if (!key) return res.status(500).json({ error: 'not_configured' });

  const nombre = `${NOMBRES[arch]} (The ${arch})`;
  const tagline = text(b.archetypeTagline, 200);
  const html = `<div style="font-family:'DM Sans',-apple-system,'Helvetica Neue',Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:28px;background:#FFF7EE;color:#231F20">
  <p style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#2642FF;margin:0 0 16px">Blumaa · Quiz de Arquetipos</p>
  <h1 style="font-size:26px;line-height:1.2;margin:0 0 8px;color:#452925">${esc(nombre)}</h1>
  ${tagline ? `<p style="font-style:italic;margin:0 0 20px">${esc(tagline)}</p>` : ''}
  <p style="line-height:1.6">Hola${first ? ` ${esc(first)}` : ''}, aquí está el resultado de <strong>${esc(brand)}</strong>. Adjuntamos el PDF completo con tu arquetipo principal, tu arquetipo secundario y la guía de voz y contenido.</p>
  <p style="line-height:1.6">¿Quieres bajarlo a tu marca? Responde este correo o escríbenos a <a href="mailto:hello@blumaagrowth.com" style="color:#2642FF">hello@blumaagrowth.com</a>.</p>
  <p style="font-size:12px;color:#6B6460;margin-top:28px">@blumaa_branding</p>
</div>`;

  const bcc = process.env.MAIL_BCC ?? 'hello@blumaagrowth.com';
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.MAIL_FROM || 'Blumaa <hello@blumaagrowth.com>',
      to: [email],
      ...(bcc && { bcc: [bcc] }),
      reply_to: 'hello@blumaagrowth.com',
      subject: `Tu arquetipo de marca: ${NOMBRES[arch]}`,
      html,
      text: `${nombre}\n\nHola${first ? ` ${first}` : ''}, aquí está el resultado de ${brand}. Adjuntamos el PDF completo.\n\nhello@blumaagrowth.com`,
      attachments: [{ filename: `resultado-arquetipo-${brand.replace(/[^\w-]+/g, '-').slice(0, 40) || 'blumaa'}.pdf`, content: pdf }],
    }),
  });
  if (!r.ok) {
    console.error('Resend error', r.status, await r.text());
    return res.status(502).json({ error: 'send_failed' });
  }
  return res.status(200).json({ ok: true });
};
