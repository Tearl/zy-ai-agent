import gc

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig


MODEL_PATH = "models/Qwen3-8B"

quantization_config = BitsAndBytesConfig(
    load_in_4bit=True,
    bnb_4bit_quant_type="nf4",
    bnb_4bit_use_double_quant=True,
    bnb_4bit_compute_dtype=torch.bfloat16,
)

tokenizer = AutoTokenizer.from_pretrained(
    MODEL_PATH,
    trust_remote_code=True,
    local_files_only=True,
)
model = AutoModelForCausalLM.from_pretrained(
    MODEL_PATH,
    trust_remote_code=True,
    local_files_only=True,
    device_map="auto",
    quantization_config=quantization_config,
    torch_dtype=torch.bfloat16,
)

print(f"model_class={model.__class__.__name__}")
print(f"vocab_size={len(tokenizer)}")
print(f"memory_footprint_gib={model.get_memory_footprint() / 1024**3:.2f}")
print(f"gpu_allocated_gib={torch.cuda.memory_allocated() / 1024**3:.2f}")
print(f"gpu_reserved_gib={torch.cuda.memory_reserved() / 1024**3:.2f}")
print(f"is_4bit={getattr(model, 'is_loaded_in_4bit', False)}")

del model
gc.collect()
torch.cuda.empty_cache()
