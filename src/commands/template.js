'use strict';

const { Command } = require('commander');
const inquirer    = require('inquirer');
const chalk       = require('chalk');
const fs          = require('fs');
const path        = require('path');
const logger      = require('../utils/logger');
const tStore      = require('../utils/templateStore');

const template = new Command('template');
template.description('Quản lý templates');

// Seed built-in templates khi lần đầu dùng
tStore.seedBuiltinTemplates();

// ─── template list ────────────────────────────────────────────────────────────

template
  .command('list')
  .description('Liệt kê tất cả templates')
  .action(() => {
    const names = tStore.listTemplates();
    if (names.length === 0) {
      logger.warn('Chưa có template nào. Chạy: confluence-cli template create');
      return;
    }

    logger.divider();
    console.log(chalk.bold('  Templates:\n'));
    names.forEach((name) => {
      const meta = tStore.loadMeta(name);
      const display = meta ? meta.displayName || name : name;
      const desc    = meta ? meta.description  || '' : '';
      const vars    = meta ? (meta.variables || []).length : '?';
      console.log(`  ${chalk.cyan(name.padEnd(25))} ${chalk.bold(display)}`);
      if (desc) console.log(`  ${''.padEnd(25)} ${chalk.dim(desc)}`);
      console.log(`  ${''.padEnd(25)} ${chalk.dim(`${vars} biến`)}\n`);
    });
    logger.divider();
    console.log(chalk.dim(`Templates dir: ${tStore.getTemplateDir()}`));
  });

// ─── template detail ──────────────────────────────────────────────────────────

template
  .command('detail <name>')
  .description('Xem chi tiết template (variables + metadata)')
  .option('--full', 'Hiển thị toàn bộ HTML template')
  .action((name, opts) => {
    if (!tStore.templateExists(name)) {
      logger.error(`Template "${name}" không tồn tại`);
      logger.info('Xem danh sách: confluence-cli template list');
      process.exit(1);
    }

    const { content, metadata } = tStore.loadTemplate(name);

    logger.divider();
    logger.field('Template:', chalk.cyan(metadata.name || name));
    logger.field('Display:', chalk.bold(metadata.displayName || name));
    if (metadata.description) logger.field('Mô tả:', metadata.description);
    if (metadata.author)      logger.field('Tác giả:', metadata.author);
    if (metadata.updatedAt)   logger.field('Cập nhật:', metadata.updatedAt.slice(0, 10));
    logger.divider();

    const vars = metadata.variables || [];
    if (vars.length === 0) {
      logger.info('Template này không có biến nào');
    } else {
      console.log(chalk.bold(`  Variables (${vars.length}):\n`));
      vars.forEach((v, i) => {
        const required = v.required
          ? chalk.red(' ★ bắt buộc')
          : chalk.dim(` (tùy chọn${v.defaultValue !== undefined ? `, mặc định: "${v.defaultValue}"` : ''})`);

        console.log(`  [${i + 1}] ${chalk.cyan(v.key.padEnd(25))}${required}`);
        if (v.label) console.log(`      ${chalk.bold(v.label)}`);
        if (v.description) console.log(`      ${chalk.dim('→ ' + v.description)}`);
        console.log();
      });
    }

    if (!opts.full) {
      logger.divider();
      logger.dim(`Để xem toàn bộ HTML template, thêm flag: --full`);
      logger.divider();
      return;
    }

    // --full: hiện HTML
    logger.divider();
    console.log(chalk.bold('  HTML Template Content:\n'));
    logger.divider();
    console.log(chalk.dim(content));
    logger.divider();
  });

// ─── template create ──────────────────────────────────────────────────────────

