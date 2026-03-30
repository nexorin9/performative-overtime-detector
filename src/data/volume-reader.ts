/**
 * 业务量数据读取模块
 * 从 CSV 文件读取 HIS 业务量数据（挂号数、手术量、出院人数等）
 * 支持大文件流式读取（>10000行时自动启用）
 */

import { parse } from 'csv-parse';
import { createReadStream, readFileSync } from 'fs';
import { resolve } from 'path';
import dayjs from 'dayjs';

/** 大文件行数阈值 */
const STREAMING_THRESHOLD = 10000;

/**
 * 快速统计文件行数
 * @param filePath 文件路径
 * @returns 行数
 */
async function countLines(filePath: string): Promise<number> {
  let lineCount = 0;

  return new Promise((resolve, reject) => {
    const stream = createReadStream(filePath, { highWaterMark: 64 * 1024 });

    stream.on('data', (chunk: Buffer | string) => {
      const data = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      for (let i = 0; i < data.length; i++) {
        if (data[i] === 10) {
          lineCount++;
        }
      }
    });

    stream.on('end', () => {
      resolve(lineCount + 1);
    });

    stream.on('error', (err: Error) => {
      reject(err);
    });
  });
}

/**
 * 检查文件是否需要流式读取
 */
async function needsStreaming(filePath: string): Promise<boolean> {
  try {
    const lines = await countLines(filePath);
    return lines > STREAMING_THRESHOLD;
  } catch {
    return false;
  }
}

/**
 * 业务量记录接口
 */
export interface VolumeRecord {
  department: string;    // 科室名
  date: string;         // 日期 (YYYY-MM-DD)
  registrationCount: number;  // 挂号数
  surgeryCount: number;      // 手术量
  dischargeCount: number;    // 出院人数
}

/**
 * 按科室和月份聚合的业务量统计
 */
