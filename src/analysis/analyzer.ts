/**
 * 主分析流程编排器
 * 协调所有分析模块，执行完整分析流程：读取→计算→检测→比较
 */

import { SchedulingDataReader, SchedulingRecord } from '../data/scheduling-reader.js';
import { AttendanceDataReader, AttendanceRecord, AttendanceMonthAggregation } from '../data/attendance-reader.js';
import { VolumeDataReader, VolumeRecord, VolumeMonthAggregation } from '../data/volume-reader.js';
import { DataQualityReporter, DataQualityReport } from '../data/data-quality-reporter.js';
import { OvertimeEfficiencyCalculator, EfficiencyMetrics, EfficiencyTrend } from './efficiency-calculator.js';
import { InspectionAnomalyDetector, InspectionWindow, InspectionAnomalyResult } from './inspection-detector.js';
import { DepartmentComparator, ComparisonResult, DepartmentRank } from './department-comparator.js';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';

/**
 * 原始数据记录统计
 */
export interface RawDataStats {
  schedulingRecords: number;
  attendanceRecords: number;
  volumeRecords: number;
  departments: string[];
  months: string[];
  dateRange: { start: string; end: string } | null;
}

/**
 * 汇总统计接口
 */
export interface AnalysisSummary {
  totalDepartments: number;
  highEfficiencyDepartments: number;
  normalDepartments: number;
  performativeDepartments: number;
  overallAvgEfficiency: number;
  overallAvgSuspicion: number;
  anomalousDepartments: string[];
  peakSuspicionDepartment: string | null;
  peakSuspicionScore: number;
  analysisMonths: string[];
  inspectionWindowsAnalyzed: number;
}

/**
 * 完整分析结果接口
 */
export interface AnalysisResult {
  // 版本信息
  version: string;
  generatedAt: string;

  // 原始数据统计
  rawDataStats: RawDataStats;

  // 数据质量报告
  dataQualityReport: DataQualityReport | null;

  // 汇总统计
  summary: AnalysisSummary;

  // 科室效率指标（按科室按月份）
  efficiencyMetrics: EfficiencyMetrics[];

  // 科室趋势数据
  trends: EfficiencyTrend[];

  // 评审前异常检测结果
  inspectionResults: Map<string, InspectionAnomalyResult[]>;

  // 横向比较结果
  comparisonResult: ComparisonResult;

  // 科室排名
  departmentRanks: DepartmentRank[];

  // 输入参数
  inputOptions: {
    threshold: number;
    highEfficiencyThreshold: number;
    suspiciousThreshold: number;
    inspectionWindows: string[];
  };
}

/**
 * 主分析器
 * 协调所有分析模块，执行完整分析流程
 */
export class Analyzer {
  private schedulingReader: SchedulingDataReader;
  private attendanceReader: AttendanceDataReader;
  private volumeReader: VolumeDataReader;
  private qualityReporter: DataQualityReporter;
  private efficiencyCalculator: OvertimeEfficiencyCalculator;
  private inspectionDetector: InspectionAnomalyDetector;
  private departmentComparator: DepartmentComparator;

  // 原始数据
  private schedulingRecords: SchedulingRecord[] = [];
  private attendanceRecords: AttendanceRecord[] = [];
  private volumeRecords: VolumeRecord[] = [];

  // 聚合数据
  private attendanceMonthAggregation: AttendanceMonthAggregation[] = [];
  private volumeMonthAggregation: VolumeMonthAggregation[] = [];

  // 分析结果
  private inspectionResults: Map<string, InspectionAnomalyResult[]> = new Map();

  // 配置
  private threshold: number = 0.3;
  private highEfficiencyThreshold: number = 0.8;
  private suspiciousThreshold: number = 60;
  private inspectionWindows: InspectionWindow[] = [];

