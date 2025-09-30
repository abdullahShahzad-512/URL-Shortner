const express = require('express');
const fs = require('fs');
const initSqlJs = require('sql.js');
const path = require('path');
const app = express();

let db;
const DB_FILE = 'urls.db';

// Initialize SQLite database
async function initDatabase() {
  const SQL = await initSqlJs();
  
  // Load existing database or create new one
  if (fs.existsSync(DB_FILE)) {
    const buffer = fs.readFileSync(DB_FILE);
    db = new SQL.Database(buffer);
    console.log('Loaded existing database');
  } else {
    db = new SQL.Database();
    console.log('Created new database');
  }

  // Create table if it doesn't exist
  db.run(`
    CREATE TABLE IF NOT EXISTS urls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      short_code TEXT UNIQUE NOT NULL,
      original_url TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      clicks INTEGER DEFAULT 0
    )
  `);
  
  saveDatabase();
}

// Save database to file
function saveDatabase() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_FILE, buffer);
}

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Generate random short code
function generateShortCode() {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  
  // Check if code already exists in database
  const result = db.exec('SELECT COUNT(*) as count FROM urls WHERE short_code = ?', [code]);
  if (result.length > 0 && result[0].values[0][0] > 0) {
    return generateShortCode();
  }
  return code;
}

// API endpoint to shorten URL
app.post('/api/shorten', (req, res) => {
  const { url } = req.body;
  
  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  // Basic URL validation
  try {
    new URL(url);
  } catch (e) {
    return res.status(400).json({ error: 'Invalid URL format' });
  }

  try {
    const shortCode = generateShortCode();
    db.run('INSERT INTO urls (short_code, original_url) VALUES (?, ?)', [shortCode, url]);
    saveDatabase();

    const shortUrl = `${req.protocol}://${req.get('host')}/${shortCode}`;
    
    res.json({
      success: true,
      shortCode,
      shortUrl,
      originalUrl: url
    });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to create short URL' });
  }
});

// Redirect route
app.get('/:shortCode', (req, res) => {
  const { shortCode } = req.params;
  
  try {
    const result = db.exec('SELECT original_url FROM urls WHERE short_code = ?', [shortCode]);

    if (result.length === 0 || result[0].values.length === 0) {
      return res.status(404).send('URL not found');
    }

    const originalUrl = result[0].values[0][0];

    // Increment click counter
    db.run('UPDATE urls SET clicks = clicks + 1 WHERE short_code = ?', [shortCode]);
    saveDatabase();
    
    res.redirect(originalUrl);
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).send('Server error');
  }
});

// Get stats for a short code
app.get('/api/stats/:shortCode', (req, res) => {
  const { shortCode } = req.params;
  
  try {
    const result = db.exec(
      'SELECT short_code, original_url, clicks, created_at FROM urls WHERE short_code = ?',
      [shortCode]
    );

    if (result.length === 0 || result[0].values.length === 0) {
      return res.status(404).json({ error: 'URL not found' });
    }

    const row = result[0].values[0];
    res.json({
      shortCode: row[0],
      originalUrl: row[1],
      clicks: row[2],
      createdAt: row[3]
    });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all URLs (admin endpoint - optional)
app.get('/api/urls', (req, res) => {
  try {
    const result = db.exec('SELECT * FROM urls ORDER BY created_at DESC');
    
    if (result.length === 0) {
      return res.json([]);
    }

    const columns = result[0].columns;
    const rows = result[0].values.map(row => {
      const obj = {};
      columns.forEach((col, index) => {
        obj[col] = row[index];
      });
      return obj;
    });

    res.json(rows);
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Graceful shutdown
process.on('SIGINT', () => {
  saveDatabase();
  console.log('\nDatabase saved');
  process.exit(0);
});

// Start server after database initialization
initDatabase().then(() => {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`URL Shortener running on http://localhost:${PORT}`);
    console.log(`Database: ${path.resolve(DB_FILE)}`);
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});