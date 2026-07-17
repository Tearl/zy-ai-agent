# Qwen3-8B 客服 QLoRA

本目录保存 LLaMA-Factory 源码、训练配置、日志和 LoRA 输出。Python 环境和第三方依赖不纳入仓库。模型与数据保留在工作区已有位置：

- 基座模型：`models/Qwen3-8B`
- 训练集：`data/customer_service/train.jsonl`
- 验证集：`data/customer_service/validation.jsonl`
- 数据注册：`data/customer_service/dataset_info.json`

## 命令

请先安装 Python 3.11，并在本目录运行：

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

在工作区根目录运行：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-service-qlora\verify_environment.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-service-qlora\train_smoke.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-service-qlora\train_full.ps1
```

训练采用 4-bit NF4 + double quantization、BF16、SDPA 和 `qwen3_nothink` 模板。先运行 3 step 冒烟训练，确认 CUDA、bitsandbytes、数据模板和显存正常，再运行完整的 3 epoch 训练。

本次冒烟与完整训练均已成功完成。环境版本和训练指标见 `TRAINING_REPORT.md`。

## 目录

- `source/LlamaFactory-main/`：LLaMA-Factory 官方源码
- `configs/`：冒烟与完整 QLoRA 配置
- `logs/`：训练日志
- `outputs/`：LoRA adapter、训练状态和损失曲线