  /**
   * 构造函数
   */
  constructor() {
    this.schedulingReader = new SchedulingDataReader();
    this.attendanceReader = new AttendanceDataReader();
    this.volumeReader = new VolumeDataReader();
    this.qualityReporter = new DataQualityReporter(
      this.schedulingReader,
      this.attendanceReader,
      this.volumeReader
    );
    this.efficiencyCalculator = new OvertimeEfficiencyCalculator();
    this.inspectionDetector = new InspectionAnomalyDetector();
    this.departmentComparator = new DepartmentComparator();
  }

  /**
   * 设置阈值
   */
  setThreshold(threshold: number): void {
    this.threshold = threshold;
  }

  /**
   * 设置高效加班阈值
   */
  setHighEfficiencyThreshold(threshold: number): void {
    this.highEfficiencyThreshold = threshold;
    this.departmentComparator.setHighEfficiencyThreshold(threshold);
  }

  /**
   * 设置可疑度阈值
   */
  setSuspiciousThreshold(threshold: number): void {
    this.suspiciousThreshold = threshold;
    this.departmentComparator.setSuspiciousThreshold(threshold);
  }

  /**
   * 设置检查窗口
   */
  setInspectionWindows(windows: InspectionWindow[]): void {
    this.inspectionWindows = windows;
  }

  /**
   * 执行完整分析流程
   * @param schedulingFile 排班数据文件路径
   * @param attendanceFile 考勤数据文件路径
   * @param volumeFile 业务量数据文件路径
   * @returns 分析结果
   */
  async run(
    schedulingFile: string,
    attendanceFile: string,
    volumeFile: string
  ): Promise<AnalysisResult> {
    const startTime = Date.now();

    // Step 1: 读取数据
    console.log('[Analyzer] Step 1: 读取数据文件...');
    await this.loadData(schedulingFile, attendanceFile, volumeFile);

    // Step 2: 聚合月度数据
    console.log('[Analyzer] Step 2: 聚合月度数据...');
    this.aggregateMonthlyData();

    // Step 3: 计算加班效率比
    console.log('[Analyzer] Step 3: 计算加班效率比...');
    const efficiencyMetrics = this.calculateEfficiency();

    // Step 4: 计算科室趋势
    console.log('[Analyzer] Step 4: 计算科室趋势...');
    const trends = this.calculateTrends();

    // Step 5: 检测评审前异常
    console.log('[Analyzer] Step 5: 检测评审前异常...');
    this.inspectionResults = this.detectInspectionAnomalies();

    // Step 6: 横向比较科室
    console.log('[Analyzer] Step 6: 横向比较科室...');
    const comparisonResult = this.compareDepartments();

    // Step 7: 生成数据质量报告
    console.log('[Analyzer] Step 7: 生成数据质量报告...');
    const dataQualityReport = this.qualityReporter.generateReport();

    // 构建结果
    const result = this.buildResult(efficiencyMetrics, trends, this.inspectionResults, comparisonResult, dataQualityReport);

    const elapsed = Date.now() - startTime;
    console.log(`[Analyzer] 分析完成，耗时 ${elapsed}ms`);

    return result;
  }

  /**
   * 加载数据文件
   */
  private async loadData(
    schedulingFile: string,
    attendanceFile: string,
    volumeFile: string
  ): Promise<void> {
    // 并行读取三个文件
    const [scheduling, attendance, volume] = await Promise.all([
      this.schedulingReader.readSchedulingFile(schedulingFile),
      this.attendanceReader.readAttendanceFile(attendanceFile),
      this.volumeReader.readVolumeFile(volumeFile),
    ]);

    this.schedulingRecords = scheduling;
    this.attendanceRecords = attendance;
    this.volumeRecords = volume;
  }

  /**
   * 聚合月度数据
   */
  private aggregateMonthlyData(): void {
    this.attendanceMonthAggregation = this.attendanceReader.aggregateByDepartmentMonth();
    this.volumeMonthAggregation = this.volumeReader.aggregateByDepartmentMonth();
  }

