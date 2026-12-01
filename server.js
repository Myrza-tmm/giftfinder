const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/auth', (req, res) => {
  const { mode, name, phone, password } = req.body;
  const digits = (phone || '').replace(/\D/g, '');

  if (digits.length !== 11) {
    return res.status(400).json({ message: 'Телефон нөмірі 11 саннан тұруы керек' });
  }

  if (!password || password.length < 4) {
    return res.status(400).json({ message: 'Құпия сөз кемінде 4 таңбадан тұруы керек' });
  }

  const displayName = (name && name.trim()) || phone;

  return res.json({
    ok: true,
    mode: mode || 'login',
    user: {
      name: displayName,
      phone
    }
  });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Сервер іске қосылды: http://localhost:${PORT}`);
});