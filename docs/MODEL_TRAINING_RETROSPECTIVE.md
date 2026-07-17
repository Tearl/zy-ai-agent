# Qwen3-8B 智能客服 QLoRA 训练过程回顾

> 项目：智能客服系统  
> 基座模型：Qwen/Qwen3-8B  
> 训练方式：SFT + QLoRA  
> 训练完成日期：2026-07-17

## 1. 项目目标

本轮工作的目标不是训练一个通用聊天模型，而是在 Qwen3-8B 的中文能力基础上，通过少量领域监督数据验证一条完整、可落地的智能客服训练链路：

1. 让模型遵循客服系统提示词和安全边界；
2. 学会订单、物流、库存、售后和转人工等工具的选择与参数生成；
3. 学会根据 RAG/工具返回结果作答，减少事实编造；
4. 对取消订单、退款、退货和换货等状态变更操作先取得用户确认；
5. 将训练后的 Adapter 通过本地 HTTP API 接入 Mastra Agent 和网页调试环境。

本轮定位是“小规模链路验证和能力定向”，不是可直接上线的生产训练。

## 2. 技术路线与模型选择

最终采用 `Qwen/Qwen3-8B` 作为基座，主要考虑：

- 中文客服场景适配度较高；
- 8B 参数规模在效果、速度和本机资源之间较平衡；
- 能使用结构化工具定义和函数调用样本进行 SFT；
- 本机 RTX 5080 只有 16 GB 显存，全参数微调不现实，而 4-bit QLoRA 可以完成训练。

基座模型下载到：

```text
models/Qwen3-8B
```

本地模型文件总大小约 16.40 GB（约 15.27 GiB）。训练和推理均使用 `qwen3_nothink` 模板，并关闭 thinking 模式，让客服回答更直接，也避免训练数据中缺少思维链时产生模板不一致。

## 3. 数据集准备

### 3.1 数据格式

数据最终转换为 LLaMA-Factory 原生 ShareGPT 工具调用格式：

```text
data/customer_service/train.jsonl
data/customer_service/validation.jsonl
data/customer_service/dataset_info.json
data/customer_service/system_prompt.txt
data/customer_service/tools.json
```

普通对话采用：

```text
human -> gpt
```

工具调用采用：

```text
human -> function_call -> observation -> gpt
```

其中 `tools` 字段保存字符串化的工具 JSON Schema，工具调用结果使用 `observation` 角色。该格式与 LLaMA-Factory 的 ShareGPT 工具训练解析方式一致。

### 3.2 数据规模与分布

| 数据集 | 总数 | 普通对话 | RAG 依据回答 | 工具调用 |
| --- | ---: | ---: | ---: | ---: |
| 训练集 | 128 | 52 | 40 | 36 |
| 验证集 | 32 | 12 | 8 | 12 |
| 合计 | 160 | 64 | 48 | 48 |

训练集和验证集按场景拆分，降低同一场景改写版本同时进入两边导致的数据泄漏风险。数据不包含显式思维链。

覆盖的主要能力包括：

- 订单状态与物流查询；
- 指定 SKU 和地区的库存查询；
- 售后进度查询；
- 退款、退货、换货申请；
- 订单取消前的二次确认；
- 转人工服务；
- 隐私保护、未知政策和拒绝编造；
- 多订单、多工具连续调用。

需要特别说明：当前 160 条样本是合成的启动数据，适合验证格式、训练流程和基本行为，不足以代表真实生产分布。

## 4. 训练环境

| 项目 | 配置 |
| --- | --- |
| GPU | NVIDIA GeForce RTX 5080，16 GB |
| Compute Capability | 12.0 |
| Python | 3.11.9，项目内独立环境 |
| PyTorch | 2.13.0+cu130 |
| CUDA Runtime | 13.0 |
| LLaMA-Factory | 0.9.6.dev0 |
| Transformers | 5.8.0 |
| bitsandbytes | 0.49.2 |
| PEFT | 0.18.1 |
| 训练精度 | BF16 |

环境集中保存在 `customer-service-qlora` 下，没有污染系统 Python。依赖完整性检查结果为 `No broken requirements found.`。

正式训练前先进行了 4-bit 加载验证：

- 模型类为 `Qwen3ForCausalLM`；
- `is_loaded_in_4bit=True`；
- 使用 NF4、double quantization；
- 模型加载后约占 5.55 GiB，GPU 已分配约 5.67 GiB。

这一步确认了 CUDA、bitsandbytes、Qwen3 模型代码和显卡架构可以共同工作。

## 5. QLoRA 配置

完整配置位于：

```text
customer-service-qlora/configs/qwen3_8b_customer_service.yaml
```

核心参数如下：