export interface VolumeMonthAggregation {
  department: string;
  yearMonth: string;     // YYYY-MM
  totalRegistrations: number;  // 月度总挂号数
  totalSurgeries: number;     // 月度总手术量
  totalDischarges: number;    // 月度总出院人数
  avgDailyRegistrations: number;  // 日均挂号数
  avgDailySurgeries: number;      // 日均手术量
  workDays: number;               // 工作日数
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
 * 业务量数据验证摘要
 */
export interface VolumeValidationSummary {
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
 * 业务量数据读取器
 */
export class VolumeDataReader {
  private records: VolumeRecord[] = [];
  private filePath: string = '';
  private validationSummary: VolumeValidationSummary = {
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
   * 读取业务量数据文件
   * @param filePath CSV 文件路径
   * @returns 业务量记录数组
   */
  async readVolumeFile(filePath: string): Promise<VolumeRecord[]> {
    this.filePath = resolve(filePath);

    const useStreaming = await needsStreaming(this.filePath);

    if (useStreaming) {
      return this.readVolumeFileStreaming();
    } else {
      return this.readVolumeFileSync();
    }
  }

  /**
   * 同步方式读取小文件（<10000行）
   */
  private async readVolumeFileSync(): Promise<VolumeRecord[]> {
    const fileContent = readFileSync(this.filePath, 'utf-8');

    return new Promise((resolve, reject) => {
      const parser = parse({
        columns: true,
        skip_empty_lines: true,
        trim: true,
        cast: false,
      });

      const volumeRecords: VolumeRecord[] = [];
      let rowIndex = 0;

      parser.on('readable', () => {
        let record: Record<string, string>;
        while ((record = parser.read()) !== null) {
          rowIndex++;
          const mappedRecord = this.mapToRecord(record, rowIndex + 1);
          if (mappedRecord) {
            const recordValidation = this.validateRecord(mappedRecord, rowIndex + 1);
            if (recordValidation.isValid) {
              volumeRecords.push(mappedRecord);
            }
          }
        }
      });

      parser.on('error', (err: Error) => {
        reject(new Error(`解析业务量文件失败: ${err.message}`));
      });

      parser.on('end', () => {
        this.records = volumeRecords;
        this.calculateValidationSummary();
        resolve(volumeRecords);
      });

      parser.write(fileContent);
      parser.end();
    });
  }

  /**
   * 流式方式读取大文件（>=10000行）
   */
  private async readVolumeFileStreaming(): Promise<VolumeRecord[]> {
    return new Promise((resolve, reject) => {
      const parser = parse({
        columns: true,
        skip_empty_lines: true,
        trim: true,
        cast: false,
        on_record: (record: Record<string, string>, { lines }: { lines: number }) => {
          const mappedRecord = this.mapToRecord(record, lines);
          if (mappedRecord) {
            const recordValidation = this.validateRecord(mappedRecord, lines);
            if (!recordValidation.isValid) {
              return null;
            }
          }
          return mappedRecord;
        }
      });

      const volumeRecords: VolumeRecord[] = [];

      parser.on('readable', () => {
        let record: VolumeRecord | null;
        while ((record = parser.read()) !== null) {
          if (record) {
            volumeRecords.push(record);
          }
        }
      });

      parser.on('error', (err: Error) => {
        reject(new Error(`解析业务量文件失败: ${err.message}`));
      });

      parser.on('end', () => {
        this.records = volumeRecords;
        this.calculateValidationSummary();
        resolve(volumeRecords);
      });

      const stream = createReadStream(this.filePath, { encoding: 'utf-8', highWaterMark: 64 * 1024 });
      stream.pipe(parser);
    });
  }

  /**
   * 将原始记录映射为 VolumeRecord
   */
  private mapToRecord(raw: Record<string, string>, rowNum: number): VolumeRecord | null {
    const department = raw['department'] || raw['科室'] || raw['科室名'] || '';
    const date = raw['date'] || raw['日期'] || '';
    const registrationCountStr = raw['registration_count'] || raw['挂号数'] || raw['registrations'] || '0';
    const surgeryCountStr = raw['surgery_count'] || raw['手术量'] || raw['surgeries'] || '0';
    const dischargeCountStr = raw['discharge_count'] || raw['出院人数'] || raw['discharges'] || '0';

    if (!department || !date) {
      const missing: string[] = [];
      if (!department) missing.push('科室');
      if (!date) missing.push('日期');
      const warning = `行 ${rowNum}: 缺少必填字段 (${missing.join('/')})`;
      this.validationSummary.missingFieldWarnings.push(warning);
      return null;
    }

    const registrationCount = parseInt(registrationCountStr, 10);
    const surgeryCount = parseInt(surgeryCountStr, 10);
    const dischargeCount = parseInt(dischargeCountStr, 10);

    if (isNaN(registrationCount) || isNaN(surgeryCount) || isNaN(dischargeCount)) {
      console.warn(`行 ${rowNum}: 无效的数值字段`);
      return null;
    }

    return {
      department: department.trim(),
      date: this.normalizeDate(date.trim()),
      registrationCount,
      surgeryCount,
      dischargeCount,
    };
  }

  /**
   * 标准化日期格式为 YYYY-MM-DD
   */
  private normalizeDate(dateStr: string): string {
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

    return dateStr;
  }

  /**
   * 验证单条记录（公开方法）
   */
  validateRecord(record: VolumeRecord, rowNum: number = 0): ValidationResult {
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

    // 验证业务量不能为负
    if (record.registrationCount < 0) {
      const error = `挂号数不能为负数: ${record.registrationCount}`;
      result.errors.push(error);
      result.isValid = false;
      this.validationSummary.negativeValueWarnings.push(`行 ${rowNum}: ${error}`);
    }

    if (record.surgeryCount < 0) {
      const error = `手术量不能为负数: ${record.surgeryCount}`;
      result.errors.push(error);
      result.isValid = false;
      this.validationSummary.negativeValueWarnings.push(`行 ${rowNum}: ${error}`);
    }

    if (record.dischargeCount < 0) {
      const error = `出院人数不能为负数: ${record.dischargeCount}`;
      result.errors.push(error);
      result.isValid = false;
      this.validationSummary.negativeValueWarnings.push(`行 ${rowNum}: ${error}`);
    }

    // 警告：业务量异常大（单日超过 500 挂号）
    if (record.registrationCount > 500) {
      const warning = `单日挂号数异常大: ${record.registrationCount}`;
      result.warnings.push(warning);
      this.validationSummary.abnormalValueWarnings.push(`行 ${rowNum}: ${warning}`);
    }

    // 警告：手术量异常大（单日超过 50 台）
    if (record.surgeryCount > 50) {
      const warning = `单日手术量异常大: ${record.surgeryCount}`;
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
  getValidationSummary(): VolumeValidationSummary {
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
  getRecords(): VolumeRecord[] {
    return [...this.records];
  }

  /**
   * 按科室聚合
   */
  aggregateByDepartment(): Map<string, VolumeRecord[]> {
    const map = new Map<string, VolumeRecord[]>();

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
  aggregateByDepartmentMonth(): VolumeMonthAggregation[] {
    const aggregationMap = new Map<string, VolumeMonthAggregation>();
    const workDaysMap = new Map<string, Set<string>>();

    for (const record of this.records) {
      const yearMonth = dayjs(record.date).format('YYYY-MM');
      const key = `${record.department}|${yearMonth}`;

      const existing = aggregationMap.get(key);
      if (existing) {
        existing.totalRegistrations += record.registrationCount;
        existing.totalSurgeries += record.surgeryCount;
        existing.totalDischarges += record.dischargeCount;
      } else {
        aggregationMap.set(key, {
          department: record.department,
          yearMonth,
          totalRegistrations: record.registrationCount,
          totalSurgeries: record.surgeryCount,
          totalDischarges: record.dischargeCount,
          avgDailyRegistrations: 0,
          avgDailySurgeries: 0,
          workDays: 1,
        });
      }

      // 记录工作日数（按日期去重）
      if (!workDaysMap.has(key)) {
        workDaysMap.set(key, new Set());
      }
      workDaysMap.get(key)!.add(record.date);
    }

    // 计算日均业务量
    const result: VolumeMonthAggregation[] = [];
    for (const [key, agg] of aggregationMap) {
      const workDays = workDaysMap.get(key)?.size || 1;
      agg.workDays = workDays;
      agg.avgDailyRegistrations = agg.totalRegistrations / workDays;
      agg.avgDailySurgeries = agg.totalSurgeries / workDays;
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
    months: number;
    totalRegistrations: number;
    totalSurgeries: number;
    totalDischarges: number;
    avgRegistrationsPerDay: number;
    avgSurgeriesPerDay: number;
    dateRange: { start: string; end: string } | null;
  } {
    const departments = new Set<string>();
    const months = new Set<string>();
    let minDate: string | null = null;
    let maxDate: string | null = null;
    let totalRegistrations = 0;
    let totalSurgeries = 0;
    let totalDischarges = 0;

    for (const record of this.records) {
      departments.add(record.department);
      const month = dayjs(record.date).format('YYYY-MM');
      months.add(month);
      totalRegistrations += record.registrationCount;
      totalSurgeries += record.surgeryCount;
      totalDischarges += record.dischargeCount;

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
      months: months.size,
      totalRegistrations,
      totalSurgeries,
      totalDischarges,
      avgRegistrationsPerDay: this.records.length > 0 ? totalRegistrations / this.records.length : 0,
      avgSurgeriesPerDay: this.records.length > 0 ? totalSurgeries / this.records.length : 0,
      dateRange: minDate && maxDate ? { start: minDate, end: maxDate } : null,
    };
  }
}

export default VolumeDataReader;