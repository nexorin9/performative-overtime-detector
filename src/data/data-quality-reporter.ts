/**
 * 数据质量报告器
 * 从三个数据读取器收集数据质量信息，生成综合质量报告
 */

import { SchedulingDataReader, SchedulingValidationSummary } from './scheduling-reader.js';
import { AttendanceDataReader, AttendanceValidationSummary } from './attendance-reader.js';
import { VolumeDataReader, VolumeValidationSummary } from './volume-reader.js';

/**
 * 数据质量报告接口
 */
export interface DataQualityReport {
  scheduling: SchedulingValidationSummary;
  attendance: AttendanceValidationSummary;
  volume: VolumeValidationSummary;
  overallScore: number;
  totalWarnings: number;
  totalErrors: number;
  summary: string;
}

/**
 * 数据质量详情
 */
export interface DataQualityDetail {
  missingFields: {
    scheduling: string[];
    attendance: string[];
    volume: string[];
  };
  invalidDates: {
    scheduling: string[];
    attendance: string[];
    volume: string[];
  };
  negativeValues: {
    scheduling: string[];
    attendance: string[];
    volume: string[];
  };
  abnormalValues: {
    scheduling: string[];
    attendance: string[];
    volume: string[];
  };
}

/**
 * 数据质量报告器
 */
export class DataQualityReporter {
  private schedulingReader: SchedulingDataReader;
  private attendanceReader: AttendanceDataReader;
  private volumeReader: VolumeDataReader;

  /**
   * 构造函数
   */
  constructor(
    schedulingReader: SchedulingDataReader,
    attendanceReader: AttendanceDataReader,
    volumeReader: VolumeDataReader
  ) {
    this.schedulingReader = schedulingReader;
    this.attendanceReader = attendanceReader;
    this.volumeReader = volumeReader;
  }

  /**
   * 生成数据质量报告
   */
  generateReport(): DataQualityReport {
    const schedulingSummary = this.schedulingReader.getValidationSummary();
    const attendanceSummary = this.attendanceReader.getValidationSummary();
    const volumeSummary = this.volumeReader.getValidationSummary();

    const totalWarnings =
      schedulingSummary.missingFieldWarnings.length +
      schedulingSummary.invalidDateWarnings.length +
      schedulingSummary.negativeValueWarnings.length +
      schedulingSummary.abnormalValueWarnings.length +
      attendanceSummary.missingFieldWarnings.length +
      attendanceSummary.invalidDateWarnings.length +
      attendanceSummary.negativeValueWarnings.length +
      attendanceSummary.abnormalValueWarnings.length +
      volumeSummary.missingFieldWarnings.length +
      volumeSummary.invalidDateWarnings.length +
      volumeSummary.negativeValueWarnings.length +
      volumeSummary.abnormalValueWarnings.length;

    // 计算总体评分 (加权平均)
    const weights = { scheduling: 0.3, attendance: 0.4, volume: 0.3 };
    const overallScore =
      schedulingSummary.dataQualityScore * weights.scheduling +
      attendanceSummary.dataQualityScore * weights.attendance +
      volumeSummary.dataQualityScore * weights.volume;

    // 计算错误总数
    const totalErrors =
      schedulingSummary.invalidDateWarnings.length +
      schedulingSummary.negativeValueWarnings.length +
      attendanceSummary.invalidDateWarnings.length +
      attendanceSummary.negativeValueWarnings.length +
      volumeSummary.invalidDateWarnings.length +
      volumeSummary.negativeValueWarnings.length;

    // 生成摘要描述
    const summary = this.generateSummary(
      overallScore,
      totalWarnings,
      totalErrors,
      schedulingSummary,
      attendanceSummary,
      volumeSummary
    );

    return {
      scheduling: schedulingSummary,
      attendance: attendanceSummary,
      volume: volumeSummary,
      overallScore: Math.round(overallScore * 10) / 10,
      totalWarnings,
      totalErrors,
      summary,
    };
  }

  /**
   * 生成数据质量详情
   */
  getDetails(): DataQualityDetail {
    const schedulingSummary = this.schedulingReader.getValidationSummary();
    const attendanceSummary = this.attendanceReader.getValidationSummary();
    const volumeSummary = this.volumeReader.getValidationSummary();

    return {
      missingFields: {
        scheduling: schedulingSummary.missingFieldWarnings,
        attendance: attendanceSummary.missingFieldWarnings,
        volume: volumeSummary.missingFieldWarnings,
      },
      invalidDates: {
        scheduling: schedulingSummary.invalidDateWarnings,
        attendance: attendanceSummary.invalidDateWarnings,
        volume: volumeSummary.invalidDateWarnings,
      },
      negativeValues: {
        scheduling: schedulingSummary.negativeValueWarnings,
        attendance: attendanceSummary.negativeValueWarnings,
        volume: volumeSummary.negativeValueWarnings,
      },
      abnormalValues: {
        scheduling: schedulingSummary.abnormalValueWarnings,
        attendance: attendanceSummary.abnormalValueWarnings,
        volume: volumeSummary.abnormalValueWarnings,
      },
    };
  }

