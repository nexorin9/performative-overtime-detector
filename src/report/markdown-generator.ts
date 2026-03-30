/**
 * Markdown 报告生成器
 * 生成 Markdown 格式报告，方便嵌入文档
 */

import { AnalysisResult } from '../analysis/analyzer.js';
import { DepartmentRank, DepartmentGroup } from '../analysis/department-comparator.js';

/**
 * Markdown 报告生成器
 */
export class MarkdownReportGenerator {
  private result: AnalysisResult;

  /**
   * 构造函数
   * @param result 分析结果
   */
  constructor(result: AnalysisResult) {
    this.result = result;
  }

  /**
   * 生成完整的 Markdown 报告
   * @returns Markdown 字符串
   */
  generate(): string {
    const parts: string[] = [];

    parts.push(this.renderHeader());
    parts.push(this.renderSummary());
    parts.push(this.renderDepartmentRanking());
    parts.push(this.renderTrendComparison());
    parts.push(this.renderSuspicionDetails());
    parts.push(this.renderDataQuality());
    parts.push(this.renderDisclaimer());

    return parts.filter(p => p.length > 0).join('\n\n');
  }

  /**
   * 渲染报告头部
   */
  private renderHeader(): string {
    const { generatedAt, inputOptions, rawDataStats } = this.result;
    const date = new Date(generatedAt).toLocaleString('zh-CN');

    return `# 表演性加班检测报告

- **生成时间**：${date}
- **分析期间**：${rawDataStats.months.join(' → ')}
- **数据范围**：${rawDataStats.departments.join('、')}
- **加班效率阈值**：${inputOptions.threshold}
- **高效阈值**：${inputOptions.highEfficiencyThreshold}
- **可疑阈值**：${inputOptions.suspiciousThreshold}
`;
  }

  /**
   * 渲染分析汇总
   */
  private renderSummary(): string {
    const { summary } = this.result;

    const groupLabels: Record<DepartmentGroup, string> = {
      high_efficiency: '高效加班组',
      normal: '正常加班组',
      performative: '表演性加班组',
    };

    let md = `## 分析汇总

| 指标 | 数值 |
|------|------|
| 分析科室数 | ${summary.totalDepartments} |
| 高效加班组 | ${summary.highEfficiencyDepartments} |
| 正常加班组 | ${summary.normalDepartments} |
| 表演性加班组 | ${summary.performativeDepartments} |
| 全局平均加班效率比 | ${summary.overallAvgEfficiency.toFixed(3)} |
| 全局平均可疑度评分 | ${summary.overallAvgSuspicion.toFixed(1)} |
`;

    if (summary.peakSuspicionDepartment) {
      md += `| 最高可疑科室 | ${summary.peakSuspicionDepartment}（${summary.peakSuspicionScore}分） |\n`;
    }

    if (summary.anomalousDepartments.length > 0) {
      md += `| 异常科室 | ${summary.anomalousDepartments.join('、')} |\n`;
    }

    return md;
  }

  /**
   * 渲染科室排名表格
   */
  private renderDepartmentRanking(): string {
    const { departmentRanks, comparisonResult } = this.result;

    if (departmentRanks.length === 0) {
      return '';
    }

    const groupLabels: Record<DepartmentGroup, string> = {
      high_efficiency: '💚 高效',
      normal: '💛 正常',
      performative: '❤️ 表演',
    };

    const trendLabels: Record<string, string> = {
      increasing: '📈 上升',
      decreasing: '📉 下降',
      stable: '➡️ 稳定',
      anomalous: '⚠️ 异常',
    };

    let md = `## 科室横向比较

| 排名 | 科室 | 平均效率比 | 总加班时数 | 总业务量 | 可疑度评分 | 分组 | 趋势 | 洞察 |
|------|------|-----------|-----------|---------|-----------|------|------|------|
`;

    for (const rank of departmentRanks) {
      const suspicionEmoji = rank.suspicionScore >= 60 ? '🔴' : (rank.suspicionScore >= 40 ? '🟡' : '🟢');
      md += `| ${rank.rank} | ${rank.department} | ${rank.avgEfficiencyRatio.toFixed(3)} | ${rank.totalOvertimeHours.toFixed(1)}h | ${rank.totalBusinessVolume.toFixed(0)} | ${suspicionEmoji} ${rank.suspicionScore} | ${groupLabels[rank.group]} | ${trendLabels[rank.trend] || '➡️ 稳定'} | ${rank.insight} |\n`;
    }

    md += `\n### 分组说明\n`;
    md += `- 💚 高效组：效率比 ≥ ${comparisonResult.rankingCriteria.highEfficiencyThreshold} 且可疑度 < ${comparisonResult.rankingCriteria.suspiciousThreshold}\n`;
    md += `- 💛 正常组：其他\n`;
    md += `- ❤️ 表演组：可疑度 ≥ ${comparisonResult.rankingCriteria.suspiciousThreshold} 或效率比 < 0.2\n`;

    return md;
  }

  /**
   * 渲染加班与业务量趋势对比
   */
  private renderTrendComparison(): string {
    const { efficiencyMetrics, departmentRanks } = this.result;

    if (efficiencyMetrics.length === 0 || departmentRanks.length === 0) {
      return '';
    }

    // 按科室分组获取数据
    const departments = [...new Set(efficiencyMetrics.map(m => m.department))];

    // 找出所有月份并排序
    const allMonths = [...new Set(efficiencyMetrics.map(m => m.yearMonth))].sort();

    let md = `## 加班与业务量趋势对比

> 每个科室的柱状图显示每月加班时数和业务量，**红色边框**标记异常月份

`;

    for (const dept of departments) {
      const deptMetrics = efficiencyMetrics
        .filter(m => m.department === dept)
        .sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));

