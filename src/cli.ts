/**
 * Performative Overtime Detector
 * 表演性加班检测器 - 读取HIS排班数据和考勤记录，对比实际业务量，
 * 自动检测在检查前集体刷加班时长的'表演性加班'现象
 */

import { Command } from 'commander';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';
import CliTable3 = require('cli-table3');
import { Analyzer, AnalysisResult } from './analysis/analyzer.js';
import { HtmlReportGenerator } from './report/html-generator.js';
import { JsonReportGenerator } from './report/json-generator.js';
import { MarkdownReportGenerator } from './report/markdown-generator.js';
import { InspectionWindow } from './analysis/inspection-detector.js';

// 启用 Windows Git Bash 下 chalk 的 ANSI 颜色支持
chalk.level = 1;

export interface CliOptions {
  schedulingFile: string;
  attendanceFile: string;
  volumeFile: string;
  outputDir: string;
  threshold: number;
  format: 'html' | 'json' | 'markdown' | 'both';
  inspectionWindow: string[];
  highEfficiencyThreshold: number;
  suspiciousThreshold: number;
}

/**
 * 解析检查窗口字符串
 * 格式：名称:开始日期-结束日期
 * 示例：等级评审:2025-09-01-2025-09-30
 */
function parseInspectionWindow(windowStr: string): InspectionWindow {
  const parts = windowStr.split(':');
  if (parts.length !== 2) {
    throw new Error(`检查窗口格式错误: ${windowStr}，应为 "名称:开始日期-结束日期"`);
  }

  const name = parts[0];
  const dateRangeStr = parts[1];
  const dateParts = dateRangeStr.split('-');

  // 格式应为 YYYY-MM-DD-YYYY-MM-DD，共6个部分
  if (dateParts.length !== 6) {
    throw new Error(`日期格式错误: ${dateRangeStr}，应为 YYYY-MM-DD-YYYY-MM-DD`);
  }

  // 重新组合日期
  const startDate = `${dateParts[0]}-${dateParts[1]}-${dateParts[2]}`;
  const endDate = `${dateParts[3]}-${dateParts[4]}-${dateParts[5]}`;

  return { name, startDate, endDate };
}

/**
 * 解析多个检查窗口字符串
 */
function parseInspectionWindows(windowStrs: string[]): InspectionWindow[] {
  if (windowStrs.length === 0) {
    return [];
  }

  return windowStrs.map(parseInspectionWindow);
}

export function createProgram(): Command {
  const program = new Command();

  program
    .name('detect')
    .description('检测表演性加班现象 - 读取HIS排班数据和考勤记录，对比实际业务量，自动检测在检查前集体刷加班时长的表演性加班现象')
    .version('1.0.0')
    .requiredOption('-s, --scheduling-file <path>', '排班数据 CSV 文件路径')
    .requiredOption('-a, --attendance-file <path>', '考勤数据 CSV 文件路径')
    .requiredOption('-v, --volume-file <path>', '业务量数据 CSV 文件路径')
    .option('-o, --output-dir <path>', '输出目录', './output')
    .option('-t, --threshold <number>', '加班效率比阈值（默认 0.3）', '0.3')
    .option('-f, --format <type>', '输出格式: html, json, markdown, both', 'html')
    .option('-i, --inspection-window <window>', '检查窗口（格式：名称:开始日期-结束日期，可多次指定）', collectInspectionWindows, [])
    .option('--high-efficiency-threshold <number>', '高效加班阈值（默认 0.8）', '0.8')
    .option('--suspicious-threshold <number>', '可疑加班阈值（默认 60）', '60');

  return program;
}

function collectInspectionWindows(value: string, previous: string[]): string[] {
  return previous.concat([value]);
}

export function parseArgs(argv: string[]): CliOptions {
  const program = createProgram();
  program.parse(argv);

  const opts = program.opts();

  return {
    schedulingFile: opts.schedulingFile || '',
    attendanceFile: opts.attendanceFile || '',
    volumeFile: opts.volumeFile || '',
    outputDir: opts.outputDir || './output',
    threshold: parseFloat(opts.threshold) || 0.3,
    format: (opts.format as 'html' | 'json' | 'markdown' | 'both') || 'html',
    inspectionWindow: opts.inspectionWindow || [],
    highEfficiencyThreshold: parseFloat(opts.highEfficiencyThreshold) || 0.8,
    suspiciousThreshold: parseFloat(opts.suspiciousThreshold) || 60,
  };
}

/**
 * 验证输入文件是否存在
 */
function validateInputFiles(options: CliOptions): void {
  const files = [
    { path: options.schedulingFile, name: '排班数据' },
    { path: options.attendanceFile, name: '考勤数据' },
    { path: options.volumeFile, name: '业务量数据' },
  ];

  for (const file of files) {
    if (!existsSync(file.path)) {
      throw new Error(`${file.name}文件不存在: ${file.path}`);
    }
  }
}