  /**
   * 计算加班效率比
   */
  private calculateEfficiency(): EfficiencyMetrics[] {
    return this.efficiencyCalculator.calculateMonthlyEfficiency(
      this.attendanceMonthAggregation,
      this.volumeMonthAggregation
    );
  }

  /**
   * 计算科室趋势
   */
  private calculateTrends(): EfficiencyTrend[] {
    const trends: EfficiencyTrend[] = [];
    const departments = this.attendanceReader.getDepartments();

    for (const department of departments) {
      const trend = this.efficiencyCalculator.calculateTrend(department, 3);
      if (trend) {
        trends.push(trend);
      }
    }

    return trends;
  }

  /**
   * 检测评审前异常
   */
  private detectInspectionAnomalies(): Map<string, InspectionAnomalyResult[]> {
    const results = new Map<string, InspectionAnomalyResult[]>();
    const departments = this.attendanceReader.getDepartments();

    // 如果没有设置检查窗口，使用默认窗口
    const windows = this.inspectionWindows.length > 0
      ? this.inspectionWindows
      : this.createDefaultInspectionWindows();

    for (const department of departments) {
      // 获取该科室的考勤和业务量记录
      const deptAttendance = this.attendanceRecords.filter(r => r.department === department);
      const deptVolume = this.volumeRecords.filter(r => r.department === department);

      // 创建科室专用的检测器
      const detector = new InspectionAnomalyDetector(deptAttendance, deptVolume);
      detector.setNormalPeriodDays(30);

      // 检测所有窗口
      const deptResults: InspectionAnomalyResult[] = [];
      for (const window of windows) {
        const result = detector.detect(window);
        deptResults.push(result);
      }

      results.set(department, deptResults);
    }

    return results;
  }

  /**
   * 创建默认检查窗口（基于数据范围）
   */
  private createDefaultInspectionWindows(): InspectionWindow[] {
    const months = this.volumeReader.getMonths();
    if (months.length < 2) {
      return [];
    }

    // 假设最后一个月份是"评审前"
    const lastMonth = months[months.length - 1];
    const [year, month] = lastMonth.split('-');
    const startDate = `${year}-${month}-01`;
    const endDate = `${year}-${month}-31`;

    return [{
      name: '年度评审',
      startDate,
      endDate,
    }];
  }

  /**
   * 横向比较科室
   */
  private compareDepartments(): ComparisonResult {
    // 获取所有科室
    const departments = this.attendanceReader.getDepartments();

    // 从效率计算器获取所有指标
    const allMetrics: EfficiencyMetrics[] = [];
    for (const department of departments) {
      const deptMetrics = this.efficiencyCalculator.getMetrics(department);
      allMetrics.push(...deptMetrics);
    }

    // 获取所有趋势
    const allTrends = this.efficiencyCalculator.getAllTrends();

    // 设置数据到比较器
    this.departmentComparator.setMetrics(allMetrics);
    this.departmentComparator.setTrends(allTrends);

    // 设置各科室的评审检测结果
    for (const department of departments) {
      const deptResults = this.inspectionResults.get(department) || [];
      this.departmentComparator.setInspectionResults(department, deptResults);
    }

    // 执行比较
    return this.departmentComparator.compareAll();
  }

