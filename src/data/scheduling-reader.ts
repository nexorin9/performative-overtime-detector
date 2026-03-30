/**
 * 排班数据读取模块
 * 从 CSV 文件读取 HIS 排班数据
 * 支持大文件流式读取（>10000行时自动启用）
 */

import { parse } from 'csv-parse';
import { createReadStream, readFileSync, statSync } from 'fs';
import { resolve } from 'path';
import dayjs from 'dayjs';
import { pipeline } from 'stream/promises';

/** 大文件行数阈值 */
const STREAMING_THRESHOLD = 10000;

/**
 * 快速统计文件行数
 * @param filePath 文件路径
 * @returns 行数（包含标题行）
 */
async function countLines(filePath: string): Promise<number> {
  let lineCount = 0;

  return new Promise((resolve, reject) => {
    const stream = createReadStream(filePath, { highWaterMark: 64 * 1024 });

    stream.on('data', (chunk: Buffer | string) => {
      const data = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      for (let i = 0; i < data.length; i++) {
        if (data[i] === 10) { // \n
          lineCount++;
        }
      }
    });

    stream.on('end', () => {
      // 加1因为最后一行可能没有换行符
      resolve(lineCount + 1);
    });

    stream.on('error', (err: Error) => {
      reject(err);
    });
  });
}

/**
 * 检查文件是否需要流式读取
 * @param filePath 文件路径
 * @returns true 如果文件行数超过阈值
 */
async function needsStreaming(filePath: string): Promise<boolean> {
  try {
    const lines = await countLines(filePath);
    return lines > STREAMING_THRESHOLD;
  } catch {
    return false; // 出错时使用默认方式
  }
}

/**
 * 排班记录接口
 */
export interface SchedulingRecord {
  department: string;    // 科室名
  doctorId: string;     // 医生ID
  date: string;         // 日期 (YYYY-MM-DD)
  plannedHours: number;  // 计划工作时数
}

/**
 * 按科室和月份聚合的排班统计
 */
export interface DepartmentMonthAggregation {
  department: string;
  yearMonth: string;     // YYYY-MM
  totalPlannedHours: number;
  doctorCount: number;
  workdayCount: number;
}

/**
 * 数据验证结果
 */
export interface ValidationResult {
  isValid: boolean;
  warnings: string[];
  errors: string[];
}

/**
 * 排班数据验证摘要
 */
export interface SchedulingValidationSummary {
  totalRecords: number;
  validRecords: number;
  invalidRecords: number;
  missingFieldWarnings: string[];
  invalidDateWarnings: string[];
  negativeValueWarnings: string[];
  abnormalValueWarnings: string[];
  dataQualityScore: number; // 0-100
}

/**
 * 排班数据读取器
 */
export class SchedulingDataReader {
  private records: SchedulingRecord[] = [];
  private filePath: string = '';
  private validationSummary: SchedulingValidationSummary = {
    totalRecords: 0,
    validRecords: 0,
    invalidRecords: 0,
    missingFieldWarnings: [],
    invalidDateWarnings: [],
    negativeValueWarnings: [],
    abnormalValueWarnings: [],
    dataQualityScore: 100,
  };

  /**
   * 读取排班数据文件
   * @param filePath CSV 文件路径
   * @returns 排班记录数组
   */
  async readSchedulingFile(filePath: string): Promise<SchedulingRecord[]> {
    this.filePath = resolve(filePath);

    // 检查是否需要流式读取
    const useStreaming = await needsStreaming(this.filePath);

    if (useStreaming) {
      return this.readSchedulingFileStreaming();
    } else {
      return this.readSchedulingFileSync();
    }
  }

  /**
   * 同步方式读取小文件（<10000行）
   */
  private async readSchedulingFileSync(): Promise<SchedulingRecord[]> {
    const fileContent = readFileSync(this.filePath, 'utf-8');

    return new Promise((resolve, reject) => {
      const parser = parse({
        columns: true,
        skip_empty_lines: true,
        trim: true,
        cast: false,
      });

      const schedulingRecords: SchedulingRecord[] = [];
      let rowIndex = 0;

      parser.on('readable', () => {
        let record: Record<string, string>;
        while ((record = parser.read()) !== null) {
          rowIndex++;
          const mappedRecord = this.mapToRecord(record, rowIndex + 1);
          if (mappedRecord) {
            const recordValidation = this.validateRecord(mappedRecord, rowIndex + 1);
            if (recordValidation.isValid) {
              schedulingRecords.push(mappedRecord);
            }
          }
        }
      });

      parser.on('error', (err: Error) => {
        reject(new Error(`解析排班文件失败: ${err.message}`));
      });

      parser.on('end', () => {
        this.records = schedulingRecords;
        this.calculateValidationSummary();
        resolve(schedulingRecords);
      });

      parser.write(fileContent);
      parser.end();
    });
  }

