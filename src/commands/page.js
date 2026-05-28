'use strict';

const { Command } = require('commander');
const chalk  = require('chalk');
const fs     = require('fs');
const logger = require('../utils/logger');
const configStore    = require('../utils/configStore');
const templateService = require('../services/templateService');
const confluenceService = require('../services/confluenceService');

const page = new Command('page');
page.description('Thao tác với trang Confluence');

// ─── Helpers ──────────────────────────────────────────────────────────────────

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
    const templateName = opts.template || input.templateName || input.template;
    const data         = opts.data     ? parseData(opts.data) : (input.data || {});

    // Validate bắt buộc
    const missing = [];
    if (!spaceKey)     missing.push('--space (hoặc spaceKey trong file)');
    if (!title)        missing.push('--title (hoặc title trong file)');
    if (!templateName) missing.push('--template (hoặc templateName trong file)');

    if (missing.length > 0) {
      logger.error('Thiếu thông tin bắt buộc:');
      missing.forEach((m) => console.log(`  ${chalk.red('•')} ${m}`));
      process.exit(1);
    }

    // Render template
    let htmlContent;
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
  .description('Cập nhật trang Confluence')
  .option('--from-file <path>',   'Đọc toàn bộ input từ file JSON')
  .option('--page-id <id>',       'ID trang cần cập nhật')
  .option('-t, --title <title>',  'Tiêu đề mới (nếu muốn đổi)')
  .option('--template <name>',    'Tên template')
  .option('-d, --data <json>',    'Data JSON để fill vào template')
  .option('-p, --profile <name>', 'Auth profile (mặc định: active profile)')
  .option('--dry-run',            'Chỉ render HTML, không gọi API')
  .action(async (opts) => {
    let input = {};
    if (opts.fromFile) {
      input = loadFromFile(opts.fromFile);
    }

    const pageId       = opts.pageId    || input.pageId;
    const title        = opts.title     || input.title;
    const templateName = opts.template  || input.templateName || input.template;
    const data         = opts.data      ? parseData(opts.data) : (input.data || {});

    const missing = [];
    if (!pageId)       missing.push('--page-id (hoặc pageId trong file)');
    if (!title)        missing.push('--title (hoặc title trong file)');
    if (!templateName) missing.push('--template (hoặc templateName trong file)');

    if (missing.length > 0) {
      logger.error('Thiếu thông tin bắt buộc:');
      missing.forEach((m) => console.log(`  ${chalk.red('•')} ${m}`));
      process.exit(1);
    }

    // Validate template data
    try {
      const { missing: missingVars, warnings } = templateService.validateData(templateName, data);
      if (missingVars.length > 0) {
        logger.error(`Thiếu các biến bắt buộc: ${missingVars.map((v) => v.key).join(', ')}`);
        process.exit(1);
      }
      if (warnings.length > 0) {
        warnings.forEach((v) => {
          logger.warn(`Biến tùy chọn không có giá trị: ${v.key}${v.defaultValue !== undefined ? ` (dùng mặc định: "${v.defaultValue}")` : ''}`);
        });
      }
    } catch (err) {
      logger.error(err.message);
      process.exit(1);
    }

    // Render
    let htmlContent;
    try {
      htmlContent = templateService.renderTemplate(templateName, data);
    } catch (err) {
      logger.error(err.message);
      process.exit(1);
    }

    if (opts.dryRun) {
      logger.info('[DRY RUN] HTML sẽ được gửi lên Confluence:\n');
      logger.divider();
      console.log(htmlContent);
      logger.divider();
      logger.warn('Dry run — không có gì được cập nhật');
      return;
    }

    let profile;
    try {
      profile = configStore.resolveProfile(opts.profile);
    } catch (err) {
      logger.error(err.message);
      process.exit(1);
    }

    const spinner = logger.spinner('Đang cập nhật trang...');
    try {
      const result = await confluenceService.writePage(profile, {
        pageId,
        title,
        htmlContent,
      });
      spinner.stop();
      printResult(result, 'Đã cập nhật trang');
    } catch (err) {
      spinner.fail(chalk.red('Cập nhật trang thất bại'));
      logger.error(err.message);
      process.exit(1);
    }
  });

// ─── page get ─────────────────────────────────────────────────────────────────

page
  .command('get')
  .description('Lấy thông tin trang Confluence')
  .requiredOption('--page-id <id>', 'ID trang')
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
      const data = await confluenceService.getPage(profile, opts.pageId);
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
    } catch (err) {
      spinner.fail(chalk.red('Lấy thông tin trang thất bại'));
      logger.error(err.message);
      process.exit(1);
    }
  });

module.exports = page;