template
  .command('create')
  .description('Tạo template mới')
  .option('-n, --name <name>', 'Tên template (slug, không dấu, không cách)')
  .option('-f, --file <path>', 'Đường dẫn tới file .hbs có sẵn')
  .option('--meta <path>', 'Đường dẫn tới file metadata .json có sẵn (dùng kèm --file)')
  .action(async (opts) => {
    // Lấy tên template
    let templateName = opts.name;
    if (!templateName) {
      const ans = await inquirer.prompt([{
        type: 'input',
        name: 'name',
        message: 'Tên template (slug, vd: feature-design):',
        validate: (v) => {
          if (!v) return 'Tên không được để trống';
          if (!/^[a-z0-9-_]+$/.test(v)) return 'Chỉ dùng chữ thường, số, dấu - và _';
          return true;
        },
      }]);
      templateName = ans.name;
    }

    if (tStore.templateExists(templateName)) {
      const { overwrite } = await inquirer.prompt([{
        type: 'confirm',
        name: 'overwrite',
        message: `Template "${templateName}" đã tồn tại. Ghi đè?`,
        default: false,
      }]);
      if (!overwrite) { logger.info('Đã hủy'); return; }
    }

    // Nếu có --file, đọc từ file
    if (opts.file) {
      if (!fs.existsSync(opts.file)) {
        logger.error(`File không tìm thấy: ${opts.file}`);
        process.exit(1);
      }
      const content = fs.readFileSync(opts.file, 'utf-8');

      let metadata = { name: templateName, variables: [] };
      if (opts.meta) {
        if (!fs.existsSync(opts.meta)) {
          logger.error(`File metadata không tìm thấy: ${opts.meta}`);
          process.exit(1);
        }
        metadata = JSON.parse(fs.readFileSync(opts.meta, 'utf-8'));
      } else {
        // Tự detect variables từ HBS
        const matches = content.match(/\{\{[^#/!>][^}]*\}\}/g) || [];
        const detected = [...new Set(
          matches
            .map((m) => m.replace(/\{+|\}+/g, '').trim().split(' ')[0])
            .filter((k) => !k.startsWith('_') && k !== 'else')
        )];
        if (detected.length > 0) {
          logger.info(`Đã phát hiện ${detected.length} biến: ${detected.join(', ')}`);
        }
        metadata.variables = detected.map((k) => ({
          key: k,
          label: k,
          description: '',
          required: true,
          type: 'text',
        }));
      }

      tStore.saveTemplate(templateName, content, metadata);
      logger.success(`Template "${chalk.bold(templateName)}" đã được tạo từ file`);
      return;
    }

    // Interactive creation
    const meta = await inquirer.prompt([
      {
        type: 'input',
        name: 'displayName',
        message: 'Tên hiển thị:',
        default: templateName,
      },
      {
        type: 'input',
        name: 'description',
        message: 'Mô tả ngắn:',
      },
      {
        type: 'input',
        name: 'author',
        message: 'Tác giả:',
      },
    ]);

    // Thu thập variables
    const variables = [];
    let addMore = true;

    console.log(chalk.dim('\n(Thêm các biến mà template cần. Nhấn Enter không nhập để kết thúc)\n'));

    while (addMore) {
      const varAns = await inquirer.prompt([
        {
          type: 'input',
          name: 'key',
          message: 'Tên biến (slug):',
          validate: (v) => {
            if (!v) return true; // Để trống = kết thúc
            if (!/^[a-z0-9_]+$/.test(v)) return 'Chỉ dùng chữ thường, số, dấu _';
            return true;
          },
        },
      ]);

      if (!varAns.key) { addMore = false; break; }

      const varDetail = await inquirer.prompt([
        { type: 'input',   name: 'label',        message: 'Label hiển thị:', default: varAns.key },
        { type: 'input',   name: 'description',  message: 'Mô tả biến:' },
        { type: 'confirm', name: 'required',      message: 'Bắt buộc?', default: true },
        {
          type: 'input',
          name: 'defaultValue',
          message: 'Giá trị mặc định (để trống nếu không có):',
          when: (a) => !a.required,
        },
      ]);

      variables.push({
        key: varAns.key,
        label: varDetail.label,
        description: varDetail.description,
        required: varDetail.required,
        type: 'text',
        ...(varDetail.defaultValue !== undefined ? { defaultValue: varDetail.defaultValue } : {}),
      });

      const { cont } = await inquirer.prompt([{
        type: 'confirm',
        name: 'cont',
        message: 'Thêm biến tiếp?',
        default: true,
      }]);
      addMore = cont;
    }

    // Sinh template HTML mẫu từ variables
    const varTags = variables.map((v) =>
      `\n<h2>${v.label}</h2>\n<p>{{{${v.key}}}}</p>`
    ).join('\n');
    const defaultContent = `<h1>{{_title}}</h1>${varTags}\n\n<hr/>\n<p><em>Tài liệu tạo bởi confluence-cli | {{_generated_at}}</em></p>\n`;

    const { editNow } = await inquirer.prompt([{
      type: 'confirm',
      name: 'editNow',
      message: 'Template HTML mẫu đã được tạo tự động. Dùng nội dung mặc định này?',
      default: true,
    }]);

    const content = editNow
      ? defaultContent
      : defaultContent; // Có thể mở rộng sau: mở editor

    const metadata = {
      name: templateName,
      displayName: meta.displayName,
      description: meta.description,
      author: meta.author,
      variables,
    };

    tStore.saveTemplate(templateName, content, metadata);
    logger.success(`Template "${chalk.bold(templateName)}" đã được tạo`);
    logger.dim(`Chỉnh sửa nội dung HTML tại: ${tStore.getTemplateDir()}/${templateName}.hbs`);
  });

// ─── template delete ──────────────────────────────────────────────────────────

template
  .command('delete <name>')
  .description('Xóa template')
  .action(async (name) => {
    if (!tStore.templateExists(name)) {
      logger.error(`Template "${name}" không tồn tại`);
      process.exit(1);
    }

    const { confirm } = await inquirer.prompt([{
      type: 'confirm',
      name: 'confirm',
      message: `Xóa template "${name}"?`,
      default: false,
    }]);

    if (!confirm) { logger.info('Đã hủy'); return; }

    tStore.deleteTemplate(name);
    logger.success(`Đã xóa template "${name}"`);
  });

// ─── template export ──────────────────────────────────────────────────────────

template
  .command('export <name>')
  .description('Export template ra file')
  .option('-o, --output <dir>', 'Thư mục đích (mặc định: thư mục hiện tại)')
  .action((name, opts) => {
    if (!tStore.templateExists(name)) {
      logger.error(`Template "${name}" không tồn tại`);
      process.exit(1);
    }

    const outDir  = opts.output || process.cwd();
    const content = tStore.loadContent(name);
    const meta    = tStore.loadMeta(name);

    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, `${name}.hbs`),  content, 'utf-8');
    fs.writeFileSync(path.join(outDir, `${name}.json`), JSON.stringify(meta, null, 2), 'utf-8');

    logger.success(`Đã export template "${name}" ra ${outDir}`);
  });

// ─── template import ──────────────────────────────────────────────────────────

template
  .command('import <hbsFile> <metaFile>')
  .description('Import template từ file .hbs và .json')
  .action(async (hbsFile, metaFile) => {
    if (!fs.existsSync(hbsFile)) {
      logger.error(`File không tìm thấy: ${hbsFile}`);
      process.exit(1);
    }
    if (!fs.existsSync(metaFile)) {
      logger.error(`File metadata không tìm thấy: ${metaFile}`);
      process.exit(1);
    }

    const content  = fs.readFileSync(hbsFile, 'utf-8');
    const metadata = JSON.parse(fs.readFileSync(metaFile, 'utf-8'));
    const name     = metadata.name || path.basename(hbsFile, '.hbs');

    if (tStore.templateExists(name)) {
      const { overwrite } = await inquirer.prompt([{
        type: 'confirm',
        name: 'overwrite',
        message: `Template "${name}" đã tồn tại. Ghi đè?`,
        default: false,
      }]);
      if (!overwrite) { logger.info('Đã hủy'); return; }
    }

    tStore.saveTemplate(name, content, metadata);
    logger.success(`Đã import template "${chalk.bold(name)}"`);
  });

module.exports = template;
