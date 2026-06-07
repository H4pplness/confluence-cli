'use strict';

const axios = require('axios');
const { buildAuthHeader } = require('../utils/auth');

// ─── Tạo axios instance từ profile ───────────────────────────────────────────

function createClient(profile) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...buildAuthHeader(profile),
  };

  const client = axios.create({
    baseURL: profile.baseUrl.replace(/\/$/, ''),
    headers,
    timeout: 30000,
  });

  // Response interceptor: chuẩn hóa lỗi
  client.interceptors.response.use(
    (res) => res,
    (err) => {
      if (err.response) {
        const { status, data } = err.response;
        let message = `HTTP ${status}`;

        if (status === 401) {
          message = '401 Unauthorized — Kiểm tra lại thông tin xác thực. Chạy: confluence-cli config test';
        } else if (status === 403) {
          message = '403 Forbidden — Tài khoản không có quyền thực hiện thao tác này';
        } else if (status === 404) {
          message = '404 Not Found — Không tìm thấy page. Kiểm tra lại pageId';
        } else if (status === 409) {
          message = '409 Conflict — Version không đồng bộ';
        } else if (data && data.message) {
          message = `${status} — ${data.message}`;
        }

        const e = new Error(message);
        e.statusCode = status;
        e.response   = err.response;
        return Promise.reject(e);
      }
      return Promise.reject(err);
    }
  );

  return client;
}

// ─── API Functions ────────────────────────────────────────────────────────────

/**
 * Lấy thông tin page kèm version hiện tại
 */
async function getPage(profile, pageId, options = {}) {
  const client = createClient(profile);
  const expand = ['version', 'space', 'ancestors'];

  if (options.includeStorageBody) {
    expand.push('body.storage');
  }

  const res = await client.get(`/rest/api/content/${pageId}`, {
    params: { expand: expand.join(',') },
  });
  return res.data;
}

/**
 * Tạo page mới
 */
async function createPage(profile, { spaceKey, parentPageId, title, htmlContent }) {
  const client = createClient(profile);

  const body = {
    type: 'page',
    title,
    space: { key: spaceKey },
    body: {
      storage: {
        value: htmlContent,
        representation: 'storage',
      },
    },
  };

  if (parentPageId) {
    body.ancestors = [{ id: String(parentPageId) }];
  }

  const res = await client.post('/rest/api/content', body);
  return res.data;
}

/**
 * Cập nhật page — tự động lấy version hiện tại nếu không truyền
 */
async function updatePage(profile, { pageId, title, htmlContent, currentVersion }) {
  const client = createClient(profile);

  // Nếu không biết version, tự GET để lấy
  let version = currentVersion;
  if (!version) {
    const page = await getPage(profile, pageId);
    version = page.version.number;
  }

  const body = {
    id: String(pageId),
    type: 'page',
    title,
    version: { number: version + 1 },
    body: {
      storage: {
        value: htmlContent,
        representation: 'storage',
      },
    },
  };

  const res = await client.put(`/rest/api/content/${pageId}`, body);
  return res.data;
}

/**
 * Entry point chính: tự quyết create hay update dựa vào pageId
 */
async function writePage(profile, { pageId, spaceKey, parentPageId, title, htmlContent }) {
  if (pageId) {
    // UPDATE — có thể gặp 409 nếu version lệch, retry 1 lần
    try {
      return await updatePage(profile, { pageId, title, htmlContent });
    } catch (err) {
      if (err.statusCode === 409) {
        // Retry với version mới nhất
        const page    = await getPage(profile, pageId);
        const version = page.version.number;
        return await updatePage(profile, { pageId, title, htmlContent, currentVersion: version });
      }
      throw err;
    }
  } else {
    return await createPage(profile, { spaceKey, parentPageId, title, htmlContent });
  }
}

/**
 * Tìm kiếm nội dung bằng CQL (Confluence Query Language)
 */
async function searchContent(profile, { cql, limit = 10, start = 0 }) {
  const client = createClient(profile);
  const res = await client.get('/rest/api/content/search', {
    params: {
      cql,
      limit,
      start,
      expand: 'version,space,ancestors',
    },
  });
  return res.data;
}

/**
 * Test kết nối — gọi endpoint đơn giản
 */
async function testConnection(profile) {
  const client = createClient(profile);
  const res = await client.get('/rest/api/space', { params: { limit: 1 } });
  return res.data;
}

module.exports = {
  getPage,
  createPage,
  updatePage,
  writePage,
  searchContent,
  testConnection,
};
