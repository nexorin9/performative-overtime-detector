/**
 * 评审前异常检测器
 * 检测评审/检查前的异常加班模式（如评审前 N 天集体刷加班但业务量未配合增加）
 */

import { AttendanceRecord } from '../data/attendance-reader.js';
import { VolumeRecord } from '../data/volume-reader.js';

/**
 * 检查窗口接口
 */
export interface InspectionWindow {
  name: string;           // 检查名称（如"等级评审"、"飞行检查"）
  startDate: string;      // 开始日期 (YYYY-MM-DD)
  endDate: string;        // 结束日期 (YYYY-MM-DD)
}

/**
 * 峰值日期信息
 */
export interface PeakDateInfo {
  date: string;           // 日期 (YYYY-MM-DD)
  overtimeHours: number;  // 加班时数
  isBeforeInspection: boolean; // 是否在评审前
}

/**
 * 可疑度评分详情
 */
export interface SuspicionDetail {
  score: number;                    // 可疑度评分 (0-100)
  overtimeIncreaseRate: number;      // 加班增加率 (%)
  businessIncreaseRate: number;     // 业务增加率 (%)
  peakDaysCount: number;            // 峰值天数
  efficiencyRatio: number;          // 效率比
  reason: string;                   // 可疑原因描述
}

/**
 * 评审前异常检测结果
 */
export interface InspectionAnomalyResult {
  window: InspectionWindow;           // 检查窗口
  isAnomalous: boolean;               // 是否异常
  suspicionScore: number;              // 可疑度评分 (0-100)
  suspicionDetails: SuspicionDetail;  // 可疑度详情
  peakDates: PeakDateInfo[];          // 加班峰值日期列表
  totalOvertimeHours: number;         // 窗口内总加班时数
  avgDailyOvertime: number;           // 日均加班时数
  totalBusinessVolume: number;        // 窗口内总业务量
  avgDailyBusiness: number;           // 日均业务量
  overtimeVsNormalRatio: number;       // 与平时加班比
  businessVsNormalRatio: number;       // 与平时业务比
}

/**
 * 评审前异常检测器
 */
export class InspectionAnomalyDetector {
  private attendanceRecords: AttendanceRecord[] = [];
  private volumeRecords: VolumeRecord[] = [];
  private normalPeriodDays: number = 30; // 用于计算"平时"加班/业务量的参考天数

  /**
   * 构造函数
   * @param attendanceRecords 考勤记录数组
   * @param volumeRecords 业务量记录数组
   * @param normalPeriodDays 用于计算基准的正常期天数（默认30天）
   */
  constructor(
    attendanceRecords: AttendanceRecord[] = [],
    volumeRecords: VolumeRecord[] = [],
    normalPeriodDays: number = 30
  ) {
    this.attendanceRecords = attendanceRecords;
    this.volumeRecords = volumeRecords;
    this.normalPeriodDays = normalPeriodDays;
  }

  /**
   * 更新考勤记录
   * @param records 考勤记录数组
   */
  setAttendanceRecords(records: AttendanceRecord[]): void {
    this.attendanceRecords = records;
  }

  /**
   * 更新业务量记录
   * @param records 业务量记录数组
   */
  setVolumeRecords(records: VolumeRecord[]): void {
    this.volumeRecords = records;
  }

  /**
   * 设置正常期天数
   * @param days 天数
   */
  setNormalPeriodDays(days: number): void {
    this.normalPeriodDays = days;
  }

