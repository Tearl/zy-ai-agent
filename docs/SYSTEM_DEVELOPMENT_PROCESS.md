# 智能客服系统开发流程

## 系统目标

项目通过领域监督微调，让 `Qwen/Qwen3-32B` 学习中文电商客服回复、事实约束、业务确认流程和结构化工具调用，再由 Mastra Agent 连接订单、物流、库存和售后工具。

## 离线训练链路

```text
业务规则与工具 Schema
  -> ShareGPT 工具调用数据
  -> LLaMA-Factory 数据模板
  -> Qwen3-32B NF4 4-bit
  -> 双卡 FSDP FULL_SHARD
  -> LoRA Adapter
  -> 独立业务评测
```

训练配置：

- 基座：`Qwen/Qwen3-32B`
- 微调：QLoRA SFT
- 分布式：两张 32GB GPU，FSDP `FULL_SHARD`
- 模板：`qwen3_nothink`
- 数据：2048 条训练、256 条验证；生成阶段执行重复、泄漏和工具协议校验
- 存储：200GB 云存储保存 Hugging Face 缓存、Adapter 和 checkpoint

当前数据属于合成领域基线，可用于首轮微调和验证 Agent 工具协议。正式生产训练仍需逐步加入人工审核、隐私脱敏的真实业务样本，并使用独立业务评测集验收。

## 在线运行链路

```text
Web 客服界面
  -> Mastra Customer Service Agent
  -> OpenAI-compatible QLoRA API
  -> Qwen3-32B + 客服 LoRA Adapter
  -> 工具调用
  -> FastAPI 业务模拟服务
```

在线模型ID统一为：

```text
customer-service-qwen3-32b-qlora
```

推理进程必须同时加载基座模型和 Adapter。Adapter 不能独立运行。

## 数据与安全约束

训练数据覆盖：

- 普通客服对话
- 基于检索结果的事实回答
- 订单、物流、库存和售后查询
- 有副作用操作前的用户确认
- 工具失败、缺少参数和转人工
- 隐私保护、越权访问和提示注入拒绝

模型不得把训练数据中的模拟订单状态当作实时事实。运行时业务事实必须来自工具返回结果。

## 验收顺序

1. 验证两张 GPU、BF16、bitsandbytes 和 FSDP 环境。
2. 完成 3 step 冒烟训练并确认 Adapter 可保存。
3. 运行正式训练并保存环境、显存、耗时和损失数据。
4. 对比原始基座与 Adapter 的工具选择、参数准确率和安全合规率。
5. 通过推理API、Mastra Agent和业务工具完成端到端验证。

正式训练结果记录在 `customer-service-qlora/TRAINING_REPORT.md`。
