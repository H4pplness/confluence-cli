'use strict';

const { Command } = require('commander');
const chalk  = require('chalk');
const fs     = require('fs');
const path   = require('path');
const logger = require('../utils/logger');
const configStore    = require('../utils/configStore');
const templateService = require('../services/templateService');
const confluenceService = require('../services/confluenceService');

const page = new Command('page');
page.description('Thao tác với trang Confluence');

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildPageUrl(data) {
  if (!data || !data._links) return null;
  if (data._links.base && data._links.webui) return data._links.base + data._links.webui;
  return data._links.webui || null;
}

function safeFilePart(value) {
  const cleaned = String(value || 'page')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();

  return (cleaned || 'page').slice(0, 80);
}

function getMetaPathForBodyFile(bodyFile) {
  const parsed = path.parse(bodyFile);
  return path.join(parsed.dir, `${parsed.name}.meta.json`);
}

function readJsonFile(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch (err) {
    logger.error(`File JSON khong hop le: ${err.message}`);
    process.exit(1);
  }
}

function writeDownloadedPage(data, outputDir, profileName) {
  const version = data.version ? data.version.number : 0;
  const titleSlug = safeFilePart(data.title);
  const baseName = `${data.id}-v${version}-${titleSlug}`;
  const dir = path.resolve(outputDir || path.join(process.cwd(), 'confluence-pages'));
  const bodyPath = path.join(dir, `${baseName}.html`);
  const metaPath = path.join(dir, `${baseName}.meta.json`);
  const rawHtml = data.body && data.body.storage ? data.body.storage.value : '';

  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(bodyPath, rawHtml, 'utf-8');
  fs.writeFileSync(metaPath, JSON.stringify({
    pageId: String(data.id),
    title: data.title,
    version,
    spaceKey: data.space ? data.space.key : undefined,
    url: buildPageUrl(data),
    profileName,
    downloadedAt: new Date().toISOString(),
    bodyFile: path.basename(bodyPath),
  }, null, 2), 'utf-8');

  return { bodyPath, metaPath };
}

/**
 * Parse data từ JSON string hoặc file
 */
function parseData(dataStr) {
  if (!dataStr) return {};
  try {
    return JSON.parse(dataStr);
  } catch {
    logger.error('--data không phải JSON hợp lệ');
    process.exit(1);
  }
}

/**
 * Đọc input từ file JSON (--from-file)
 */
