/**
 * 科室横向比较引擎
 * 跨科室横向对比加班效率比，生成排名和分组（高效组、正常组、表演组）
 */

import { EfficiencyMetrics, EfficiencyTrend } from './efficiency-calculator.js';
import { InspectionAnomalyResult } from './inspection-detector.js';

/**
 * 科室分组类型
 */
export type DepartmentGroup = 'high_efficiency' | 'normal' | 'performative';

/**
 * 科室排名接口
 */
export interface DepartmentRank {
  department: string;              // 科室名
  avgEfficiencyRatio: number;      // 平均加班效率比
  totalOvertimeHours: number;      // 总加班时数
  totalBusinessVolume: number;     // 总业务量
  rank: number;                    // 排名（按效率比从高到低）
  suspicionScore: number;          // 可疑度评分 (0-100)
  group: DepartmentGroup;          // 分组
  trend: 'increasing' | 'decreasing' | 'stable' | 'anomalous';
  anomalyMonths: string[];         // 异常月份列表
  insight: string;                 // 自然语言描述
}

/**
 * 分组汇总接口
 */
export interface GroupSummary {
  group: DepartmentGroup;
  departments: string[];
  avgEfficiencyRatio: number;
  avgSuspicionScore: number;
  description: string;
}

/**
 * 横向比较结果接口
 */
export interface ComparisonResult {
  departmentRanks: DepartmentRank[];
  groupSummaries: GroupSummary[];
  overallAvgEfficiency: number;
  overallAvgSuspicion: number;
  rankingCriteria: {
    highEfficiencyThreshold: number;
    suspiciousThreshold: number;
  };
}

/**
 * 科室横向比较器
 */
export class DepartmentComparator {
  private metrics: Map<string, EfficiencyMetrics[]> = new Map();
  private trends: Map<string, EfficiencyTrend> = new Map();
  private inspectionResults: Map<string, InspectionAnomalyResult[]> = new Map();
  private highEfficiencyThreshold: number = 0.8;  // 效率比 >= 0.8 为高效
  private suspiciousThreshold: number = 60;         // 可疑度评分 >= 60 为可疑

  /**
   * 设置科室效率指标
   * @param metrics 按科室分组的效率指标数组
   */
  setMetrics(metrics: EfficiencyMetrics[]): void {
    this.metrics.clear();
    for (const m of metrics) {
      const existing = this.metrics.get(m.department) || [];
      existing.push(m);
      this.metrics.set(m.department, existing);
    }
  }

  /**
   * 设置科室趋势数据
   * @param trends 趋势数据数组
   */
  setTrends(trends: EfficiencyTrend[]): void {
    this.trends.clear();
    for (const t of trends) {
      this.trends.set(t.department, t);
    }
  }

  /**
   * 设置评审前异常检测结果
   * @param department 科室名
   * @param results 检测结果数组
   */
  setInspectionResults(department: string, results: InspectionAnomalyResult[]): void {
    this.inspectionResults.set(department, results);
  }

  /**
   * 设置高效加班阈值
   * @param threshold 阈值（默认 0.8）
   */
  setHighEfficiencyThreshold(threshold: number): void {
    this.highEfficiencyThreshold = threshold;
  }

  /**
   * 设置可疑度阈值
   * @param threshold 阈值（默认 60）
   */
  setSuspiciousThreshold(threshold: number): void {
    this.suspiciousThreshold = threshold;
  }

