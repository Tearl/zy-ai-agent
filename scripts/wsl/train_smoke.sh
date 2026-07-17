#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source "${HOME}/.venvs/llamafactory/bin/activate"
cd "${PROJECT_DIR}"

export CUDA_VISIBLE_DEVICES=0
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True
export TOKENIZERS_PARALLELISM=false

llamafactory-cli train configs/qlora/qwen3_8b_customer_service_smoke.yaml
