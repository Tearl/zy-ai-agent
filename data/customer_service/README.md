# Qwen3-8B 客服 LLaMA-Factory 工具训练数据

这里的数据已经转换成 LLaMA-Factory 原生 ShareGPT 格式，可用于 Qwen3-8B 的 SFT/QLoRA 测试训练。

## 文件

- `train.jsonl`：128 条训练样本。
- `validation.jsonl`：32 条独立场景验证样本。
- `dataset_info.json`：LLaMA-Factory 数据集注册文件。
- `system_prompt.txt`：客服系统提示词原文。
- `tools.json`：便于后端复用的 OpenAI JSON Schema 工具定义。
- `stats.json`：原始样本分布。
- `conversion_stats.json`：格式转换统计。

## 样本格式

每行是一个 JSON 对象：

```json
{
  "id": "tool_001_v1",
  "task_type": "tool_calling",
  "category": "query_order",
  "system": "客服系统提示词",
  "tools": "[{\"name\":\"query_order\",\"description\":\"...\",\"parameters\":{...}}]",
  "conversations": [
    {"from": "human", "value": "查询订单 QW20260716001"},
    {"from": "function_call", "value": "{\"name\":\"query_order\",\"arguments\":{\"order_no\":\"QW20260716001\"}}"},
    {"from": "observation", "value": "{\"status\":\"shipped\"}"},
    {"from": "gpt", "value": "订单已经发货。"}
  ]
}
```

角色严格按 LLaMA-Factory 要求交替：

```text
human -> gpt
human -> function_call -> observation -> gpt
```

`tools` 必须是字符串化的 JSON 数组；没有工具的样本使用字符串 `"[]"`。工具定义不包含 OpenAI 外层的 `type/function` 包装。

## LLaMA-Factory 配置

```yaml
dataset: customer_service_train
eval_dataset: customer_service_validation
dataset_dir: data/customer_service
template: qwen3_nothink
enable_thinking: false
```

当前数据是合成的训练链路测试集，不是生产客服数据。正式训练前应替换为人工审核和隐私脱敏后的真实业务案例。
