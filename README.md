# AE 批量导入序列

Adobe After Effects 2024 批量导入序列脚本。

## v3.0.0

[下载批量导入序列v3.jsx](https://github.com/oASRSKo/AE-Batch-import-sequence/releases/download/v3.0.0/AE-Batch-Import-Sequence-v3.jsx) · [旧版 v2](./批量导入序列v2.jsx)

修复了导入后中文文件夹和序列名称在项目面板中显示为 %E4%… 等编码的问题。已有项目中的素材名称不会自动更改。

适用于 Adobe After Effects，兼容旧版本 AE，支持中文路径。

### 使用方法

1. 在 AE 中打开项目。
2. 通过「文件 > 脚本 > 运行脚本文件…」运行 `批量导入序列v3.jsx`。
3. 在设置窗口中选择源文件夹（含 EXR/PNG 序列），设置帧率、是否导入单帧、是否保持文件夹结构。
4. 点击「开始导入」即可将序列直接导入项目面板。

### 功能

- 递归扫描源文件夹中的 EXR/PNG 序列
- 按文件夹和文件名前缀自动识别序列并排序
- 可设置帧率、单帧导入、项目面板文件夹结构
