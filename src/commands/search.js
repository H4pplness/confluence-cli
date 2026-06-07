'use strict';

const { Command } = require('commander');
const chalk  = require('chalk');
const logger = require('../utils/logger');
const configStore       = require('../utils/configStore');
const confluenceService = require('../services/confluenceService');

const search = new Command('search');
search
  .description('Tim kiem trang Confluence bang CQL hoac tu khoa')
  .argument('[query...]', 'Tu khoa tim kiem (tu dong chuyen thanh CQL)')
  .option('--cql <cql>',          'CQL query truc tiep (uu tien hon tu khoa)')
  .option('-s, --space <key>',    'Gioi han tim kiem trong space')
  .option('-l, --limit <n>',      'So ket qua toi da (mac dinh: 10)', parseInt)
  .option('--start <n>',          'Vi tri bat dau (phan trang)', parseInt)
  .option('-p, --profile <name>', 'Auth profile (mac dinh: active profile)')
  .action(async (queryWords, opts) => {
    let cql = opts.cql;

    if (!cql) {
      const text = queryWords.join(' ').trim();
      if (!text) {
        logger.error('Can truyen tu khoa tim kiem hoac --cql.');
        logger.info('Vi du: confluence-cli search "huong dan" --space DEV');
        logger.info('       confluence-cli search --cql "type=page AND label=release"');
        process.exit(1);
      }
      const parts = [`text ~ "${text}"`];
      if (opts.space) {
        parts.push(`space = "${opts.space}"`);
      }
      cql = parts.join(' AND ');
    } else if (opts.space && !cql.toLowerCase().includes('space')) {
      cql = `${cql} AND space = "${opts.space}"`;
    }

    let profile;
    try {
      profile = configStore.resolveProfile(opts.profile);
    } catch (err) {
      logger.error(err.message);
      process.exit(1);
    }

    const spinner = logger.spinner('Dang tim kiem...');
    try {
      const data = await confluenceService.searchContent(profile, {
        cql,
        limit: opts.limit || 10,
        start: opts.start || 0,
      });
      spinner.stop();

      const results = data.results || [];
      if (results.length === 0) {
        logger.warn('Khong tim thay ket qua nao.');
        return;
      }

      logger.success(`Tim thay ${chalk.bold(data.totalSize || results.length)} ket qua (hien thi ${results.length}):`);
      logger.divider();

      results.forEach((item, idx) => {
        const num = (opts.start || 0) + idx + 1;
        const spaceKey = item.space ? item.space.key : '-';
        const version  = item.version ? `v${item.version.number}` : '';
        const url = item._links && item._links.webui
          ? (data._links && data._links.base ? data._links.base + item._links.webui : item._links.webui)
          : '';

        console.log(`  ${chalk.dim(`${num}.`)} ${chalk.bold(item.title)}`);
        console.log(`     ${chalk.dim('ID:')} ${item.id}  ${chalk.dim('Space:')} ${spaceKey}  ${chalk.dim(version)}`);
        if (url) {
          console.log(`     ${chalk.cyan(url)}`);
        }
        console.log();
      });

      if (data.totalSize && data.totalSize > (opts.start || 0) + results.length) {
        const nextStart = (opts.start || 0) + results.length;
        logger.info(`Con ${data.totalSize - nextStart} ket qua. Dung --start ${nextStart} de xem tiep.`);
      }
    } catch (err) {
      spinner.fail(chalk.red('Tim kiem that bai'));
      logger.error(err.message);
      process.exit(1);
    }
  });

module.exports = search;