  /**
   * 对所有科室进行横向比较
   * @returns 比较结果
   */
  compareAll(): ComparisonResult {
    const departmentRanks: DepartmentRank[] = [];

    // 遍历所有科室，计算排名数据
    for (const [department, deptMetrics] of this.metrics) {
      const trend = this.trends.get(department);
      const inspectionResults = this.inspectionResults.get(department) || [];

      // 计算该科室的平均效率比
      const avgEfficiencyRatio = deptMetrics.length > 0
        ? deptMetrics.reduce((sum, m) => sum + m.overtimeEfficiencyRatio, 0) / deptMetrics.length
        : 0;

      // 计算总加班时数和总业务量
      const totalOvertimeHours = deptMetrics.reduce((sum, m) => sum + m.totalOvertimeHours, 0);
      const totalBusinessVolume = deptMetrics.reduce((sum, m) => sum + m.totalBusinessVolume, 0);

      // 计算平均可疑度评分
      const avgSuspicionScore = inspectionResults.length > 0
        ? inspectionResults.reduce((sum, r) => sum + r.suspicionScore, 0) / inspectionResults.length
        : 0;

      // 获取异常月份列表
      const anomalyMonths = trend?.anomalyMonths || [];

      // 生成自然语言洞察
      const insight = this.generateInsight(
        department,
        avgEfficiencyRatio,
        avgSuspicionScore,
        trend,
        deptMetrics
      );

      departmentRanks.push({
        department,
        avgEfficiencyRatio,
        totalOvertimeHours,
        totalBusinessVolume,
        rank: 0, // 待计算
        suspicionScore: Math.round(avgSuspicionScore),
        group: this.determineGroup(avgEfficiencyRatio, avgSuspicionScore),
        trend: trend?.trend || 'stable',
        anomalyMonths,
        insight,
      });
    }

    // 按平均效率比从高到低排序，计算排名
    departmentRanks.sort((a, b) => b.avgEfficiencyRatio - a.avgEfficiencyRatio);
    for (let i = 0; i < departmentRanks.length; i++) {
      departmentRanks[i].rank = i + 1;
    }

    // 生成分组汇总
    const groupSummaries = this.generateGroupSummaries(departmentRanks);

    // 计算全局平均值
    const overallAvgEfficiency = departmentRanks.length > 0
      ? departmentRanks.reduce((sum, r) => sum + r.avgEfficiencyRatio, 0) / departmentRanks.length
      : 0;

    const overallAvgSuspicion = departmentRanks.length > 0
      ? departmentRanks.reduce((sum, r) => sum + r.suspicionScore, 0) / departmentRanks.length
      : 0;

    return {
      departmentRanks,
      groupSummaries,
      overallAvgEfficiency,
      overallAvgSuspicion,
      rankingCriteria: {
        highEfficiencyThreshold: this.highEfficiencyThreshold,
        suspiciousThreshold: this.suspiciousThreshold,
      },
    };
  }

  /**
   * 将科室分为高效/正常/表演性加班三组
   * @param ranks 科室排名数组
   * @returns 分组结果
   */
  group(ranks: DepartmentRank[]): Map<DepartmentGroup, DepartmentRank[]> {
    const result = new Map<DepartmentGroup, DepartmentRank[]>();

    result.set('high_efficiency', []);
    result.set('normal', []);
    result.set('performative', []);

    for (const rank of ranks) {
      const group = this.determineGroup(rank.avgEfficiencyRatio, rank.suspicionScore);
      result.get(group)!.push(rank);
    }

    return result;
  }

  /**
   * 确定科室分组
   */
  private determineGroup(avgEfficiencyRatio: number, suspicionScore: number): DepartmentGroup {
    // 高效组：效率比高且可疑度低
    if (avgEfficiencyRatio >= this.highEfficiencyThreshold && suspicionScore < this.suspiciousThreshold) {
      return 'high_efficiency';
    }

    // 表演性加班组：可疑度评分高或效率比异常低
    if (suspicionScore >= this.suspiciousThreshold || avgEfficiencyRatio < 0.2) {
      return 'performative';
    }

    // 正常组
    return 'normal';
  }

