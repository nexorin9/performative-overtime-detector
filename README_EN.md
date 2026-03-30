# Performative Overtime Detector

## Project Overview

Reads HIS scheduling data and attendance records, compares them with actual business volume (registration counts, surgery counts), and automatically detects "performative overtime" — the phenomenon of collectively clocking in excessive overtime hours before inspections — generating cross-departmental comparison reports and credibility scores to help hospital directors and HR departments identify performalism overtime issues.

## Features

- Multiple data source support: scheduling data (CSV), attendance data (CSV), business volume data (CSV)
- Overtime efficiency ratio calculation: business increment / overtime increment
- Pre-inspection anomaly detection: automatically identifies suspicious overtime patterns before inspections
- Cross-departmental comparison: compare across departments, generate efficient/normal/performative groupings
- Multiple output formats: HTML report, JSON, Markdown
- Configurable thresholds: customizable grouping boundary values

## Tech Stack

- Node.js / TypeScript
- Commander.js (CLI)
- csv-parse
- ExcelJS
- dayjs
- chalk
- cli-table3

## Installation

```bash
npm install
```

## Usage

### Prepare Data Files

Ensure you have the following CSV files:

- `scheduling.csv` - Scheduling data
- `attendance.csv` - Attendance data
- `volume.csv` - Business volume data

### Run Analysis

```bash
npm run detect -- --scheduling-file data/scheduling.csv --attendance-file data/attendance.csv --volume-file data/volume.csv --output-dir output
```

### CLI Parameters

| Parameter | Description | Default |
|-----------|-------------|---------|
| `--scheduling-file` | Scheduling CSV path | - |
| `--attendance-file` | Attendance CSV path | - |
| `--volume-file` | Business volume CSV path | - |
| `--output-dir` | Output directory | output/ |
| `--threshold` | Overtime efficiency ratio threshold | 0.3 |
| `--format` | Output format (html/json/markdown/both) | html |
| `--inspection-window` | Inspection window (name:start-end) | - |

## Examples

```bash
# Run with example data
npm run example

# Generate JSON output
npm run detect -- --scheduling-file data/scheduling.csv --attendance-file data/attendance.csv --volume-file data/volume.csv --format json --output-dir output

# Custom inspection window
npm run detect -- --scheduling-file data/scheduling.csv --attendance-file data/attendance.csv --volume-file data/volume.csv --inspection-window "等级评审:2024-03-01-2024-03-15"
```

## Project Structure

```
performative-overtime-detector/
├── src/
│   ├── cli.ts              # CLI entry point
│   ├── index.ts            # Main entry
│   ├── data/               # Data reading modules
│   │   ├── scheduling-reader.ts
│   │   ├── attendance-reader.ts
│   │   └── volume-reader.ts
│   ├── analysis/           # Analysis engine
│   │   ├── analyzer.ts
│   │   ├── efficiency-calculator.ts
│   │   ├── inspection-detector.ts
│   │   └── department-comparator.ts
│   └── report/             # Report generators
│       ├── html-generator.ts
│       ├── json-generator.ts
│       └── markdown-generator.ts
├── data/                   # Example data
├── tests/                  # Unit tests
├── package.json
├── tsconfig.json
└── README.md
```

## Algorithm Description

### Overtime Efficiency Ratio

```
Overtime Efficiency Ratio = Business Increment / Overtime Increment
```

When business volume remains unchanged but overtime increases, the efficiency ratio drops and is flagged as suspicious.

### Suspicion Score

Comprehensively considers the following factors:
- Overtime efficiency ratio below threshold
- Abnormal overtime increase before inspections
- Low ranking compared to same-level departments

## Development

```bash
# Build
npm run build

# Run
npm start

# Test
npm test

# Generate demo data
npm run generate-demo
```

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
