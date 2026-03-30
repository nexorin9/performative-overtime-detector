/**
 * 考勤数据读取模块
 * 从 CSV 文件读取 HIS 考勤数据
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
 * 考勤记录接口
 */
export interface AttendanceRecord {
  department: string;    // 科室名
  doctorId: string;     // 医生ID
  date: string;         // 日期 (YYYY-MM-DD)
  clockIn: string;       // 打卡时间 (HH:mm)
  clockDuration: number; // 打卡时长 (小时)
  actualHours: number;   // 实际工作时数
  overtimeHours: number; // 加班时数
}

/**
 * 按科室和月份聚合的考勤统计
 */
export interface AttendanceMonthAggregation {
  department: string;
  yearMonth: string;     // YYYY-MM
  totalOvertimeHours: number;  // 月度总加班时数
  totalActualHours: number;    // 月度总实际工作时数
  avgOvertimeHours: number;    // 月均加班时数
  attendanceCount: number;     // 出勤次数
  doctorCount: number;         // 出勤医生数（去重）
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
 * 考勤数据验证摘要
 */
export interface AttendanceValidationSummary {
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
 * 考勤数据读取器
 */
export class AttendanceDataReader {
  private records: AttendanceRecord[] = [];
  private filePath: string = '';
  private validationSummary: AttendanceValidationSummary = {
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
   * 读取考勤数据文件
   * @param filePath CSV 文件路径
   * @returns 考勤记录数组
   */
  async readAttendanceFile(filePath: string): Promise<AttendanceRecord[]> {
    this.filePath = resolve(filePath);

    const useStreaming = await needsStreaming(this.filePath);

    if (useStreaming) {
      return this.readAttendanceFileStreaming();
    } else {
      return this.readAttendanceFileSync();
    }
  }

  /**
   * 同步方式读取小文件（<10000行）
   */
  private async readAttendanceFileSync(): Promise<AttendanceRecord[]> {
    const fileContent = readFileSync(this.filePath, 'utf-8');

    return new Promise((resolve, reject) => {
      const parser = parse({
        columns: true,
        skip_empty_lines: true,
        trim: true,
        cast: false,
      });

      const attendanceRecords: AttendanceRecord[] = [];
      let rowIndex = 0;

      parser.on('readable', () => {
        let record: Record<string, string>;
        while ((record = parser.read()) !== null) {
          rowIndex++;
          const mappedRecord = this.mapToRecord(record, rowIndex + 1);
          if (mappedRecord) {
            const recordValidation = this.validateRecord(mappedRecord, rowIndex + 1);
            if (recordValidation.isValid) {
              attendanceRecords.push(mappedRecord);
            }
          }
        }
      });

      parser.on('error', (err: Error) => {
        reject(new Error(`解析考勤文件失败: ${err.message}`));
      });

      parser.on('end', () => {
        this.records = attendanceRecords;
        this.calculateValidationSummary();
        resolve(attendanceRecords);
      });

      parser.write(fileContent);
      parser.end();
    });
  }

  /**
   * 流式方式读取大文件（>=10000行）
   */
  private async readAttendanceFileStreaming(): Promise<AttendanceRecord[]> {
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

      const attendanceRecords: AttendanceRecord[] = [];

      parser.on('readable', () => {
        let record: AttendanceRecord | null;
        while ((record = parser.read()) !== null) {
          if (record) {
            attendanceRecords.push(record);
          }
        }
      });

      parser.on('error', (err: Error) => {
        reject(new Error(`解析考勤文件失败: ${err.message}`));
      });

      parser.on('end', () => {
        this.records = attendanceRecords;
        this.calculateValidationSummary();
        resolve(attendanceRecords);
      });

      const stream = createReadStream(this.filePath, { encoding: 'utf-8', highWaterMark: 64 * 1024 });
      stream.pipe(parser);
    });
  }

