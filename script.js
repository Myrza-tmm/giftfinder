const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const publicHtml = path.join(__dirname, 'public', 'index.html');
const rootHtml = path.join(__dirname, 'index.html');
const htmlPath = fs.existsSync(publicHtml) ? publicHtml : rootHtml;
const staticDir = fs.existsSync(publicHtml) ? path.join(__dirname, 'public') : __dirname;
const usersFilePath = path.join(__dirname, 'users.json');

app.use(express.static(staticDir));
if (staticDir !== __dirname) {
  app.use(express.static(__dirname));
}

function readUsers() {
  try {
    if (!fs.existsSync(usersFilePath)) {
      fs.writeFileSync(usersFilePath, '[]', 'utf8');
      return [];
    }
    const raw = fs.readFileSync(usersFilePath, 'utf8').trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function saveUsers(users) {
  fs.writeFileSync(usersFilePath, JSON.stringify(users, null, 2), 'utf8');
}

function normalizePhone(phone) {
  return String(phone || '').replace(/\D/g, '');
}

app.post('/api/auth', async (req, res) => {
  try {
    const { mode, name, phone, password } = req.body || {};
    const formattedPhone = String(phone || '').trim();
    const digits = normalizePhone(formattedPhone);

    if (digits.length !== 11) {
      return res.status(400).json({ ok: false, message: 'Телефон 11 сан болуы керек!' });
    }
    if (!password || String(password).length < 4) {
      return res.status(400).json({ ok: false, message: 'Құпия сөз 4+ таңба!' });
    }

    const users = readUsers();
    const foundIndex = users.findIndex((u) => normalizePhone(u.phone) === digits);
    const found = foundIndex !== -1 ? users[foundIndex] : null;

    if (mode === 'register') {
      if (!name || !String(name).trim()) {
        return res.status(400).json({ ok: false, message: 'Атыңызды енгізіңіз!' });
      }
      if (found) {
        return res.status(400).json({ ok: false, message: 'Бұл нөмір тіркелген!' });
      }
      const passwordHash = await bcrypt.hash(String(password), 10);
      const newUser = { name: String(name).trim(), phone: formattedPhone, passwordHash, createdAt: new Date().toISOString() };
      users.push(newUser);
      saveUsers(users);
      return res.json({ ok: true, user: { name: newUser.name, phone: newUser.phone } });
    }

    if (!found) {
      return res.status(404).json({ ok: false, message: 'Тіркелмеген! Алдымен тіркеліңіз.' });
    }
    const valid = await bcrypt.compare(String(password), found.passwordHash);
    if (!valid) {
      return res.status(401).json({ ok: false, message: 'Құпия сөз қате!' });
    }
    return res.json({ ok: true, user: { name: found.name, phone: found.phone } });
  } catch (err) {
    return res.status(500).json({ ok: false, message: 'Сервер қатесі' });
  }
});

async function searchKaspi(query) {
  try {
    const url = `https://kaspi.kz/shop/search/?text=${encodeURIComponent(query)}&sort=price:asc`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const html = await res.text();
    const prices = [...html.matchAll(/"price":\s*(\d{3,7})/g)].map(m => Number(m[1])).filter(p => p > 500 && p < 1000000);
    if (!prices.length) return null;
    return { store: 'Kaspi', price: Math.min(...prices), url };
  } catch { return null; }
}

async function searchOzon(query) {
  try {
    const url = `https://www.ozon.ru/api/composer-api.bx/page/json/v2?url=/search/?text=${encodeURIComponent(query)}&sorting=price_asc`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', 'x-o3-app-name': 'ozonapp' } });
    const data = await res.json();
    const text = JSON.stringify(data);
    const prices = [...text.matchAll(/"price":\s*"?(\d{3,7})/g)].map(x => Number(x[1])).filter(p => p > 500 && p < 1000000);
    if (!prices.length) return null;
    return { store: 'Ozon', price: Math.min(...prices), url: `https://ozon.kz/search/?text=${encodeURIComponent(query)}&sorting=price_asc` };
  } catch { return null; }
}

async function searchWB(query) {
  try {
    const url = `https://search.wb.ru/exactmatch/ru/common/v4/search?query=${encodeURIComponent(query)}&sort=priceup`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const data = await res.json();
    const p = data?.data?.products?.[0];
    if (!p) return null;
    const price = p.salePriceU ? Math.round(p.salePriceU / 100) : null;
    if (!price) return null;
    return { store: 'Wildberries', price, url: `https://www.wildberries.ru/catalog/0/search.aspx?search=${encodeURIComponent(query)}&sort=priceup` };
  } catch { return null; }
}

app.get('/api/cheapest', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ ok: false });
  const results = (await Promise.all([searchKaspi(q), searchOzon(q), searchWB(q)])).filter(Boolean);
  if (!results.length) return res.json({ ok: false });
  results.sort((a, b) => a.price - b.price);
  res.json({ ok: true, cheapest: results[0], all: results });
});

app.get(/.*/, (req, res) => {
  if (!fs.existsSync(htmlPath)) return res.status(404).send('index.html табылмады');
  res.sendFile(htmlPath);
});

app.listen(PORT, () => {
  console.log(`Сервер: http://localhost:${PORT}`);
});