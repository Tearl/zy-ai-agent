# Qwen3-32B 客服 FSDP QLoRA

本目录是客服模型的唯一训练实现，基座统一为 `Qwen/Qwen3-32B`。训练方式固定为：

- 两张 32GB NVIDIA GPU
- FSDP `FULL_SHARD`
- bitsandbytes NF4 4-bit QLoRA
- BF16 计算
- `qwen3_nothink` 对话与工具调用模板
- 最大序列长度 2048
- 人設：AI 客服「小語」，台灣繁體中文、溫柔但帶輕到中度機車感

旧的单卡训练配置、Windows训练入口和WSL训练入口已移除。

## 核心文件

- `configs/qwen3_32b_customer_service_smoke.yaml`：3 step 冒烟训练
- `configs/qwen3_32b_customer_service.yaml`：正式训练
- `configs/accelerate/fsdp_2gpu_qlora.yaml`：双卡 FSDP 启动配置
- `source/LlamaFactory-main/`：项目固定使用的 LLaMA-Factory 源码
- `verify_4bit_model.py`：验证 Qwen3-32B NF4 加载
- `../scripts/cloud/setup_llamafactory.sh`：云实例环境初始化
- `../scripts/cloud/train_qwen3_32b_fsdp.sh`：统一训练入口

## 数据

- 训练集：`data/customer_service/train.jsonl`
- 验证集：`data/customer_service/validation.jsonl`
- 数据注册：`data/customer_service/dataset_info.json`
- 人設与质量报告：`data/customer_service/quality_report.json`

数据保持 LLaMA-Factory ShareGPT 工具调用格式：

```text
human -> gpt
human -> function_call -> observation -> gpt
```

## 云端运行

先确认 200GB 云存储的实际挂载路径，然后执行：

```bash
export CLOUD_STORAGE_ROOT=/实际云存储挂载路径
bash scripts/cloud/setup_llamafactory.sh
bash scripts/cloud/train_qwen3_32b_fsdp.sh smoke
bash scripts/cloud/train_qwen3_32b_fsdp.sh full
```

完整说明见 `docs/QWEN3_32B_FSDP_QLORA.md`。

## 训练产物

正式训练的 Adapter 和 checkpoint 写入：

```text
$CLOUD_STORAGE_ROOT/outputs/qwen3-32b/customer-service/qlora
```

推理时必须同时加载 `Qwen/Qwen3-32B` 和该 LoRA Adapter。
