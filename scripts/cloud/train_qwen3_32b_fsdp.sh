#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VENV_DIR="${LLAMAFACTORY_VENV:-${HOME}/.venvs/llamafactory}"
MODE="${1:-smoke}"

if [[ -z "${CLOUD_STORAGE_ROOT:-}" ]]; then
  echo "CLOUD_STORAGE_ROOT is required and must point to the mounted 200GB cloud storage." >&2
  exit 2
fi

if [[ ! -x "${VENV_DIR}/bin/python" ]]; then
  echo "LLaMA-Factory environment not found. Run scripts/cloud/setup_llamafactory.sh first." >&2
  exit 2
fi

case "${MODE}" in
  smoke)
    TRAIN_CONFIG="customer-service-qlora/configs/qwen3_32b_customer_service_smoke.yaml"
    OUTPUT_DIR="${CLOUD_STORAGE_ROOT}/outputs/qwen3-32b/customer-service/smoke"
    ;;
  full)
    TRAIN_CONFIG="customer-service-qlora/configs/qwen3_32b_customer_service.yaml"
    OUTPUT_DIR="${CLOUD_STORAGE_ROOT}/outputs/qwen3-32b/customer-service/qlora"
    ;;
  *)
    echo "Usage: $0 [smoke|full]" >&2
    exit 2
    ;;
esac

source "${VENV_DIR}/bin/activate"
cd "${PROJECT_DIR}"

export CUDA_VISIBLE_DEVICES="${CUDA_VISIBLE_DEVICES:-0,1}"
export HF_HOME="${CLOUD_STORAGE_ROOT}/huggingface"
export HF_DATASETS_CACHE="${HF_HOME}/datasets"
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True
export TOKENIZERS_PARALLELISM=false

mkdir -p "${HF_DATASETS_CACHE}" "${OUTPUT_DIR}"

python - <<'PY'
import torch

if not torch.cuda.is_available():
    raise SystemExit("CUDA is not available.")
if torch.cuda.device_count() != 2:
    raise SystemExit(f"Expected exactly 2 visible GPUs, found {torch.cuda.device_count()}.")

for index in range(2):
    props = torch.cuda.get_device_properties(index)
    print(f"gpu[{index}]={props.name}, memory_gib={props.total_memory / 1024**3:.2f}")
PY

accelerate launch \
  --config_file customer-service-qlora/configs/accelerate/fsdp_2gpu_qlora.yaml \
  customer-service-qlora/source/LlamaFactory-main/src/train.py \
  "${TRAIN_CONFIG}" \
  "output_dir=${OUTPUT_DIR}"
