# Qwen3-32B 双卡 FSDP QLoRA 微调手册（小白版）

本手册教你在**云 GPU 平台**（如 compshare 光速 GPU）上，用两张 32GB 显卡微调 `Qwen/Qwen3-32B`，训练一个客服模型。

技术栈：LLaMA-Factory + bitsandbytes NF4 4-bit 量化 + FSDP `FULL_SHARD`。
你不需要懂这些名词，照着步骤做即可。

> FSDP 会把模型「切成两半」分给两张卡（分片），但它**不是**张量并行。
> 请**不要**自作主张再加 DeepSpeed ZeRO-3、`FORCE_TORCHRUN=1` 或 `device_map=auto`，会互相冲突。

---

## 0. 开始前你需要准备什么

| 项目 | 要求 | 怎么确认 |
|---|---|---|
| GPU 实例 | **恰好 2 张**、每张 **≥32GB** 显存 | 租实例时选「2 卡」规格（不要 1 卡也不要 4 卡） |
| 云存储 | 挂载一块 **≥200GB** 的云盘 | 系统盘只有 50GB，装不下 32B 模型（约 65GB） |
| 镜像 | 平台自带 PyTorch + CUDA 的镜像 | compshare 选带 PyTorch 的官方镜像 |
| 项目文件 | 把本仓库上传到实例 | 见第 1 步 |

> ⚠️ 训练脚本会**强制检查恰好 2 张 GPU**，卡数不对会直接报错退出。租错规格是最常见的失败原因。

---

## 1. 把项目上传到实例

在实例上，代码默认放在你的用户目录，例如 `~/zy-ai-agent`。

**必须上传的目录（一个都不能少）：**

```text
scripts/cloud/                                   # 安装与训练脚本
customer-service-qlora/configs/                  # 训练配置
customer-service-qlora/configs/accelerate/       # FSDP 配置
customer-service-qlora/verify_4bit_model.py      # 4bit 加载自检脚本
customer-service-qlora/source/LlamaFactory-main/ # LLaMA-Factory 源码（较大，别漏）
data/customer_service/                           # 训练数据 + dataset_info.json
docs/QWEN3_32B_FSDP_QLORA.md                     # 本手册
```

最省事的方式是**整个仓库打包上传**（用平台的文件上传，或在实例里 `git clone`）。
上传后进入项目根目录：

```bash
cd ~/zy-ai-agent
```

---

## 2. 找到云盘挂载路径并设置环境变量

先看云盘挂到哪里了（找那块约 200GB 的分区）：

```bash
df -h
```

本平台（compshare）上，200GB 云盘挂在 `/cloud`。设置环境变量：

```bash
export CLOUD_STORAGE_ROOT=/cloud/zy
```

> 如果你的 `df -h` 显示的挂载点不是 `/cloud`，就把上面路径换成你实际看到的。

设置好后，训练产出（Adapter、checkpoint、日志）会写到
`$CLOUD_STORAGE_ROOT/outputs/qwen3-32b/customer-service`，系统盘就不会被撑爆。

> ⚠️ **每次新开终端都要重新 `export`。** 变量不设，脚本会直接报错让你设。

---

## 3. 模型来源：本机已有，无需下载

本平台还挂了一块公共模型库 `/model`，里面**已经放好了原始权重**：

```text
/model/ModelScope/Qwen/Qwen3-32B
```

两个训练配置的 `model_name_or_path` 已经指向这个本地路径，所以：
- **不需要**下载 65GB 模型；
- **不需要**配 HuggingFace 镜像；
- 冒烟测试一跑就是本地加载，秒开。

> ⚠️ `/model` 下还有 `Qwen3-32B-AWQ`、`-FP8`、`-GGUF` 三个版本，**不要用它们**。
> FSDP+QLoRA 必须用原始权重做运行时量化，预量化权重会不兼容。
>
> 如果换了别的机器、`/model` 里没有模型，才需要改回在线下载：把两个 yaml 的
> `model_name_or_path` 改回 `Qwen/Qwen3-32B`，并 `export HF_ENDPOINT=https://hf-mirror.com`。

---

## 4. 安装环境

平台镜像已自带 PyTorch 和 CUDA。安装脚本会**复用平台的 PyTorch**，不会去动 NVIDIA 驱动和 CUDA：

```bash
bash scripts/cloud/setup_llamafactory.sh
```

**看到什么算成功：** 脚本结尾会打印类似下面的自检信息，
关键是 `cuda_available=True`、`gpu_count=2`、以及两张卡的名称和显存：

