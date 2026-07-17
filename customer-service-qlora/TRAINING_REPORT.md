# Qwen3-8B 客服 QLoRA 训练报告

训练完成时间：2026-07-17

## 环境

- GPU：NVIDIA GeForce RTX 5080，16 GB，compute capability 12.0
- Python：3.11.9（项目内独立安装）
- PyTorch：2.13.0+cu130
- CUDA runtime：13.0
- LLaMA-Factory：0.9.6.dev0
- Transformers：5.8.0
- bitsandbytes：0.49.2
- BF16：可用

`pip check` 结果：`No broken requirements found.`

## 4-bit 加载验证

- 模型类：`Qwen3ForCausalLM`
- 量化：NF4 4-bit + double quantization
- `is_loaded_in_4bit`：`True`
- 模型内存占用：约 5.55 GiB
- GPU 分配显存：约 5.67 GiB

## 数据与训练

- 训练集：128 条
- 验证集：32 条
- 模板：`qwen3_nothink`
- LoRA rank / alpha：16 / 32
- 可训练参数：43,646,976（约 0.53%）
- 有效 batch size：8
- epoch：3
- 优化步骤：48
- 训练耗时：261.58 秒（不含数据预处理和模型加载）
- 观察到的训练峰值显存：约 15.4 GiB

## 指标

| Epoch | Eval loss |
| ---: | ---: |
| 1 | 1.4708 |
| 2 | 1.3142 |
| 3 | 1.3052 |

最终训练 loss：`1.4224`

## 输出

- 最终 adapter：`outputs/qwen3-8b/customer-service/qlora/adapter_model.safetensors`
- 训练状态：`outputs/qwen3-8b/customer-service/qlora/trainer_state.json`
- 训练指标：`outputs/qwen3-8b/customer-service/qlora/train_results.json`
- 验证指标：`outputs/qwen3-8b/customer-service/qlora/eval_results.json`
- 训练日志：`logs/train.log`
- 损失曲线：`outputs/qwen3-8b/customer-service/qlora/training_loss.png`
- 验证损失曲线：`outputs/qwen3-8b/customer-service/qlora/training_eval_loss.png`

## 复现命令

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-service-qlora\verify_environment.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-service-qlora\train_smoke.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-service-qlora\train_full.ps1
```
