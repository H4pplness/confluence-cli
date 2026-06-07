#!/usr/bin/env node

'use strict';

const { program } = require('commander');
const { version } = require('../package.json');

const configCommand   = require('../src/commands/config');
const pageCommand     = require('../src/commands/page');
const templateCommand = require('../src/commands/template');
const searchCommand   = require('../src/commands/search');

program
  .name('confluence-cli')
  .description('CLI tool de tao va cap nhat trang Confluence bang template hoac storage HTML')
  .version(version);

program.addCommand(configCommand);
program.addCommand(pageCommand);
program.addCommand(templateCommand);
program.addCommand(searchCommand);

program.parse(process.argv);