function loadFromFile(filePath) {
  if (!fs.existsSync(filePath)) {
    logger.error(`File không tìm thấy: ${filePath}`);
    process.exit(1);
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch (e) {
    logger.error(`File JSON không hợp lệ: ${e.message}`);
    process.exit(1);
  }
}

function readHtmlFile(filePath) {
  const resolvedPath = path.resolve(filePath);
  if (!fs.existsSync(resolvedPath)) {
    logger.error(`File HTML không tìm thấy: ${resolvedPath}`);
    process.exit(1);
  }

  try {
    return fs.readFileSync(resolvedPath, 'utf-8');
  } catch (err) {
    logger.error(`Không thể đọc file HTML: ${err.message}`);
    process.exit(1);
  }
}

/**
 * In kết quả page sau khi create/update
 */
function printResult(data, action) {
  const url = data._links && data._links.base
    ? data._links.base + data._links.webui
    : data._links && data._links.webui
      ? data._links.webui
      : '(URL không có sẵn)';

  logger.divider();
  logger.success(`${action}: ${chalk.bold(data.title)}`);
  logger.field('Page ID:', data.id);
  logger.field('Version:', data.version ? data.version.number : '-');
  logger.field('URL:', chalk.cyan(url));
  logger.divider();
}

// ─── page create ──────────────────────────────────────────────────────────────

page
  .command('create')
  .description('Tạo trang Confluence mới')
  .option('--from-file <path>',   'Đọc toàn bộ input từ file JSON')
  .option('-s, --space <key>',    'Space key (vd: DEV)')
  .option('--parent <id>',        'Page ID của trang cha')
  .option('-t, --title <title>',  'Tiêu đề trang')
  .option('--template <name>',    'Tên template')
  .option('-f, --file <path>',    'File Confluence storage HTML (không dùng template)')
  .option('--html <html>',        'Confluence storage HTML trực tiếp (không dùng template)')
  .option('-d, --data <json>',    'Data JSON để fill vào template')
  .option('-p, --profile <name>', 'Auth profile (mặc định: active profile)')
  .option('--dry-run',            'Chỉ render HTML, không gọi API')
  .action(async (opts) => {
    // Merge input từ file + CLI flags (CLI flags ưu tiên hơn)
    let input = {};
    if (opts.fromFile) {
      input = loadFromFile(opts.fromFile);
    }

    const spaceKey     = opts.space    || input.spaceKey    || input.space;
    const parentPageId = opts.parent   || input.parentPageId;
    const title        = opts.title    || input.title;
    const data         = opts.data     ? parseData(opts.data) : (input.data || {});
    let templateName;
    let contentFile;
    let directHtml;

    const cliContentSources = [opts.template, opts.file, opts.html]
      .filter((value) => value !== undefined);
    if (cliContentSources.length > 1) {
      logger.error('Chỉ được truyền một nguồn nội dung qua CLI: --template, --file, hoặc --html.');
      process.exit(1);
    }

    // A CLI content flag overrides content sources in --from-file.
    if (opts.template !== undefined) {
      templateName = opts.template;
    } else if (opts.file !== undefined) {
      contentFile = opts.file;
    } else if (opts.html !== undefined) {
      directHtml = opts.html;
    } else {
      templateName = input.templateName || input.template;
      contentFile = input.contentFile || input.bodyFile;
      if (Object.prototype.hasOwnProperty.call(input, 'htmlContent')) {
        directHtml = input.htmlContent;
      } else if (Object.prototype.hasOwnProperty.call(input, 'html')) {
        directHtml = input.html;
      }
    }

    // Validate bắt buộc
    const missing = [];
    if (!spaceKey)     missing.push('--space (hoặc spaceKey trong file)');
    if (!title)        missing.push('--title (hoặc title trong file)');

    if (missing.length > 0) {
      logger.error('Thiếu thông tin bắt buộc:');
      missing.forEach((m) => console.log(`  ${chalk.red('•')} ${m}`));
      process.exit(1);
    }

    const contentSources = [
      templateName ? 'template' : null,
      contentFile ? 'file' : null,
      directHtml !== undefined ? 'html' : null,
    ].filter(Boolean);

    if (contentSources.length === 0) {
      logger.error('Thiếu nguồn nội dung. Dùng --template, --file, --html, hoặc khai báo templateName/contentFile/htmlContent trong file JSON.');
      process.exit(1);
    }

    if (contentSources.length > 1) {
      logger.error('Chỉ được khai báo một nguồn nội dung: templateName, contentFile, hoặc htmlContent.');
      process.exit(1);
    }

    let htmlContent;
    if (templateName) {
      try {
        htmlContent = templateService.renderTemplate(templateName, data);
      } catch (err) {
        if (err.code === 'MISSING_REQUIRED_VARS') {
          logger.error(err.message);
          logger.info('Xem danh sách biến: confluence-cli template detail ' + templateName);
        } else {
          logger.error(err.message);
        }
        process.exit(1);
      }
    } else if (contentFile) {
      htmlContent = readHtmlFile(contentFile);
    } else {
      if (typeof directHtml !== 'string') {
        logger.error('htmlContent phải là chuỗi Confluence storage HTML.');
        process.exit(1);
      }
      htmlContent = directHtml;
    }

    // Dry run: chỉ in HTML
    if (opts.dryRun) {
      logger.info('[DRY RUN] HTML sẽ được gửi lên Confluence:\n');
      logger.divider();
      console.log(htmlContent);
      logger.divider();
      logger.warn('Dry run — không có gì được tạo');
      return;
    }

    // Lấy profile
    let profile;
    try {
      profile = configStore.resolveProfile(opts.profile);
    } catch (err) {
      logger.error(err.message);
      process.exit(1);
    }

    const spinner = logger.spinner('Đang tạo trang...');
    try {
      const result = await confluenceService.writePage(profile, {
        spaceKey,
        parentPageId,
        title,
        htmlContent,
      });
      spinner.stop();
      printResult(result, 'Đã tạo trang');
    } catch (err) {
      spinner.fail(chalk.red('Tạo trang thất bại'));
      logger.error(err.message);
      process.exit(1);
    }
  });

// ─── page update ──────────────────────────────────────────────────────────────

page
  .command('update')
  .description('Cap nhat body HTML cua trang Confluence')
  .requiredOption('-f, --file <path>', 'File .html da download hoac file storage HTML')
  .option('--page-id <id>', 'ID trang neu khong co metadata')
  .option('-t, --title <title>', 'Tieu de moi (mac dinh: title trong metadata hoac tren server)')
  .option('-p, --profile <name>', 'Auth profile (mac dinh: profile trong metadata hoac active profile)')
  .option('--force', 'Bo qua conflict version giua metadata va server')
  .option('--dry-run', 'Chi preview, khong goi API update')
  .action(async (opts) => {
    const bodyPath = path.resolve(opts.file);
    if (!fs.existsSync(bodyPath)) {
      logger.error(`File khong tim thay: ${bodyPath}`);
      process.exit(1);
    }

    const metaPath = getMetaPathForBodyFile(bodyPath);
    const metadata = fs.existsSync(metaPath) ? readJsonFile(metaPath) : {};
    if (opts.pageId && metadata.pageId && String(opts.pageId) !== String(metadata.pageId)) {
      logger.error(`--page-id (${opts.pageId}) khac pageId trong metadata (${metadata.pageId})`);
      process.exit(1);
    }
    const pageId = opts.pageId || metadata.pageId;
    if (!pageId) {
      logger.error('Thieu --page-id va khong tim thay metadata canh file HTML');
      logger.info(`Metadata mac dinh: ${metaPath}`);
      process.exit(1);
    }

    let profile;
    try {
      profile = configStore.resolveProfile(opts.profile || metadata.profileName);
    } catch (err) {
      logger.error(err.message);
      process.exit(1);
    }

    let currentPage;
    try {
      currentPage = await confluenceService.getPage(profile, pageId);
    } catch (err) {
      logger.error(err.message);
      process.exit(1);
    }

    const serverVersion = currentPage.version ? currentPage.version.number : null;
    if (metadata.version && serverVersion && Number(metadata.version) !== Number(serverVersion) && !opts.force) {
      logger.error(`Page da thay doi tu khi download: local v${metadata.version}, server v${serverVersion}`);
      logger.info('Hay download lai page, merge thay doi, roi update lai. Dung --force neu muon ghi de bang file hien tai.');
      process.exit(1);
    }

    const title = opts.title || metadata.title || currentPage.title;
    const htmlContent = fs.readFileSync(bodyPath, 'utf-8');

    if (opts.dryRun) {
      logger.info('[DRY RUN] Body HTML se duoc update len Confluence:\n');
      logger.divider();
      logger.field('Page ID:', pageId);
      logger.field('Title:', title);
      logger.field('File:', bodyPath);
      logger.field('Local version:', metadata.version || '-');
      logger.field('Server version:', serverVersion || '-');
      logger.divider();
      console.log(htmlContent);
      logger.divider();
      logger.warn('Dry run - khong co gi duoc cap nhat');
      return;
    }

    const spinner = logger.spinner('Dang cap nhat trang...');
    try {
      const result = await confluenceService.updatePage(profile, {
        pageId,
        title,
        htmlContent,
        currentVersion: serverVersion,
      });
      spinner.stop();
      printResult(result, 'Da cap nhat trang');
    } catch (err) {
      spinner.fail(chalk.red('Cap nhat trang that bai'));
      logger.error(err.message);
      process.exit(1);
    }
  });

// ─── page get ─────────────────────────────────────────────────────────────────

page
  .command('get')
  .description('Lấy thông tin trang Confluence')
  .requiredOption('--page-id <id>', 'ID trang')
  .option('--raw', 'In raw storage HTML của body page')
  .option('--download', 'Tai body storage HTML va metadata ve file local')
  .option('-o, --output <dir>', 'Thu muc download (mac dinh: ./confluence-pages)')
  .option('-p, --profile <name>', 'Auth profile (mặc định: active profile)')
  .action(async (opts) => {
    let profile;
    try {
      profile = configStore.resolveProfile(opts.profile);
    } catch (err) {
      logger.error(err.message);
      process.exit(1);
    }

    const spinner = logger.spinner('Đang lấy thông tin trang...');
    try {
      const data = await confluenceService.getPage(profile, opts.pageId, {
        includeStorageBody: opts.raw || opts.download,
      });
      spinner.stop();

      const url = data._links && data._links.base
        ? data._links.base + data._links.webui
        : data._links.webui || '-';

      logger.divider();
      logger.field('Title:',   chalk.bold(data.title));
      logger.field('Page ID:', data.id);
      logger.field('Space:',   data.space ? `${data.space.key} — ${data.space.name}` : '-');
      logger.field('Version:', data.version ? data.version.number : '-');
      if (data.ancestors && data.ancestors.length > 0) {
        logger.field('Parent:', data.ancestors[data.ancestors.length - 1].title);
      }
      logger.field('URL:', chalk.cyan(url));
      logger.divider();

      if (opts.raw) {
        const rawHtml = data.body && data.body.storage
          ? data.body.storage.value
          : '';

        logger.field('Raw body:', rawHtml ? 'storage HTML' : '(khong co noi dung)');
        logger.divider();
        if (rawHtml) {
          console.log(rawHtml);
          logger.divider();
        }
      }

      if (opts.download) {
        const files = writeDownloadedPage(data, opts.output, profile.name);
        logger.success('Da download page body');
        logger.field('HTML:', files.bodyPath);
        logger.field('Metadata:', files.metaPath);
        logger.divider();
      }
    } catch (err) {
      spinner.fail(chalk.red('Lấy thông tin trang thất bại'));
      logger.error(err.message);
      process.exit(1);
    }
  });

module.exports = page;