  /**
   * 检测给定检查窗口内的加班是否异常
   * @param window 检查窗口
   * @returns 异常检测结果
   */
  detect(window: InspectionWindow): InspectionAnomalyResult {
    // 筛选窗口内的记录
    const windowAttendance = this.attendanceRecords.filter(r => {
      const date = r.date;
      return date >= window.startDate && date <= window.endDate;
    });

    const windowVolume = this.volumeRecords.filter(r => {
      const date = r.date;
      return date >= window.startDate && date <= window.endDate;
    });

    // 计算窗口内总加班时数和业务量
    const totalOvertimeHours = windowAttendance.reduce((sum, r) => sum + r.overtimeHours, 0);
    const avgDailyOvertime = windowAttendance.length > 0
      ? totalOvertimeHours / this.daysBetween(window.startDate, window.endDate)
      : 0;

    const totalBusinessVolume = windowVolume.reduce((sum, r) =>
      sum + r.registrationCount + r.surgeryCount + r.dischargeCount, 0);
    const days = this.daysBetween(window.startDate, window.endDate);
    const avgDailyBusiness = days > 0 ? totalBusinessVolume / days : 0;

    // 计算"平时"的基准（窗口前的 normalPeriodDays 天）
    const normalStartDate = this.subtractDays(window.startDate, this.normalPeriodDays);
    const normalEndDate = this.subtractDays(window.startDate, 1);

    const normalAttendance = this.attendanceRecords.filter(r => {
      const date = r.date;
      return date >= normalStartDate && date <= normalEndDate;
    });

    const normalVolume = this.volumeRecords.filter(r => {
      const date = r.date;
      return date >= normalStartDate && date <= normalEndDate;
    });

    const normalTotalOvertime = normalAttendance.reduce((sum, r) => sum + r.overtimeHours, 0);
    const normalDays = this.daysBetween(normalStartDate, normalEndDate);
    const normalAvgDailyOvertime = normalDays > 0 ? normalTotalOvertime / normalDays : 0;

    const normalTotalBusiness = normalVolume.reduce((sum, r) =>
      sum + r.registrationCount + r.surgeryCount + r.dischargeCount, 0);
    const normalAvgDailyBusiness = normalDays > 0 ? normalTotalBusiness / normalDays : 0;

    // 计算与平时的比率
    const overtimeVsNormalRatio = normalAvgDailyOvertime > 0
      ? (avgDailyOvertime - normalAvgDailyOvertime) / normalAvgDailyOvertime * 100
      : (avgDailyOvertime > 0 ? 100 : 0);

    const businessVsNormalRatio = normalAvgDailyBusiness > 0
      ? (avgDailyBusiness - normalAvgDailyBusiness) / normalAvgDailyBusiness * 100
      : 0;

    // 找出峰值日期
    const peakDates = this.findPeakOvertimeDates(window);

    // 计算可疑度评分
    const suspicionDetails = this.calculateSuspicionScoreDetails(
      window,
      overtimeVsNormalRatio,
      businessVsNormalRatio,
      peakDates,
      avgDailyOvertime > 0 && normalAvgDailyOvertime > 0
        ? avgDailyBusiness / avgDailyOvertime / (normalAvgDailyBusiness / normalAvgDailyOvertime)
        : 1
    );

    // 判断是否异常
    const isAnomalous = suspicionDetails.score >= 60;

    return {
      window,
      isAnomalous,
      suspicionScore: suspicionDetails.score,
      suspicionDetails,
      peakDates,
      totalOvertimeHours,
      avgDailyOvertime,
      totalBusinessVolume,
      avgDailyBusiness,
      overtimeVsNormalRatio,
      businessVsNormalRatio,
    };
  }

  /**
   * 计算可疑度评分
   * @param window 检查窗口
   * @returns 可疑度评分 (0-100)
   */
  calculateSuspicionScore(window: InspectionWindow): number {
    const result = this.detect(window);
    return result.suspicionScore;
  }

  /**
   * 计算可疑度评分详情
   * @param window 检查窗口
   * @param overtimeIncreaseRate 加班增加率
   * @param businessIncreaseRate 业务增加率
   * @param peakDates 峰值日期列表
   * @param efficiencyRatio 效率比
   * @returns 可疑度详情
   */
  private calculateSuspicionScoreDetails(
    window: InspectionWindow,
    overtimeIncreaseRate: number,
    businessIncreaseRate: number,
    peakDates: PeakDateInfo[],
    efficiencyRatio: number
  ): SuspicionDetail {
    let score = 0;
    let reason = '';

    // 评分规则：
    // 1. 加班增加率 (0-40分)
    // 加班增加 0-20%: 0分
    // 加班增加 20-50%: 10-25分
    // 加班增加 50-100%: 25-35分
    // 加班增加 >100%: 35-40分
    let overtimeScore = 0;
    if (overtimeIncreaseRate > 0) {
      if (overtimeIncreaseRate <= 20) {
        overtimeScore = 0;
      } else if (overtimeIncreaseRate <= 50) {
        overtimeScore = 10 + (overtimeIncreaseRate - 20) * 0.5;
      } else if (overtimeIncreaseRate <= 100) {
        overtimeScore = 25 + (overtimeIncreaseRate - 50) * 0.2;
      } else {
        overtimeScore = 35 + Math.min(5, (overtimeIncreaseRate - 100) * 0.05);
      }
    }
    score += overtimeScore;

    // 2. 业务增加率与加班增加率的反差 (0-30分)
    // 如果业务增加率远低于加班增加率，则高分
    let businessContrastScore = 0;
    const contrast = overtimeIncreaseRate - businessIncreaseRate;
    if (contrast > 0) {
      if (contrast <= 20) {
        businessContrastScore = 0;
      } else if (contrast <= 50) {
        businessContrastScore = 10 + (contrast - 20) * 0.3;
      } else if (contrast <= 100) {
        businessContrastScore = 20 + (contrast - 50) * 0.2;
      } else {
        businessContrastScore = 30;
      }
    }
    score += businessContrastScore;

    // 3. 峰值天数占比 (0-20分)
    // 峰值天数占总天数的比例越高，分数越高
    const windowDays = this.daysBetween(window.startDate, window.endDate);
    const peakDaysCount = peakDates.length;
    const peakRatio = windowDays > 0 ? peakDaysCount / windowDays : 0;
    const peakScore = peakRatio >= 0.5 ? 20 : peakRatio * 40;
    score += peakScore;

    // 4. 效率比异常 (0-10分)
    // 效率比远低于1.0（加班增加但业务不增加）
    let efficiencyScore = 0;
    if (efficiencyRatio < 0.5) {
      efficiencyScore = 10;
    } else if (efficiencyRatio < 0.8) {
      efficiencyScore = 5 + (0.8 - efficiencyRatio) * 25;
    } else if (efficiencyRatio < 1.0) {
      efficiencyScore = (1.0 - efficiencyRatio) * 25;
    }
    score += efficiencyScore;

    // 确保分数在 0-100 范围内
    score = Math.max(0, Math.min(100, score));

    // 生成原因描述
    if (score >= 80) {
      reason = `高度可疑：加班增加${overtimeIncreaseRate.toFixed(1)}%但业务量仅${businessIncreaseRate >= 0 ? '增加' : '下降'}${Math.abs(businessIncreaseRate).toFixed(1)}%，存在明显的表演性加班嫌疑`;
    } else if (score >= 60) {
      reason = `可疑：加班与业务量变化不匹配，差异达${(overtimeIncreaseRate - businessIncreaseRate).toFixed(1)}%，建议人工复核`;
    } else if (score >= 40) {
      reason = `轻微异常：存在少量加班峰值，但整体在可接受范围内`;
    } else {
      reason = `未发现明显异常：加班变化与业务量基本匹配`;
    }

    return {
      score: Math.round(score),
      overtimeIncreaseRate,
      businessIncreaseRate,
      peakDaysCount,
      efficiencyRatio,
      reason,
    };
  }

