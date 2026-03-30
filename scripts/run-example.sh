#!/bin/bash
# 示例运行脚本 - 在项目根目录运行完整分析

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

cd "$PROJECT_DIR"

echo "========================================="
echo "表演性加班检测器 - 示例分析"
echo "========================================="
echo ""

# 构建项目
echo "[1/3] 构建项目..."
npm run build

# 创建输出目录
mkdir -p output

# 运行分析
echo "[2/3] 运行分析..."
node dist/cli.js detect \
  --scheduling-file data/scheduling.csv \
  --attendance-file data/attendance.csv \
  --volume-file data/volume.csv \
  --output-dir output

# 显示结果
echo "[3/3] 分析完成！"
echo ""
echo "输出文件："
echo "  - output/report.html   (HTML 报告)"
echo "  - output/results.json  (JSON 结果)"
echo ""
echo "========================================="