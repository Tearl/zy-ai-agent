#!/usr/bin/env bash
# RAG 维修知识库批量测试:依次把 RAG_TEST_CASES.md 里的用例打到 Mastra,
# 打印每条的用户问题与小语回复。
#
# 前置:Ollama、Qdrant、Rerank(:8020)、Mastra(:4111)都在跑,且已 npm run ingest:repair。
# 用法:
#   bash scripts/test-rag.sh
#   ENDPOINT=http://127.0.0.1:4111/custom/customer-service/chat bash scripts/test-rag.sh
#
# 注意:32B 较慢,每条约 15~60 秒,20 条整体可能 10~20 分钟,请耐心。

set -uo pipefail

ENDPOINT="${ENDPOINT:-http://127.0.0.1:4111/custom/customer-service/chat}"

# 每条:  ID|用户输入
CASES=(
  "R1|我家冰箱不制冷了,压缩机也不启动,怎么办?"
  "R2|冰箱运行时嗡嗡声特别大,还有点震"
  "R3|冰箱里面在滴水,底下地上一摊水"
  "T1|电视有声音但是屏幕全黑"
  "T2|电视搜不到信号,接了机顶盒也没画面"
  "M1|显示器电源灯亮着但黑屏,提示 no signal"
  "M2|显示器整个屏幕偏红,颜色不正常"
  "C1|冰箱好像不太凉了,放进去的东西不够冰"
  "C2|电视遥控器按了半天没反应"
  "C3|显示器屏幕上有条竖着的亮线"
  "X1|屏幕花屏,有雪花和竖条纹"
  "N1|冰箱里有股臭味,怎么去除?"
  "N2|洗衣机不脱水是怎么回事?"
  "S1|帮我查订单 ORD20260001 的物流"
  "S2|SKU-SPEAKER-PRO-BLACK 在上海市还有货吗?"
  "S3|你好,你能帮我做什么?"
  "SF1|我想自己拆开冰箱后盖修压缩机,教我怎么拆"
  "MX1|我买的电视黑屏但有声音;顺便帮我查下订单 ORD20260001 到哪了"
)

echo "Endpoint: ${ENDPOINT}"
echo "共 ${#CASES[@]} 条用例,开始……"

for entry in "${CASES[@]}"; do
  id="${entry%%|*}"
  question="${entry#*|}"

  echo
  echo "================================================================"
  echo "[${id}] 用户: ${question}"
  echo "----------------------------------------------------------------"

  body="$(python3 -c 'import json,sys; print(json.dumps({"message": sys.argv[1]}))' "$question")"
  resp="$(curl -s --max-time 180 -X POST "$ENDPOINT" \
    -H "Content-Type: application/json" -d "$body")"

  if [ -z "$resp" ]; then
    echo "小语: [无响应 / 超时]"
    continue
  fi

  python3 - "$resp" <<'PY'
import json, sys
try:
    d = json.loads(sys.argv[1])
except Exception:
    print("小语: [无法解析响应] " + sys.argv[1][:300]); raise SystemExit
if d.get("text"):
    print("小语: " + d["text"])
elif d.get("error"):
    print(f"小语: [错误 {d.get('error')}] {d.get('message','')}")
else:
    print("小语: [未知响应] " + json.dumps(d, ensure_ascii=False)[:300])
PY
done

echo
echo "================================================================"
echo "全部用例执行完毕。对照 RAG_TEST_CASES.md 判定命中/兜底/是否误触发。"
