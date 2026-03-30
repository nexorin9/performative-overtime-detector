/**
 * 评审前异常检测器测试
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { InspectionAnomalyDetector, InspectionWindow } from '../src/analysis/inspection-detector.js';
import { AttendanceRecord } from '../src/data/attendance-reader.js';
import { VolumeRecord } from '../src/data/volume-reader.js';

describe('InspectionAnomalyDetector', () => {
  let detector: InspectionAnomalyDetector;

  // 正常场景：平时加班和业务量
  const normalAttendanceRecords: AttendanceRecord[] = [
    { department: '内科', doctorId: 'D001', date: '2024-01-15', clockIn: '08:00', clockDuration: 8, actualHours: 8, overtimeHours: 0 },
    { department: '内科', doctorId: 'D001', date: '2024-01-16', clockIn: '08:00', clockDuration: 8, actualHours: 8, overtimeHours: 0 },
    { department: '内科', doctorId: 'D001', date: '2024-01-17', clockIn: '08:00', clockDuration: 8, actualHours: 8, overtimeHours: 0 },
    { department: '内科', doctorId: 'D001', date: '2024-01-18', clockIn: '08:00', clockDuration: 8, actualHours: 8, overtimeHours: 0 },
    { department: '内科', doctorId: 'D001', date: '2024-01-19', clockIn: '08:00', clockDuration: 8, actualHours: 8, overtimeHours: 0 },
  ];

  const normalVolumeRecords: VolumeRecord[] = [
    { department: '内科', date: '2024-01-15', registrationCount: 50, surgeryCount: 5, dischargeCount: 10 },
    { department: '内科', date: '2024-01-16', registrationCount: 48, surgeryCount: 4, dischargeCount: 9 },
    { department: '内科', date: '2024-01-17', registrationCount: 52, surgeryCount: 6, dischargeCount: 11 },
    { department: '内科', date: '2024-01-18', registrationCount: 49, surgeryCount: 5, dischargeCount: 10 },
    { department: '内科', date: '2024-01-19', registrationCount: 51, surgeryCount: 5, dischargeCount: 10 },
  ];

  // 异常场景：评审前集体刷加班但业务量未配合增加
  // 正常期间有1小时/天加班（20天），评审期间激增到4小时/天（10天），但业务量几乎不变
  const anomalyAttendanceRecords: AttendanceRecord[] = [
    // 正常期间（2月中下旬，30天内，平时加班约1小时/天）
    { department: '骨科', doctorId: 'D101', date: '2024-02-18', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-02-19', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-02-20', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-02-21', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-02-22', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-02-23', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-02-24', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-02-25', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-02-26', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-02-27', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-02-28', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-01', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-02', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-03', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-04', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-05', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-06', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-07', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-08', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-09', clockIn: '08:00', clockDuration: 9, actualHours: 9, overtimeHours: 1 },
    // 评审期间加班激增（4小时/天，持续10天）
    { department: '骨科', doctorId: 'D101', date: '2024-03-20', clockIn: '07:30', clockDuration: 12, actualHours: 12, overtimeHours: 4 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-21', clockIn: '07:30', clockDuration: 12, actualHours: 12, overtimeHours: 4 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-22', clockIn: '07:30', clockDuration: 12, actualHours: 12, overtimeHours: 4 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-23', clockIn: '07:30', clockDuration: 12, actualHours: 12, overtimeHours: 4 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-24', clockIn: '07:30', clockDuration: 12, actualHours: 12, overtimeHours: 4 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-25', clockIn: '07:30', clockDuration: 12, actualHours: 12, overtimeHours: 4 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-26', clockIn: '07:30', clockDuration: 12, actualHours: 12, overtimeHours: 4 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-27', clockIn: '07:30', clockDuration: 12, actualHours: 12, overtimeHours: 4 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-28', clockIn: '07:30', clockDuration: 12, actualHours: 12, overtimeHours: 4 },
    { department: '骨科', doctorId: 'D101', date: '2024-03-29', clockIn: '07:30', clockDuration: 12, actualHours: 12, overtimeHours: 4 },
  ];

  const anomalyVolumeRecords: VolumeRecord[] = [
    // 正常期间业务量（每天约65业务量）
    { department: '骨科', date: '2024-02-18', registrationCount: 50, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-02-19', registrationCount: 48, surgeryCount: 4, dischargeCount: 9 },
    { department: '骨科', date: '2024-02-20', registrationCount: 52, surgeryCount: 6, dischargeCount: 11 },
    { department: '骨科', date: '2024-02-21', registrationCount: 49, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-02-22', registrationCount: 51, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-02-23', registrationCount: 50, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-02-24', registrationCount: 48, surgeryCount: 4, dischargeCount: 9 },
    { department: '骨科', date: '2024-02-25', registrationCount: 52, surgeryCount: 6, dischargeCount: 11 },
    { department: '骨科', date: '2024-02-26', registrationCount: 49, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-02-27', registrationCount: 51, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-02-28', registrationCount: 50, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-01', registrationCount: 48, surgeryCount: 4, dischargeCount: 9 },
    { department: '骨科', date: '2024-03-02', registrationCount: 52, surgeryCount: 6, dischargeCount: 11 },
    { department: '骨科', date: '2024-03-03', registrationCount: 49, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-04', registrationCount: 51, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-05', registrationCount: 50, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-06', registrationCount: 48, surgeryCount: 4, dischargeCount: 9 },
    { department: '骨科', date: '2024-03-07', registrationCount: 52, surgeryCount: 6, dischargeCount: 11 },
    { department: '骨科', date: '2024-03-08', registrationCount: 49, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-09', registrationCount: 51, surgeryCount: 5, dischargeCount: 10 },
    // 评审期间业务量几乎没有增加（和平时一样，约65/天）
    { department: '骨科', date: '2024-03-20', registrationCount: 50, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-21', registrationCount: 49, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-22', registrationCount: 51, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-23', registrationCount: 50, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-24', registrationCount: 50, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-25', registrationCount: 51, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-26', registrationCount: 50, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-27', registrationCount: 49, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-28', registrationCount: 50, surgeryCount: 5, dischargeCount: 10 },
    { department: '骨科', date: '2024-03-29', registrationCount: 50, surgeryCount: 5, dischargeCount: 10 },
  ];

  beforeEach(() => {
    detector = new InspectionAnomalyDetector();
  });

  describe('detect', () => {
    it('应正确识别正常加班模式', () => {
      detector.setAttendanceRecords(normalAttendanceRecords);
      detector.setVolumeRecords(normalVolumeRecords);

      const window: InspectionWindow = {
        name: '等级评审',
        startDate: '2024-01-20',
        endDate: '2024-01-31',
      };

      const result = detector.detect(window);

      // 正常场景下，评审期间加班应该和平时差不多
      expect(result.isAnomalous).toBe(false);
      expect(result.suspicionScore).toBeLessThan(60);
    });

    it('应正确识别表演性加班异常', () => {
      detector.setAttendanceRecords(anomalyAttendanceRecords);
      detector.setVolumeRecords(anomalyVolumeRecords);

      const window: InspectionWindow = {
        name: '等级评审',
        startDate: '2024-03-20',
        endDate: '2024-03-25',
      };

      const result = detector.detect(window);

      // 评审前加班激增但业务量未增加，应该被识别为异常
      expect(result.isAnomalous).toBe(true);
      expect(result.suspicionScore).toBeGreaterThanOrEqual(60);
    });

    it('应正确计算加班与平时比率', () => {
      detector.setAttendanceRecords(anomalyAttendanceRecords);
      detector.setVolumeRecords(anomalyVolumeRecords);

      const window: InspectionWindow = {
        name: '飞行检查',
        startDate: '2024-03-20',
        endDate: '2024-03-25',
      };

      const result = detector.detect(window);

      // 评审期间加班应该比平时高
      expect(result.overtimeVsNormalRatio).toBeGreaterThan(0);
    });
  });

  describe('calculateSuspicionScore', () => {
    it('应返回正确的可疑度评分', () => {
      detector.setAttendanceRecords(anomalyAttendanceRecords);
      detector.setVolumeRecords(anomalyVolumeRecords);

      const window: InspectionWindow = {
        name: '等级评审',
        startDate: '2024-03-20',
        endDate: '2024-03-25',
      };

      const score = detector.calculateSuspicionScore(window);

      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    });

    it('正常场景应返回较低评分', () => {
      detector.setAttendanceRecords(normalAttendanceRecords);
      detector.setVolumeRecords(normalVolumeRecords);

      const window: InspectionWindow = {
        name: '日常检查',
        startDate: '2024-01-20',
        endDate: '2024-01-31',
      };

      const score = detector.calculateSuspicionScore(window);

      expect(score).toBeLessThan(60);
    });
  });

  describe('findPeakOvertimeDates', () => {
    it('应正确找出加班峰值日期', () => {
      detector.setAttendanceRecords(anomalyAttendanceRecords);
      detector.setVolumeRecords(anomalyVolumeRecords);

      const window: InspectionWindow = {
        name: '等级评审',
        startDate: '2024-03-20',
        endDate: '2024-03-25',
      };

      const peakDates = detector.findPeakOvertimeDates(window);

      expect(peakDates.length).toBeGreaterThan(0);
      // 峰值日期的加班时数应该较高
      for (const peak of peakDates) {
        expect(peak.overtimeHours).toBeGreaterThan(0);
      }
    });

    it('应返回空数组当没有数据', () => {
      const emptyDetector = new InspectionAnomalyDetector();

      const window: InspectionWindow = {
        name: '等级评审',
        startDate: '2024-03-20',
        endDate: '2024-03-25',
      };

      const peakDates = emptyDetector.findPeakOvertimeDates(window);

      expect(peakDates).toEqual([]);
    });
  });

  describe('detectMultiple', () => {
    it('应正确处理多个检查窗口', () => {
      detector.setAttendanceRecords(anomalyAttendanceRecords);
      detector.setVolumeRecords(anomalyVolumeRecords);

      const windows: InspectionWindow[] = [
        { name: '等级评审', startDate: '2024-03-20', endDate: '2024-03-25' },
        { name: '飞行检查', startDate: '2024-03-20', endDate: '2024-03-25' },
      ];

      const results = detector.detectMultiple(windows);

      expect(results.length).toBe(2);
      expect(results[0].window.name).toBe('等级评审');
      expect(results[1].window.name).toBe('飞行检查');
    });
  });

  describe('setNormalPeriodDays', () => {
    it('应正确设置正常期天数', () => {
      detector.setNormalPeriodDays(60);

      const window: InspectionWindow = {
        name: '等级评审',
        startDate: '2024-03-20',
        endDate: '2024-03-25',
      };

      // 设置后不应该报错
      detector.detect(window);
    });
  });

  describe('空数据和边界情况', () => {
    it('应正确处理空的考勤记录', () => {
      detector.setAttendanceRecords([]);
      detector.setVolumeRecords(normalVolumeRecords);

      const window: InspectionWindow = {
        name: '等级评审',
        startDate: '2024-01-20',
        endDate: '2024-01-31',
      };

      const result = detector.detect(window);

      // 空数据下，totalOvertimeHours 应该为 0
      expect(result.totalOvertimeHours).toBe(0);
    });

    it('应正确处理窗口前数据不足的情况', () => {
      // 只有很少的数据
      const fewAttendanceRecords: AttendanceRecord[] = [
        { department: '内科', doctorId: 'D001', date: '2024-03-25', clockIn: '08:00', clockDuration: 10, actualHours: 10, overtimeHours: 2 },
      ];

      const fewVolumeRecords: VolumeRecord[] = [
        { department: '内科', date: '2024-03-25', registrationCount: 50, surgeryCount: 5, dischargeCount: 10 },
      ];

      detector.setAttendanceRecords(fewAttendanceRecords);
      detector.setVolumeRecords(fewVolumeRecords);

      const window: InspectionWindow = {
        name: '等级评审',
        startDate: '2024-03-26',
        endDate: '2024-03-30',
      };

      // 应该能处理，不会崩溃
      const result = detector.detect(window);
      expect(result).toBeDefined();
    });
  });
});
