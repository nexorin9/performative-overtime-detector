/**
 * 加班效率比计算引擎测试
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { OvertimeEfficiencyCalculator, EfficiencyMetrics } from '../src/analysis/efficiency-calculator.js';
import { AttendanceMonthAggregation } from '../src/data/attendance-reader.js';
import { VolumeMonthAggregation } from '../src/data/volume-reader.js';

describe('OvertimeEfficiencyCalculator', () => {
  let calculator: OvertimeEfficiencyCalculator;

  // 正常场景的测试数据：加班随业务量增加而增加（高效加班）
  const normalAttendanceData: AttendanceMonthAggregation[] = [
    { department: '内科', yearMonth: '2024-01', totalOvertimeHours: 50, totalActualHours: 200, avgOvertimeHours: 10, attendanceCount: 20, doctorCount: 5 },
    { department: '内科', yearMonth: '2024-02', totalOvertimeHours: 60, totalActualHours: 200, avgOvertimeHours: 12, attendanceCount: 20, doctorCount: 5 },
    { department: '内科', yearMonth: '2024-03', totalOvertimeHours: 80, totalActualHours: 200, avgOvertimeHours: 16, attendanceCount: 20, doctorCount: 5 },
  ];

  const normalVolumeData: VolumeMonthAggregation[] = [
    { department: '内科', yearMonth: '2024-01', totalRegistrations: 1000, totalSurgeries: 50, totalDischarges: 100, avgDailyRegistrations: 50, avgDailySurgeries: 2.5, workDays: 20 },
    { department: '内科', yearMonth: '2024-02', totalRegistrations: 1200, totalSurgeries: 60, totalDischarges: 120, avgDailyRegistrations: 60, avgDailySurgeries: 3, workDays: 20 },
    { department: '内科', yearMonth: '2024-03', totalRegistrations: 1600, totalSurgeries: 80, totalDischarges: 160, avgDailyRegistrations: 80, avgDailySurgeries: 4, workDays: 20 },
  ];

  // 异常场景的测试数据：评审前加班增加但业务量不增加（表演性加班）
  const anomalyAttendanceData: AttendanceMonthAggregation[] = [
    { department: '骨科', yearMonth: '2024-01', totalOvertimeHours: 50, totalActualHours: 200, avgOvertimeHours: 10, attendanceCount: 20, doctorCount: 5 },
    { department: '骨科', yearMonth: '2024-02', totalOvertimeHours: 55, totalActualHours: 200, avgOvertimeHours: 11, attendanceCount: 20, doctorCount: 5 },
    { department: '骨科', yearMonth: '2024-03', totalOvertimeHours: 100, totalActualHours: 200, avgOvertimeHours: 20, attendanceCount: 20, doctorCount: 5 }, // 评审前加班激增
  ];

  const anomalyVolumeData: VolumeMonthAggregation[] = [
    { department: '骨科', yearMonth: '2024-01', totalRegistrations: 1000, totalSurgeries: 50, totalDischarges: 100, avgDailyRegistrations: 50, avgDailySurgeries: 2.5, workDays: 20 },
    { department: '骨科', yearMonth: '2024-02', totalRegistrations: 1050, totalSurgeries: 52, totalDischarges: 105, avgDailyRegistrations: 52.5, avgDailySurgeries: 2.6, workDays: 20 },
    { department: '骨科', yearMonth: '2024-03', totalRegistrations: 1100, totalSurgeries: 55, totalDischarges: 108, avgDailyRegistrations: 55, avgDailySurgeries: 2.75, workDays: 20 }, // 业务量几乎没增加
  ];

  beforeEach(() => {
    calculator = new OvertimeEfficiencyCalculator();
  });

  describe('calculateMonthlyEfficiency', () => {
    it('应正确计算正常加班场景的效率指标', () => {
      const metrics = calculator.calculateMonthlyEfficiency(normalAttendanceData, normalVolumeData);

      expect(metrics.length).toBeGreaterThan(0);

      // 查找内科的数据
      const internalMedicineMetrics = metrics.filter(m => m.department === '内科');
      expect(internalMedicineMetrics.length).toBe(3);

      // 检查第一个月（无上月数据，变化率为0）
      const janMetrics = internalMedicineMetrics.find(m => m.yearMonth === '2024-01');
      expect(janMetrics).toBeDefined();
      expect(janMetrics!.monthOverMonthChange).toBe(0);

      // 检查第三个月（业务量增加80%，加班增加40%，效率比应该较高）
      const marMetrics = internalMedicineMetrics.find(m => m.yearMonth === '2024-03');
      expect(marMetrics).toBeDefined();
      expect(marMetrics!.isAnomaly).toBe(false); // 高效加班，不应标记为异常
    });

    it('应正确检测表演性加班异常', () => {
      const metrics = calculator.calculateMonthlyEfficiency(anomalyAttendanceData, anomalyVolumeData);

      expect(metrics.length).toBeGreaterThan(0);

      // 查找骨科的数据
      const orthopedicsMetrics = metrics.filter(m => m.department === '骨科');
      expect(orthopedicsMetrics.length).toBe(3);

      // 检查第三个月（评审前加班激增但业务量几乎不变）
      const marMetrics = orthopedicsMetrics.find(m => m.yearMonth === '2024-03');
      expect(marMetrics).toBeDefined();
      expect(marMetrics!.isAnomaly).toBe(true); // 应该标记为异常
      expect(marMetrics!.anomalyReason).toContain('加班增加');
    });

    it('当加班增加但业务量下降时应标记为异常', () => {
      // 混合数据：加班增加但业务量下降
      const mixedAttendanceData: AttendanceMonthAggregation[] = [
        { department: '儿科', yearMonth: '2024-01', totalOvertimeHours: 40, totalActualHours: 180, avgOvertimeHours: 8, attendanceCount: 20, doctorCount: 5 },
        { department: '儿科', yearMonth: '2024-02', totalOvertimeHours: 80, totalActualHours: 180, avgOvertimeHours: 16, attendanceCount: 20, doctorCount: 5 }, // 加班翻倍
      ];

      const mixedVolumeData: VolumeMonthAggregation[] = [
        { department: '儿科', yearMonth: '2024-01', totalRegistrations: 800, totalSurgeries: 20, totalDischarges: 80, avgDailyRegistrations: 40, avgDailySurgeries: 1, workDays: 20 },
        { department: '儿科', yearMonth: '2024-02', totalRegistrations: 700, totalSurgeries: 15, totalDischarges: 70, avgDailyRegistrations: 35, avgDailySurgeries: 0.75, workDays: 20 }, // 业务量下降
      ];

      const metrics = calculator.calculateMonthlyEfficiency(mixedAttendanceData, mixedVolumeData);
      const pediatricMetrics = metrics.filter(m => m.department === '儿科');
      const febMetrics = pediatricMetrics.find(m => m.yearMonth === '2024-02');

      expect(febMetrics).toBeDefined();
      expect(febMetrics!.isAnomaly).toBe(true);
    });

    it('应正确处理空数据', () => {
      const metrics = calculator.calculateMonthlyEfficiency([], []);
      expect(metrics).toEqual([]);
    });
  });

  describe('detectAnomaly', () => {
    it('应检测出加班显著增加但业务量变化很小的异常', () => {
      const metrics = calculator.calculateMonthlyEfficiency(anomalyAttendanceData, anomalyVolumeData);
      const anomalies = calculator.detectAnomaly(metrics, 20);

      expect(anomalies.length).toBeGreaterThan(0);
    });

    it('应正确使用自定义阈值', () => {
      const metrics = calculator.calculateMonthlyEfficiency(anomalyAttendanceData, anomalyVolumeData);

      // 使用较高阈值，应该过滤掉部分异常
      const anomaliesWithHighThreshold = calculator.detectAnomaly(metrics, 100);
      // 使用较低阈值，应该捕获更多异常
      const anomaliesWithLowThreshold = calculator.detectAnomaly(metrics, 10);

      expect(anomaliesWithLowThreshold.length).toBeGreaterThanOrEqual(anomaliesWithHighThreshold.length);
    });
  });

  describe('calculateTrend', () => {
    it('应正确计算趋势', () => {
      calculator.calculateMonthlyEfficiency(normalAttendanceData, normalVolumeData);
      const trend = calculator.calculateTrend('内科', 3);

      expect(trend).not.toBeNull();
      expect(trend!.department).toBe('内科');
      expect(trend!.trend).toBeTruthy();
    });

    it('应返回null当科室不存在', () => {
      const trend = calculator.calculateTrend('不存在的科室', 3);
      expect(trend).toBeNull();
    });

    it('应正确识别高效趋势', () => {
      calculator.calculateMonthlyEfficiency(normalAttendanceData, normalVolumeData);
      const trend = calculator.calculateTrend('内科', 3);

      // 正常加班场景应该是 increasing 或 stable，不应该是 anomalous
      expect(['increasing', 'stable']).toContain(trend!.trend);
    });

    it('应正确识别异常趋势', () => {
      calculator.calculateMonthlyEfficiency(anomalyAttendanceData, anomalyVolumeData);
      const trend = calculator.calculateTrend('骨科', 3);

      // 表演性加班场景应该被识别为 anomalous
      expect(trend!.trend).toBe('anomalous');
      expect(trend!.anomalyMonths.length).toBeGreaterThan(0);
    });
  });

  describe('getAnomalousDepartments', () => {
    it('应正确返回异常科室列表', () => {
      // 合并正常和异常数据
      const allAttendance = [...normalAttendanceData, ...anomalyAttendanceData];
      const allVolume = [...normalVolumeData, ...anomalyVolumeData];

      calculator.calculateMonthlyEfficiency(allAttendance, allVolume);
      const anomalousDepts = calculator.getAnomalousDepartments(1);

      expect(anomalousDepts).toContain('骨科');
      expect(anomalousDepts).not.toContain('内科');
    });

    it('应正确使用自定义阈值', () => {
      calculator.calculateMonthlyEfficiency(anomalyAttendanceData, anomalyVolumeData);

      // 异常月份数为1时
      const depts1 = calculator.getAnomalousDepartments(1);
      expect(depts1.length).toBeGreaterThan(0);

      // 异常月份数为3时（更严格）
      const depts3 = calculator.getAnomalousDepartments(3);
      expect(depts3.length).toBeLessThanOrEqual(depts1.length);
    });
  });

  describe('getGlobalAverageEfficiency', () => {
    it('应正确计算全局平均效率比', () => {
      calculator.calculateMonthlyEfficiency(normalAttendanceData, normalVolumeData);
      const globalAvg = calculator.getGlobalAverageEfficiency();

      expect(globalAvg).toBeGreaterThan(0);
    });

    it('应返回0当没有数据', () => {
      const globalAvg = calculator.getGlobalAverageEfficiency();
      expect(globalAvg).toBe(0);
    });
  });
});