| 参数 | 值 |
| --- | --- |
| 训练阶段 | SFT |
| 基座量化 | 4-bit NF4 + double quantization |
| 量化实现 | bitsandbytes |
| LoRA rank | 16 |
| LoRA alpha | 32 |
| LoRA dropout | 0.05 |
| LoRA target | 全部线性层 |
| 实际目标模块 | q/k/v/o、gate/up/down projection |
| 可训练参数 | 43,646,976，约占 0.53% |
| 序列长度 | 2048 |
| 单卡 batch size | 1 |
| 梯度累积 | 8 |
| 有效 batch size | 8 |
| 学习率 | 1e-4 |
| Epoch | 3 |
| Scheduler | Cosine |
| Warmup ratio | 0.1 |
| Prompt loss | 不训练，即 `train_on_prompt=false` |
| Attention | SDPA |
| BF16 / TF32 | 开启 |

训练集每轮 128 条，有效 batch size 为 8，因此每轮 16 个优化步骤；3 个 epoch 合计 48 步，与训练状态文件记录一致。

## 6. 训练执行过程

### 6.1 环境验证

首先运行：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-service-qlora\verify_environment.ps1
```

验证 Python、PyTorch、CUDA、BF16、bitsandbytes 和 4-bit 模型加载能力。

### 6.2 冒烟训练

随后运行 3 步冒烟训练：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-service-qlora\train_smoke.ps1
```

冒烟配置使用 LoRA rank 8、alpha 16、梯度累积 4。结果如下：

| 指标 | 结果 |
| --- | ---: |
| 优化步骤 | 3 |
| 训练运行时间 | 13.72 秒 |
| Train loss | 4.1062 |
| Eval loss | 4.4018 |

冒烟训练的主要价值是确认完整链路可以运行，包括数据解析、工具模板、量化模型反向传播、保存 Adapter 和验证集评估。它的步数太少，指标本身不用于判断模型质量。

### 6.3 完整训练

