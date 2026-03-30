/**
 * 科室横向比较引擎测试
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { DepartmentComparator, DepartmentRank } from '../src/analysis/department-comparator.js';
import { EfficiencyMetrics, EfficiencyTrend } from '../src/analysis/efficiency-calculator.js';
import { InspectionAnomalyResult } from '../src/analysis/inspection-detector.js';

describe('DepartmentComparator', () => {
  let comparator: DepartmentComparator;

  // 测试用的效率指标数据
  const metricsData: EfficiencyMetrics[] = [
    // 内科：高效（效率比高，无异常）
    {
      department: '内科',
      yearMonth: '2024-01',
      totalOvertimeHours: 50,
      totalBusinessVolume: 1050,
      overtimeEfficiencyRatio: 1.5,
      monthOverMonthChange: 0,
      overtimeChange: 0,
      businessChange: 0,
      isAnomaly: false,
      anomalyReason: '',
    },
    {
      department: '内科',
      yearMonth: '2024-02',
      totalOvertimeHours: 60,
      totalBusinessVolume: 1260,
      overtimeEfficiencyRatio: 1.4,
      monthOverMonthChange: 10,
      overtimeChange: 20,
      businessChange: 20,
      isAnomaly: false,
      anomalyReason: '',
    },
    // 骨科：表演性加班（效率比低，有异常）
    {
      department: '骨科',
      yearMonth: '2024-01',
      totalOvertimeHours: 50,
      totalBusinessVolume: 1050,
      overtimeEfficiencyRatio: 1.0,
      monthOverMonthChange: 0,
      overtimeChange: 0,
      businessChange: 0,
      isAnomaly: false,
      anomalyReason: '',
    },
    {
      department: '骨科',
      yearMonth: '2024-02',
      totalOvertimeHours: 100,
      totalBusinessVolume: 1100,
      overtimeEfficiencyRatio: 0.1,
      monthOverMonthChange: 4.8,
      overtimeChange: 100,
      businessChange: 4.8,
      isAnomaly: true,
      anomalyReason: '加班增加100%但业务量仅增加4.8%',
    },
    // 儿科：正常（效率比中等，无异常）
    {
      department: '儿科',
      yearMonth: '2024-01',
      totalOvertimeHours: 40,
      totalBusinessVolume: 840,
      overtimeEfficiencyRatio: 0.8,
      monthOverMonthChange: 0,
      overtimeChange: 0,
      businessChange: 0,
      isAnomaly: false,
      anomalyReason: '',
    },
    {
      department: '儿科',
      yearMonth: '2024-02',
      totalOvertimeHours: 45,
      totalBusinessVolume: 900,
      overtimeEfficiencyRatio: 0.75,
      monthOverMonthChange: 7.1,
      overtimeChange: 12.5,
      businessChange: 7.1,
      isAnomaly: false,
      anomalyReason: '',
    },
  ];

  // 趋势数据
  const trendsData: EfficiencyTrend[] = [
    {
      department: '内科',
      trend: 'increasing',
      avgEfficiencyRatio: 1.45,
      efficiencyStdDev: 0.05,
      anomalyMonths: [],
      maxOvertimeMonth: '2024-02',
      maxOvertimeHours: 60,
    },
    {
      department: '骨科',
      trend: 'anomalous',
      avgEfficiencyRatio: 0.55,
      efficiencyStdDev: 0.45,
      anomalyMonths: ['2024-02'],
      maxOvertimeMonth: '2024-02',
      maxOvertimeHours: 100,
    },
    {
      department: '儿科',
      trend: 'stable',
      avgEfficiencyRatio: 0.775,
      efficiencyStdDev: 0.025,
      anomalyMonths: [],
      maxOvertimeMonth: '2024-02',
      maxOvertimeHours: 45,
    },
  ];

  // 评审异常检测结果
  const inspectionResultsMap: Map<string, InspectionAnomalyResult[]> = new Map([
    ['内科', [{
      window: { name: '等级评审', startDate: '2024-03-01', endDate: '2024-03-10' },
      isAnomalous: false,
      suspicionScore: 30,
      suspicionDetails: {
        score: 30,
        overtimeIncreaseRate: 10,
        businessIncreaseRate: 8,
        peakDaysCount: 1,
        efficiencyRatio: 0.8,
        reason: '正常加班模式',
      },
      peakDates: [],
      totalOvertimeHours: 100,
      avgDailyOvertime: 10,
      totalBusinessVolume: 2000,
      avgDailyBusiness: 200,
      overtimeVsNormalRatio: 10,
      businessVsNormalRatio: 8,
    }]],
    ['骨科', [{
      window: { name: '等级评审', startDate: '2024-03-01', endDate: '2024-03-10' },
      isAnomalous: true,
      suspicionScore: 75,
      suspicionDetails: {
        score: 75,
        overtimeIncreaseRate: 100,
        businessIncreaseRate: 5,
        peakDaysCount: 8,
        efficiencyRatio: 0.2,
        reason: '高度可疑：加班增加但业务量未配合增加',
      },
      peakDates: [],
      totalOvertimeHours: 200,
      avgDailyOvertime: 20,
      totalBusinessVolume: 2100,
      avgDailyBusiness: 210,
      overtimeVsNormalRatio: 100,
      businessVsNormalRatio: 5,
    }]],
    ['儿科', [{
      window: { name: '等级评审', startDate: '2024-03-01', endDate: '2024-03-10' },
      isAnomalous: false,
      suspicionScore: 45,
      suspicionDetails: {
        score: 45,
        overtimeIncreaseRate: 15,
        businessIncreaseRate: 10,
        peakDaysCount: 2,
        efficiencyRatio: 0.7,
        reason: '轻微异常',
      },
      peakDates: [],
      totalOvertimeHours: 80,
      avgDailyOvertime: 8,
      totalBusinessVolume: 1600,
      avgDailyBusiness: 160,
      overtimeVsNormalRatio: 15,
      businessVsNormalRatio: 10,
    }]],
  ]);

  beforeEach(() => {
    comparator = new DepartmentComparator();
    comparator.setMetrics(metricsData);
    comparator.setTrends(trendsData);

    // 设置评审异常检测结果
    for (const [dept, results] of inspectionResultsMap) {
      comparator.setInspectionResults(dept, results);
    }
  });

  describe('compareAll', () => {
    it('应正确对所有科室进行排名', () => {
      const result = comparator.compareAll();

      expect(result.departmentRanks.length).toBe(3);

      // 按效率比从高到低排序
      const ranks = result.departmentRanks;
      expect(ranks[0].department).toBe('内科'); // 效率比最高
      expect(ranks[1].department).toBe('儿科'); // 效率比中等
      expect(ranks[2].department).toBe('骨科'); // 效率比最低

      // 排名应该是 1, 2, 3
      expect(ranks[0].rank).toBe(1);
      expect(ranks[1].rank).toBe(2);
      expect(ranks[2].rank).toBe(3);
    });

    it('应正确计算平均可疑度评分', () => {
      const result = comparator.compareAll();

      const internalMedicine = result.departmentRanks.find(r => r.department === '内科');
      const orthopedics = result.departmentRanks.find(r => r.department === '骨科');
      const pediatrics = result.departmentRanks.find(r => r.department === '儿科');

      expect(internalMedicine!.suspicionScore).toBe(30);
      expect(orthopedics!.suspicionScore).toBe(75);
      expect(pediatrics!.suspicionScore).toBe(45);
    });

    it('应正确分配科室分组', () => {
      const result = comparator.compareAll();

      const internalMedicine = result.departmentRanks.find(r => r.department === '内科');
      const orthopedics = result.departmentRanks.find(r => r.department === '骨科');
      const pediatrics = result.departmentRanks.find(r => r.department === '儿科');

      // 内科应该是高效组
      expect(internalMedicine!.group).toBe('high_efficiency');
      // 骨科应该是表演性加班组
      expect(orthopedics!.group).toBe('performative');
      // 儿科应该是正常组
      expect(pediatrics!.group).toBe('normal');
    });

    it('应生成正确的自然语言洞察', () => {
      const result = comparator.compareAll();

      const orthopedics = result.departmentRanks.find(r => r.department === '骨科');

      // 骨科有异常月份，应该生成包含异常描述的洞察
      expect(orthopedics!.insight).toContain('骨科');
      expect(orthopedics!.insight.length).toBeGreaterThan(0);
    });

    it('应正确计算全局平均效率比', () => {
      const result = comparator.compareAll();

      // (1.45 + 0.55 + 0.775) / 3 = 0.925 (approximately)
      expect(result.overallAvgEfficiency).toBeGreaterThan(0.9);
      expect(result.overallAvgEfficiency).toBeLessThan(1.0);
    });
  });

  describe('group', () => {
    it('应正确将科室分组', () => {
      const result = comparator.compareAll();
      const grouped = comparator.group(result.departmentRanks);

      expect(grouped.get('high_efficiency')!.length).toBe(1);
      expect(grouped.get('normal')!.length).toBe(1);
      expect(grouped.get('performative')!.length).toBe(1);

      expect(grouped.get('high_efficiency')![0].department).toBe('内科');
      expect(grouped.get('performative')![0].department).toBe('骨科');
      expect(grouped.get('normal')![0].department).toBe('儿科');
    });

    it('应正确处理空列表', () => {
      const grouped = comparator.group([]);
      expect(grouped.get('high_efficiency')!.length).toBe(0);
      expect(grouped.get('normal')!.length).toBe(0);
      expect(grouped.get('performative')!.length).toBe(0);
    });
  });

  describe('自定义阈值', () => {
    it('应正确使用高效率阈值', () => {
      // 设置更高的阈值
      comparator.setHighEfficiencyThreshold(2.0);

      const result = comparator.compareAll();

      // 内科效率比 1.45 < 2.0，不应被标记为高效
      const internalMedicine = result.departmentRanks.find(r => r.department === '内科');
      expect(internalMedicine!.group).not.toBe('high_efficiency');
    });

    it('应正确使用可疑度阈值', () => {
      // 设置更低的可疑度阈值
      comparator.setSuspiciousThreshold(40);

      const result = comparator.compareAll();

      // 骨科可疑度 75 > 40，仍然是表演性
      const orthopedics = result.departmentRanks.find(r => r.department === '骨科');
      expect(orthopedics!.group).toBe('performative');

      // 儿科可疑度 45 > 40，应该变成表演性
      const pediatrics = result.departmentRanks.find(r => r.department === '儿科');
      expect(pediatrics!.group).toBe('performative');
    });
  });

  describe('getDepartmentRank', () => {
    it('应正确返回科室排名', () => {
      const result = comparator.compareAll();

      expect(comparator.getDepartmentRank('内科', result)).toBe(1);
      expect(comparator.getDepartmentRank('骨科', result)).toBe(3);
      expect(comparator.getDepartmentRank('儿科', result)).toBe(2);
    });

    it('应返回-1当科室不存在', () => {
      const result = comparator.compareAll();

      expect(comparator.getDepartmentRank('不存在的科室', result)).toBe(-1);
    });
  });

  describe('getDepartmentGroup', () => {
    it('应正确返回科室分组', () => {
      const result = comparator.compareAll();

      expect(comparator.getDepartmentGroup('内科', result)).toBe('high_efficiency');
      expect(comparator.getDepartmentGroup('骨科', result)).toBe('performative');
      expect(comparator.getDepartmentGroup('儿科', result)).toBe('normal');
    });

    it('应返回null当科室不存在', () => {
      const result = comparator.compareAll();

      expect(comparator.getDepartmentGroup('不存在的科室', result)).toBeNull();
    });
  });

  describe('边界情况', () => {
    it('应正确处理空指标数据', () => {
      const emptyComparator = new DepartmentComparator();
      const result = emptyComparator.compareAll();

      expect(result.departmentRanks.length).toBe(0);
      expect(result.overallAvgEfficiency).toBe(0);
    });

    it('应正确处理只有效率比低于阈值的情况', () => {
      const lowEfficiencyData: EfficiencyMetrics[] = [
        {
          department: '测试科',
          yearMonth: '2024-01',
          totalOvertimeHours: 100,
          totalBusinessVolume: 1000,
          overtimeEfficiencyRatio: 0.1,
          monthOverMonthChange: 0,
          overtimeChange: 0,
          businessChange: 0,
          isAnomaly: false,
          anomalyReason: '',
        },
      ];

      const emptyComparator = new DepartmentComparator();
      emptyComparator.setMetrics(lowEfficiencyData);
      const result = emptyComparator.compareAll();

      // 效率比低于0.2，应该被标记为表演性加班
      const dept = result.departmentRanks[0];
      expect(dept.group).toBe('performative');
    });
  });
});