  /**
   * 构建分析结果
   */
  private buildResult(
    efficiencyMetrics: EfficiencyMetrics[],
    trends: EfficiencyTrend[],
    inspectionResults: Map<string, InspectionAnomalyResult[]>,
    comparisonResult: ComparisonResult,
    dataQualityReport: DataQualityReport
  ): AnalysisResult {
    // 获取原始数据统计
    const schedulingStats = this.schedulingReader.getStatistics();
    const attendanceStats = this.attendanceReader.getStatistics();
    const volumeStats = this.volumeReader.getStatistics();

    // 合并科室列表
    const allDepartments = [
      ...new Set([
        ...this.schedulingReader.getDepartments(),
        ...this.attendanceReader.getDepartments(),
        ...this.volumeReader.getDepartments(),
      ]),
    ].sort();

    // 获取所有月份
    const allMonths = this.volumeReader.getMonths();

    // 计算汇总统计
    const summary = this.calculateSummary(
      allDepartments,
      comparisonResult,
      efficiencyMetrics,
      allMonths
    );

    // 转换 inspectionResults Map 为可序列化格式
    const serializedInspectionResults = new Map<string, InspectionAnomalyResult[]>();
    for (const [dept, results] of inspectionResults) {
      serializedInspectionResults.set(dept, results);
    }

    return {
      version: '1.0.0',
      generatedAt: new Date().toISOString(),
      rawDataStats: {
        schedulingRecords: schedulingStats.totalRecords,
        attendanceRecords: attendanceStats.totalRecords,
        volumeRecords: volumeStats.totalRecords,
        departments: allDepartments,
        months: allMonths,
        dateRange: volumeStats.dateRange,
      },
      dataQualityReport,
      summary,
      efficiencyMetrics,
      trends,
      inspectionResults: serializedInspectionResults,
      comparisonResult,
      departmentRanks: comparisonResult.departmentRanks,
      inputOptions: {
        threshold: this.threshold,
        highEfficiencyThreshold: this.highEfficiencyThreshold,
        suspiciousThreshold: this.suspiciousThreshold,
        inspectionWindows: this.inspectionWindows.map(w => `${w.name}:${w.startDate}-${w.endDate}`),
      },
    };
  }

  /**
   * 计算汇总统计
   */
  private calculateSummary(
    departments: string[],
    comparisonResult: ComparisonResult,
    efficiencyMetrics: EfficiencyMetrics[],
    months: string[]
  ): AnalysisSummary {
    const highEfficiency = comparisonResult.departmentRanks.filter(r => r.group === 'high_efficiency');
    const normal = comparisonResult.departmentRanks.filter(r => r.group === 'normal');
    const performative = comparisonResult.departmentRanks.filter(r => r.group === 'performative');

    // 找出可疑度最高的科室
    const sortedBySuspicion = [...comparisonResult.departmentRanks].sort(
      (a, b) => b.suspicionScore - a.suspicionScore
    );
    const peakSuspicion = sortedBySuspicion[0] || null;

    // 找出异常科室
    const anomalousDepartments = efficiencyMetrics
      .filter(m => m.isAnomaly)
      .map(m => m.department);

    return {
      totalDepartments: departments.length,
      highEfficiencyDepartments: highEfficiency.length,
      normalDepartments: normal.length,
      performativeDepartments: performative.length,
      overallAvgEfficiency: comparisonResult.overallAvgEfficiency,
      overallAvgSuspicion: comparisonResult.overallAvgSuspicion,
      anomalousDepartments: [...new Set(anomalousDepartments)],
      peakSuspicionDepartment: peakSuspicion?.department || null,
      peakSuspicionScore: peakSuspicion?.suspicionScore || 0,
      analysisMonths: months,
      inspectionWindowsAnalyzed: this.inspectionWindows.length,
    };
  }

  /**
   * 获取汇总统计
   */
  getSummary(result: AnalysisResult): AnalysisSummary {
    return result.summary;
  }

  /**
   * 将结果序列化为 JSON
   */
  serializeResult(result: AnalysisResult): string {
    // 将 Map 转换为对象以便 JSON 序列化
    const serializable = {
      ...result,
      inspectionResults: Object.fromEntries(result.inspectionResults),
    };
    return JSON.stringify(serializable, null, 2);
  }

  /**
   * 保存结果到文件
   */
  saveResults(result: AnalysisResult, outputPath: string): void {
    const dir = dirname(outputPath);
    if (dir && !existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }

    const json = this.serializeResult(result);
    writeFileSync(outputPath, json, 'utf-8');
  }
}

export default Analyzer;