确认冒烟训练成功后，运行完整训练：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-service-qlora\train_full.ps1
```

训练摘要：

| 指标 | 结果 |
| --- | ---: |
| Epoch | 3 |
| 优化步骤 | 48 |
| 训练运行时间 | 261.58 秒 |
| 端到端脚本时间 | 约 7 分 10 秒 |
| 训练样本吞吐 | 1.468 samples/s |
| 优化步骤吞吐 | 0.183 steps/s |
| 训练峰值显存 | 约 15.4 GiB |
| 汇总 Train loss | 1.4224 |
| 最后一个训练 step loss | 0.6481 |
| 最终 Eval loss | 1.3052 |

端到端脚本时间包含模型加载、数据预处理、评估、Checkpoint 和最终产物保存，因此高于 Trainer 记录的纯训练时间。

训练过程中每 16 步评估一次：

| Epoch | Step | Eval loss |
| ---: | ---: | ---: |
| 1 | 16 | 1.4708 |
| 2 | 32 | 1.3142 |
| 3 | 48 | 1.3052 |

验证损失持续下降，说明模型确实在学习当前数据分布；第 2 到第 3 个 epoch 的改善明显变小，继续增加相同数据上的 epoch 预计收益有限。当前没有设置 `load_best_model_at_end`，但本次最后一次评估也是最低验证损失。

由于 `save_total_limit=2`，最终保留了 `checkpoint-32` 和 `checkpoint-48`，更早的 Checkpoint 被自动清理。

## 7. 训练产物

最终 Adapter 位于：

```text
customer-service-qlora/outputs/qwen3-8b/customer-service/qlora
```

主要文件：

```text
adapter_model.safetensors
adapter_config.json
trainer_state.json
train_results.json
eval_results.json
trainer_log.jsonl
training_loss.png
training_eval_loss.png
```

`adapter_model.safetensors` 大小为 174,655,536 字节，约 166.6 MiB。

该目录是 LoRA Adapter，不是可以脱离基座单独运行的完整模型。当前推理方式是同时加载：

```text
models/Qwen3-8B
+ customer-service-qlora/outputs/qwen3-8b/customer-service/qlora
```

如果后续要导入 Ollama，需要先合并 Adapter 与基座，然后按目标量化规格导出 GGUF；不能只把 Adapter 文件直接交给 Ollama。

## 8. 推理与 Agent 集成验证

训练完成后，使用 LLaMA-Factory Hugging Face backend 加载“基座 + Adapter”，配置文件为：

```text
customer-http-demo/inference.yaml
```

本地 OpenAI 兼容接口：

```text
http://127.0.0.1:8000/v1
```

模型 ID：

```text
customer-service-qwen3-8b-qlora
```

随后完成了以下链路验证：

1. Mastra Agent 能调用本地 QLoRA 模型；
2. Agent 能选择订单、物流、库存、售后、取消和转人工工具；
3. 工具能够访问 `customer-logistics-api` Mock 后台；
4. 订单 `ORD20260001` 的查询测试成功调用 `query_order` 并基于返回结果作答；
5. Mastra Studio 已接入 LibSQL Memory，可以创建和保存会话 Thread；
6. 两轮上下文测试中，模型能够记住用户上一轮提供的称呼。

集成时发现 LLaMA-Factory 的 Hugging Face API 不支持“流式响应 + Function Calling”。其行为是先返回 SSE Headers，再关闭连接，Mastra 表现为 `TypeError: terminated`。项目在本地 QLoRA Provider 中增加了兼容层：工具请求由后端非流式生成，再转换为 OpenAI 兼容 SSE 事件供 Mastra 使用。该方案保证了 Studio 和工具链可用，但工具请求会在模型完成后一次性出现，而不是逐 Token 输出。

## 9. 本轮结果判断

本轮训练达成了预定的工程目标：

- Qwen3-8B 可以在 16 GB 显卡上稳定完成 QLoRA；
- 数据格式能被 LLaMA-Factory 正确解析；
- 模型可以产生 Mastra 能识别的工具调用；
- Adapter 可以通过本地 HTTP API 提供服务；
- 模型、工具、Mock 后台和 Studio 已形成可运行闭环；
- Memory 属于 Agent 层能力，已独立持久化，不需要通过微调让模型“记住历史会话”。

同时，当前指标只能证明模型拟合了小规模合成数据，不能单凭 `eval_loss=1.3052` 判断已经达到生产客服质量。工具调用准确率、安全规则遵循率和真实用户体验仍需要独立评测。

## 10. 当前不足与风险

1. **数据量较小**：160 条样本容易形成模板记忆，覆盖不了真实用户表达和复杂业务组合。
2. **数据为合成数据**：语言风格和错误分布与真实客服流量存在差异。
3. **缺少基座对照实验**：尚未用同一评测集系统比较微调前后的提升幅度。
4. **评测维度单一**：目前主要记录 loss，尚未统计工具名称、参数和多步调用的 Exact Match。
5. **RAG 尚未形成生产评测**：数据里包含 grounded 样本，但实际知识库的召回率、引用正确率和版本管理仍需单独建设。
6. **状态变更需要更严格保护**：取消、退款、售后等操作必须在后端继续执行权限、身份和幂等校验，不能只依赖模型提示词。
7. **流式工具调用是兼容实现**：如果后续更换为原生支持流式 Tool Calling 的推理引擎，应移除或简化当前兼容层。

## 11. 下一轮建议

建议下一轮按以下优先级推进：

1. 收集并脱敏真实客服对话，先扩展到 1,000～5,000 条高质量样本；
2. 增加难例：口语、错别字、信息缺失、多意图、工具失败、重复提交、越权查询和提示注入；
3. 建立固定的独立测试集，避免使用训练样本改写作为主要评测依据；
4. 增加自动指标：工具选择准确率、参数 Exact Match、最终回答 groundedness、确认流程合规率和拒答正确率；
5. 在同一测试集上对比基座模型、当前 Adapter 和下一版 Adapter；
6. 对失败案例进行分类，只补充高价值数据，避免无目标地增加 epoch；
7. 为数据、配置、Adapter 和评测结果增加版本号，建立可复现的模型发布记录；
8. 在准备生产化时补充真实 RAG、身份鉴权、审计日志、限流、超时、熔断和人工兜底。

## 12. 复现入口

```powershell
# 1. 验证训练环境
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-service-qlora\verify_environment.ps1

# 2. 三步冒烟训练
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-service-qlora\train_smoke.ps1

# 3. 完整 QLoRA 训练
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-service-qlora\train_full.ps1

# 4. 启动本地推理 API
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-http-demo\start.ps1

# 5. 启动 Mock 业务后台
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-logistics-api\start.ps1

# 6. 启动 Mastra Studio
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\customer-agents\start-dev.ps1
```

## 13. 关键路径索引

| 内容 | 路径 |
| --- | --- |
| 基座模型 | `models/Qwen3-8B` |
| 训练数据 | `data/customer_service/train.jsonl` |
| 验证数据 | `data/customer_service/validation.jsonl` |
| 数据注册 | `data/customer_service/dataset_info.json` |
| 完整训练配置 | `customer-service-qlora/configs/qwen3_8b_customer_service.yaml` |
| 冒烟配置 | `customer-service-qlora/configs/qwen3_8b_customer_service_smoke.yaml` |
| 完整训练日志 | `customer-service-qlora/logs/train.log` |
| 最终 Adapter | `customer-service-qlora/outputs/qwen3-8b/customer-service/qlora` |
| 推理配置 | `customer-http-demo/inference.yaml` |
| Mastra Agent | `customer-agents/src/mastra/agents/customer-service-agent.ts` |
| QLoRA Provider | `customer-agents/src/mastra/providers/local-qlora.ts` |
| Agent Memory | `customer-agents/src/mastra/memory/customer-service-memory.ts` |

