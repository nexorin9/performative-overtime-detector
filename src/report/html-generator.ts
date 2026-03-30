/**
 * HTML 报告生成器
 * 生成可读的 HTML 报告，包含科室排名表格、趋势图表、可疑度评分卡
 */

import { AnalysisResult, AnalysisSummary } from '../analysis/analyzer.js';
import { EfficiencyMetrics } from '../analysis/efficiency-calculator.js';
import { DepartmentRank, DepartmentGroup, GroupSummary } from '../analysis/department-comparator.js';

/**
 * HTML 报告生成器
 */
export class HtmlReportGenerator {
  private result: AnalysisResult;

  /**
   * 构造函数
   * @param result 分析结果
   */
  constructor(result: AnalysisResult) {
    this.result = result;
  }

  /**
   * 生成完整的 HTML 报告
   * @returns HTML 字符串
   */
  generate(): string {
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>表演性加班检测报告</title>
  ${this.renderStyles()}
</head>
<body>
  ${this.renderHeader()}
  ${this.renderSummary()}
  ${this.renderDepartmentTable()}
  ${this.renderTrendChart()}
  ${this.renderSuspicionCards()}
  ${this.renderDataQuality()}
  ${this.renderFooter()}
</body>
</html>`;
  }

  /**
   * 渲染报告头部
   */
  private renderHeader(): string {
    const { generatedAt, inputOptions, rawDataStats } = this.result;
    const date = new Date(generatedAt).toLocaleString('zh-CN');

    return `
  <header class="report-header">
    <h1>🏥 表演性加班检测报告</h1>
    <div class="header-meta">
      <p><strong>生成时间：</strong>${date}</p>
      <p><strong>分析期间：</strong>${rawDataStats.months.join(' → ')}</p>
      <p><strong>数据范围：</strong>${rawDataStats.departments.join('、')}</p>
    </div>
    <div class="header-params">
      <span class="param-tag">加班效率阈值：${inputOptions.threshold}</span>
      <span class="param-tag">高效阈值：${inputOptions.highEfficiencyThreshold}</span>
      <span class="param-tag">可疑阈值：${inputOptions.suspiciousThreshold}</span>
    </div>
  </header>`;
  }

  /**
   * 渲染汇总统计卡片
   */
  private renderSummary(): string {
    const { summary } = this.result;

    return `
  <section class="summary-section">
    <h2>📊 分析汇总</h2>
    <div class="summary-cards">
      <div class="summary-card total">
        <div class="card-value">${summary.totalDepartments}</div>
        <div class="card-label">分析科室数</div>
      </div>
      <div class="summary-card high-efficiency">
        <div class="card-value">${summary.highEfficiencyDepartments}</div>
        <div class="card-label">高效加班组</div>
      </div>
      <div class="summary-card normal">
        <div class="card-value">${summary.normalDepartments}</div>
        <div class="card-label">正常加班组</div>
      </div>
      <div class="summary-card performative">
        <div class="card-value">${summary.performativeDepartments}</div>
        <div class="card-label">表演性加班组</div>
      </div>
    </div>
    <div class="summary-stats">
      <div class="stat-item">
        <span class="stat-label">全局平均加班效率比：</span>
        <span class="stat-value">${summary.overallAvgEfficiency.toFixed(3)}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">全局平均可疑度评分：</span>
        <span class="stat-value ${summary.overallAvgSuspicion >= 60 ? 'high' : ''}">${summary.overallAvgSuspicion.toFixed(1)}</span>
      </div>
      ${summary.peakSuspicionDepartment ? `
      <div class="stat-item warning">
        <span class="stat-label">最高可疑科室：</span>
        <span class="stat-value">${summary.peakSuspicionDepartment}（${summary.peakSuspicionScore}分）</span>
      </div>` : ''}
      ${summary.anomalousDepartments.length > 0 ? `
      <div class="stat-item">
        <span class="stat-label">异常科室：</span>
        <span class="stat-value">${summary.anomalousDepartments.join('、')}</span>
      </div>` : ''}
    </div>
  </section>`;
  }

  /**
   * 渲染科室排名表格
   */
  private renderDepartmentTable(): string {
    const { comparisonResult, departmentRanks } = this.result;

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

    const rows = departmentRanks.map(rank => {
      const groupClass = rank.group === 'performative' ? 'danger' : (rank.group === 'high_efficiency' ? 'success' : '');
      const suspicionClass = rank.suspicionScore >= 60 ? 'danger' : (rank.suspicionScore >= 40 ? 'warning' : '');

      return `
      <tr class="${groupClass}">
        <td><strong>${rank.rank}</strong></td>
        <td>${rank.department}</td>
        <td class="number">${rank.avgEfficiencyRatio.toFixed(3)}</td>
        <td class="number">${rank.totalOvertimeHours.toFixed(1)}h</td>
        <td class="number">${rank.totalBusinessVolume.toFixed(0)}</td>
        <td class="number ${suspicionClass}">${rank.suspicionScore}</td>
        <td>${groupLabels[rank.group]}</td>
        <td>${trendLabels[rank.trend] || '➡️ 稳定'}</td>
        <td class="insight">${rank.insight}</td>
      </tr>`;
    }).join('');

    return `
  <section class="table-section">
    <h2>📋 科室横向比较</h2>
    <div class="table-wrapper">
      <table class="department-table">
        <thead>
          <tr>
            <th>排名</th>
            <th>科室</th>
            <th>平均效率比</th>
            <th>总加班时数</th>
            <th>总业务量</th>
            <th>可疑度评分</th>
            <th>分组</th>
            <th>趋势</th>
            <th>洞察</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>
    <div class="table-legend">
      <span class="legend-item success">💚 高效组：效率比 ≥ ${comparisonResult.rankingCriteria.highEfficiencyThreshold} 且可疑度 &lt; ${comparisonResult.rankingCriteria.suspiciousThreshold}</span>
      <span class="legend-item warning">💛 正常组：其他</span>
      <span class="legend-item danger">❤️ 表演组：可疑度 ≥ ${comparisonResult.rankingCriteria.suspiciousThreshold} 或效率比 &lt; 0.2</span>
    </div>
  </section>`;
  }

  /**
   * 渲染趋势图表（纯 CSS/HTML 柱状图）
   */
  private renderTrendChart(): string {
    const { efficiencyMetrics, departmentRanks } = this.result;

    if (efficiencyMetrics.length === 0 || departmentRanks.length === 0) {
      return '';
    }

    // 按科室分组获取数据
    const departments = [...new Set(efficiencyMetrics.map(m => m.department))];

    // 找出所有月份并排序
    const allMonths = [...new Set(efficiencyMetrics.map(m => m.yearMonth))].sort();

    // 计算最大加班时数用于归一化
    const maxOvertime = Math.max(...efficiencyMetrics.map(m => m.totalOvertimeHours), 1);
    const maxBusiness = Math.max(...efficiencyMetrics.map(m => m.totalBusinessVolume), 1);

    const chartsHtml = departments.map(dept => {
      const deptMetrics = efficiencyMetrics
        .filter(m => m.department === dept)
        .sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));

      if (deptMetrics.length === 0) return '';

      const rank = departmentRanks.find(r => r.department === dept);
      const groupClass = rank?.group === 'performative' ? 'danger' : (rank?.group === 'high_efficiency' ? 'success' : '');

      const bars = deptMetrics.map(m => {
        const overtimeHeight = (m.totalOvertimeHours / maxOvertime) * 100;
        const businessHeight = (m.totalBusinessVolume / maxBusiness) * 100;
        const isAnomaly = m.isAnomaly ? 'anomaly' : '';

        return `
        <div class="chart-bar-group ${isAnomaly}">
          <div class="bar-wrapper">
            <div class="bar overtime" style="height: ${overtimeHeight}%"></div>
            <div class="bar business" style="height: ${businessHeight}%"></div>
          </div>
          <div class="bar-label">${m.yearMonth.substring(5)}</div>
          <div class="bar-value">
            <span class="overtime-val">${m.totalOvertimeHours.toFixed(0)}h</span>
            <span class="business-val">${m.totalBusinessVolume.toFixed(0)}</span>
          </div>
        </div>`;
      }).join('');

      return `
      <div class="chart-container ${groupClass}">
        <h4>${dept}</h4>
        <div class="chart-bars">
          ${bars}
        </div>
        <div class="chart-legend">
          <span class="legend-overtime">■ 加班时数</span>
          <span class="legend-business">■ 业务量</span>
        </div>
      </div>`;
    }).join('');

    return `
  <section class="chart-section">
    <h2>📈 加班与业务量趋势对比</h2>
    <p class="chart-note">每个科室的柱状图显示每月加班时数（深色）和业务量（浅色），<span class="anomaly-highlight">红色边框</span>标记异常月份</p>
    <div class="charts-grid">
      ${chartsHtml}
    </div>
  </section>`;
  }

  /**
   * 渲染可疑科室卡片
   */
  private renderSuspicionCards(): string {
    const { departmentRanks, inspectionResults } = this.result;

    // 获取可疑度最高的科室
    const suspiciousDepts = departmentRanks
      .filter(r => r.suspicionScore >= 40)
      .sort((a, b) => b.suspicionScore - a.suspicionScore);

    if (suspiciousDepts.length === 0) {
      return `
  <section class="suspicion-section">
    <h2>⚠️ 可疑科室详情</h2>
    <p class="no-alert">未发现可疑度较高的科室</p>
  </section>`;
    }

    const cards = suspiciousDepts.map(dept => {
      const level = dept.suspicionScore >= 80 ? 'high' : (dept.suspicionScore >= 60 ? 'medium' : 'low');
      const levelLabel = dept.suspicionScore >= 80 ? '高度可疑' : (dept.suspicionScore >= 60 ? '可疑' : '需关注');

      const deptInspectionResults = inspectionResults.get(dept.department) || [];

      const inspectionDetails = deptInspectionResults.map(ir => `
        <div class="inspection-detail">
          <span class="inspection-name">${ir.window.name}</span>
          <span class="inspection-score ${ir.suspicionScore >= 60 ? 'danger' : ''}">${ir.suspicionScore}分</span>
          <span class="inspection-reason">${ir.suspicionDetails.reason}</span>
        </div>`).join('');

      return `
      <div class="suspicion-card ${level}">
        <div class="card-header">
          <h3>${dept.department}</h3>
          <span class="suspicion-badge ${level}">${levelLabel}</span>
        </div>
        <div class="card-body">
          <div class="score-display">
            <div class="big-score ${level}">${dept.suspicionScore}</div>
            <div class="score-label">可疑度评分</div>
          </div>
          <div class="card-metrics">
            <div class="metric">
              <span class="metric-label">平均效率比</span>
              <span class="metric-value ${dept.avgEfficiencyRatio < 0.3 ? 'danger' : ''}">${dept.avgEfficiencyRatio.toFixed(3)}</span>
            </div>
            <div class="metric">
              <span class="metric-label">总加班时数</span>
              <span class="metric-value">${dept.totalOvertimeHours.toFixed(1)}h</span>
            </div>
            <div class="metric">
              <span class="metric-label">异常月份</span>
              <span class="metric-value">${dept.anomalyMonths.length}个</span>
            </div>
          </div>
          <div class="insight-text">${dept.insight}</div>
          ${inspectionDetails ? `
          <div class="inspection-results">
            <h5>检查窗口分析</h5>
            ${inspectionDetails}
          </div>` : ''}
        </div>
      </div>`;
    }).join('');

    return `
  <section class="suspicion-section">
    <h2>⚠️ 可疑科室详情</h2>
    <p class="suspicion-note">以下科室的可疑度评分较高，建议人工复核</p>
    <div class="suspicion-cards">
      ${cards}
    </div>
  </section>`;
  }

  /**
   * 渲染数据质量报告
   */
  private renderDataQuality(): string {
    const { rawDataStats, dataQualityReport } = this.result;

    const schedulingQuality = dataQualityReport?.scheduling;
    const attendanceQuality = dataQualityReport?.attendance;
    const volumeQuality = dataQualityReport?.volume;

    return `
  <section class="data-quality-section">
    <h2>📁 数据质量报告</h2>
    <div class="quality-summary">
      <div class="quality-score ${dataQualityReport && dataQualityReport.overallScore >= 70 ? 'good' : dataQualityReport && dataQualityReport.overallScore >= 50 ? 'medium' : 'bad'}">
        <span class="score-label">总体评分</span>
        <span class="score-value">${dataQualityReport?.overallScore || 'N/A'}/100</span>
      </div>
      <div class="quality-stats">
        <span class="stat-item warning">⚠️ 警告: ${dataQualityReport?.totalWarnings || 0}</span>
        <span class="stat-item error">❌ 错误: ${dataQualityReport?.totalErrors || 0}</span>
      </div>
    </div>
    <p class="quality-desc">${dataQualityReport?.summary || '数据质量报告生成中...'}</p>
    <div class="quality-grid">
      <div class="quality-item">
        <span class="quality-label">排班记录数</span>
        <span class="quality-value">${rawDataStats.schedulingRecords}</span>
        <span class="quality-score-tag ${schedulingQuality && schedulingQuality.dataQualityScore >= 70 ? 'good' : schedulingQuality && schedulingQuality.dataQualityScore >= 50 ? 'medium' : 'bad'}">${schedulingQuality?.dataQualityScore || 100}/100</span>
      </div>
      <div class="quality-item">
        <span class="quality-label">考勤记录数</span>
        <span class="quality-value">${rawDataStats.attendanceRecords}</span>
        <span class="quality-score-tag ${attendanceQuality && attendanceQuality.dataQualityScore >= 70 ? 'good' : attendanceQuality && attendanceQuality.dataQualityScore >= 50 ? 'medium' : 'bad'}">${attendanceQuality?.dataQualityScore || 100}/100</span>
      </div>
      <div class="quality-item">
        <span class="quality-label">业务量记录数</span>
        <span class="quality-value">${rawDataStats.volumeRecords}</span>
        <span class="quality-score-tag ${volumeQuality && volumeQuality.dataQualityScore >= 70 ? 'good' : volumeQuality && volumeQuality.dataQualityScore >= 50 ? 'medium' : 'bad'}">${volumeQuality?.dataQualityScore || 100}/100</span>
      </div>
      <div class="quality-item">
        <span class="quality-label">覆盖科室数</span>
        <span class="quality-value">${rawDataStats.departments.length}</span>
      </div>
      <div class="quality-item">
        <span class="quality-label">覆盖月份数</span>
        <span class="quality-value">${rawDataStats.months.length}</span>
      </div>
      <div class="quality-item">
        <span class="quality-label">数据时间范围</span>
        <span class="quality-value">${rawDataStats.dateRange?.start || 'N/A'} ~ ${rawDataStats.dateRange?.end || 'N/A'}</span>
      </div>
    </div>
    ${this.renderDataQualityWarnings(dataQualityReport)}
  </section>`;
  }

  /**
   * 渲染数据质量警告详情
   */
  private renderDataQualityWarnings(dataQualityReport: any): string {
    if (!dataQualityReport) return '';

    const { scheduling, attendance, volume } = dataQualityReport;

    let warningsHtml = '';

    // 排班数据警告
    const schedWarnings = [
      ...(scheduling?.missingFieldWarnings || []).map((w: string) => `排班-缺失字段: ${w}`),
      ...(scheduling?.invalidDateWarnings || []).map((w: string) => `排班-无效日期: ${w}`),
      ...(scheduling?.negativeValueWarnings || []).map((w: string) => `排班-负值: ${w}`),
      ...(scheduling?.abnormalValueWarnings || []).map((w: string) => `排班-异常值: ${w}`),
    ];

    // 考勤数据警告
    const attendWarnings = [
      ...(attendance?.missingFieldWarnings || []).map((w: string) => `考勤-缺失字段: ${w}`),
      ...(attendance?.invalidDateWarnings || []).map((w: string) => `考勤-无效日期: ${w}`),
      ...(attendance?.negativeValueWarnings || []).map((w: string) => `考勤-负值: ${w}`),
      ...(attendance?.abnormalValueWarnings || []).map((w: string) => `考勤-异常值: ${w}`),
    ];

    // 业务量数据警告
    const volWarnings = [
      ...(volume?.missingFieldWarnings || []).map((w: string) => `业务量-缺失字段: ${w}`),
      ...(volume?.invalidDateWarnings || []).map((w: string) => `业务量-无效日期: ${w}`),
      ...(volume?.negativeValueWarnings || []).map((w: string) => `业务量-负值: ${w}`),
      ...(volume?.abnormalValueWarnings || []).map((w: string) => `业务量-异常值: ${w}`),
    ];

    const allWarnings = [...schedWarnings, ...attendWarnings, ...volWarnings];

    if (allWarnings.length === 0) {
      return `<p class="no-warnings">✅ 暂无数据质量警告</p>`;
    }

    warningsHtml = `<details class="warnings-details">
      <summary>查看详细警告 (${allWarnings.length} 条)</summary>
      <ul class="warnings-list">`;

    for (const warning of allWarnings.slice(0, 50)) {
      warningsHtml += `<li>${warning}</li>`;
    }

    if (allWarnings.length > 50) {
      warningsHtml += `<li class="more-warnings">... 还有 ${allWarnings.length - 50} 条警告</li>`;
    }

    warningsHtml += `</ul></details>`;

    return warningsHtml;
  }

  /**
   * 渲染页脚
   */
  private renderFooter(): string {
    return `
  <footer class="report-footer">
    <div class="disclaimer">
      <h4>📌 免责声明</h4>
      <ul>
        <li>本报告基于排班数据、考勤记录和业务量数据计算生成，仅供参考</li>
        <li>加班效率比低或可疑度评分高不代表一定存在"表演性加班"，可能存在数据质量、业务特点等其他因素</li>
        <li>建议结合实际情况进行人工复核，最终结论应由人事部门和科室负责人共同确认</li>
        <li>本工具仅供内部管理使用，请勿作为公开评价或绩效考核的唯一依据</li>
      </ul>
    </div>
    <div class="footer-info">
      <p>表演性加班检测器 v1.0.0 | 生成工具</p>
    </div>
  </footer>`;
  }

  /**
   * 渲染内联 CSS 样式
   */
  private renderStyles(): string {
    return `
  <style>
    /* Animation Keyframes */
    @keyframes fadeInUp {
      from {
        opacity: 0;
        transform: translateY(20px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes slideInLeft {
      from {
        opacity: 0;
        transform: translateX(-20px);
      }
      to {
        opacity: 1;
        transform: translateX(0);
      }
    }

    @keyframes growHeight {
      from { transform: scaleY(0); }
      to { transform: scaleY(1); }
    }

    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.7; }
    }

    @keyframes shimmer {
      0% { background-position: -200% 0; }
      100% { background-position: 200% 0; }
    }

    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      background: linear-gradient(135deg, #f0f4f8 0%, #e8ecf0 100%);
      padding: 20px;
      min-height: 100vh;
    }

    .report-header {
      background: linear-gradient(135deg, #1a73e8 0%, #0d47a1 100%);
      color: white;
      padding: 30px;
      border-radius: 12px;
      margin-bottom: 24px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      animation: fadeInUp 0.6s ease-out;
      position: relative;
      overflow: hidden;
    }

    .report-header::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent);
      animation: shimmer 3s infinite;
      background-size: 200% 100%;
    }

    .report-header h1 {
      font-size: 28px;
      margin-bottom: 16px;
      position: relative;
    }

    .header-meta p {
      margin-bottom: 8px;
      font-size: 14px;
      position: relative;
    }

    .header-params {
      margin-top: 16px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      position: relative;
    }

    .param-tag {
      background: rgba(255,255,255,0.2);
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 12px;
      backdrop-filter: blur(4px);
      transition: all 0.3s ease;
    }

    .param-tag:hover {
      background: rgba(255,255,255,0.3);
      transform: scale(1.05);
    }

    section {
      background: white;
      border-radius: 12px;
      padding: 24px;
      margin-bottom: 24px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      animation: fadeInUp 0.6s ease-out;
      animation-fill-mode: both;
    }

    section:nth-child(2) { animation-delay: 0.1s; }
    section:nth-child(3) { animation-delay: 0.2s; }
    section:nth-child(4) { animation-delay: 0.3s; }
    section:nth-child(5) { animation-delay: 0.4s; }
    section:nth-child(6) { animation-delay: 0.5s; }
    section:nth-child(7) { animation-delay: 0.6s; }

    h2 {
      font-size: 20px;
      margin-bottom: 20px;
      padding-bottom: 12px;
      border-bottom: 2px solid #e0e0e0;
      color: #1a73e8;
      position: relative;
    }

    h2::after {
      content: '';
      position: absolute;
      bottom: -2px;
      left: 0;
      width: 60px;
      height: 2px;
      background: linear-gradient(90deg, #1a73e8, transparent);
    }

    h4 {
      font-size: 16px;
      margin-bottom: 12px;
      color: #333;
    }

    /* Summary Cards */
    .summary-cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 16px;
      margin-bottom: 20px;
    }

    .summary-card {
      background: linear-gradient(135deg, #f5f5f5 0%, #e8e8e8 100%);
      padding: 20px;
      border-radius: 10px;
      text-align: center;
      border-left: 4px solid #ccc;
      transition: all 0.3s ease;
      position: relative;
      overflow: hidden;
    }

    .summary-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 8px 16px rgba(0,0,0,0.12);
    }

    .summary-card.total { border-left-color: #1a73e8; }
    .summary-card.high-efficiency { border-left-color: #34a853; }
    .summary-card.normal { border-left-color: #fbbc04; }
    .summary-card.performative { border-left-color: #ea4335; }

    .card-value {
      font-size: 36px;
      font-weight: bold;
      color: #333;
      transition: all 0.3s ease;
    }

    .summary-card:hover .card-value {
      transform: scale(1.1);
    }

    .summary-card.total .card-value { color: #1a73e8; }
    .summary-card.high-efficiency .card-value { color: #34a853; }
    .summary-card.normal .card-value { color: #fbbc04; }
    .summary-card.performative .card-value { color: #ea4335; }

    .card-label {
      font-size: 13px;
      color: #666;
      margin-top: 4px;
    }

    .summary-stats {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      padding: 16px;
      background: #f8f9fa;
      border-radius: 8px;
    }

    .stat-item {
      font-size: 14px;
    }

    .stat-label {
      color: #666;
    }

    .stat-value {
      font-weight: 600;
      color: #333;
      transition: color 0.3s ease;
    }

    .stat-value.high {
      color: #ea4335;
    }

    .stat-item.warning {
      background: #fce8e6;
      padding: 8px 12px;
      border-radius: 6px;
      color: #c5221f;
    }

    /* Table */
    .table-wrapper {
      overflow-x: auto;
      border-radius: 8px;
    }

    .department-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 14px;
    }

    .department-table th {
      background: linear-gradient(135deg, #f1f3f4 0%, #e8eaed 100%);
      padding: 12px 8px;
      text-align: left;
      font-weight: 600;
      color: #5f6368;
      border-bottom: 2px solid #ddd;
      white-space: nowrap;
      position: sticky;
      top: 0;
      z-index: 1;
    }

    .department-table td {
      padding: 12px 8px;
      border-bottom: 1px solid #eee;
      vertical-align: top;
      transition: background 0.2s ease;
    }

    .department-table tr {
      transition: all 0.2s ease;
    }

    .department-table tr:hover {
      background: #f8f9fa;
      transform: scale(1.01);
    }

    .department-table tr.danger {
      background: linear-gradient(90deg, #fce8e6, #fff);
    }

    .department-table tr.success {
      background: linear-gradient(90deg, #e6f4ea, #fff);
    }

    .department-table .number {
      text-align: right;
      font-family: "SF Mono", Monaco, monospace;
    }

    .department-table .insight {
      max-width: 300px;
      font-size: 13px;
      color: #555;
    }

    .department-table .danger {
      color: #c5221f;
      font-weight: 600;
    }

    .department-table .warning {
      color: #f9ab00;
      font-weight: 600;
    }

    .table-legend {
      margin-top: 16px;
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      font-size: 12px;
      color: #666;
    }

    .legend-item {
      display: flex;
      align-items: center;
      gap: 6px;
      transition: all 0.2s ease;
    }

    .legend-item:hover {
      transform: translateX(4px);
    }

    /* Chart */
    .chart-note {
      font-size: 14px;
      color: #666;
      margin-bottom: 20px;
    }

    .anomaly-highlight {
      color: #ea4335;
      font-weight: 600;
    }

    .charts-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 24px;
    }

    .chart-container {
      border: 1px solid #e0e0e0;
      border-radius: 10px;
      padding: 16px;
      background: linear-gradient(135deg, #fafafa 0%, #f5f5f5 100%);
      transition: all 0.3s ease;
      position: relative;
      overflow: hidden;
    }

    .chart-container:hover {
      transform: translateY(-2px);
      box-shadow: 0 8px 24px rgba(0,0,0,0.12);
    }

    .chart-container.danger {
      border-color: #ea4335;
      background: linear-gradient(135deg, #fce8e6 0%, #fff 100%);
    }

    .chart-container.success {
      border-color: #34a853;
      background: linear-gradient(135deg, #e6f4ea 0%, #fff 100%);
    }

    .chart-bars {
      display: flex;
      align-items: flex-end;
      gap: 4px;
      height: 120px;
      padding-bottom: 24px;
      position: relative;
    }

    .chart-bar-group {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      position: relative;
      transition: all 0.2s ease;
    }

    .chart-bar-group:hover {
      transform: scale(1.05);
    }

    .chart-bar-group.anomaly {
      background: rgba(234, 67, 53, 0.1);
      border: 1px solid #ea4335;
      border-radius: 4px;
    }

    .bar-wrapper {
      display: flex;
      gap: 2px;
      align-items: flex-end;
      height: 100%;
      transform-origin: bottom;
      animation: growHeight 0.8s ease-out;
    }

    .bar {
      width: 12px;
      border-radius: 3px 3px 0 0;
      min-height: 4px;
      transition: all 0.3s ease;
      position: relative;
    }

    .bar:hover {
      filter: brightness(1.2);
      transform: scaleY(1.05);
    }

    .bar.overtime {
      background: linear-gradient(180deg, #1a73e8, #0d47a1);
    }

    .bar.business {
      background: linear-gradient(180deg, #81c784, #4caf50);
    }

    .bar-label {
      font-size: 10px;
      color: #666;
      margin-top: 4px;
      position: absolute;
      bottom: 0;
      transition: all 0.2s ease;
    }

    .chart-bar-group:hover .bar-label {
      color: #333;
      font-weight: 600;
    }

    .bar-value {
      display: flex;
      flex-direction: column;
      align-items: center;
      font-size: 9px;
      color: #999;
      position: absolute;
      bottom: -20px;
      transition: all 0.2s ease;
    }

    .chart-bar-group:hover .bar-value {
      color: #333;
      transform: scale(1.1);
    }

    .chart-legend {
      display: flex;
      gap: 16px;
      justify-content: center;
      margin-top: 24px;
      font-size: 12px;
    }

    .legend-overtime { color: #1a73e8; }
    .legend-business { color: #34a853; }

    /* Suspicion Cards */
    .suspicion-note {
      font-size: 14px;
      color: #666;
      margin-bottom: 20px;
    }

    .no-alert {
      color: #34a853;
      font-weight: 600;
      padding: 20px;
      background: linear-gradient(135deg, #e6f4ea, #fff);
      border-radius: 8px;
      text-align: center;
      animation: pulse 2s infinite;
    }

    .suspicion-cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 20px;
    }

    .suspicion-card {
      border: 2px solid #e0e0e0;
      border-radius: 12px;
      overflow: hidden;
      transition: all 0.3s ease;
      animation: fadeInUp 0.5s ease-out;
      animation-fill-mode: both;
    }

    .suspicion-card:nth-child(1) { animation-delay: 0.1s; }
    .suspicion-card:nth-child(2) { animation-delay: 0.2s; }
    .suspicion-card:nth-child(3) { animation-delay: 0.3s; }

    .suspicion-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 12px 32px rgba(0,0,0,0.15);
    }

    .suspicion-card.high {
      border-color: #c5221f;
    }

    .suspicion-card.medium {
      border-color: #f9ab00;
    }

    .suspicion-card.low {
      border-color: #fbbc04;
    }

    .suspicion-card .card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px;
      background: linear-gradient(135deg, #f8f9fa, #e8eaed);
      transition: all 0.3s ease;
    }

    .suspicion-card:hover .card-header {
      background: linear-gradient(135deg, #f1f3f4, #e0e0e0);
    }

    .suspicion-card .card-header h3 {
      font-size: 18px;
      color: #333;
      transition: color 0.3s ease;
    }

    .suspicion-card:hover .card-header h3 {
      color: #1a73e8;
    }

    .suspicion-badge {
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 600;
      transition: all 0.3s ease;
    }

    .suspicion-badge.high {
      background: linear-gradient(135deg, #c5221f, #ea4335);
      color: white;
    }

    .suspicion-badge.medium {
      background: linear-gradient(135deg, #f9ab00, #fbbc04);
      color: #333;
    }

    .suspicion-badge.low {
      background: linear-gradient(135deg, #fbbc04, #fce8e6);
      color: #333;
    }

    .suspicion-card:hover .suspicion-badge {
      transform: scale(1.05);
    }

    .suspicion-card .card-body {
      padding: 16px;
    }

    .score-display {
      text-align: center;
      margin-bottom: 16px;
    }

    .big-score {
      font-size: 48px;
      font-weight: bold;
      color: #666;
      transition: all 0.3s ease;
    }

    .suspicion-card:hover .big-score {
      transform: scale(1.1);
    }

    .big-score.high { color: #c5221f; }
    .big-score.medium { color: #f9ab00; }
    .big-score.low { color: #fbbc04; }

    .score-label {
      font-size: 12px;
      color: #999;
    }

    .card-metrics {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 16px;
    }

    .metric {
      text-align: center;
      padding: 8px;
      background: #f8f9fa;
      border-radius: 6px;
      transition: all 0.3s ease;
    }

    .metric:hover {
      background: #f1f3f4;
      transform: scale(1.02);
    }

    .metric-label {
      display: block;
      font-size: 11px;
      color: #666;
    }

    .metric-value {
      display: block;
      font-size: 14px;
      font-weight: 600;
      color: #333;
      transition: color 0.3s ease;
    }

    .metric-value.danger {
      color: #c5221f;
    }

    .insight-text {
      font-size: 13px;
      color: #555;
      padding: 12px;
      background: linear-gradient(135deg, #fff3cd, #fff);
      border-radius: 6px;
      border-left: 3px solid #ffc107;
      margin-bottom: 12px;
      animation: slideInLeft 0.5s ease-out;
    }

    .inspection-results h5 {
      font-size: 12px;
      color: #666;
      margin-bottom: 8px;
    }

    .inspection-detail {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 12px;
      padding: 6px 0;
      border-bottom: 1px solid #eee;
      transition: all 0.2s ease;
    }

    .inspection-detail:hover {
      background: #f8f9fa;
      padding-left: 8px;
    }

    .inspection-name {
      font-weight: 600;
      color: #333;
    }

    .inspection-score {
      color: #666;
      transition: color 0.3s ease;
    }

    .inspection-score.danger {
      color: #c5221f;
      font-weight: 600;
    }

    .inspection-reason {
      color: #999;
      flex: 1;
    }

    /* Data Quality */
    .quality-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 16px;
    }

    .quality-item {
      background: linear-gradient(135deg, #f8f9fa, #e8eaed);
      padding: 16px;
      border-radius: 8px;
      text-align: center;
      transition: all 0.3s ease;
      border: 1px solid transparent;
    }

    .quality-item:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(0,0,0,0.1);
      border-color: #e0e0e0;
    }

    .quality-label {
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    }

    .quality-value {
      display: block;
      font-size: 20px;
      font-weight: 600;
      color: #1a73e8;
      transition: all 0.3s ease;
    }

    .quality-item:hover .quality-value {
      transform: scale(1.1);
    }

    .quality-score-tag {
      display: inline-block;
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 4px;
      margin-top: 4px;
      transition: all 0.3s ease;
    }

    .quality-score-tag:hover {
      transform: scale(1.1);
    }

    .quality-score-tag.good {
      background: linear-gradient(135deg, #e6f4ea, #c8e6c9);
      color: #34a853;
    }

    .quality-score-tag.medium {
      background: linear-gradient(135deg, #fef7e0, #fff3cd);
      color: #f9ab00;
    }

    .quality-score-tag.bad {
      background: linear-gradient(135deg, #fce8e6, #ffcdd2);
      color: #ea4335;
    }

    .quality-summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px;
      background: linear-gradient(135deg, #f8f9fa, #e8eaed);
      border-radius: 8px;
      margin-bottom: 16px;
    }

    .quality-score {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .quality-score .score-label {
      font-size: 14px;
      color: #666;
    }

    .quality-score .score-value {
      font-size: 28px;
      font-weight: bold;
      transition: all 0.3s ease;
    }

    .quality-score:hover .score-value {
      transform: scale(1.1);
    }

    .quality-score.good .score-value { color: #34a853; }
    .quality-score.medium .score-value { color: #f9ab00; }
    .quality-score.bad .score-value { color: #ea4335; }

    .quality-stats {
      display: flex;
      gap: 16px;
    }

    .quality-stats .stat-item {
      font-size: 14px;
    }

    .quality-stats .stat-item.warning { color: #f9ab00; }
    .quality-stats .stat-item.error { color: #ea4335; }

    .quality-desc {
      font-size: 14px;
      color: #666;
      margin-bottom: 16px;
    }

    .no-warnings {
      color: #34a853;
      font-size: 14px;
    }

    .warnings-details {
      margin-top: 16px;
    }

    .warnings-details summary {
      cursor: pointer;
      color: #1a73e8;
      font-size: 14px;
      transition: all 0.3s ease;
      padding: 8px;
      border-radius: 4px;
    }

    .warnings-details summary:hover {
      background: #f1f3f4;
      color: #0d47a1;
    }

    .warnings-list {
      margin-top: 12px;
      padding-left: 20px;
      max-height: 300px;
      overflow-y: auto;
    }

    .warnings-list li {
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
      transition: all 0.2s ease;
    }

    .warnings-list li:hover {
      color: #333;
      padding-left: 4px;
    }

    .warnings-list .more-warnings {
      color: #999;
      font-style: italic;
    }

    /* Footer */
    .report-footer {
      background: linear-gradient(135deg, #f8f9fa, #e8eaed);
      border-radius: 12px;
      padding: 24px;
      margin-top: 24px;
      animation: fadeIn 0.6s ease-out 0.7s both;
    }

    .disclaimer {
      background: linear-gradient(135deg, #fff3cd, #fff);
      border-radius: 8px;
      padding: 16px;
      margin-bottom: 16px;
      border-left: 4px solid #ffc107;
    }

    .disclaimer h4 {
      color: #856404;
      margin-bottom: 12px;
    }

    .disclaimer ul {
      margin-left: 20px;
    }

    .disclaimer li {
      font-size: 13px;
      color: #856404;
      margin-bottom: 6px;
    }

    .footer-info {
      text-align: center;
      color: #999;
      font-size: 12px;
    }

    /* Enhanced Responsive Design */
    @media (max-width: 768px) {
      body {
        padding: 10px;
        background: #f5f5f5;
      }

      .report-header {
        padding: 20px;
      }

      .report-header h1 {
        font-size: 22px;
      }

      .summary-cards {
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
      }

      .summary-card {
        padding: 16px;
      }

      .card-value {
        font-size: 28px;
      }

      .card-label {
        font-size: 11px;
      }

      .summary-stats {
        flex-direction: column;
        gap: 8px;
      }

      .stat-item {
        padding: 4px 0;
      }

      .department-table {
        font-size: 12px;
      }

      .department-table th,
      .department-table td {
        padding: 8px 4px;
      }

      .department-table .insight {
        max-width: 150px;
        font-size: 11px;
      }

      .card-metrics {
        grid-template-columns: 1fr;
        gap: 8px;
      }

      .charts-grid {
        grid-template-columns: 1fr;
        gap: 16px;
      }

      .chart-container {
        padding: 12px;
      }

      .suspicion-cards {
        grid-template-columns: 1fr;
        gap: 16px;
      }

      .quality-grid {
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
      }

      .quality-summary {
        flex-direction: column;
        gap: 12px;
        align-items: flex-start;
      }

      .quality-stats {
        flex-direction: column;
        gap: 8px;
      }

      .param-tag {
        font-size: 10px;
        padding: 2px 8px;
      }

      h2 {
        font-size: 18px;
      }
    }

    @media (max-width: 480px) {
      .report-header h1 {
        font-size: 18px;
      }

      .summary-cards {
        grid-template-columns: 1fr;
      }

      .card-value {
        font-size: 24px;
      }

      .big-score {
        font-size: 36px;
      }

      .table-legend {
        flex-direction: column;
        gap: 8px;
      }
    }
  </style>`;
  }
}

export default HtmlReportGenerator;
