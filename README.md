# DeepSeek-R1: local chat, fine-tuning and RAG

[![CI](https://github.com/MudassirKhushik/Ollama_DeepSeek-R1-RAG_Pipeline/actions/workflows/ci.yml/badge.svg)](https://github.com/MudassirKhushik/Ollama_DeepSeek-R1-RAG_Pipeline/actions/workflows/ci.yml)

An internship project with two parts:

- **A private chat app.** DeepSeek-R1 (1.5B) runs on your own machine through Ollama, behind a Node.js proxy.
- **Three GPU notebooks.** They take an 8B DeepSeek model through QLoRA fine-tuning, retrieval-augmented generation (RAG) and speech input.

![A two-turn conversation in the chat interface](docs/screenshots/conversation.png)

## Architecture

```mermaid
flowchart LR
    B[Browser<br>keeps the conversation] -->|POST /api/chat| E[Express proxy<br>validates and forwards]
    E -->|full message history| O[Ollama<br>deepseek-r1:1.5b]
    O -->|token stream| E -->|token stream| B
```

## Run the chat app

**With Docker.** This starts Ollama, downloads the model on the first run, and starts the interface:

```bash
docker compose up --build
```

Open http://localhost:8501. The status on the left turns to "Ready" once the model has downloaded.

**Without Docker**, using [Node.js 20+](https://nodejs.org) and [Ollama](https://ollama.com):

```bash
ollama pull deepseek-r1:1.5b
cd chat-app
npm install
npm start
```

**Just the interface**, with scripted replies and no model: `npm install && npm run demo` inside `chat-app`.

| Variable | Default | Purpose |
|---|---|---|
| `OLLAMA_MODEL` | `deepseek-r1:1.5b` | Any model you have pulled |
| `OLLAMA_URL` | `http://localhost:11434` | Where Ollama is running |
| `PORT` | `8501` | Port for the interface |

### What it does

- Sends the whole conversation on every turn, so follow-up questions keep their context
- Streams tokens as they are generated, with a Stop button that also stops the model
- Separates the model's reasoning from its answer, and leaves the reasoning out of later turns to save context
- Reports whether Ollama is offline or the model has not been pulled
- Validates requests and escapes model output before showing it

Run the tests with `npm test`.

### Screenshots

The screenshots use demo mode, so the replies in them are scripted and not model output.

| Start | Reasoning opened |
|---|---|
| ![Empty chat with example questions](docs/screenshots/start.png) | ![Reasoning shown above the answer](docs/screenshots/reasoning.png) |

<img src="docs/screenshots/mobile.png" width="280" alt="The chat on a phone">

## Notebooks

Each one runs on a free Colab T4 with **Runtime > Run all**.

| Notebook | What it does | Main tools |
|---|---|---|
| [01 QLoRA fine-tuning](notebooks/01_qlora_finetune.ipynb) | Trains LoRA adapters on a 4-bit 8B model using public clinical reasoning data, then compares one held-out answer before and after | Unsloth, TRL, PyTorch |
| [02 RAG pipeline](notebooks/02_rag_pipeline.ipynb) | Retrieves from a small protocol library, checks retrieval separately, and answers with sources | LangChain, ChromaDB, MiniLM |
| [03 Speech to reasoning](notebooks/03_speech_to_reasoning.ipynb) | Transcribes spoken audio, measures word error rate, and passes the transcript to the model | Whisper, gTTS |

**Status:** the notebooks are saved without outputs. Results will be added here after the next full Colab run.

### Problems solved along the way

- **Training stopped with a batch size mismatch (1024 against 2048).** The model cut inputs at 512 tokens while TRL kept labels up to 1024. Both now share one limit, and longer examples are filtered out.
- **Replies came back without spaces.** Transformers 5 loaded the checkpoint with the wrong tokenizer class. The notebooks check that text survives a round trip, and reload the tokenizer if it does not.
- **RAG answers missed the medication.** Chunks of 150 characters cut the guideline in half. Chunks now hold a whole guideline.
- **The app could not reach Ollama from Docker.** `localhost` inside a container is the container itself. Compose now gives Ollama its own service address.

## Project structure

```
chat-app/            Express proxy, interface, tests, Dockerfile
notebooks/           Fine-tuning, RAG and speech notebooks
docs/screenshots/    Interface screenshots
docker-compose.yml   Ollama, model download and chat app
requirements.txt     Notebook dependencies
```

## Limits

This is an educational project. The clinical examples are invented or come from a public dataset, and nothing here is medical advice or suitable for real patients. Short training on a small sample demonstrates the method, not clinical accuracy.

## Author

**Mudassir Khushik** · [GitHub](https://github.com/MudassirKhushik) · [LinkedIn](https://www.linkedin.com/in/mudassir-khushik-453239308/)
