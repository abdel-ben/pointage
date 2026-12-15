// Pointage chantier : petit serveur sans dépendance (Node.js 18 ou plus).
// Lancer :            node server.js
// Créer le compte :   node server.js init
// Ou par variables :  APP_LOGIN=... APP_PASSWORD=... node server.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'donnees');
const DATA_FILE = path.join(DATA_DIR, 'pointage.json');
const ACCOUNT_FILE = path.join(DATA_DIR, 'compte.json');
const PAGE = path.join(__dirname, 'public', 'index.html');
const PUBLIC_DIR = path.join(__dirname, 'public');
// Fichiers publics de l'application installable (PWA) : manifeste, service worker, icônes
const TYPES = { '.webmanifest': 'application/manifest+json', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css; charset=utf-8', '.ico': 'image/x-icon' };
const SESSION_DAYS = 30;

fs.mkdirSync(DATA_DIR, { recursive: true });

// ---------- Compte (un seul utilisateur) ----------
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');

function saveAccount(login, password) {
  const salt = crypto.randomBytes(16).toString('hex');
  fs.writeFileSync(ACCOUNT_FILE, JSON.stringify({ login, salt, hash: hash(password, salt) }, null, 2));
}

function loadAccount() {
  if (process.env.APP_LOGIN && process.env.APP_PASSWORD) {
    const salt = 'env';
    return { login: process.env.APP_LOGIN, salt, hash: hash(process.env.APP_PASSWORD, salt) };
  }
  if (fs.existsSync(ACCOUNT_FILE)) return JSON.parse(fs.readFileSync(ACCOUNT_FILE, 'utf8'));
  return null;
}

function checkLogin(acc, login, password) {
  if (!acc || typeof login !== 'string' || typeof password !== 'string') return false;
  const a = Buffer.from(hash(password, acc.salt), 'hex'), b = Buffer.from(acc.hash, 'hex');
  return login === acc.login && a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- Données ----------
function readData() {
  if (!fs.existsSync(DATA_FILE)) return { people: [], marks: {} };
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}
function writeData(d) {
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(d));
  fs.renameSync(tmp, DATA_FILE); // écriture atomique
}
function validData(d) {
  return d && Array.isArray(d.people) && d.marks && typeof d.marks === 'object' && !Array.isArray(d.marks);
}

// ---------- Sessions (en mémoire) ----------
const sessions = new Map(); // jeton -> date d'expiration
function newSession() {
  const t = crypto.randomBytes(32).toString('hex');
  sessions.set(t, Date.now() + SESSION_DAYS * 864e5);
  return t;
}
function tokenOf(req) {
  const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
  return m && m[1];
}
function isAuth(req) {
  const t = tokenOf(req), exp = t && sessions.get(t);
  if (!exp) return false;
  if (exp < Date.now()) { sessions.delete(t); return false; }
  return true;
}
const cookie = (t, maxAge) =>
  `sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${process.env.HTTPS === '1' ? '; Secure' : ''}`;

// Frein contre les essais de mot de passe à répétition
const fails = new Map(); // ip -> { n, until }
function blocked(ip) { const f = fails.get(ip); return f && f.until > Date.now(); }
function fail(ip) {
  const f = fails.get(ip) || { n: 0, until: 0 };
  f.n++; if (f.n >= 5) { f.until = Date.now() + 5 * 60e3; f.n = 0; }
  fails.set(ip, f);
}

// ---------- HTTP ----------
function body(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', c => { s += c; if (s.length > 5e6) { reject(new Error('trop gros')); req.destroy(); } });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch (e) { reject(e); } });
  });
}
function send(res, code, obj, headers = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  const ip = req.socket.remoteAddress;
  const url = req.url.split('?')[0];
  try {
    if (req.method === 'GET' && url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
        'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
      return fs.createReadStream(PAGE).pipe(res);
    }
    if (req.method === 'GET' && !url.startsWith('/api/')) {
      // Fichier statique de public/, sans possibilité de sortir du dossier
      let rel; try { rel = decodeURIComponent(url); } catch { return send(res, 400, { error: 'Requête invalide' }); }
      const file = path.resolve(PUBLIC_DIR, '.' + rel);
      const type = TYPES[path.extname(file).toLowerCase()];
      if (type && file.startsWith(PUBLIC_DIR + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff',
          'Cache-Control': url === '/sw.js' ? 'no-cache' : 'public, max-age=3600' });
        return fs.createReadStream(file).pipe(res);
      }
    }
    if (req.method === 'POST' && url === '/api/login') {
      if (blocked(ip)) return send(res, 429, { error: 'Trop d\'essais. Réessayez dans 5 minutes.' });
      const { login, password } = await body(req);
      const acc = loadAccount();
      if (!acc) return send(res, 503, { error: 'Aucun compte. Lancez d\'abord : node server.js init' });
      if (!checkLogin(acc, login, password)) { fail(ip); return send(res, 401, { error: 'Login ou mot de passe incorrect.' }); }
      fails.delete(ip);
      return send(res, 200, { ok: true }, { 'Set-Cookie': cookie(newSession(), SESSION_DAYS * 86400) });
    }
    if (req.method === 'POST' && url === '/api/logout') {
      sessions.delete(tokenOf(req));
      return send(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
    }
    if (url === '/api/data') {
      if (!isAuth(req)) return send(res, 401, { error: 'Non connecté' });
      if (req.method === 'GET') return send(res, 200, readData());
      if (req.method === 'PUT') {
        const d = await body(req);
        if (!validData(d)) return send(res, 400, { error: 'Données invalides' });
        writeData(d);
        return send(res, 200, { ok: true });
      }
    }
    send(res, 404, { error: 'Introuvable' });
  } catch (e) {
    send(res, 400, { error: 'Requête invalide' });
  }
});

// ---------- Démarrage ----------
async function init() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async q => { process.stdout.write(q); const r = await lines.next(); return r.done ? '' : r.value; };
  const login = (await ask('Choisissez votre login : ')).trim();
  const pw = await ask('Choisissez votre mot de passe (8 caractères minimum) : ');
  rl.close();
  if (!login || pw.length < 8) { console.log('Login vide ou mot de passe trop court. Rien n\'a été changé.'); process.exit(1); }
  saveAccount(login, pw);
  console.log('Compte enregistré. Lancez maintenant : node server.js');
}

if (process.argv[2] === 'init') init();
else {
  if (!loadAccount()) console.log('Attention : aucun compte. Lancez d\'abord « node server.js init ».');
  server.listen(PORT, () => console.log(`Pointage chantier démarré : http://localhost:${PORT}`));
}
