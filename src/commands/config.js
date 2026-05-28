'use strict';

const { Command } = require('commander');
const inquirer    = require('inquirer');
const chalk       = require('chalk');
const logger      = require('../utils/logger');
const configStore = require('../utils/configStore');
const { maskSecret } = require('../utils/auth');
const { testConnection } = require('../services/confluenceService');

const config = new Command('config');
config.description('Quản lý profiles xác thực Confluence');

// ─── config set ───────────────────────────────────────────────────────────────

config
  .command('set')
  .description('Tạo hoặc cập nhật một profile')
  .option('-p, --profile <name>', 'Tên profile (mặc định: default)')
  .action(async (opts) => {
    const profileName = opts.profile || 'default';

    logger.info(`Thiết lập profile: ${chalk.bold(profileName)}`);
    logger.divider();

    // Bước 1: Deployment type
    const { deploymentType } = await inquirer.prompt([
      {
        type: 'list',
        name: 'deploymentType',
        message: 'Loại Confluence deployment:',
        choices: [
          { name: 'Cloud (atlassian.net)', value: 'cloud' },
          { name: 'Server', value: 'server' },
          { name: 'Data Center', value: 'dc' },
        ],
      },
    ]);

    // Bước 2: Base URL
    const { baseUrl } = await inquirer.prompt([
      {
        type: 'input',
        name: 'baseUrl',
        message: 'Base URL (vd: https://mycompany.atlassian.net/wiki):',
        validate: (v) => {
          if (!v.startsWith('http')) return 'URL phải bắt đầu bằng http:// hoặc https://';
          return true;
        },
        filter: (v) => v.replace(/\/$/, ''),
      },
    ]);

    // Bước 3: Auth method (phụ thuộc deployment type)
    let authMethodChoices;
    if (deploymentType === 'cloud') {
      authMethodChoices = [
        { name: 'API Token (Basic Auth) — khuyến nghị', value: 'cloud_basic' },
      ];
    } else {
      authMethodChoices = [
        { name: 'Personal Access Token (Bearer) — khuyến nghị cho DC v7.9+', value: 'pat' },
        { name: 'Username & Password (Basic Auth)', value: 'server_basic' },
      ];
    }

    const { authMethod } = await inquirer.prompt([
      {
        type: 'list',
        name: 'authMethod',
        message: 'Phương thức xác thực:',
        choices: authMethodChoices,
      },
    ]);

    // Bước 4: Thu thập thông tin auth
    let auth = {};
    if (authMethod === 'cloud_basic') {
      const answers = await inquirer.prompt([
        {
          type: 'input',
          name: 'email',
          message: 'Email tài khoản Atlassian:',
          validate: (v) => v.includes('@') || 'Email không hợp lệ',
        },
        {
          type: 'password',
          name: 'apiToken',
          message: 'API Token (tạo tại: id.atlassian.com/manage-profile/security/api-tokens):',
          validate: (v) => v.length > 0 || 'API Token không được để trống',
        },
      ]);
      auth = { email: answers.email, apiToken: answers.apiToken };
    } else if (authMethod === 'server_basic') {
      logger.warn('Lưu ý: Mật khẩu sẽ được lưu dưới dạng plain text trong config file.');
      const answers = await inquirer.prompt([
        {
          type: 'input',
          name: 'username',
          message: 'Username:',
          validate: (v) => v.length > 0 || 'Username không được để trống',
        },
        {
          type: 'password',
          name: 'password',
          message: 'Password:',
          validate: (v) => v.length > 0 || 'Password không được để trống',
        },
      ]);
      auth = { username: answers.username, password: answers.password };
    } else if (authMethod === 'pat') {
      const answers = await inquirer.prompt([
        {
          type: 'password',
          name: 'token',
          message: 'Personal Access Token:',
          validate: (v) => v.length > 0 || 'Token không được để trống',
        },
      ]);
      auth = { token: answers.token };
    }

    // Lưu profile
    configStore.setProfile(profileName, { deploymentType, baseUrl, authMethod, auth });

    // Nếu chưa có active profile, set làm default
    if (!configStore.profileExists(configStore.getActiveProfileName())) {
      configStore.setActiveProfile(profileName);
    }

    logger.divider();
    logger.success(`Profile "${chalk.bold(profileName)}" đã được lưu`);
    logger.dim(`Config file: ${configStore.getConfigPath()}`);

    // Hỏi test ngay không
    const { doTest } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'doTest',
        message: 'Test kết nối ngay?',
        default: true,
      },
    ]);

    if (doTest) {
      await runTest(profileName);
    }
  });

