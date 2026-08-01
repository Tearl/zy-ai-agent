# Qwen3-32B 双卡 FSDP QLoRA 训练

项目训练基座统一为 `Qwen/Qwen3-32B`，使用两张 32GB GPU 和 LLaMA-Factory FSDP `FULL_SHARD` 完成 QLoRA SFT。

## 固定参数

```text
量化：bitsandbytes NF4 4-bit + double quantization
计算：BF16 / TF32
模板：qwen3_nothink
最大长度：2048
每卡 batch：1
梯度累积：4
有效 batch：2 × 1 × 4 = 8
LoRA rank / alpha：16 / 32
```

## 配置

- 正式训练：`customer-service-qlora/configs/qwen3_32b_customer_service.yaml`
- 冒烟训练：`customer-service-qlora/configs/qwen3_32b_customer_service_smoke.yaml`
- FSDP：`customer-service-qlora/configs/accelerate/fsdp_2gpu_qlora.yaml`

## 命令

```bash
export CLOUD_STORAGE_ROOT=/实际云存储挂载路径
bash scripts/cloud/setup_llamafactory.sh
bash scripts/cloud/train_qwen3_32b_fsdp.sh smoke
bash scripts/cloud/train_qwen3_32b_fsdp.sh full
```

模型缓存、Adapter 和 checkpoint 必须放在 200GB 云存储中，不能写入 50GB 系统盘。

详细操作与故障处理见 `docs/QWEN3_32B_FSDP_QLORA.md`。
