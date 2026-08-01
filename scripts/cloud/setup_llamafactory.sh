#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VENV_DIR="${LLAMAFACTORY_VENV:-${HOME}/.venvs/llamafactory}"
LLAMAFACTORY_SOURCE="${PROJECT_DIR}/customer-service-qlora/source/LlamaFactory-main"

if [[ -z "${CLOUD_STORAGE_ROOT:-}" ]]; then
  echo "CLOUD_STORAGE_ROOT is required and must point to the mounted 200GB cloud storage." >&2
  exit 2
fi

mkdir -p \
  "${CLOUD_STORAGE_ROOT}/huggingface/datasets" \
  "${CLOUD_STORAGE_ROOT}/outputs/qwen3-32b/customer-service" \
  "${VENV_DIR}"

if [[ ! -x "${VENV_DIR}/bin/python" ]]; then
  python3 -m venv --system-site-packages "${VENV_DIR}"
fi

source "${VENV_DIR}/bin/activate"

export HF_HOME="${CLOUD_STORAGE_ROOT}/huggingface"
export HF_DATASETS_CACHE="${HF_HOME}/datasets"
export TOKENIZERS_PARALLELISM=false

python -m pip install --upgrade pip setuptools wheel
python -m pip install -e "${LLAMAFACTORY_SOURCE}"
python -m pip install -r "${LLAMAFACTORY_SOURCE}/requirements/bitsandbytes.txt"
python -m pip check

llamafactory-cli version
python - <<'PY'
import torch
import bitsandbytes as bnb

print(f"torch={torch.__version__}")
print(f"cuda_runtime={torch.version.cuda}")
print(f"cuda_available={torch.cuda.is_available()}")
print(f"gpu_count={torch.cuda.device_count()}")
print(f"bf16={torch.cuda.is_bf16_supported() if torch.cuda.is_available() else False}")
print(f"bitsandbytes={bnb.__version__}")

if not torch.cuda.is_available():
    raise SystemExit("CUDA is not available.")
if torch.cuda.device_count() < 2:
    raise SystemExit("Two visible CUDA GPUs are required for the FSDP configuration.")
if not torch.cuda.is_bf16_supported():
    raise SystemExit("The selected GPUs do not report BF16 support.")

for index in range(torch.cuda.device_count()):
    props = torch.cuda.get_device_properties(index)
    print(f"gpu[{index}]={props.name}, memory_gib={props.total_memory / 1024**3:.2f}")
PY
