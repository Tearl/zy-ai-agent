import json
from collections import Counter

ENDERS = "。！？!?~～，,、"
c = Counter()
with open("data/customer_service/.sass_cache.jsonl", encoding="utf-8") as fh:
    for line in fh:
        line = line.strip()
        if not line:
            continue
        v = json.loads(line)["v"]
        for i, ch in enumerate(v):
            if ch in ENDERS and i > 0 and ord(v[i - 1]) >= 0x4E00:
                c[v[i - 1]] += 1

for ch, n in c.most_common(15):
    print(f"{hex(ord(ch))}  count={n}  char={ch!r}")
