# DeepSeek AI Assistant

[![CI](https://github.com/MudassirKhushik/Ollama_DeepSeek-R1-RAG_Pipeline/actions/workflows/ci.yml/badge.svg)](https://github.com/MudassirKhushik/Ollama_DeepSeek-R1-RAG_Pipeline/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white)
![PyTorch](https://img.shields.io/badge/PyTorch-EE4C2C?logo=pytorch&logoColor=white)
![Ollama](https://img.shields.io/badge/Ollama-000000?logo=ollama&logoColor=white)
![LangChain](https://img.shields.io/badge/LangChain-1C3C3C?logo=langchain&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

A generative AI project built around DeepSeek-R1. It serves the model with Ollama, fine-tunes an 8B version with QLoRA, answers questions from documents with retrieval-augmented generation (RAG), and takes spoken questions through Whisper.

![The assistant answering a follow-up question](docs/screenshots/conversation.png)

## The four tasks

| Folder | What it does | Main tools |
|---|---|---|
| [Task01](Task01) | Web interface and API server for DeepSeek-R1 on Ollama, with streaming replies and multi-turn context | Node.js, Express, Ollama, Docker |
| [Task02](Task02/train.ipynb) | QLoRA fine-tuning of an 8B DeepSeek model on public clinical reasoning data | Unsloth, TRL, PyTorch |
| [Task03](Task03/rag_pipeline.ipynb) | Finds the right protocol in a vector store and answers from it, with sources | LangChain, ChromaDB, MiniLM |
| [Task04](Task04/speech_to_reasoning.ipynb) | Turns a spoken question into text and passes it to the model | Whisper, gTTS |
| [huggingface-space](huggingface-space) | Tasks 1, 3 and 4 in one app that runs on a Hugging Face GPU | Gradio, Transformers |

## How it fits together

```mermaid
flowchart LR
    V[Voice] -->|Whisper| Q[Question]
    T[Text] --> Q
    Q --> R[ChromaDB<br>finds matching documents]
    R --> P[Prompt with sources]
    Q --> P
    P --> D[DeepSeek-R1]
    D --> A[Reasoning and answer]
    F[Clinical reasoning data] -->|QLoRA| L[LoRA adapter for the 8B model]
```

## Run Task01

With Docker, which starts Ollama, fetches the model on the first run and opens the interface on http://localhost:8501:

```bash
docker compose up --build
```

Without Docker, using [Node.js 20+](https://nodejs.org) and [Ollama](https://ollama.com):

```bash
ollama pull deepseek-r1:1.5b
cd Task01
npm install
npm start
```

| Variable | Default | Purpose |
|---|---|---|
| `OLLAMA_MODEL` | `deepseek-r1:1.5b` | Any model you have pulled |
| `OLLAMA_URL` | `http://localhost:11434` | Where Ollama is running |
| `PORT` | `8501` | Port for the interface |

The server sends the whole conversation on every turn, streams tokens as they arrive, and separates the model's reasoning from its answer. It also validates requests, and says clearly when Ollama is offline or the model is missing. Run its tests with `npm test`.

![Start screen](docs/screenshots/start.png)

The replies in the screenshots are sample text that shows the interface.

## Run Tasks 02 to 04

Open a notebook with its Colab badge, choose a **T4 GPU**, then select **Runtime > Run all**. Package versions are in [requirements.txt](requirements.txt).

The notebooks are saved without outputs. Results will be added after the next full run.

## Problems solved

- **Training stopped with a batch size mismatch (1024 against 2048).** The model cut inputs at 512 tokens while TRL kept labels up to 1024. Both now share one limit, and longer examples are filtered out.
- **Replies came back without spaces.** Transformers 5 loaded the checkpoint with the wrong tokenizer class. The code now loads the right one.
- **RAG answers missed the medication.** Chunks of 150 characters cut the guideline in half. Chunks now hold a whole guideline.
- **The server could not reach Ollama from Docker.** `localhost` inside a container is the container itself. Compose now gives Ollama its own service address.

## Limits

This is an educational project. The clinical examples are invented or come from a public dataset, and nothing here is medical advice.

## Author

**Mudassir Khushik**: [GitHub](https://github.com/MudassirKhushik), [LinkedIn](https://www.linkedin.com/in/mudassir-khushik-453239308/)