  /**
   * 流式方式读取大文件（>=10000行）
   * 使用 createReadStream 避免将整个文件加载到内存
   */
  private async readSchedulingFileStreaming(): Promise<SchedulingRecord[]> {
    return new Promise((resolve, reject) => {
      const parser = parse({
        columns: true,
        skip_empty_lines: true,
        trim: true,
        cast: false,
        // 流式模式关键选项
        on_record: (record: Record<string, string>, { lines }: { lines: number }) => {
          const mappedRecord = this.mapToRecord(record, lines);
          if (mappedRecord) {
            const recordValidation = this.validateRecord(mappedRecord, lines);
            if (!recordValidation.isValid) {
              return null; // 跳过无效记录
            }
          }
          return mappedRecord;
        }
      });

      const schedulingRecords: SchedulingRecord[] = [];

      parser.on('readable', () => {
        let record: SchedulingRecord | null;
        while ((record = parser.read()) !== null) {
          if (record) {
            schedulingRecords.push(record);
          }
        }
      });

      parser.on('error', (err: Error) => {
        reject(new Error(`解析排班文件失败: ${err.message}`));
      });

      parser.on('end', () => {
        this.records = schedulingRecords;
        this.calculateValidationSummary();
        resolve(schedulingRecords);
      });

      // 使用流式读取
      const stream = createReadStream(this.filePath, { encoding: 'utf-8', highWaterMark: 64 * 1024 });
      stream.pipe(parser);
    });
  }

  /**
   * 将原始记录映射为 SchedulingRecord
   */
  private mapToRecord(raw: Record<string, string>, rowNum: number): SchedulingRecord | null {
    const department = raw['department'] || raw['科室'] || raw['科室名'] || '';
    const doctorId = raw['doctor_id'] || raw['医生ID'] || raw['doctorId'] || '';
    const date = raw['date'] || raw['日期'] || '';
    const plannedHoursStr = raw['planned_hours'] || raw['计划工作时数'] || raw['plannedHours'] || '';

    if (!department || !doctorId || !date) {
      const missing: string[] = [];
      if (!department) missing.push('科室');
      if (!doctorId) missing.push('医生ID');
      if (!date) missing.push('日期');
      const warning = `行 ${rowNum}: 缺少必填字段 (${missing.join('/')})`;
      this.validationSummary.missingFieldWarnings.push(warning);
      return null;
    }

    const plannedHours = parseFloat(plannedHoursStr);
    if (isNaN(plannedHours) || plannedHours < 0) {
      console.warn(`行 ${rowNum}: 无效的计划工作时数: ${plannedHoursStr}`);
      return null;
    }

    return {
      department: department.trim(),
      doctorId: doctorId.trim(),
      date: this.normalizeDate(date.trim()),
      plannedHours,
    };
  }

  /**
   * 标准化日期格式为 YYYY-MM-DD
   */
  private normalizeDate(dateStr: string): string {
    // 尝试多种日期格式
    const normalized = dayjs(dateStr, [
      'YYYY-MM-DD',
      'YYYY/MM/DD',
      'YYYY-M-D',
      'YYYY/M/D',
      'YYYYMMDD',
    ], true);

    if (normalized.isValid()) {
      return normalized.format('YYYY-MM-DD');
    }

    // 如果解析失败，返回原始值（让后续验证捕获）
    return dateStr;
  }

  /**
   * 验证单条记录（公开方法）
   */
  validateRecord(record: SchedulingRecord, rowNum: number = 0): ValidationResult {
    const result: ValidationResult = {
      isValid: true,
      warnings: [],
      errors: [],
    };

    // 验证日期格式
    if (!dayjs(record.date).isValid()) {
      const error = `日期格式无效: ${record.date}`;
      result.errors.push(error);
      result.isValid = false;
      this.validationSummary.invalidDateWarnings.push(`行 ${rowNum}: ${error}`);
    }

    // 验证计划工作时数
    if (record.plannedHours < 0) {
      const error = `计划工作时数不能为负数: ${record.plannedHours}`;
      result.errors.push(error);
      result.isValid = false;
      this.validationSummary.negativeValueWarnings.push(`行 ${rowNum}: ${error}`);
    }

    if (record.plannedHours > 24) {
      const warning = `计划工作时数异常大: ${record.plannedHours}小时`;
      result.warnings.push(warning);
      this.validationSummary.abnormalValueWarnings.push(`行 ${rowNum}: ${warning}`);
    }

    return result;
  }

  /**
   * 批量验证记录
   */
  private validateRecords(records: Record<string, string>[]): ValidationResult {
    const result: ValidationResult = {
      isValid: true,
      warnings: [],
      errors: [],
    };

    if (records.length === 0) {
      result.errors.push('文件为空');
      result.isValid = false;
      return result;
    }

    // 检查必需列
    const firstRecord = records[0];
    const requiredColumns = ['department', 'doctor_id', 'date', 'planned_hours'];
    const alternativeColumns = [
      ['department', '科室', '科室名'],
      ['doctor_id', '医生ID', 'doctorId'],
      ['date', '日期'],
      ['planned_hours', '计划工作时数', 'plannedHours'],
    ];

    for (let i = 0; i < requiredColumns.length; i++) {
      const col = requiredColumns[i];
      const alternatives = alternativeColumns[i];
      const hasColumn = alternatives.some(alt => alt in firstRecord);

      if (!hasColumn) {
        result.warnings.push(`建议列 '${col}' 未找到，将尝试使用别名`);
      }
    }

    return result;
  }