/**
 * 执行分析流程
 */
async function executeAnalysis(options: CliOptions): Promise<AnalysisResult> {
  // 创建分析器
  const analyzer = new Analyzer();

  // 配置阈值
  analyzer.setThreshold(options.threshold);
  analyzer.setHighEfficiencyThreshold(options.highEfficiencyThreshold);
  analyzer.setSuspiciousThreshold(options.suspiciousThreshold);

  // 配置检查窗口
  if (options.inspectionWindow.length > 0) {
    const windows = parseInspectionWindows(options.inspectionWindow);
    analyzer.setInspectionWindows(windows);
  }

  // 执行分析
  console.log(chalk.blue('⚙️  ') + chalk.white('开始执行分析...'));
  const result = await analyzer.run(
    options.schedulingFile,
    options.attendanceFile,
    options.volumeFile
  );

  return result;
}

/**
 * 生成输出文件
 */
function generateOutput(result: AnalysisResult, options: CliOptions): void {
  // 确保输出目录存在
  if (!existsSync(options.outputDir)) {
    mkdirSync(options.outputDir, { recursive: true });
  }

  const outputBaseName = join(options.outputDir, 'report');

  // 生成 HTML 报告
  if (options.format === 'html' || options.format === 'both') {
    const htmlGenerator = new HtmlReportGenerator(result);
    const htmlContent = htmlGenerator.generate();
    const htmlPath = join(options.outputDir, 'report.html');
    writeFileSync(htmlPath, htmlContent, 'utf-8');
    console.log(chalk.green('✅ ') + chalk.white('HTML 报告已生成: ') + chalk.cyan(htmlPath));
  }

  // 生成 JSON 报告
  if (options.format === 'json' || options.format === 'both') {
    const jsonGenerator = new JsonReportGenerator(result);
    const jsonContent = jsonGenerator.generate();
    const jsonPath = join(options.outputDir, 'report.json');
    writeFileSync(jsonPath, jsonContent, 'utf-8');
    console.log(chalk.green('✅ ') + chalk.white('JSON 报告已生成: ') + chalk.cyan(jsonPath));
  }

  // 生成 Markdown 报告
  if (options.format === 'markdown' || options.format === 'both') {
    const markdownGenerator = new MarkdownReportGenerator(result);
    const markdownContent = markdownGenerator.generate();
    const markdownPath = join(options.outputDir, 'report.md');
    writeFileSync(markdownPath, markdownContent, 'utf-8');
    console.log(chalk.green('✅ ') + chalk.white('Markdown 报告已生成: ') + chalk.cyan(markdownPath));
  }
}

/**
 * 根据可疑度评分获取颜色函数
 */
function getSuspicionColor(score: number): (text: string) => string {
  if (score >= 60) return chalk.red;
  if (score >= 40) return chalk.yellow;
  return chalk.green;
}

/**
 * 根据分组获取颜色函数
 */
function getGroupColor(group: string): (text: string) => string {
  if (group === 'performative') return chalk.red;
  if (group === 'high_efficiency') return chalk.green;
  return chalk.yellow;
}

/**
 * 获取分组中文标签
 */
function getGroupLabel(group: string): string {
  if (group === 'performative') return '表演性加班';
  if (group === 'high_efficiency') return '高效加班';
  return '正常加班';
}

/**
 * 获取可疑度等级标签
 */
function getSuspicionLabel(score: number): string {
  if (score >= 60) return '高度可疑';
  if (score >= 40) return '可疑';
  return '正常';
}

/**
 * 打印 ASCII 分隔线
 */
function printDivider(): void {
  console.log(chalk.gray('─'.repeat(60)));
}

/**
 * 打印分析摘要到终端（彩色美化版）
 */