  /**
   * 找出加班峰值日期
   * @param window 检查窗口
   * @returns 峰值日期列表
   */
  findPeakOvertimeDates(window: InspectionWindow): PeakDateInfo[] {
    // 筛选窗口内的记录
    const windowAttendance = this.attendanceRecords.filter(r => {
      const date = r.date;
      return date >= window.startDate && date <= window.endDate;
    });

    if (windowAttendance.length === 0) {
      return [];
    }

    // 按日期聚合加班时数
    const dailyOvertime = new Map<string, number>();
    for (const record of windowAttendance) {
      const current = dailyOvertime.get(record.date) || 0;
      dailyOvertime.set(record.date, current + record.overtimeHours);
    }

    // 计算平均加班时数
    const allOvertime = Array.from(dailyOvertime.values());
    const avgOvertime = allOvertime.reduce((a, b) => a + b, 0) / allOvertime.length;
    const stdDev = Math.sqrt(
      allOvertime.reduce((sum, val) => sum + Math.pow(val - avgOvertime, 2), 0) / allOvertime.length
    );

    // 找出峰值日期（超过平均值 + 1个标准差）
    const threshold = avgOvertime + stdDev;
    const peakDates: PeakDateInfo[] = [];

    for (const [date, hours] of dailyOvertime) {
      if (hours >= threshold) {
        // 检查是否在评审前（即检查开始日期之前不久）
        const daysBeforeInspection = this.daysBetween(date, window.startDate);
        const isBeforeInspection = daysBeforeInspection >= 0 && daysBeforeInspection <= 30;

        peakDates.push({
          date,
          overtimeHours: hours,
          isBeforeInspection,
        });
      }
    }

    // 按加班时数降序排序
    peakDates.sort((a, b) => b.overtimeHours - a.overtimeHours);

    return peakDates;
  }

  /**
   * 计算两个日期之间的天数
   * @param startDate 开始日期 (YYYY-MM-DD)
   * @param endDate 结束日期 (YYYY-MM-DD)
   * @returns 天数
   */
  private daysBetween(startDate: string, endDate: string): number {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffTime = Math.abs(end.getTime() - start.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  }

  /**
   * 计算指定日期前N天的日期
   * @param date 日期 (YYYY-MM-DD)
   * @param days 天数
   * @returns 前N天的日期
   */
  private subtractDays(date: string, days: number): string {
    const d = new Date(date);
    d.setDate(d.getDate() - days);
    return d.toISOString().split('T')[0];
  }

  /**
   * 检测多个检查窗口
   * @param windows 检查窗口数组
   * @returns 所有窗口的检测结果
   */
  detectMultiple(windows: InspectionWindow[]): InspectionAnomalyResult[] {
    return windows.map(window => this.detect(window));
  }
}

export default InspectionAnomalyDetector;
