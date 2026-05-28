'use strict';

const fs   = require('fs');
const path = require('path');
const os   = require('os');

// ─── Resolve thư mục templates trong app data ────────────────────────────────

function getTemplateDir() {
  let base;
  if (process.platform === 'win32') {
    base = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  } else if (process.platform === 'darwin') {
    base = path.join(os.homedir(), 'Library', 'Application Support');
  } else {
    base = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  }
  const dir = path.join(base, 'confluence-cli', 'templates');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function hbsPath(name) {
  return path.join(getTemplateDir(), `${name}.hbs`);
}

function metaPath(name) {
  return path.join(getTemplateDir(), `${name}.json`);
}

// ─── CRUD ────────────────────────────────────────────────────────────────────

function listTemplates() {
  const dir = getTemplateDir();
  const files = fs.readdirSync(dir);
  const names = new Set();
  files.forEach((f) => {
    if (f.endsWith('.hbs') || f.endsWith('.json')) {
      names.add(f.replace(/\.(hbs|json)$/, ''));
    }
  });
  return [...names].sort();
}

function templateExists(name) {
  return fs.existsSync(hbsPath(name)) && fs.existsSync(metaPath(name));
}

function loadTemplate(name) {
  if (!fs.existsSync(hbsPath(name))) {
    const err = new Error(`Template "${name}" không tìm thấy`);
    err.code = 'TEMPLATE_NOT_FOUND';
    throw err;
  }
  if (!fs.existsSync(metaPath(name))) {
    const err = new Error(`Metadata của template "${name}" không tìm thấy`);
    err.code = 'TEMPLATE_NOT_FOUND';
    throw err;
  }

  const content  = fs.readFileSync(hbsPath(name), 'utf-8');
  const metadata = JSON.parse(fs.readFileSync(metaPath(name), 'utf-8'));
  return { content, metadata };
}

function saveTemplate(name, content, metadata) {
  const now = new Date().toISOString();
  if (!metadata.createdAt) metadata.createdAt = now;
  metadata.updatedAt = now;
  metadata.name = name;

  fs.writeFileSync(hbsPath(name), content, 'utf-8');
  fs.writeFileSync(metaPath(name), JSON.stringify(metadata, null, 2), 'utf-8');
}

function deleteTemplate(name) {
  if (!templateExists(name)) return false;
  fs.unlinkSync(hbsPath(name));
  fs.unlinkSync(metaPath(name));
  return true;
}

function loadMeta(name) {
  if (!fs.existsSync(metaPath(name))) return null;
  return JSON.parse(fs.readFileSync(metaPath(name), 'utf-8'));
}

function loadContent(name) {
  if (!fs.existsSync(hbsPath(name))) return null;
  return fs.readFileSync(hbsPath(name), 'utf-8');
}

// ─── Copy built-in templates nếu user data chưa có ──────────────────────────

function seedBuiltinTemplates() {
  const builtinDir = path.join(__dirname, '../../templates');
  if (!fs.existsSync(builtinDir)) return;

  const files = fs.readdirSync(builtinDir);
  const names = new Set();
  files.forEach((f) => {
    if (f.endsWith('.hbs') || f.endsWith('.json')) {
      names.add(f.replace(/\.(hbs|json)$/, ''));
    }
  });

  names.forEach((name) => {
    if (!templateExists(name)) {
      const srcHbs  = path.join(builtinDir, `${name}.hbs`);
      const srcMeta = path.join(builtinDir, `${name}.json`);
      if (fs.existsSync(srcHbs))  fs.copyFileSync(srcHbs,  hbsPath(name));
      if (fs.existsSync(srcMeta)) fs.copyFileSync(srcMeta, metaPath(name));
    }
  });
}

module.exports = {
  getTemplateDir,
  listTemplates,
  templateExists,
  loadTemplate,
  saveTemplate,
  deleteTemplate,
  loadMeta,
  loadContent,
  seedBuiltinTemplates,
};
