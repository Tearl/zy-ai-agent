# Qwen3-32B 客服 FSDP QLoRA 训练报告

状态：尚未在云实例完成正式训练。

本文件不沿用旧模型的显存、耗时和损失数据。运行双卡冒烟训练与正式训练后，应记录真实结果。

## 目标配置

| 项目 | 配置 |
| --- | --- |
| 基座模型 | `Qwen/Qwen3-32B` |
| GPU | 2 × 32GB NVIDIA GPU |
| 分布式方式 | FSDP `FULL_SHARD` |
| 微调方式 | QLoRA，bitsandbytes NF4 4-bit |
| LoRA rank / alpha | 16 / 32 |
| 最大长度 | 2048 |
| 每卡 batch | 1 |
| 梯度累积 | 4 |
| 有效 batch | 8 |
| 训练数据 | 2048 条（对话 640 / RAG 512 / 工具 896） |
| 验证数据 | 256 条（对话 80 / RAG 64 / 工具 112） |

## 冒烟训练验收

- [ ] 两张 GPU 均被识别
- [ ] 两个 FSDP rank 均成功初始化
- [ ] Qwen3-32B 以 NF4 4-bit 加载
- [ ] 3 个优化步骤无 OOM/NaN
- [ ] smoke Adapter 成功保存到云存储
- [ ] 训练进程正常退出

## 正式训练结果

训练完成后填写：

- 环境版本：待填写
- GPU 峰值显存：待填写
- 训练耗时：待填写
- 训练 loss：待填写
- eval loss：待填写
- Adapter 路径：`$CLOUD_STORAGE_ROOT/outputs/qwen3-32b/customer-service/qlora`
- 业务评测结果：待填写
