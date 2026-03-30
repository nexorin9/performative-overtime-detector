# 表演性加班检测器

## 项目简介

读取 HIS 排班数据和考勤记录，对比实际业务量（挂号数、手术量），自动检测在检查前集体刷加班时长的「表演性加班」现象，生成科室横向比较报告和可信度评分，帮助院长和人事处发现形式主义加班问题。

## 功能特性

- 支持多种数据源：排班数据（CSV）、考勤数据（CSV）、业务量数据（CSV）
- 加班效率比计算：业务增量 / 加班增量
- 评审前异常检测：自动识别检查前的可疑加班模式
- 科室横向比较：跨科室对比，生成高效/正常/表演分组
- 多格式输出：HTML 报告、JSON、Markdown
- 可配置阈值：支持自定义分组边界值

## 技术栈

- Node.js / TypeScript
- Commander.js (CLI)
- csv-parse
- ExcelJS
- dayjs
- chalk
- cli-table3

## 安装

```bash
npm install
```

## 使用方法

### 准备数据文件

确保有以下 CSV 文件：

- `scheduling.csv` - 排班数据
- `attendance.csv` - 考勤数据
- `volume.csv` - 业务量数据

### 运行分析

```bash
npm run detect -- --scheduling-file data/scheduling.csv --attendance-file data/attendance.csv --volume-file data/volume.csv --output-dir output
```

### CLI 参数

| 参数 | 说明 | 默认值 |
|------|------|--------|
| `--scheduling-file` | 排班数据 CSV 路径 | - |
| `--attendance-file` | 考勤数据 CSV 路径 | - |
| `--volume-file` | 业务量数据 CSV 路径 | - |
| `--output-dir` | 输出目录 | output/ |
| `--threshold` | 加班效率比阈值 | 0.3 |
| `--format` | 输出格式 (html/json/markdown/both) | html |
| `--inspection-window` | 检查窗口 (名称:开始-结束) | - |

## 示例

```bash
# 使用示例数据运行
npm run example

# 生成 JSON 输出
npm run detect -- --scheduling-file data/scheduling.csv --attendance-file data/attendance.csv --volume-file data/volume.csv --format json --output-dir output

# 自定义检查窗口
npm run detect -- --scheduling-file data/scheduling.csv --attendance-file data/attendance.csv --volume-file data/volume.csv --inspection-window "等级评审:2024-03-01-2024-03-15"
```

## 项目结构

```
performative-overtime-detector/
├── src/
│   ├── cli.ts              # CLI 入口
│   ├── index.ts             # 主入口
│   ├── data/                # 数据读取模块
│   │   ├── scheduling-reader.ts
│   │   ├── attendance-reader.ts
│   │   └── volume-reader.ts
│   ├── analysis/            # 分析引擎
│   │   ├── analyzer.ts
│   │   ├── efficiency-calculator.ts
│   │   ├── inspection-detector.ts
│   │   └── department-comparator.ts
│   └── report/              # 报告生成器
│       ├── html-generator.ts
│       ├── json-generator.ts
│       └── markdown-generator.ts
├── data/                    # 示例数据
├── tests/                   # 单元测试
├── package.json
├── tsconfig.json
└── README.md
```

## 算法说明

### 加班效率比

```
加班效率比 = 业务增量 / 加班增量
```

当业务量不变但加班增加时，效率比下降，标记为可疑。

### 可疑度评分

综合考虑以下因素：
- 加班效率比低于阈值
- 评审前加班异常增加
- 与同级别科室对比排名靠后

## 开发

```bash
# 构建
npm run build

# 运行
npm start

# 测试
npm test

# 生成示例数据
npm run generate-demo
```

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