  /**
   * 生成分组汇总
   */
  private generateGroupSummaries(ranks: DepartmentRank[]): GroupSummary[] {
    const grouped = this.group(ranks);
    const summaries: GroupSummary[] = [];

    const groupDescriptions: Record<DepartmentGroup, string> = {
      high_efficiency: '高效加班组：加班效率比高于阈值，业务量与加班增长匹配，属于正常高效工作模式',
      normal: '正常加班组：加班效率比在正常范围内，无明显异常迹象',
      performative: '表演性加班组：加班效率比异常低或可疑度评分高，可能存在形式主义加班',
    };

    for (const [group, deptRanks] of grouped) {
      if (deptRanks.length === 0) continue;

      const avgEfficiencyRatio = deptRanks.reduce((sum, r) => sum + r.avgEfficiencyRatio, 0) / deptRanks.length;
      const avgSuspicionScore = deptRanks.reduce((sum, r) => sum + r.suspicionScore, 0) / deptRanks.length;

      summaries.push({
        group,
        departments: deptRanks.map(r => r.department),
        avgEfficiencyRatio,
        avgSuspicionScore,
        description: groupDescriptions[group],
      });
    }

    // 按 avgSuspicionScore 从高到低排序
    summaries.sort((a, b) => b.avgSuspicionScore - a.avgSuspicionScore);

    return summaries;
  }

  /**
   * 生成自然语言描述
   */
  generateInsight(
    department: string,
    avgEfficiencyRatio: number,
    suspicionScore: number,
    trend: EfficiencyTrend | undefined,
    metrics: EfficiencyMetrics[]
  ): string {
    // 如果有异常月份
    if (trend?.anomalyMonths && trend.anomalyMonths.length > 0) {
      const anomalyCount = trend.anomalyMonths.length;
      const monthsStr = trend.anomalyMonths.slice(0, 3).join('、');
      return `${department}连续${anomalyCount}个月出现加班与业务量不匹配（${monthsStr}${anomalyCount > 3 ? '...' : ''}），可疑度评分${suspicionScore}分，存在表演性加班嫌疑`;
    }

    // 如果是高效组
    if (avgEfficiencyRatio >= this.highEfficiencyThreshold) {
      return `${department}加班效率比${avgEfficiencyRatio.toFixed(2)}，高于平均阈值，加班与业务量增长匹配，属于高效工作模式`;
    }

    // 如果是可疑
    if (suspicionScore >= this.suspiciousThreshold) {
      return `${department}可疑度评分${suspicionScore}分，加班效率比${avgEfficiencyRatio.toFixed(2)}，建议人工复核`;
    }

    // 如果效率比异常低
    if (avgEfficiencyRatio < 0.2) {
      return `${department}加班效率比异常低（${avgEfficiencyRatio.toFixed(2)}），加班增加但业务量未明显增长，可能存在表演性加班`;
    }

    // 正常情况
    if (trend) {
      const trendDesc = {
        increasing: '效率比上升',
        decreasing: '效率比下降',
        stable: '效率比稳定',
        anomalous: '存在异常',
      }[trend.trend];

      return `${department}整体${trendDesc}，加班效率比${avgEfficiencyRatio.toFixed(2)}，无明显异常迹象`;
    }

    return `${department}加班效率比${avgEfficiencyRatio.toFixed(2)}，可疑度评分${suspicionScore}分`;
  }

  /**
   * 获取科室排名（按效率比从高到低）
   * @param department 科室名
   * @returns 排名（从1开始），未找到返回 -1
   */
  getDepartmentRank(department: string, comparisonResult: ComparisonResult): number {
    const rank = comparisonResult.departmentRanks.find(r => r.department === department);
    return rank ? rank.rank : -1;
  }

  /**
   * 获取科室分组
   * @param department 科室名
   * @param comparisonResult 比较结果
   * @returns 分组名称
   */
  getDepartmentGroup(department: string, comparisonResult: ComparisonResult): DepartmentGroup | null {
    const rank = comparisonResult.departmentRanks.find(r => r.department === department);
    return rank ? rank.group : null;
  }
}

export default DepartmentComparator;
