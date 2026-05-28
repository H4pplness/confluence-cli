'use strict';

const chalk = require('chalk');
const ora   = require('ora');

const logger = {
  success: (msg) => console.log(chalk.green('✔ ') + msg),
  error:   (msg) => console.error(chalk.red('✖ ') + msg),
  warn:    (msg) => console.warn(chalk.yellow('⚠ ') + msg),
  info:    (msg) => console.log(chalk.cyan('ℹ ') + msg),
  dim:     (msg) => console.log(chalk.dim(msg)),

  // Divider line
  divider: (char = '─', len = 50) => console.log(chalk.dim(char.repeat(len))),

  // Labeled key-value
  field: (label, value) => {
    const pad = String(label).padEnd(16);
    console.log(`  ${chalk.bold(pad)} ${value}`);
  },

  // Spinner
  spinner: (text) => ora({ text, color: 'cyan' }).start(),
};

module.exports = logger;
