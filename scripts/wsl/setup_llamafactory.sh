#!/usr/bin/env bash
set -euo pipefail

VENV_DIR="${HOME}/.venvs/llamafactory"
SOURCE_DIR="${HOME}/.local/src/LLaMA-Factory"

sudo apt-get update
sudo apt-get install -y git python3 python3-venv python3-dev build-essential

python3 -m venv "${VENV_DIR}"
source "${VENV_DIR}/bin/activate"

python -m pip install --upgrade pip setuptools wheel
python -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu130

if [[ ! -d "${SOURCE_DIR}/.git" ]]; then
  mkdir -p "$(dirname "${SOURCE_DIR}")"
  git clone --depth 1 https://github.com/hiyouga/LLaMA-Factory.git "${SOURCE_DIR}"
else
  git -C "${SOURCE_DIR}" pull --ff-only
fi

python -m pip install -e "${SOURCE_DIR}"
python -m pip install -r "${SOURCE_DIR}/requirements/metrics.txt"
python -m pip install --upgrade bitsandbytes

llamafactory-cli version
python - <<'PY'
import torch
import bitsandbytes as bnb

print(f"torch={torch.__version__}")
print(f"cuda_runtime={torch.version.cuda}")
print(f"cuda_available={torch.cuda.is_available()}")
print(f"gpu={torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE'}")
print(f"bf16={torch.cuda.is_bf16_supported() if torch.cuda.is_available() else False}")
print(f"bitsandbytes={bnb.__version__}")
if not torch.cuda.is_available():
    raise SystemExit("CUDA is not available in the WSL environment.")
PY
