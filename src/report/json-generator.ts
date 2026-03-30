/**
 * JSON 报告生成器
 * 生成结构化的 JSON 格式报告，供其他系统调用
 */

import { AnalysisResult } from '../analysis/analyzer.js';

/**
 * JSON 报告生成器
 */
export class JsonReportGenerator {
  private result: AnalysisResult;

  /**
   * 构造函数
   * @param result 分析结果
   */
  constructor(result: AnalysisResult) {
    this.result = result;
  }

  /**
   * 生成完整的 JSON 报告
   * @returns JSON 字符串
   */
  generate(): string {
    const report = this.buildReport();
    return JSON.stringify(report, null, 2);
  }

  /**
   * 生成 JSON 对象（不含字符串化）
   * @returns 可序列化的报告对象
   */
  generateObject(): object {
    return this.buildReport();
  }

  /**
   * 构建报告对象
   */
  private buildReport(): object {
    const { result } = this;

    return {
      // 报告元数据
      meta: {
        version: result.version,
        generatedAt: result.generatedAt,
        reportType: 'performative-overtime-detection',
      },

      // 原始数据统计
      rawDataStats: result.rawDataStats,

      // 数据质量评估
      dataQuality: this.buildDataQuality(),

      // 分析汇总
      summary: this.buildSummary(),

      // 科室排名
      departmentRanking: this.buildDepartmentRanking(),

      // 加班效率趋势
      efficiencyTrends: this.buildEfficiencyTrends(),

      // 评审前异常检测
      inspectionAnomalies: this.buildInspectionAnomalies(),

      // 科室洞察详情
      departmentInsights: this.buildDepartmentInsights(),

      // 输入参数
      inputOptions: result.inputOptions,
    };
  }

  /**
   * 构建数据质量部分
   */
  private buildDataQuality(): object {
    const { dataQualityReport, rawDataStats } = this.result;

    if (!dataQualityReport) {
      return {
        available: false,
        message: '数据质量报告未生成',
      };
    }

    return {
      available: true,
      overallScore: dataQualityReport.overallScore,
      totalWarnings: dataQualityReport.totalWarnings,
      totalErrors: dataQualityReport.totalErrors,
      summary: dataQualityReport.summary,
      details: {
        scheduling: {
          dataQualityScore: dataQualityReport.scheduling?.dataQualityScore || 100,
          totalRecords: rawDataStats.schedulingRecords,
          missingFields: dataQualityReport.scheduling?.missingFieldWarnings?.length || 0,
          invalidDates: dataQualityReport.scheduling?.invalidDateWarnings?.length || 0,
          negativeValues: dataQualityReport.scheduling?.negativeValueWarnings?.length || 0,
          abnormalValues: dataQualityReport.scheduling?.abnormalValueWarnings?.length || 0,
        },
        attendance: {
          dataQualityScore: dataQualityReport.attendance?.dataQualityScore || 100,
          totalRecords: rawDataStats.attendanceRecords,
          missingFields: dataQualityReport.attendance?.missingFieldWarnings?.length || 0,
          invalidDates: dataQualityReport.attendance?.invalidDateWarnings?.length || 0,
          negativeValues: dataQualityReport.attendance?.negativeValueWarnings?.length || 0,
          abnormalValues: dataQualityReport.attendance?.abnormalValueWarnings?.length || 0,
        },
        volume: {
          dataQualityScore: dataQualityReport.volume?.dataQualityScore || 100,
          totalRecords: rawDataStats.volumeRecords,
          missingFields: dataQualityReport.volume?.missingFieldWarnings?.length || 0,
          invalidDates: dataQualityReport.volume?.invalidDateWarnings?.length || 0,
          negativeValues: dataQualityReport.volume?.negativeValueWarnings?.length || 0,
          abnormalValues: dataQualityReport.volume?.abnormalValueWarnings?.length || 0,
        },
      },
    };
  }

  /**
   * 构建分析汇总部分
   */
  private buildSummary(): object {
    const { summary } = this.result;

    return {
      totalDepartments: summary.totalDepartments,
      groupCounts: {
        highEfficiency: summary.highEfficiencyDepartments,
        normal: summary.normalDepartments,
        performative: summary.performativeDepartments,
      },
      overallMetrics: {
        avgEfficiencyRatio: Math.round(summary.overallAvgEfficiency * 1000) / 1000,
        avgSuspicionScore: Math.round(summary.overallAvgSuspicion * 10) / 10,
      },
      peakSuspicion: summary.peakSuspicionDepartment
        ? {
            department: summary.peakSuspicionDepartment,
            score: summary.peakSuspicionScore,
          }
        : null,
      anomalousDepartments: summary.anomalousDepartments,
      analysisPeriod: {
        months: summary.analysisMonths,
        inspectionWindowsAnalyzed: summary.inspectionWindowsAnalyzed,
      },
    };
  }