      if (deptMetrics.length === 0) continue;

      const rank = departmentRanks.find(r => r.department === dept);
      const groupLabel = rank?.group === 'performative' ? '（⚠️ 表演嫌疑）' : (rank?.group === 'high_efficiency' ? '（✅ 高效）' : '');

      md += `### ${dept} ${groupLabel}\n\n`;
      md += `| 月份 | 加班时数(h) | 业务量 | 效率比 | 状态 |\n`;
      md += `|------|-------------|-------|--------|------|\n`;

      for (const m of deptMetrics) {
        const status = m.isAnomaly ? '⚠️ 异常' : '✅ 正常';
        md += `| ${m.yearMonth} | ${m.totalOvertimeHours.toFixed(1)} | ${m.totalBusinessVolume.toFixed(0)} | ${m.overtimeEfficiencyRatio.toFixed(3)} | ${status} |\n`;
      }

      md += '\n';
    }

    return md;
  }

  /**
   * 渲染可疑科室详情
   */
  private renderSuspicionDetails(): string {
    const { departmentRanks, inspectionResults } = this.result;

    // 获取可疑度最高的科室
    const suspiciousDepts = departmentRanks
      .filter(r => r.suspicionScore >= 40)
      .sort((a, b) => b.suspicionScore - a.suspicionScore);

    if (suspiciousDepts.length === 0) {
      return `## 可疑科室详情

✅ 未发现可疑度较高的科室
`;
    }

    let md = `## 可疑科室详情

> 以下科室的可疑度评分较高，建议人工复核

`;

    for (const dept of suspiciousDepts) {
      const level = dept.suspicionScore >= 80 ? '🔴 高度可疑' : (dept.suspicionScore >= 60 ? '🟡 可疑' : '🟡 需关注');

      md += `### ${dept.department} - ${level}\n\n`;
      md += `- **可疑度评分**：${dept.suspicionScore}分\n`;
      md += `- **平均效率比**：${dept.avgEfficiencyRatio.toFixed(3)}\n`;
      md += `- **总加班时数**：${dept.totalOvertimeHours.toFixed(1)}h\n`;
      md += `- **异常月份**：${dept.anomalyMonths.length}个\n`;
      md += `- **洞察**：${dept.insight}\n`;

      // 添加检查窗口分析
      const deptInspectionResults = inspectionResults.get(dept.department) || [];
      if (deptInspectionResults.length > 0) {
        md += `\n**检查窗口分析：**\n`;
        for (const ir of deptInspectionResults) {
          const irLevel = ir.suspicionScore >= 60 ? '🔴' : '🟡';
          md += `- ${ir.window.name}：${irLevel} ${ir.suspicionScore}分 - ${ir.suspicionDetails.reason}\n`;
        }
      }

      md += '\n';
    }

    return md;
  }

  /**
   * 渲染数据质量报告
   */
  private renderDataQuality(): string {
    const { rawDataStats, dataQualityReport } = this.result;

    let md = `## 数据质量报告

`;

    if (dataQualityReport) {
      const scoreLevel = dataQualityReport.overallScore >= 70 ? '✅ 良好' : dataQualityReport.overallScore >= 50 ? '⚠️ 中等' : '❌ 较差';
      md += `- **总体评分**：${dataQualityReport.overallScore}/100 ${scoreLevel}\n`;
      md += `- **警告数**：${dataQualityReport.totalWarnings}\n`;
      md += `- **错误数**：${dataQualityReport.totalErrors}\n`;
      md += `- **说明**：${dataQualityReport.summary || '数据质量报告生成中...'}\n\n`;
    }

    md += `| 数据项 | 记录数 | 质量评分 |\n`;
    md += `|--------|--------|----------|\n`;
    md += `| 排班记录 | ${rawDataStats.schedulingRecords} | ${dataQualityReport?.scheduling?.dataQualityScore || 100}/100 |\n`;
    md += `| 考勤记录 | ${rawDataStats.attendanceRecords} | ${dataQualityReport?.attendance?.dataQualityScore || 100}/100 |\n`;
    md += `| 业务量记录 | ${rawDataStats.volumeRecords} | ${dataQualityReport?.volume?.dataQualityScore || 100}/100 |\n`;
    md += `| 覆盖科室数 | ${rawDataStats.departments.length} | - |\n`;
    md += `| 覆盖月份数 | ${rawDataStats.months.length} | - |\n`;

    if (rawDataStats.dateRange) {
      md += `| 数据时间范围 | ${rawDataStats.dateRange.start} ~ ${rawDataStats.dateRange.end} | - |\n`;
    }

    return md;
  }

  /**
   * 渲染免责声明
   */
  private renderDisclaimer(): string {
    return `## 免责声明

1. 本报告基于排班数据、考勤记录和业务量数据计算生成，仅供参考
2. 加班效率比低或可疑度评分高不代表一定存在"表演性加班"，可能存在数据质量、业务特点等其他因素
3. 建议结合实际情况进行人工复核，最终结论应由人事部门和科室负责人共同确认
4. 本工具仅供内部管理使用，请勿作为公开评价或绩效考核的唯一依据

---

*表演性加班检测器 v1.0.0*
`;
  }
}

export default MarkdownReportGenerator;