  /**
   * 生成质量摘要描述
   */
  private generateSummary(
    overallScore: number,
    totalWarnings: number,
    totalErrors: number,
    scheduling: SchedulingValidationSummary,
    attendance: AttendanceValidationSummary,
    volume: VolumeValidationSummary
  ): string {
    const parts: string[] = [];

    // 数据质量评分描述
    if (overallScore >= 90) {
      parts.push('数据质量优秀');
    } else if (overallScore >= 70) {
      parts.push('数据质量良好');
    } else if (overallScore >= 50) {
      parts.push('数据质量一般');
    } else {
      parts.push('数据质量较差，建议检查数据来源');
    }

    // 警告数量描述
    if (totalWarnings > 0) {
      parts.push(`共发现 ${totalWarnings} 条警告`);
    }

    // 错误数量描述
    if (totalErrors > 0) {
      parts.push(`存在 ${totalErrors} 条错误`);
    }

    // 缺失字段描述
    const totalMissing =
      scheduling.missingFieldWarnings.length +
      attendance.missingFieldWarnings.length +
      volume.missingFieldWarnings.length;
    if (totalMissing > 0) {
      parts.push(`缺失字段记录 ${totalMissing} 条`);
    }

    // 异常值描述
    const totalAbnormal =
      scheduling.abnormalValueWarnings.length +
      attendance.abnormalValueWarnings.length +
      volume.abnormalValueWarnings.length;
    if (totalAbnormal > 0) {
      parts.push(`异常值记录 ${totalAbnormal} 条`);
    }

    return parts.join('，') + '。';
  }

  /**
   * 打印数据质量报告到控制台
   */
  printReport(): void {
    const report = this.generateReport();
    const details = this.getDetails();

    console.log('\n========== 数据质量报告 ==========\n');

    console.log(`总体评分: ${report.overallScore}/100`);
    console.log(`总警告数: ${report.totalWarnings}`);
    console.log(`总错误数: ${report.totalErrors}`);
    console.log(`摘要: ${report.summary}\n`);

    console.log('--- 排班数据 ---');
    console.log(`  记录数: ${report.scheduling.totalRecords}`);
    console.log(`  有效记录: ${report.scheduling.validRecords}`);
    console.log(`  无效记录: ${report.scheduling.invalidRecords}`);
    console.log(`  数据质量评分: ${report.scheduling.dataQualityScore}/100`);
    if (details.missingFields.scheduling.length > 0) {
      console.log(`  缺失字段警告 (前5条):`);
      details.missingFields.scheduling.slice(0, 5).forEach(w => console.log(`    - ${w}`));
    }
    if (details.abnormalValues.scheduling.length > 0) {
      console.log(`  异常值警告 (前5条):`);
      details.abnormalValues.scheduling.slice(0, 5).forEach(w => console.log(`    - ${w}`));
    }

    console.log('\n--- 考勤数据 ---');
    console.log(`  记录数: ${report.attendance.totalRecords}`);
    console.log(`  有效记录: ${report.attendance.validRecords}`);
    console.log(`  无效记录: ${report.attendance.invalidRecords}`);
    console.log(`  数据质量评分: ${report.attendance.dataQualityScore}/100`);
    if (details.missingFields.attendance.length > 0) {
      console.log(`  缺失字段警告 (前5条):`);
      details.missingFields.attendance.slice(0, 5).forEach(w => console.log(`    - ${w}`));
    }
    if (details.abnormalValues.attendance.length > 0) {
      console.log(`  异常值警告 (前5条):`);
      details.abnormalValues.attendance.slice(0, 5).forEach(w => console.log(`    - ${w}`));
    }

    console.log('\n--- 业务量数据 ---');
    console.log(`  记录数: ${report.volume.totalRecords}`);
    console.log(`  有效记录: ${report.volume.validRecords}`);
    console.log(`  无效记录: ${report.volume.invalidRecords}`);
    console.log(`  数据质量评分: ${report.volume.dataQualityScore}/100`);
    if (details.missingFields.volume.length > 0) {
      console.log(`  缺失字段警告 (前5条):`);
      details.missingFields.volume.slice(0, 5).forEach(w => console.log(`    - ${w}`));
    }
    if (details.abnormalValues.volume.length > 0) {
      console.log(`  异常值警告 (前5条):`);
      details.abnormalValues.volume.slice(0, 5).forEach(w => console.log(`    - ${w}`));
    }

    console.log('\n================================\n');
  }
}

export default DataQualityReporter;