  /**
   * 构建科室排名部分
   */
  private buildDepartmentRanking(): object {
    const { departmentRanks, comparisonResult } = this.result;

    return {
      criteria: comparisonResult.rankingCriteria,
      overallAvgEfficiency: Math.round(comparisonResult.overallAvgEfficiency * 1000) / 1000,
      overallAvgSuspicion: Math.round(comparisonResult.overallAvgSuspicion * 10) / 10,
      departments: departmentRanks.map(rank => ({
        rank: rank.rank,
        department: rank.department,
        avgEfficiencyRatio: Math.round(rank.avgEfficiencyRatio * 1000) / 1000,
        totalOvertimeHours: Math.round(rank.totalOvertimeHours * 10) / 10,
        totalBusinessVolume: Math.round(rank.totalBusinessVolume),
        suspicionScore: rank.suspicionScore,
        trend: rank.trend,
        group: rank.group,
        anomalyMonths: rank.anomalyMonths,
      })),
    };
  }

  /**
   * 构建加班效率趋势部分
   */
  private buildEfficiencyTrends(): object {
    const { efficiencyMetrics, trends } = this.result;

    // 按科室分组
    const deptMetricsMap = new Map<string, object[]>();
    for (const metric of efficiencyMetrics) {
      if (!deptMetricsMap.has(metric.department)) {
        deptMetricsMap.set(metric.department, []);
      }
      deptMetricsMap.get(metric.department)!.push({
        yearMonth: metric.yearMonth,
        totalOvertimeHours: Math.round(metric.totalOvertimeHours * 10) / 10,
        totalBusinessVolume: Math.round(metric.totalBusinessVolume),
        efficiencyRatio: Math.round(metric.overtimeEfficiencyRatio * 1000) / 1000,
        monthOverMonthChange: Math.round(metric.monthOverMonthChange * 1000) / 1000,
        isAnomaly: metric.isAnomaly,
        anomalyReason: metric.anomalyReason || null,
      });
    }

    // 趋势摘要
    const trendSummary = trends.map(t => ({
      department: t.department,
      trendDirection: t.trend,
      avgEfficiencyRatio: Math.round(t.avgEfficiencyRatio * 1000) / 1000,
      anomalyMonths: t.anomalyMonths,
      maxOvertimeMonth: t.maxOvertimeMonth,
      maxOvertimeHours: Math.round(t.maxOvertimeHours * 10) / 10,
    }));

    return {
      monthlyMetrics: Object.fromEntries(deptMetricsMap),
      trendSummary,
    };
  }

  /**
   * 构建评审前异常检测部分
   */
  private buildInspectionAnomalies(): object {
    const { inspectionResults } = this.result;

    const result: Record<string, object[]> = {};
    for (const [dept, inspections] of inspectionResults) {
      result[dept] = inspections.map(ir => ({
        window: {
          name: ir.window.name,
          startDate: ir.window.startDate,
          endDate: ir.window.endDate,
        },
        suspicionScore: ir.suspicionScore,
        isAnomalous: ir.isAnomalous,
        details: {
          totalOvertimeHours: Math.round(ir.totalOvertimeHours * 10) / 10,
          avgDailyOvertime: Math.round(ir.avgDailyOvertime * 10) / 10,
          totalBusinessVolume: Math.round(ir.totalBusinessVolume),
          avgDailyBusiness: Math.round(ir.avgDailyBusiness),
          overtimeIncreaseRate: Math.round(ir.suspicionDetails.overtimeIncreaseRate * 10) / 10,
          businessIncreaseRate: Math.round(ir.suspicionDetails.businessIncreaseRate * 10) / 10,
          efficiencyRatio: Math.round(ir.suspicionDetails.efficiencyRatio * 1000) / 1000,
          peakDaysCount: ir.suspicionDetails.peakDaysCount,
          reason: ir.suspicionDetails.reason,
        },
      }));
    }

    return result;
  }

  /**
   * 构建科室洞察详情部分
   */
  private buildDepartmentInsights(): object {
    const { departmentRanks } = this.result;

    return departmentRanks.map(rank => ({
      rank: rank.rank,
      department: rank.department,
      group: rank.group,
      suspicionScore: rank.suspicionScore,
      insight: rank.insight,
      avgEfficiencyRatio: Math.round(rank.avgEfficiencyRatio * 1000) / 1000,
      totalOvertimeHours: Math.round(rank.totalOvertimeHours * 10) / 10,
      totalBusinessVolume: Math.round(rank.totalBusinessVolume),
      anomalyMonths: rank.anomalyMonths,
      trend: rank.trend,
    }));
  }
}

export default JsonReportGenerator;
