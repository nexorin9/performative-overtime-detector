@echo off
REM 示例运行脚本 - Windows 版本

cd /d "%~dp0\.."

echo =========================================
echo 表演性加班检测器 - 示例分析
echo =========================================
echo.

REM 构建项目
echo [1/3] 构建项目...
call npm run build
if errorlevel 1 (
    echo 构建失败！
    exit /b 1
)

REM 创建输出目录
if not exist output mkdir output

REM 运行分析
echo [2/3] 运行分析...
node dist/cli.js detect --scheduling-file data/scheduling.csv --attendance-file data/attendance.csv --volume-file data/volume.csv --output-dir output

REM 显示结果
echo [3/3] 分析完成！
echo.
echo 输出文件：
echo   - output\report.html   ^(HTML 报告^)
echo   - output\results.json  ^(JSON 结果^)
echo.
echo =========================================