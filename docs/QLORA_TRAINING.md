# Qwen3-8B 客服 QLoRA 训练

本项目使用 LLaMA-Factory、4-bit bitsandbytes NF4、BF16 计算和 `qwen3_nothink` 模板训练。模型从本地 `models/Qwen3-8B` 加载，不会重复下载。

## 数据

原始数据位于 `data/customer_service`，保留 OpenAI `messages/tool_calls` 格式。LLaMA-Factory 专用数据位于 `data/llamafactory`，工具轨迹已经转换为：

```text
human -> function_call -> observation -> gpt
```

不要直接修改转换结果；修改原始数据后重新运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\prepare_llamafactory_data.ps1
```

## WSL 环境

RTX 5080 建议在 WSL2 Ubuntu 中训练。首次安装环境：

```bash
bash scripts/wsl/setup_llamafactory.sh
```

环境会安装到 `~/.venvs/llamafactory`，LLaMA-Factory 源码会安装到 `~/.local/src/LLaMA-Factory`。

## 冒烟训练

先执行 3 个训练 step，检查 CUDA、量化、数据模板、显存和 Adapter 保存：

```bash
bash scripts/wsl/train_smoke.sh
```

输出目录：`outputs/qwen3-8b/customer-service/smoke`。

## 正式测试训练

冒烟训练通过后再运行：

```bash
bash scripts/wsl/train_qlora.sh
```

输出目录：`outputs/qwen3-8b/customer-service/qlora`。当前数据是合成小样本，只适合验证训练链路，不代表生产客服效果。
