'use strict';

const Handlebars = require('handlebars');
const store      = require('../utils/templateStore');

// ─── Helpers ─────────────────────────────────────────────────────────────────

// Chuyển newline (\n) thành <br/> khi render trong paragraph
Handlebars.registerHelper('nl2br', (text) => {
  if (!text) return '';
  return new Handlebars.SafeString(String(text).replace(/\n/g, '<br/>'));
});

// Wrap text vào <pre> block
Handlebars.registerHelper('pre', (text) => {
  if (!text) return '';
  return new Handlebars.SafeString(`<pre>${Handlebars.escapeExpression(String(text))}</pre>`);
});

// ─── Render ──────────────────────────────────────────────────────────────────

/**
 * Render template với data, trả về HTML string.
 * Inject thêm system variables: _generated_at, _template_name
 */
function renderTemplate(name, data) {
  const { content, metadata } = store.loadTemplate(name);

  // Validate required variables
  const missing = [];
  (metadata.variables || []).forEach((v) => {
    if (v.required && (data[v.key] === undefined || data[v.key] === null || data[v.key] === '')) {
      missing.push(v.key);
    }
  });
  if (missing.length > 0) {
    const err = new Error(`Template "${name}" thiếu các biến bắt buộc: ${missing.join(', ')}`);
    err.code = 'MISSING_REQUIRED_VARS';
    err.missing = missing;
    throw err;
  }

  // Apply default values cho optional variables chưa có
  const filled = { ...data };
  (metadata.variables || []).forEach((v) => {
    if (filled[v.key] === undefined || filled[v.key] === null) {
      filled[v.key] = v.defaultValue !== undefined ? v.defaultValue : '';
    }
  });

  // System variables
  filled._generated_at   = new Date().toLocaleString('vi-VN');
  filled._template_name  = name;

  const compiled = Handlebars.compile(content);
  return compiled(filled);
}

// ─── Validate (chỉ check, không render) ──────────────────────────────────────

function validateData(name, data) {
  const { metadata } = store.loadTemplate(name);
  const missing  = [];
  const warnings = [];

  (metadata.variables || []).forEach((v) => {
    const val = data[v.key];
    if (val === undefined || val === null || val === '') {
      if (v.required) {
        missing.push(v);
      } else {
        warnings.push(v);
      }
    }
  });

  return { missing, warnings };
}

module.exports = { renderTemplate, validateData };
