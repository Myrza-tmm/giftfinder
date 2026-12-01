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
    console.error('users.json оқу қатесі:', err);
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
      return res.status(400).json({ ok: false, message: 'Телефон нөмірі 11 саннан тұруы керек!' });
    }

    if (!password || String(password).length < 4) {
      return res.status(400).json({ ok: false, message: 'Құпия сөз кемінде 4 таңбадан тұруы керек!' });
    }

    const users = readUsers();
    const foundIndex = users.findIndex((u) => normalizePhone(u.phone) === digits);
    const found = foundIndex !== -1 ? users[foundIndex] : null;

    if (mode === 'register') {
      if (!name || !String(name).trim()) {
        return res.status(400).json({ ok: false, message: 'Атыңызды енгізіңіз!' });
      }
      if (found) {
        return res.status(400).json({ ok: false, message: 'Бұл нөмір бұрын тіркелген!' });
      }

      const passwordHash = await bcrypt.hash(String(password), 10);
      const newUser = {
        name: String(name).trim(),
        phone: formattedPhone,
        passwordHash,
        createdAt: new Date().toISOString()
      };

      users.push(newUser);
      saveUsers(users);

      return res.json({
        ok: true,
        user: { name: newUser.name, phone: newUser.phone }
      });
    }

    if (!found) {
      return res.status(404).json({ ok: false, message: 'Бұл нөмір тіркелмеген! Алдымен тіркеліңіз.' });
    }

    const valid = await bcrypt.compare(String(password), found.passwordHash);
    if (!valid) {
      return res.status(401).json({ ok: false, message: 'Құпия сөз қате!' });
    }

    return res.json({
      ok: true,
      user: { name: found.name, phone: found.phone }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: 'Сервер қатесі' });
  }
});

app.get(/.*/, (req, res) => {
  if (!fs.existsSync(htmlPath)) {
    return res.status(404).send('index.html табылмады');
  }
  res.sendFile(htmlPath);
});

app.listen(PORT, () => {
  console.log(`Сервер іске қосылды: http://localhost:${PORT}`);
  console.log(`Қолданылып жатқан index.html: ${htmlPath}`);
  console.log(`Қолданушылар базасы: ${usersFilePath}`);
});