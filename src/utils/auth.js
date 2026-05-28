'use strict';

/**
 * Build Authorization header từ profile config.
 *
 * Hỗ trợ 3 phương thức:
 *   cloud_basic  → Basic base64(email:apiToken)       — Confluence Cloud
 *   server_basic → Basic base64(username:password)    — Confluence Server/DC
 *   pat          → Bearer <token>                     — Confluence DC v7.9+
 */
function buildAuthHeader(profile) {
  if (!profile || !profile.authMethod) {
    throw new Error('Profile không hợp lệ: thiếu authMethod');
  }

  switch (profile.authMethod) {
    case 'cloud_basic': {
      const { email, apiToken } = profile.auth || {};
      if (!email || !apiToken) {
        throw new Error('cloud_basic cần có email và apiToken');
      }
      const encoded = Buffer.from(`${email}:${apiToken}`).toString('base64');
      return { Authorization: `Basic ${encoded}` };
    }

    case 'server_basic': {
      const { username, password } = profile.auth || {};
      if (!username || !password) {
        throw new Error('server_basic cần có username và password');
      }
      const encoded = Buffer.from(`${username}:${password}`).toString('base64');
      return { Authorization: `Basic ${encoded}` };
    }

    case 'pat': {
      const { token } = profile.auth || {};
      if (!token) {
        throw new Error('pat cần có token');
      }
      return { Authorization: `Bearer ${token}` };
    }

    default:
      throw new Error(`Auth method không được hỗ trợ: "${profile.authMethod}"`);
  }
}

/**
 * Mask giá trị nhạy cảm để hiển thị an toàn (chỉ hiện 4 ký tự cuối)
 */
function maskSecret(value) {
  if (!value || value.length <= 4) return '****';
  return '****' + value.slice(-4);
}

module.exports = { buildAuthHeader, maskSecret };
