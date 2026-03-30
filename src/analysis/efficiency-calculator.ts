/**
 * 加班效率比计算引擎
 * 核心指标：加班效率比 = 业务增量 / 加班增量
 * 当业务量不变但加班增加时，效率比下降，标记为可疑
 */

import { AttendanceMonthAggregation } from '../data/attendance-reader.js';
import { VolumeMonthAggregation } from '../data/volume-reader.js';

/**
 * 效率指标接口
 */
export interface EfficiencyMetrics {
  department: string;           // 科室名
  yearMonth: string;             // 年月 (YYYY-MM)
  totalOvertimeHours: number;     // 总加班时数
  totalBusinessVolume: number;    // 总业务量（挂号+手术+出院）
  overtimeEfficiencyRatio: number; // 加班效率比 = 业务增量 / 加班增量
  monthOverMonthChange: number;   // 与上月环比（业务量变化率）
  overtimeChange: number;         // 加班时数变化（与上月比）
  businessChange: number;         // 业务量变化（与上月比）
  isAnomaly: boolean;            // 是否异常
  anomalyReason: string;          // 异常原因描述
}

/**
 * 效率趋势接口
 */
export interface EfficiencyTrend {
  department: string;
  trend: 'increasing' | 'decreasing' | 'stable' | 'anomalous';
  avgEfficiencyRatio: number;    // 平均效率比
  efficiencyStdDev: number;       // 效率比标准差
  anomalyMonths: string[];        // 异常月份列表
  maxOvertimeMonth: string;     // 加班最高月份
  maxOvertimeHours: number;      // 最大加班时数
}

/**
 * 月度效率数据（内部使用）
 */
interface MonthlyEfficiencyData {
  yearMonth: string;
  overtimeHours: number;
  businessVolume: number;
  plannedHours: number;
}

/**
 * 加班效率比计算器
 */
export class OvertimeEfficiencyCalculator {
  private metrics: Map<string, EfficiencyMetrics[]> = new Map();
  private trends: Map<string, EfficiencyTrend> = new Map();

  /**
   * 计算每月加班效率比
   * @param attendanceData 考勤月度聚合数据
   * @param volumeData 业务量月度聚合数据
   * @returns 每个科室的月度效率指标
   */
  calculateMonthlyEfficiency(
    attendanceData: AttendanceMonthAggregation[],
    volumeData: VolumeMonthAggregation[]
  ): EfficiencyMetrics[] {
    const metrics: EfficiencyMetrics[] = [];

    // 按科室和月份建立业务量索引
    const volumeIndex = new Map<string, VolumeMonthAggregation>();
    for (const vol of volumeData) {
      const key = `${vol.department}|${vol.yearMonth}`;
      volumeIndex.set(key, vol);
    }

    // 按科室和月份组织考勤数据
    const attendanceIndex = new Map<string, AttendanceMonthAggregation>();
    for (const att of attendanceData) {
      const key = `${att.department}|${att.yearMonth}`;
      attendanceIndex.set(key, att);
    }

    // 获取所有科室列表
    const departments = new Set<string>();
    for (const att of attendanceData) {
      departments.add(att.department);
    }

    // 计算每个科室每月的效率指标
    for (const department of departments) {
      const departmentVolumes = volumeData
        .filter(v => v.department === department)
        .sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));