```text
torch=2.x.x
cuda_available=True
gpu_count=2
bf16=True
gpu[0]=..., memory_gib=31.xx
gpu[1]=..., memory_gib=31.xx
```

如果 `gpu_count` 不是 2，或 `cuda_available=False`，**先回到第 0 步检查实例规格**，不要往下走。

---

## 5.（可选）先验证 32B 能以 4-bit 加载

想在正式训练前确认模型能量化加载，可以跑（直接读本地权重，不下载）：

```bash
python customer-service-qlora/verify_4bit_model.py --model-path /model/ModelScope/Qwen/Qwen3-32B
```

跑通说明量化没问题。时间紧可以跳过，直接进第 6 步冒烟测试。

---

## 6. 冒烟测试（正式训练前必做，只跑 3 步）

正式训练很慢，先用 3 步小测试确认流程能跑通、两张卡都在干活：

```bash
bash scripts/cloud/train_qwen3_32b_fsdp.sh smoke
```

**另开一个终端**盯着两张卡的显存（记得先在新终端里重新 `export` 那几个变量）：

```bash
watch -n 1 nvidia-smi
```

**通过标准（三个都满足才算成功）：**
1. `nvidia-smi` 里**两张卡都有显存占用**（不是只有一张）；
2. 训练跑完 3 步没报错；
3. 冒烟输出目录 `$CLOUD_STORAGE_ROOT/outputs/qwen3-32b/customer-service/smoke` 里生成了 Adapter 文件。

三条都满足，再进第 7 步。任何一条不满足，看第 8 步排查，别急着跑正式训练。

---

## 7. 正式训练

```bash
bash scripts/cloud/train_qwen3_32b_fsdp.sh full
```

当前训练集 2048 条样本，正式配置为：

```text
2 张 GPU × 每卡 batch 1 × 梯度累积 4 = 有效 batch 8
```

每个 epoch 约 256 个优化步，3 个 epoch 约 768 步。

**训练会跑很久**，建议用 `tmux` 或 `screen` 开一个会话再运行，
这样即使断开 SSH，训练也不会中断：

```bash
tmux new -s train
# 在里面执行第 2、3 步的 export，再运行 full 训练
# 断开时按 Ctrl+b 然后 d；重连后 tmux attach -t train
```

产出的 Adapter 在 `$CLOUD_STORAGE_ROOT/outputs/qwen3-32b/customer-service/qlora`。

> 显存稳定时，不要仅仅为了「配大模型」就盲目加大梯度累积。
> 批量大小应根据 loss 收敛曲线和业务评测来调，而不是拍脑袋。

---

## 8. 常见问题排查

| 现象 | 原因 / 解决 |
|---|---|
| 脚本一开始就报 `CLOUD_STORAGE_ROOT is required` | 没设第 2 步的变量，或换了新终端没重设 |
| 报 `Expected exactly 2 visible GPUs` | 实例不是 2 卡；或被 `CUDA_VISIBLE_DEVICES` 限制了。检查规格 |
| 报 `LLaMA-Factory environment not found` | 没先跑第 4 步的 `setup_llamafactory.sh` |
| 报模型路径不存在 / 加载失败 | 确认 `/model/ModelScope/Qwen/Qwen3-32B` 存在;换机器时该路径可能不同 |
| 系统盘写满 | `CLOUD_STORAGE_ROOT` 没指向 200GB 云盘。用 `df -h` 确认 |
| 只有一张卡有显存占用 | FSDP 没正常启动；确认用的是脚本里的 accelerate 配置，没手动加 DeepSpeed |
| 显存不足（OOM） | 见下方「显存不足时」 |

---

## 9. 显存不足（OOM）时怎么办

**按顺序依次尝试**，改一项就重跑冒烟测试确认：

1. 把配置里的 `lora_rank` 从 `16` 降到 `8`，同时把 `lora_alpha` 从 `32` 改为 `16`。
2. 把 `cutoff_len` 从 `2048` 降到 `1536` 或 `1024`。
3. **最后**才启用 FSDP CPU offload；主机内存余量有限，且 offload 会明显拖慢训练。

> ⚠️ FSDP + QLoRA 必须用**原始** `Qwen/Qwen3-32B` 权重做运行时 bitsandbytes 量化。
> **不要**换成 GPTQ 或 AWQ 的预量化权重，会不兼容。

配置文件位置：
- 正式：`customer-service-qlora/configs/qwen3_32b_customer_service.yaml`
- 冒烟：`customer-service-qlora/configs/qwen3_32b_customer_service_smoke.yaml`