  /**
   * 计算验证摘要
   */
  private calculateValidationSummary(): void {
    const totalWarnings =
      this.validationSummary.missingFieldWarnings.length +
      this.validationSummary.invalidDateWarnings.length +
      this.validationSummary.negativeValueWarnings.length +
      this.validationSummary.abnormalValueWarnings.length;

    this.validationSummary.totalRecords = this.records.length + totalWarnings;
    this.validationSummary.validRecords = this.records.length;
    this.validationSummary.invalidRecords = totalWarnings;

    // 计算数据质量分数 (0-100)
    // 基础分100，每有一个警告扣1分，最低0分
    const deduction = totalWarnings;
    this.validationSummary.dataQualityScore = Math.max(0, 100 - deduction);
  }

  /**
   * 获取验证摘要
   */
  getValidationSummary(): SchedulingValidationSummary {
    return { ...this.validationSummary };
  }

  /**
   * 重置验证摘要
   */
  resetValidationSummary(): void {
    this.validationSummary = {
      totalRecords: 0,
      validRecords: 0,
      invalidRecords: 0,
      missingFieldWarnings: [],
      invalidDateWarnings: [],
      negativeValueWarnings: [],
      abnormalValueWarnings: [],
      dataQualityScore: 100,
    };
  }

  /**
   * 获取所有记录
   */
  getRecords(): SchedulingRecord[] {
    return [...this.records];
  }

  /**
   * 按科室聚合
   */
  aggregateByDepartment(): Map<string, SchedulingRecord[]> {
    const map = new Map<string, SchedulingRecord[]>();

    for (const record of this.records) {
      const existing = map.get(record.department) || [];
      existing.push(record);
      map.set(record.department, existing);
    }

    return map;
  }

  /**
   * 按科室和月份聚合
   */
  aggregateByDepartmentMonth(): DepartmentMonthAggregation[] {
    const aggregationMap = new Map<string, DepartmentMonthAggregation>();

    for (const record of this.records) {
      const yearMonth = dayjs(record.date).format('YYYY-MM');
      const key = `${record.department}|${yearMonth}`;

      const existing = aggregationMap.get(key);
      if (existing) {
        existing.totalPlannedHours += record.plannedHours;
        existing.workdayCount += 1;
      } else {
        aggregationMap.set(key, {
          department: record.department,
          yearMonth,
          totalPlannedHours: record.plannedHours,
          doctorCount: 1,
          workdayCount: 1,
        });
      }
    }

    // 计算医生数量（去重）
    const doctorCountMap = new Map<string, Set<string>>();
    for (const record of this.records) {
      const yearMonth = dayjs(record.date).format('YYYY-MM');
      const key = `${record.department}|${yearMonth}`;

      if (!doctorCountMap.has(key)) {
        doctorCountMap.set(key, new Set());
      }
      doctorCountMap.get(key)!.add(record.doctorId);
    }

    // 更新医生数量
    const result: DepartmentMonthAggregation[] = [];
    for (const [key, agg] of aggregationMap) {
      const doctorCount = doctorCountMap.get(key)?.size || 1;
      agg.doctorCount = doctorCount;
      result.push(agg);
    }

    return result;
  }

  /**
   * 获取所有科室列表
   */
  getDepartments(): string[] {
    const departments = new Set<string>();
    for (const record of this.records) {
      departments.add(record.department);
    }
    return Array.from(departments).sort();
  }

  /**
   * 获取所有月份列表
   */
  getMonths(): string[] {
    const months = new Set<string>();
    for (const record of this.records) {
      months.add(dayjs(record.date).format('YYYY-MM'));
    }
    return Array.from(months).sort();
  }

  /**
   * 获取记录统计信息
   */
  getStatistics(): {
    totalRecords: number;
    departments: number;
    doctors: number;
    months: number;
    dateRange: { start: string; end: string } | null;
  } {
    const departments = new Set<string>();
    const doctors = new Set<string>();
    const months = new Set<string>();
    let minDate: string | null = null;
    let maxDate: string | null = null;

    for (const record of this.records) {
      departments.add(record.department);
      doctors.add(record.doctorId);
      const month = dayjs(record.date).format('YYYY-MM');
      months.add(month);

      if (!minDate || record.date < minDate) {
        minDate = record.date;
      }
      if (!maxDate || record.date > maxDate) {
        maxDate = record.date;
      }
    }

    return {
      totalRecords: this.records.length,
      departments: departments.size,
      doctors: doctors.size,
      months: months.size,
      dateRange: minDate && maxDate ? { start: minDate, end: maxDate } : null,
    };
  }
}

export default SchedulingDataReader;