      const departmentAttendance = attendanceData
        .filter(a => a.department === department)
        .sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));

      // 建立月度数据映射
      const monthlyDataMap = new Map<string, MonthlyEfficiencyData>();

      for (const vol of departmentVolumes) {
        const key = `${vol.department}|${vol.yearMonth}`;
        const att = attendanceIndex.get(key);
        monthlyDataMap.set(vol.yearMonth, {
          yearMonth: vol.yearMonth,
          overtimeHours: att?.totalOvertimeHours || 0,
          businessVolume: vol.totalRegistrations + vol.totalSurgeries + vol.totalDischarges,
          plannedHours: 0,
        });
      }

      // 按月份排序
      const sortedMonths = Array.from(monthlyDataMap.keys()).sort();

      for (let i = 0; i < sortedMonths.length; i++) {
        const yearMonth = sortedMonths[i];
        const current = monthlyDataMap.get(yearMonth)!;

        // 计算业务增量（与上月比）
        let businessIncrement = 0;
        let overtimeIncrement = 0;
        let monthOverMonthChange = 0;
        let overtimeChange = 0;
        let businessChange = 0;

        if (i > 0) {
          const prevMonth = sortedMonths[i - 1];
          const prev = monthlyDataMap.get(prevMonth)!;
          businessIncrement = current.businessVolume - prev.businessVolume;
          overtimeIncrement = current.overtimeHours - prev.overtimeHours;

          // 计算变化率
          businessChange = prev.businessVolume > 0
            ? ((current.businessVolume - prev.businessVolume) / prev.businessVolume) * 100
            : 0;
          overtimeChange = prev.overtimeHours > 0
            ? ((current.overtimeHours - prev.overtimeHours) / prev.overtimeHours) * 100
            : (current.overtimeHours > 0 ? 100 : 0);

          monthOverMonthChange = businessChange;
        }

        // 计算加班效率比
        // 效率比 = 业务增量 / 加班增量
        // 当加班增加但业务量不增加时，效率比会很低（接近0或负数）
        let overtimeEfficiencyRatio = 0;
        if (overtimeIncrement > 0) {
          overtimeEfficiencyRatio = businessIncrement / overtimeIncrement;
        } else if (overtimeIncrement < 0 && businessIncrement > 0) {
          // 加班减少但业务量增加 - 最高效
          overtimeEfficiencyRatio = 2.0; // 设定一个较高值
        } else if (overtimeIncrement === 0 && businessIncrement === 0) {
          overtimeEfficiencyRatio = 1.0; // 无变化，设为基准
        } else if (overtimeIncrement < 0 && businessIncrement < 0) {
          // 加班和业务量都在降
          overtimeEfficiencyRatio = businessIncrement / overtimeIncrement;
        }

        // 检测异常：当月加班显著增加但业务量持平或下降
        let isAnomaly = false;
        let anomalyReason = '';

        // 条件：加班增加 > 20% 但业务量增加 < 5%
        if (overtimeChange > 20 && businessChange < 5) {
          isAnomaly = true;
          anomalyReason = `加班增加${overtimeChange.toFixed(1)}%但业务量仅${businessChange >= 0 ? '增加' : '下降'}${Math.abs(businessChange).toFixed(1)}%`;
        }

        // 条件：加班增加但业务量下降
        if (overtimeIncrement > 0 && businessIncrement < 0) {
          isAnomaly = true;
          anomalyReason = `加班增加${overtimeIncrement.toFixed(1)}小时但业务量下降${Math.abs(businessIncrement)}`;
        }

        // 条件：加班效率比异常低（< 0.1）
        if (overtimeIncrement > 10 && overtimeEfficiencyRatio < 0.1) {
          isAnomaly = true;
          anomalyReason = `加班效率比异常低（${overtimeEfficiencyRatio.toFixed(3)}）`;
        }

        metrics.push({
          department,
          yearMonth,
          totalOvertimeHours: current.overtimeHours,
          totalBusinessVolume: current.businessVolume,
          overtimeEfficiencyRatio,
          monthOverMonthChange,
          overtimeChange,
          businessChange,
          isAnomaly,
          anomalyReason,
        });
      }

      // 存储该科室的指标
      this.metrics.set(department, metrics.filter(m => m.department === department));
    }

    return metrics;
  }

  /**
   * 计算连续 N 个月的效率比趋势
   * @param department 科室名
   * @param n 连续月数
   * @returns 趋势数据
   */
  calculateTrend(department: string, n: number = 3): EfficiencyTrend | null {
    const departmentMetrics = this.metrics.get(department);
    if (!departmentMetrics || departmentMetrics.length === 0) {
      return null;
    }

    // 按月份排序
    const sorted = [...departmentMetrics].sort((a, b) =>
      a.yearMonth.localeCompare(b.yearMonth)
    );

    // 取最后 n 个月
    const recentMonths = sorted.slice(-n);

    if (recentMonths.length === 0) {
      return null;
    }

    // 计算平均效率比
    const efficiencyRatios = recentMonths.map(m => m.overtimeEfficiencyRatio);
    const avgEfficiencyRatio = efficiencyRatios.reduce((a, b) => a + b, 0) / efficiencyRatios.length;

    // 计算标准差
    const variance = efficiencyRatios.reduce((sum, val) =>
      sum + Math.pow(val - avgEfficiencyRatio, 2), 0) / efficiencyRatios.length;
    const efficiencyStdDev = Math.sqrt(variance);

    // 找出异常月份
    const anomalyMonths = recentMonths
      .filter(m => m.isAnomaly)
      .map(m => m.yearMonth);

    // 找出加班最高月份
    let maxOvertimeMonth = recentMonths[0].yearMonth;
    let maxOvertimeHours = recentMonths[0].totalOvertimeHours;
    for (const m of recentMonths) {
      if (m.totalOvertimeHours > maxOvertimeHours) {
        maxOvertimeHours = m.totalOvertimeHours;
        maxOvertimeMonth = m.yearMonth;
      }
    }

    // 判断趋势
    let trend: 'increasing' | 'decreasing' | 'stable' | 'anomalous' = 'stable';
    if (anomalyMonths.length > 0) {
      trend = 'anomalous';
    } else if (recentMonths.length >= 2) {
      const first = recentMonths[0].overtimeEfficiencyRatio;
      const last = recentMonths[recentMonths.length - 1].overtimeEfficiencyRatio;
      if (last > first * 1.2) {
        trend = 'increasing';
      } else if (last < first * 0.8) {
        trend = 'decreasing';
      }
    }

    const efficiencyTrend: EfficiencyTrend = {
      department,
      trend,
      avgEfficiencyRatio,
      efficiencyStdDev,
      anomalyMonths,
      maxOvertimeMonth,
      maxOvertimeHours,
    };

    this.trends.set(department, efficiencyTrend);
    return efficiencyTrend;
  }

  /**
   * 检测异常模式：当月加班↑ 业务量不变或↓
   * @param metrics 效率指标数组
   * @param threshold 加班增加阈值（百分比）
   * @returns 异常记录列表
   */
  detectAnomaly(metrics: EfficiencyMetrics[], threshold: number = 20): EfficiencyMetrics[] {
    const anomalies: EfficiencyMetrics[] = [];

    for (const metric of metrics) {
      // 加班显著增加（超过阈值）但业务量变化很小（< 5%）
      if (metric.overtimeChange > threshold && Math.abs(metric.businessChange) < 5) {
        anomalies.push(metric);
        continue;
      }

      // 加班增加但业务量下降
      if (metric.overtimeChange > 0 && metric.businessChange < 0) {
        anomalies.push(metric);
        continue;
      }

      // 效率比异常低
      if (metric.overtimeEfficiencyRatio < 0.1 && metric.totalOvertimeHours > 50) {
        anomalies.push(metric);
      }
    }

    return anomalies;
  }

  /**
   * 获取科室的所有效率指标
   * @param department 科室名
   * @returns 效率指标数组
   */
  getMetrics(department: string): EfficiencyMetrics[] {
    return this.metrics.get(department) || [];
  }

  /**
   * 获取科室的趋势数据
   * @param department 科室名
   * @returns 趋势数据
   */
  getTrend(department: string): EfficiencyTrend | undefined {
    return this.trends.get(department);
  }

  /**
   * 获取所有科室的趋势数据
   * @returns 所有趋势数据
   */
  getAllTrends(): EfficiencyTrend[] {
    return Array.from(this.trends.values());
  }

  /**
   * 计算所有科室的平均效率比
   * @returns 全局平均效率比
   */
  getGlobalAverageEfficiency(): number {
    const allMetrics: EfficiencyMetrics[] = [];
    for (const metrics of this.metrics.values()) {
      allMetrics.push(...metrics);
    }

    if (allMetrics.length === 0) {
      return 0;
    }

    const sum = allMetrics.reduce((acc, m) => acc + m.overtimeEfficiencyRatio, 0);
    return sum / allMetrics.length;
  }

  /**
   * 获取异常科室列表（异常月份数超过阈值）
   * @param anomalyCountThreshold 异常月份数阈值
   * @returns 异常科室列表
   */
  getAnomalousDepartments(anomalyCountThreshold: number = 1): string[] {
    const anomalous: string[] = [];

    for (const [department, metrics] of this.metrics) {
      const anomalyCount = metrics.filter(m => m.isAnomaly).length;
      if (anomalyCount >= anomalyCountThreshold) {
        anomalous.push(department);
      }
    }

    return anomalous;
  }
}

export default OvertimeEfficiencyCalculator;
