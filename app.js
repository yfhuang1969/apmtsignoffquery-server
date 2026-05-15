const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const formRoutes = require('./routes/formRoutes');

const app = express();

// 中間件
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// 靜態檔（Vue 打包後的 dist）
app.use(express.static(path.join(__dirname, 'dist')));

// 中繼跳轉頁（供 BPM 連結使用）
app.get('/redirect', (req, res) => {
  res.sendFile(path.join(__dirname, 'redirect.html'));
});

// API 路由
app.use('/api', formRoutes);

// SPA fallback：所有非 /api 路由都回傳 index.html
app.get(/^(?!\/api).*$/, (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

// 錯誤處理
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: '伺服器錯誤' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`伺服器運行在端口 ${PORT}`);
});