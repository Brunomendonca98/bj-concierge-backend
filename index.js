const express = require('express');
const cors = require('cors');
const Database = require('better-sqlite3');
const { z } = require('zod');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' })); // aceita JSON grande (foto em data URI, se quiser)

const db = new Database('data.db');

// Tabelas
db.exec(`
  CREATE TABLE IF NOT EXISTS services (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    priceHint TEXT
  );
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    serviceId TEXT,
    serviceTitle TEXT,
    date TEXT,
    time TEXT,
    pax INTEGER,
    lat REAL,
    lon REAL,
    photoUri TEXT,
    createdAt TEXT NOT NULL
  );
`);

// Seed de serviços (só se vazio)
const count = db.prepare('SELECT COUNT(*) AS c FROM services').get().c;
if (count === 0) {
  const seed = db.prepare('INSERT INTO services (id, title, description, priceHint) VALUES (?, ?, ?, ?)');
  seed.run('transfer', 'Traslado Aeroporto ↔ Hotel', 'Carro executivo com motorista.', 'Est.: R$ 120,00');
  seed.run('hotel', 'Reserva de Hotel', 'Sugestões 4⭐ em Maceió.', 'Tarifas dinâmicas');
  seed.run('catering', 'Catering a Bordo', 'Lanches e bebidas premium.', 'Sob consulta');
  seed.run('vip', 'Sala VIP', 'Ambiente exclusivo com comodidades.', 'Sob consulta');
  seed.run('hangar', 'Pernoite de Aeronave', 'Vaga em hangar executivo.', 'Sob consulta');
}

// Schemas
// Aceita null/optional nos campos opcionais
const OrderSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  serviceId: z.string().optional().nullable(),   // ← agora pode ser null
  serviceTitle: z.string().min(1),
  date: z.string().min(8),
  time: z.string().min(4),
  pax: z.coerce.number().int().min(1),
  lat: z.number().optional().nullable(),         // ← agora pode ser null
  lon: z.number().optional().nullable(),         // ← agora pode ser null
  photoUri: z.string().optional().nullable(),    // ← agora pode ser null
});

// Rotas
app.get('/health', (_req, res) => res.json({ ok: true }));

app.get('/services', (_req, res) => {
  const rows = db.prepare('SELECT * FROM services').all();
  res.json(rows);
});

app.post('/orders', (req, res) => {
  const parsed = OrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payload', issues: parsed.error.issues });
  }
  const o = parsed.data;

  const stmt = db.prepare(`
    INSERT INTO orders (
      name, email, serviceId, serviceTitle, date, time, pax, lat, lon, photoUri, createdAt
    ) VALUES (
      @name, @email, @serviceId, @serviceTitle, @date, @time, @pax, @lat, @lon, @photoUri, @createdAt
    )
  `);

  // ✅ garanta que TODAS as chaves existem (mesmo que null)
  const params = {
    name: o.name,
    email: o.email,
    serviceId: o.serviceId ?? null,
    serviceTitle: o.serviceTitle,
    date: o.date,
    time: o.time,
    pax: o.pax,
    lat: o.lat ?? null,
    lon: o.lon ?? null,
    photoUri: o.photoUri ?? null,
    createdAt: new Date().toISOString(),
  };

  const info = stmt.run(params);
  const saved = db.prepare('SELECT * FROM orders WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(saved);
});


app.get('/orders', (_req, res) => {
  const rows = db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
  res.json(rows);
});

// Start
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`API on http://0.0.0.0:${PORT}`);
});