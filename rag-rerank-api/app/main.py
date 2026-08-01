"""Qwen3-Reranker-0.6B 精排服务。

提供 OpenAI 风格外的简单 /rerank 接口:给一个 query 和若干 documents,
返回按相关性从高到低排序的 (index, score)。score 是 P(yes) ∈ [0,1]。

打分逻辑遵循 Qwen3-Reranker 官方用法:把 query/document 套进指令模板,
取模型最后一个 token 上 "yes" 与 "no" 的 logits,softmax 后取 yes 的概率。
"""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import Optional

import torch
from fastapi import FastAPI
from pydantic import BaseModel, Field
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL_NAME = os.environ.get("RERANK_MODEL", "Qwen/Qwen3-Reranker-0.6B")
MAX_LENGTH = int(os.environ.get("RERANK_MAX_LENGTH", "1024"))
DEFAULT_INSTRUCTION = (
    "Given a customer-service question about home appliances, "
    "retrieve the repair document passage that best answers it."
)

PREFIX = (
    "<|im_start|>system\nJudge whether the Document meets the requirements "
    'based on the Query and the Instruct provided. Note that the answer can '
    'only be "yes" or "no".<|im_end|>\n<|im_start|>user\n'
)
SUFFIX = "<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n"


def pick_device() -> str:
    override = os.environ.get("RERANK_DEVICE")
    if override:
        return override
    if torch.cuda.is_available():
        return "cuda"
    # Apple MPS 对 Qwen3-Reranker 的 fp16 前向不稳定(会 500),默认退回 CPU;
    # 如需强制可设 RERANK_DEVICE=mps。
    return "cpu"


class _Engine:
    def __init__(self) -> None:
        self.device = pick_device()
        dtype = torch.float32 if self.device == "cpu" else torch.float16
        self.tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME, padding_side="left")
        self.model = (
            AutoModelForCausalLM.from_pretrained(MODEL_NAME, torch_dtype=dtype)
            .to(self.device)
            .eval()
        )
        self.true_id = self.tokenizer.convert_tokens_to_ids("yes")
        self.false_id = self.tokenizer.convert_tokens_to_ids("no")
        self.prefix_ids = self.tokenizer.encode(PREFIX, add_special_tokens=False)
        self.suffix_ids = self.tokenizer.encode(SUFFIX, add_special_tokens=False)

    @staticmethod
    def _format(instruction: str, query: str, doc: str) -> str:
        return f"<Instruct>: {instruction}\n<Query>: {query}\n<Document>: {doc}"

    @torch.no_grad()
    def score(self, query: str, documents: list[str], instruction: str) -> list[float]:
        if not documents:
            return []
        pairs = [self._format(instruction, query, d) for d in documents]
        budget = MAX_LENGTH - len(self.prefix_ids) - len(self.suffix_ids)
        enc = self.tokenizer(
            pairs,
            padding=False,
            truncation="longest_first",
            return_attention_mask=False,
            max_length=budget,
        )
        for i, ids in enumerate(enc["input_ids"]):
            enc["input_ids"][i] = self.prefix_ids + ids + self.suffix_ids
        batch = self.tokenizer.pad(enc, padding=True, return_tensors="pt")
        batch = {k: v.to(self.device) for k, v in batch.items()}
        logits = self.model(**batch).logits[:, -1, :]
        stacked = torch.stack([logits[:, self.false_id], logits[:, self.true_id]], dim=1)
        probs = torch.nn.functional.log_softmax(stacked, dim=1)[:, 1].exp()
        return probs.float().tolist()


engine: Optional[_Engine] = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    global engine
    engine = _Engine()
    print(f"Qwen3-Reranker loaded on {engine.device} ({MODEL_NAME})", flush=True)
    yield


app = FastAPI(title="Qwen3 Reranker", lifespan=lifespan)


class RerankRequest(BaseModel):
    query: str = Field(min_length=1)
    documents: list[str]
    top_n: Optional[int] = None
    instruction: Optional[str] = None


class RerankItem(BaseModel):
    index: int
    score: float


class RerankResponse(BaseModel):
    results: list[RerankItem]


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "model": MODEL_NAME, "device": engine.device if engine else None}


@app.post("/rerank", response_model=RerankResponse)
def rerank(req: RerankRequest) -> RerankResponse:
    assert engine is not None
    scores = engine.score(req.query, req.documents, req.instruction or DEFAULT_INSTRUCTION)
    ranked = sorted(enumerate(scores), key=lambda x: x[1], reverse=True)
    if req.top_n is not None:
        ranked = ranked[: req.top_n]
    return RerankResponse(results=[RerankItem(index=i, score=s) for i, s in ranked])
