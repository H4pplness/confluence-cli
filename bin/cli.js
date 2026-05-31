#!/usr/bin/env node

'use strict';

const { program } = require('commander');
const { version } = require('../package.json');

const configCommand = require('../src/commands/config');
const pageCommand   = require('../src/commands/page');
const templateCommand = require('../src/commands/template');

program
  .name('confluence-cli')
  .description('CLI tool de tao trang Confluence tu template va cap nhat trang qua storage HTML')
  .version(version);

program.addCommand(configCommand);
program.addCommand(pageCommand);
program.addCommand(templateCommand);

program.parse(process.argv);