function printSummary(result: AnalysisResult): void {
  console.log('\n');
  printDivider();
  console.log(chalk.bold.cyan('              表演性加班检测器 - 分析报告              '));
  printDivider();

  const { summary } = result;

  // 汇总统计卡片
  console.log(chalk.bold('\n📊 分析汇总'));
  printDivider();

  // 使用 ASCII 盒子展示统计
  const statsTable = new CliTable3({
    chars: {
      'top': '┌', 'top-mid': '├', 'top-left': '┌', 'top-right': '┐',
      'bottom': '└', 'bottom-mid': '├', 'bottom-left': '└', 'bottom-right': '┘',
      'left': '│', 'left-mid': '├', 'mid': '─', 'mid-mid': '┼',
      'right': '│', 'right-mid': '┤', 'middle': '│'
    },
    style: { 'padding-left': 1, 'padding-right': 1 },
    colWidths: [20, 15]
  });

  statsTable.push(
    [chalk.gray('分析科室数'), chalk.white(String(summary.totalDepartments))],
    [chalk.gray('高效加班组'), chalk.green(String(summary.highEfficiencyDepartments))],
    [chalk.gray('正常加班组'), chalk.yellow(String(summary.normalDepartments))],
    [chalk.gray('表演性加班组'), chalk.red(String(summary.performativeDepartments))],
    [chalk.gray('全局平均效率比'), chalk.white(summary.overallAvgEfficiency.toFixed(3))],
    [chalk.gray('全局平均可疑度'), getSuspicionColor(summary.overallAvgSuspicion)(summary.overallAvgSuspicion.toFixed(1))]
  );

  console.log(statsTable.toString());

  // 突出显示的可疑科室
  if (summary.peakSuspicionDepartment) {
    console.log(chalk.bold('\n⚠️  最高可疑科室'));
    printDivider();
    console.log(
      chalk.red(`   ${summary.peakSuspicionDepartment}`) +
      chalk.white(` (可疑度: `) +
      chalk.red(`${summary.peakSuspicionScore}`) +
      chalk.white(` 分)`)
    );
  }

  if (summary.anomalousDepartments.length > 0) {
    console.log(chalk.bold('\n🚨 异常科室列表'));
    printDivider();
    for (const dept of summary.anomalousDepartments) {
      console.log(chalk.red(`   • ${dept}`));
    }
  }

  // 科室排名表格
  console.log(chalk.bold('\n📋 科室排名'));
  printDivider();

  const rankTable = new CliTable3({
    chars: {
      'top': '┌', 'top-mid': '├', 'top-left': '┌', 'top-right': '┐',
      'bottom': '└', 'bottom-mid': '├', 'bottom-left': '└', 'bottom-right': '┘',
      'left': '│', 'left-mid': '├', 'mid': '─', 'mid-mid': '┼',
      'right': '│', 'right-mid': '┤', 'middle': '│'
    },
    head: ['排名', '科室', '效率比', '可疑度', '等级', '分组'],
    colWidths: [6, 14, 10, 10, 12, 12],
    style: { 'padding-left': 1, 'padding-right': 1 }
  });

  for (const rank of result.departmentRanks) {
    const suspicionColor = getSuspicionColor(rank.suspicionScore);
    const groupColor = getGroupColor(rank.group);

    rankTable.push([
      chalk.white(String(rank.rank)),
      rank.department,
      rank.avgEfficiencyRatio.toFixed(3),
      suspicionColor(`${rank.suspicionScore}`),
      suspicionColor(getSuspicionLabel(rank.suspicionScore)),
      groupColor(getGroupLabel(rank.group))
    ]);
  }

  console.log(rankTable.toString());

  // 每个科室的洞察
  console.log(chalk.bold('\n💡 科室洞察'));
  printDivider();

  for (const rank of result.departmentRanks) {
    const groupColor = getGroupColor(rank.group);
    console.log(chalk.white(`\n${rank.rank}. ${groupColor(rank.department)}`));
    console.log(chalk.gray(`   ${rank.insight}`));
  }

  console.log('\n');
  printDivider();
  console.log(chalk.bold.cyan('                    分析完成                     '));
  printDivider();
  console.log('');
}

export async function run(options: CliOptions): Promise<void> {
  try {
    console.log(chalk.bold.cyan('\n╔══════════════════════════════════════════════════╗'));
    console.log(chalk.bold.cyan('║           表演性加班检测器 v1.0.0                 ║'));
    console.log(chalk.bold.cyan('╚══════════════════════════════════════════════════╝\n'));

    // 验证输入文件
    console.log(chalk.blue('📂 ') + chalk.white('验证输入文件...'));
    validateInputFiles(options);
    console.log(chalk.green('✅ ') + chalk.white('输入文件验证通过\n'));

    // 执行分析
    const result = await executeAnalysis(options);

    // 生成输出
    console.log(chalk.blue('📄 ') + chalk.white('生成输出报告...'));
    generateOutput(result, options);

    // 打印摘要
    printSummary(result);

  } catch (error) {
    console.error(chalk.red('\n❌ 分析失败: ') + chalk.white(error instanceof Error ? error.message : String(error)));
    process.exit(1);
  }
}

// Main entry point when run directly
const program = createProgram();

program.action(async (options) => {
  const cliOptions: CliOptions = {
    schedulingFile: options.schedulingFile,
    attendanceFile: options.attendanceFile,
    volumeFile: options.volumeFile,
    outputDir: options.outputDir || './output',
    threshold: parseFloat(options.threshold) || 0.3,
    format: (options.format as 'html' | 'json' | 'markdown' | 'both') || 'html',
    inspectionWindow: options.inspectionWindow || [],
    highEfficiencyThreshold: parseFloat(options.highEfficiencyThreshold) || 0.8,
    suspiciousThreshold: parseFloat(options.suspiciousThreshold) || 60,
  };

  await run(cliOptions);
});

program.parse();
