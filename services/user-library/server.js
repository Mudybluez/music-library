import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import sqlite3 from 'sqlite3';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 5001;
const JWT_SECRET = process.env.JWT_SECRET || 'music_secret_key_123';

app.use(cors());
app.use(express.json());

// Initialize SQLite database. DB_PATH lets deployment mount a dedicated
// data volume (so the volume no longer has to shadow the whole app dir).
// Falls back to the legacy in-app location for older environments.
const dbPath = process.env.DB_PATH || path.join(__dirname, 'library.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Database opening error:', err);
  } else {
    console.log('Connected to SQLite database at:', dbPath);
    createTables();
  }
});

function createTables() {
  db.serialize(() => {
    // Users table
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL
    )`);

    // Tracks table
    db.run(`CREATE TABLE IF NOT EXISTS tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      track_id TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      album TEXT,
      url TEXT NOT NULL,
      cover_url TEXT,
      duration TEXT,
      saved_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(user_id, track_id)
    )`);

    // Playlists table
    db.run(`CREATE TABLE IF NOT EXISTS playlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )`);

    // Playlist tracks table
    db.run(`CREATE TABLE IF NOT EXISTS playlist_tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      playlist_id INTEGER NOT NULL,
      track_id TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      url TEXT NOT NULL,
      cover_url TEXT,
      duration TEXT,
      FOREIGN KEY (playlist_id) REFERENCES playlists(id)
    )`);
  });
}

// Middleware to verify JWT token
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) return res.status(401).json({ error: 'Access token required' });
  
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
    req.user = user;
    next();
  });
}

// Auth Routes
app.post('/api/auth/register', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  const hashedPassword = bcrypt.hashSync(password, 10);
  db.run(`INSERT INTO users (username, password) VALUES (?, ?)`, [username, hashedPassword], function(err) {
    if (err) {
      if (err.message.includes('UNIQUE constraint failed')) {
        return res.status(400).json({ error: 'Username already exists' });
      }
      return res.status(500).json({ error: err.message });
    }
    const token = jwt.sign({ id: this.lastID, username }, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ token, username });
  });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  db.get(`SELECT * FROM users WHERE username = ?`, [username], (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(400).json({ error: 'Invalid username or password' });

    const validPassword = bcrypt.compareSync(password, user.password);
    if (!validPassword) return res.status(400).json({ error: 'Invalid username or password' });

    const token = jwt.sign({ id: user.id, username }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, username });
  });
});

// Library Tracks Routes
app.get('/api/library/tracks', authenticateToken, (req, res) => {
  db.all(`SELECT * FROM tracks WHERE user_id = ? ORDER BY saved_at DESC`, [req.user.id], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/library/tracks', authenticateToken, (req, res) => {
  const { track_id, title, artist, album, url, cover_url, duration } = req.body;
  if (!track_id || !title || !artist || !url) {
    return res.status(400).json({ error: 'Missing required track fields' });
  }

  db.run(`INSERT INTO tracks (user_id, track_id, title, artist, album, url, cover_url, duration) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, 
          [req.user.id, track_id, title, artist, album, url, cover_url, duration], 
          function(err) {
            if (err) {
              if (err.message.includes('UNIQUE constraint failed')) {
                return res.status(400).json({ error: 'Track already saved to library' });
              }
              return res.status(500).json({ error: err.message });
            }
            res.status(201).json({ id: this.lastID, track_id, title, artist, album, url, cover_url, duration });
          });
});

app.delete('/api/library/tracks/:track_id', authenticateToken, (req, res) => {
  db.run(`DELETE FROM tracks WHERE user_id = ? AND track_id = ?`, [req.user.id, req.params.track_id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: 'Track not found in library' });
    res.json({ message: 'Track removed from library' });
  });
});

// Playlists Routes
app.get('/api/library/playlists', authenticateToken, (req, res) => {
  db.all(`SELECT * FROM playlists WHERE user_id = ? ORDER BY created_at DESC`, [req.user.id], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/library/playlists', authenticateToken, (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Playlist name is required' });

  db.run(`INSERT INTO playlists (user_id, name) VALUES (?, ?)`, [req.user.id, name], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.status(201).json({ id: this.lastID, name });
  });
});

app.get('/api/library/playlists/:id/tracks', authenticateToken, (req, res) => {
  db.all(`SELECT * FROM playlist_tracks WHERE playlist_id = ?`, [req.params.id], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/library/playlists/:id/tracks', authenticateToken, (req, res) => {
  const { track_id, title, artist, url, cover_url, duration } = req.body;
  if (!track_id || !title || !artist || !url) {
    return res.status(400).json({ error: 'Missing required track fields' });
  }

  db.run(`INSERT INTO playlist_tracks (playlist_id, track_id, title, artist, url, cover_url, duration) 
          VALUES (?, ?, ?, ?, ?, ?, ?)`, 
          [req.params.id, track_id, title, artist, url, cover_url, duration], 
          function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.status(201).json({ id: this.lastID, playlist_id: req.params.id, track_id, title, artist, url, cover_url, duration });
          });
});

app.listen(PORT, () => {
  console.log(`User-Library microservice running on port ${PORT}`);
});