  /**
   * 将原始记录映射为 AttendanceRecord
   */
  private mapToRecord(raw: Record<string, string>, rowNum: number): AttendanceRecord | null {
    const department = raw['department'] || raw['科室'] || raw['科室名'] || '';
    const doctorId = raw['doctor_id'] || raw['医生ID'] || raw['doctorId'] || '';
    const date = raw['date'] || raw['日期'] || '';
    const clockIn = raw['clock_in'] || raw['打卡时间'] || '';
    const clockDurationStr = raw['clock_duration'] || raw['打卡时长'] || '0';
    const actualHoursStr = raw['actual_hours'] || raw['实际工作时数'] || '0';
    const overtimeHoursStr = raw['overtime_hours'] || raw['加班时数'] || '0';

    if (!department || !doctorId || !date) {
      const missing: string[] = [];
      if (!department) missing.push('科室');
      if (!doctorId) missing.push('医生ID');
      if (!date) missing.push('日期');
      const warning = `行 ${rowNum}: 缺少必填字段 (${missing.join('/')})`;
      this.validationSummary.missingFieldWarnings.push(warning);
      return null;
    }

    const clockDuration = parseFloat(clockDurationStr);
    const actualHours = parseFloat(actualHoursStr);
    const overtimeHours = parseFloat(overtimeHoursStr);

    if (isNaN(clockDuration) || isNaN(actualHours) || isNaN(overtimeHours)) {
      console.warn(`行 ${rowNum}: 无效的数值字段`);
      return null;
    }

    return {
      department: department.trim(),
      doctorId: doctorId.trim(),
      date: this.normalizeDate(date.trim()),
      clockIn: clockIn.trim(),
      clockDuration,
      actualHours,
      overtimeHours,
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
  validateRecord(record: AttendanceRecord, rowNum: number = 0): ValidationResult {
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

    // 验证打卡时长不能为负
    if (record.clockDuration < 0) {
      const error = `打卡时长不能为负数: ${record.clockDuration}`;
      result.errors.push(error);
      result.isValid = false;
      this.validationSummary.negativeValueWarnings.push(`行 ${rowNum}: ${error}`);
    }

    // 验证实际工作时数不能为负
    if (record.actualHours < 0) {
      const error = `实际工作时数不能为负数: ${record.actualHours}`;
      result.errors.push(error);
      result.isValid = false;
      this.validationSummary.negativeValueWarnings.push(`行 ${rowNum}: ${error}`);
    }

    // 验证加班时数不能为负
    if (record.overtimeHours < 0) {
      const error = `加班时数不能为负数: ${record.overtimeHours}`;
      result.errors.push(error);
      result.isValid = false;
      this.validationSummary.negativeValueWarnings.push(`行 ${rowNum}: ${error}`);
    }

    // 警告：异常大的加班时数
    if (record.overtimeHours > 12) {
      const warning = `加班时数异常大: ${record.overtimeHours}小时`;
      result.warnings.push(warning);
      this.validationSummary.abnormalValueWarnings.push(`行 ${rowNum}: ${warning}`);
    }

    // 警告：打卡时长与实际时数差异过大
    if (Math.abs(record.clockDuration - record.actualHours) > 2) {
      const warning = `打卡时长(${record.clockDuration}h)与实际时数(${record.actualHours}h)差异较大`;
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
  getValidationSummary(): AttendanceValidationSummary {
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
  getRecords(): AttendanceRecord[] {
    return [...this.records];
  }

  /**
   * 按科室聚合
   */
  aggregateByDepartment(): Map<string, AttendanceRecord[]> {
    const map = new Map<string, AttendanceRecord[]>();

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
  aggregateByDepartmentMonth(): AttendanceMonthAggregation[] {
    const aggregationMap = new Map<string, AttendanceMonthAggregation>();

    for (const record of this.records) {
      const yearMonth = dayjs(record.date).format('YYYY-MM');
      const key = `${record.department}|${yearMonth}`;

      const existing = aggregationMap.get(key);
      if (existing) {
        existing.totalOvertimeHours += record.overtimeHours;
        existing.totalActualHours += record.actualHours;
        existing.attendanceCount += 1;
      } else {
        aggregationMap.set(key, {
          department: record.department,
          yearMonth,
          totalOvertimeHours: record.overtimeHours,
          totalActualHours: record.actualHours,
          avgOvertimeHours: 0,
          attendanceCount: 1,
          doctorCount: 1,
        });
      }
    }

    // 计算医生数量（去重）和平均加班
    const doctorCountMap = new Map<string, Set<string>>();
    for (const record of this.records) {
      const yearMonth = dayjs(record.date).format('YYYY-MM');
      const key = `${record.department}|${yearMonth}`;

      if (!doctorCountMap.has(key)) {
        doctorCountMap.set(key, new Set());
      }
      doctorCountMap.get(key)!.add(record.doctorId);
    }

    // 更新医生数量和平均加班
    const result: AttendanceMonthAggregation[] = [];
    for (const [key, agg] of aggregationMap) {
      const doctorCount = doctorCountMap.get(key)?.size || 1;
      agg.doctorCount = doctorCount;
      agg.avgOvertimeHours = agg.totalOvertimeHours / doctorCount;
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
    totalOvertimeHours: number;
    avgOvertimeHoursPerDay: number;
    dateRange: { start: string; end: string } | null;
  } {
    const departments = new Set<string>();
    const doctors = new Set<string>();
    const months = new Set<string>();
    let minDate: string | null = null;
    let maxDate: string | null = null;
    let totalOvertimeHours = 0;

    for (const record of this.records) {
      departments.add(record.department);
      doctors.add(record.doctorId);
      const month = dayjs(record.date).format('YYYY-MM');
      months.add(month);
      totalOvertimeHours += record.overtimeHours;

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
      totalOvertimeHours,
      avgOvertimeHoursPerDay: this.records.length > 0 ? totalOvertimeHours / this.records.length : 0,
      dateRange: minDate && maxDate ? { start: minDate, end: maxDate } : null,
    };
  }
}

export default AttendanceDataReader;