// ─── config list ──────────────────────────────────────────────────────────────

config
  .command('list')
  .description('Liệt kê tất cả profiles')
  .action(() => {
    const profiles = configStore.getAllProfiles();
    const active   = configStore.getActiveProfileName();
    const names    = Object.keys(profiles);

    if (names.length === 0) {
      logger.warn('Chưa có profile nào. Chạy: confluence-cli config set');
      return;
    }

    logger.divider();
    names.forEach((name) => {
      const p      = profiles[name];
      const marker = name === active ? chalk.green(' ◀ active') : '';
      console.log(`  ${chalk.bold(name)}${marker}`);
      console.log(`    ${chalk.dim(p.baseUrl)}  [${p.authMethod}]`);
    });
    logger.divider();
    console.log(chalk.dim(`Config: ${configStore.getConfigPath()}`));
  });

// ─── config show ──────────────────────────────────────────────────────────────

config
  .command('show')
  .description('Xem chi tiết profile (thông tin nhạy cảm được ẩn)')
  .option('-p, --profile <name>', 'Tên profile (mặc định: active profile)')
  .action((opts) => {
    let profile, profileName;
    try {
      const resolved = configStore.resolveProfile(opts.profile);
      profileName = resolved.name;
      profile     = resolved;
    } catch (err) {
      logger.error(err.message);
      process.exit(1);
    }

    const active = configStore.getActiveProfileName();
    logger.divider();
    logger.field('Profile:', chalk.bold(profileName) + (profileName === active ? chalk.green(' (active)') : ''));
    logger.field('Base URL:', profile.baseUrl);
    logger.field('Auth method:', profile.authMethod);

    if (profile.authMethod === 'cloud_basic') {
      logger.field('Email:', profile.auth.email);
      logger.field('API Token:', maskSecret(profile.auth.apiToken));
    } else if (profile.authMethod === 'server_basic') {
      logger.field('Username:', profile.auth.username);
      logger.field('Password:', maskSecret(profile.auth.password));
    } else if (profile.authMethod === 'pat') {
      logger.field('Token:', maskSecret(profile.auth.token));
    }
    logger.divider();
  });

// ─── config use ───────────────────────────────────────────────────────────────

config
  .command('use <profileName>')
  .description('Đặt profile active')
  .action((profileName) => {
    if (!configStore.profileExists(profileName)) {
      logger.error(`Profile "${profileName}" không tồn tại`);
      logger.info('Xem danh sách profiles: confluence-cli config list');
      process.exit(1);
    }
    configStore.setActiveProfile(profileName);
    logger.success(`Active profile: ${chalk.bold(profileName)}`);
  });

// ─── config delete ────────────────────────────────────────────────────────────

config
  .command('delete <profileName>')
  .description('Xóa một profile')
  .action(async (profileName) => {
    if (!configStore.profileExists(profileName)) {
      logger.error(`Profile "${profileName}" không tồn tại`);
      process.exit(1);
    }

    const { confirm } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'confirm',
        message: `Xóa profile "${profileName}"?`,
        default: false,
      },
    ]);

    if (!confirm) {
      logger.info('Đã hủy');
      return;
    }

    configStore.deleteProfile(profileName);

    // Nếu xóa active profile, reset về 'default'
    if (configStore.getActiveProfileName() === profileName) {
      configStore.setActiveProfile('default');
    }

    logger.success(`Đã xóa profile "${profileName}"`);
  });

// ─── config test ──────────────────────────────────────────────────────────────

config
  .command('test')
  .description('Test kết nối Confluence')
  .option('-p, --profile <name>', 'Tên profile (mặc định: active profile)')
  .action(async (opts) => {
    await runTest(opts.profile);
  });

// ─── Helper ───────────────────────────────────────────────────────────────────

async function runTest(profileName) {
  let profile;
  try {
    profile = configStore.resolveProfile(profileName);
  } catch (err) {
    logger.error(err.message);
    process.exit(1);
  }

  const spinner = logger.spinner(`Đang kết nối tới ${profile.baseUrl} ...`);
  try {
    await testConnection(profile);
    spinner.succeed(chalk.green(`Kết nối thành công — profile: ${chalk.bold(profile.name)}`));
  } catch (err) {
    spinner.fail(chalk.red(`Kết nối thất bại: ${err.message}`));
    process.exit(1);
  }
}

module.exports = config;
