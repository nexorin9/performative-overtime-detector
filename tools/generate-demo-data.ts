/**
 * 演示数据生成器
 * 根据用户输入的参数自动生成包含表演性加班模式的演示数据
 */

import * as fs from 'fs';
import * as path from 'path';
import { Command } from 'commander';

interface DepartmentConfig {
  name: string;
  doctors: string[];
  baseRegistrations: number;
  baseSurgeries: number;
  baseDischarges: number;
}

interface MonthData {
  month: string; // YYYY-MM
  registrations: number;
  surgeries: number;
  discharges: number;
  overtimeMultiplier: number;
  isPerformative: boolean;
}

/**
 * 生成指定范围内的随机数
 */
function randomInRange(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

/**
 * 生成随机整数
 */
function randomInt(min: number, max: number): number {
  return Math.floor(randomInRange(min, max + 1));
}

/**
 * 格式化日期为 YYYY-MM-DD
 */
function formatDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * 生成医生ID列表
 */
function generateDoctorIds(count: number, prefix: string): string[] {
  return Array.from({ length: count }, (_, i) => `${prefix}${String(i + 1).padStart(3, '0')}`);
}

/**
 * 创建科室配置
 */
function createDepartments(count: number): DepartmentConfig[] {
  const departmentNames = [
    '骨科', '心内科', '呼吸科', '消化科', '神经内科',
    '普外科', '泌尿外科', '神经外科', '儿科', '妇产科',
    '眼科', '耳鼻喉科', '口腔科', '皮肤科', '急诊科'
  ];

  return Array.from({ length: count }, (_, i) => ({
    name: departmentNames[i % departmentNames.length],
    doctors: generateDoctorIds(5, departmentNames[i % departmentNames.length].charAt(0)),
    baseRegistrations: randomInt(250, 400),
    baseSurgeries: randomInt(12, 30),
    baseDischarges: randomInt(30, 55),
  }));
}

/**
 * 生成每月数据（包含表演性加班模式）
 */
function generateMonthlyData(
  startYear: number,
  startMonth: number,
  monthsCount: number,
  department: DepartmentConfig,
  performativeMonthIndex: number // 表演性加班的月份索引（例如：评审前的月份）
): MonthData[] {
  const data: MonthData[] = [];
  let currentYear = startYear;
  let currentMonth = startMonth;

  for (let i = 0; i < monthsCount; i++) {
    // 计算季节性波动（冬季/夏季略低，春秋季略高）
    const seasonalFactor = 1 + 0.1 * Math.sin((currentMonth - 3) * Math.PI / 6);

    // 业务量随时间缓慢增长（每月约1-2%）
    const growthFactor = 1 + (i * 0.015);

    // 正常月份：加班与业务量正相关
    // 表演性月份（通常是评审/检查前）：加班增加但业务量不增加
    const isPerformative = i === performativeMonthIndex;
    const overtimeMultiplier = isPerformative
      ? randomInRange(1.8, 2.5)  // 表演性加班：加班显著增加
      : randomInRange(0.9, 1.3); // 正常加班：略有波动

    // 业务量计算
    let registrations: number;
    let surgeries: number;
    let discharges: number;

    if (isPerformative) {
      // 表演性月份：业务量保持平稳或略降（不配合加班增长）
      registrations = Math.round(department.baseRegistrations * seasonalFactor * randomInRange(0.95, 1.05));
      surgeries = Math.round(department.baseSurgeries * seasonalFactor * randomInRange(0.9, 1.0));
      discharges = Math.round(department.baseDischarges * seasonalFactor * randomInRange(0.92, 1.02));
    } else {
      // 正常月份：业务量随季节和时间增长
      registrations = Math.round(department.baseRegistrations * seasonalFactor * growthFactor * randomInRange(0.95, 1.15));
      surgeries = Math.round(department.baseSurgeries * seasonalFactor * growthFactor * randomInRange(0.9, 1.2));
      discharges = Math.round(department.baseDischarges * seasonalFactor * growthFactor * randomInRange(0.9, 1.15));
    }

    data.push({
      month: `${currentYear}-${String(currentMonth).padStart(2, '0')}`,
      registrations,
      surgeries,
      discharges,
      overtimeMultiplier,
      isPerformative,
    });

    // 更新年月
    currentMonth++;
    if (currentMonth > 12) {
      currentMonth = 1;
      currentYear++;
    }
  }

  return data;
}

/**
 * 生成排班数据
 */
function generateSchedulingData(
  departments: DepartmentConfig[],
  monthlyDataMap: Map<string, MonthData[]>,
  startYear: number,
  startMonth: number
): string[] {
  const lines: string[] = ['department,doctor_id,date,planned_hours'];

  // 每月工作日数（约22天）
  const workDaysPerMonth = 22;

  let currentYear = startYear;
  let currentMonth = startMonth;

  // 遍历所有月份
  for (const dept of departments) {
    const deptMonthlyData = monthlyDataMap.get(dept.name) || [];

    for (const monthData of deptMonthlyData) {
      // 每天一名医生计划工作8小时
      for (let day = 1; day <= workDaysPerMonth; day++) {
        const date = formatDate(currentYear, currentMonth, day);
        for (const doctorId of dept.doctors) {
          lines.push(`${dept.name},${doctorId},${date},8`);
        }
      }
    }

    // 更新年月
    currentMonth++;
    if (currentMonth > 12) {
      currentMonth = 1;
      currentYear++;
    }
  }

  return lines;
}

/**
 * 生成考勤数据
 */
function generateAttendanceData(
  departments: DepartmentConfig[],
  monthlyDataMap: Map<string, MonthData[]>,
  startYear: number,
  startMonth: number
): string[] {
  const lines: string[] = ['department,doctor_id,date,clock_in,clock_duration,actual_hours,overtime_hours'];

  // 每月工作日数
  const workDaysPerMonth = 22;
  const baseWorkHours = 8;

  let currentYear = startYear;
  let currentMonth = startMonth;

  for (const dept of departments) {
    const deptMonthlyData = monthlyDataMap.get(dept.name) || [];

    for (const monthData of deptMonthlyData) {
      for (let day = 1; day <= workDaysPerMonth; day++) {
        const date = formatDate(currentYear, currentMonth, day);

        for (const doctorId of dept.doctors) {
          // 基础打卡时间 08:00
          const clockIn = '08:00';

          // 根据加班倍数计算实际工作时长
          // 正常月份：平均加班 1-2 小时
          // 表演性月份：平均加班 3-6 小时
          const baseOvertime = randomInRange(0.5, 2.0);
          const overtimeHours = Math.round(baseOvertime * monthData.overtimeMultiplier * 10) / 10;

          const actualHours = baseWorkHours + overtimeHours;
          const clockDuration = actualHours;

          lines.push(`${dept.name},${doctorId},${date},${clockIn},${clockDuration},${actualHours},${overtimeHours}`);
        }
      }
    }

    // 更新年月
    currentMonth++;
    if (currentMonth > 12) {
      currentMonth = 1;
      currentYear++;
    }
  }

  return lines;
}

/**
 * 生成业务量数据
 */
function generateVolumeData(
  departments: DepartmentConfig[],
  monthlyDataMap: Map<string, MonthData[]>
): string[] {
  const lines: string[] = ['department,date,registrations,surgeries,discharges'];

  for (const dept of departments) {
    const deptMonthlyData = monthlyDataMap.get(dept.name) || [];

    for (const monthData of deptMonthlyData) {
      lines.push(
        `${dept.name},${monthData.month},${monthData.registrations},${monthData.surgeries},${monthData.discharges}`
      );
    }
  }

  return lines;
}

/**
 * 主函数
 */
async function main() {
  const program = new Command();

  program
    .name('generate-demo-data')
    .description('生成包含表演性加班模式的演示数据')
    .version('1.0.0')
    .option('-d, --departments <number>', '科室数量', '3')
    .option('-m, --months <number>', '月份数量', '12')
    .option('-o, --output <path>', '输出目录', 'data/demo')
    .option('-s, --start-month <YYYY-MM>', '开始月份', '2025-01')
    .option('-p, --performative-month <number>', '表演性加班月份（1-based，如设为0则随机）', '0')
    .parse(process.argv);

  const options = program.opts();

  const departmentCount = parseInt(options.departments, 10);
  const monthsCount = parseInt(options.months, 10);
  const outputDir = options.output;
  const startMonthStr = options.startMonth;
  const performativeMonthIndex = parseInt(options.performativeMonth, 10) - 1; // 转为0-based

  // 解析开始月份
  const [startYear, startMonth] = startMonthStr.split('-').map(Number);

  console.log(`\n========== 演示数据生成器 ==========\n`);
  console.log(`科室数量: ${departmentCount}`);
  console.log(`月份数量: ${monthsCount}`);
  console.log(`输出目录: ${outputDir}`);
  console.log(`开始月份: ${startMonthStr}`);
  console.log(`表演性加班月份: ${options.performativeMonth}${performativeMonthIndex === -1 ? ' (随机)' : ''}\n`);

  // 创建科室配置
  const departments = createDepartments(departmentCount);

  // 为每个科室生成月度数据
  const monthlyDataMap = new Map<string, MonthData[]>();

  for (const dept of departments) {
    // 表演性加班月份：通常在中间偏后的位置（模拟评审/检查前）
    const perfMonth = performativeMonthIndex === -1
      ? Math.floor(monthsCount * 0.7) + randomInt(0, 2) // 默认在70%位置
      : performativeMonthIndex;

    const monthlyData = generateMonthlyData(startYear, startMonth, monthsCount, dept, perfMonth);
    monthlyDataMap.set(dept.name, monthlyData);

    console.log(`科室 ${dept.name}: 生成了 ${monthsCount} 个月的数据`);
    console.log(`  - 医生数量: ${dept.doctors.length}`);
    console.log(`  - 表演性加班月份: 第 ${perfMonth + 1} 个月`);
  }

  // 创建输出目录
  const absoluteOutputDir = path.resolve(outputDir);
  if (!fs.existsSync(absoluteOutputDir)) {
    fs.mkdirSync(absoluteOutputDir, { recursive: true });
  }

  // 生成并保存排班数据
  console.log('\n生成排班数据...');
  const schedulingLines = generateSchedulingData(departments, monthlyDataMap, startYear, startMonth);
  const schedulingPath = path.join(absoluteOutputDir, 'scheduling.csv');
  fs.writeFileSync(schedulingPath, schedulingLines.join('\n'), 'utf-8');
  console.log(`  已保存: ${schedulingPath} (${schedulingLines.length - 1} 条记录)`);

  // 生成并保存考勤数据
  console.log('生成考勤数据...');
  const attendanceLines = generateAttendanceData(departments, monthlyDataMap, startYear, startMonth);
  const attendancePath = path.join(absoluteOutputDir, 'attendance.csv');
  fs.writeFileSync(attendancePath, attendanceLines.join('\n'), 'utf-8');
  console.log(`  已保存: ${attendancePath} (${attendanceLines.length - 1} 条记录)`);

  // 生成并保存业务量数据
  console.log('生成业务量数据...');
  const volumeLines = generateVolumeData(departments, monthlyDataMap);
  const volumePath = path.join(absoluteOutputDir, 'volume.csv');
  fs.writeFileSync(volumePath, volumeLines.join('\n'), 'utf-8');
  console.log(`  已保存: ${volumePath} (${volumeLines.length - 1} 条记录)`);

  console.log('\n==================================');
  console.log('演示数据生成完成！\n');
  console.log('使用示例:');
  console.log(`  npm run detect -- -s ${outputDir}/scheduling.csv -a ${outputDir}/attendance.csv -v ${outputDir}/volume.csv\n`);
}

main().catch(console.error);
