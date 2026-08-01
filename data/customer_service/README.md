# Qwen3-32B「小語」台灣客服 LLaMA-Factory 訓練資料

資料直接產生為 LLaMA-Factory 原生 ShareGPT 格式，用於 Qwen3-32B 的 FSDP QLoRA SFT。助手輸出統一使用台灣繁體中文，人設為「溫柔底色、輕到中度機車、吐槽流程但不攻擊使用者」。付款、隱私、投訴與使用者受損等嚴肅情境會自動停用機車語氣。

当前规模为 2048 条训练样本和 256 条验证样本：

| 数据集 | 普通对话 | RAG 事实约束 | 工具调用 | 合计 |
| --- | ---: | ---: | ---: | ---: |
| 训练集 | 640 | 512 | 896 | 2048 |
| 验证集 | 80 | 64 | 112 | 256 |

## 文件

- `train.jsonl`：2048 条训练样本。
- `validation.jsonl`：256 条独立措辞和业务编号的验证样本。
- `dataset_info.json`：LLaMA-Factory 数据集注册文件。
- `system_prompt.txt`：客服系统提示词原文。
- `tools.json`：便于后端复用的 OpenAI JSON Schema 工具定义。
- `stats.json`：任务、类别和轮次分布。
- `quality_report.json`：重复、泄漏、角色、工具调用和操作确认检查结果。
- `conversion_stats.json`：格式转换统计。

## 重新生成

先安裝資料生成依賴，再執行生成器：

```bash
python3 -m pip install -r scripts/requirements-data.txt
python3 scripts/generate_customer_service_dataset.py
```

OpenCC 使用 `s2twp` 規則處理台灣繁體與地區詞彙；生成過程不會呼叫外部模型 API。原有人工編寫的規範樣本會保留，生成樣本以 `syn32b_` 開頭，重複執行不會遞迴擴增。

寫入資料前會檢查：重複、訓練/驗證洩漏、ShareGPT 角色、工具 JSON、操作確認、繁體輸出、攻擊性措辭，以及嚴肅情境誤用機車語氣。任一檢查失敗都會終止。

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
    {"from": "human", "value": "幫我查一下訂單 QW20260716001"},
    {"from": "function_call", "value": "{\"name\":\"query_order\",\"arguments\":{\"order_no\":\"QW20260716001\"}}"},
    {"from": "observation", "value": "{\"status\":\"shipped\"}"},
    {"from": "gpt", "value": "好啦，我幫您看過了。訂單目前已經出貨。"}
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

当前 2304 条数据仍是“合成领域基线”，适合首轮训练和验证 Agent 工具协议，但不能因为数量增加就视为生产数据。正式上线前应加入人工审核、隐私脱敏后的真实业务案例，并建立独立于训练集的业务评测集。
