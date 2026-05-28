#!/usr/bin/env node

'use strict';

const { program } = require('commander');
const { version } = require('../package.json');

const configCommand = require('../src/commands/config');
const pageCommand   = require('../src/commands/page');
const templateCommand = require('../src/commands/template');

program
  .name('confluence-cli')
  .description('CLI tool để tạo và cập nhật trang Confluence với hệ thống template')
  .version(version);

program.addCommand(configCommand);
program.addCommand(pageCommand);
program.addCommand(templateCommand);

program.parse(process.argv);
