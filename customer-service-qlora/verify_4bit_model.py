import argparse
import gc
import os

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig


def parse_args():
    parser = argparse.ArgumentParser(description="Verify a Qwen model can be loaded with bitsandbytes NF4.")
    parser.add_argument(
        "--model-path",
        default=os.environ.get("MODEL_PATH", "Qwen/Qwen3-32B"),
        help="Local model directory or Hugging Face model id.",
    )
    parser.add_argument(
        "--local-files-only",
        action="store_true",
        help="Do not download missing model files.",
    )
    return parser.parse_args()


args = parse_args()

quantization_config = BitsAndBytesConfig(
    load_in_4bit=True,
    bnb_4bit_quant_type="nf4",
    bnb_4bit_use_double_quant=True,
    bnb_4bit_compute_dtype=torch.bfloat16,
)

tokenizer = AutoTokenizer.from_pretrained(
    args.model_path,
    trust_remote_code=True,
    local_files_only=args.local_files_only,
)
model = AutoModelForCausalLM.from_pretrained(
    args.model_path,
    trust_remote_code=True,
    local_files_only=args.local_files_only,
    device_map="auto",
    quantization_config=quantization_config,
    torch_dtype=torch.bfloat16,
)

print(f"model_path={args.model_path}")
print(f"model_class={model.__class__.__name__}")
print(f"vocab_size={len(tokenizer)}")
print(f"memory_footprint_gib={model.get_memory_footprint() / 1024**3:.2f}")
print(f"gpu_allocated_gib={torch.cuda.memory_allocated() / 1024**3:.2f}")
print(f"gpu_reserved_gib={torch.cuda.memory_reserved() / 1024**3:.2f}")
print(f"is_4bit={getattr(model, 'is_loaded_in_4bit', False)}")
for index in range(torch.cuda.device_count()):
    print(
        f"gpu[{index}]_allocated_gib={torch.cuda.memory_allocated(index) / 1024**3:.2f}, "
        f"reserved_gib={torch.cuda.memory_reserved(index) / 1024**3:.2f}"
    )

del model
gc.collect()
torch.cuda.empty_cache()
