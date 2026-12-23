"""DeepSeek AI Assistant: chat, retrieval-augmented answers and speech input on Hugging Face ZeroGPU."""
import os
from threading import Thread

import spaces  # must be imported before torch
import chromadb
import gradio as gr
import numpy as np
import torch
from scipy.signal import resample_poly
from sentence_transformers import SentenceTransformer
from transformers import AutoModelForCausalLM, PreTrainedTokenizerFast, TextIteratorStreamer, pipeline

# The Hugging Face release of the model that Ollama serves as deepseek-r1:1.5b
MODEL_ID = os.getenv("MODEL_ID", "deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B")
REPO = "https://github.com/MudassirKhushik/Ollama_DeepSeek-R1-RAG_Pipeline"

# With Transformers 5, AutoTokenizer picks a class that drops the spaces for this model, so load tokenizer.json directly
tokenizer = PreTrainedTokenizerFast.from_pretrained(MODEL_ID, model_input_names=["input_ids", "attention_mask"])
model = AutoModelForCausalLM.from_pretrained(MODEL_ID, dtype=torch.bfloat16).to("cuda")
listener = pipeline("automatic-speech-recognition", model="openai/whisper-base", device="cuda")

# Invented protocols, the same ones as Task03
PROTOCOLS = {
    "Protocol 402, classification": "Protocol 402 classification: a patient with fasting plasma glucose above 126 mg/dL on two separate tests is placed on the Type 2 diabetes pathway.",
    "Protocol 402, treatment": "Protocol 402 treatment: first-line care combines lifestyle counselling with a standard metformin prescription, unless metformin is contraindicated.",
    "Protocol 403, classification": "Protocol 403 classification: a hypertensive crisis is a systolic pressure above 180 mmHg or a diastolic pressure above 120 mmHg, and needs immediate escalation to the emergency team.",
}
embedder = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
library = chromadb.EphemeralClient().get_or_create_collection("protocols", metadata={"hnsw:space": "cosine"})
library.upsert(
    ids=list(PROTOCOLS),
    documents=list(PROTOCOLS.values()),
    embeddings=embedder.encode(list(PROTOCOLS.values())).tolist(),
)


def split_thinking(text):
    """DeepSeek-R1 reasons first, then writes </think> and the answer."""
    reasoning, closed, answer = text.replace("<think>", "").partition("</think>")
    return (reasoning.strip(), answer.strip()) if closed else (reasoning.strip(), "")


def generate(messages):
    """Yields (reasoning, answer) while the model writes. Call it only from a @spaces.GPU function."""
    inputs = tokenizer.apply_chat_template(
        messages, add_generation_prompt=True, return_tensors="pt", return_dict=True
    ).to("cuda")
    streamer = TextIteratorStreamer(tokenizer, skip_prompt=True, skip_special_tokens=True)
    Thread(target=model.generate, kwargs=dict(
        **inputs, streamer=streamer, max_new_tokens=1536, do_sample=True, temperature=0.6, top_p=0.95,
    )).start()
    text = ""
    for piece in streamer:
        text += piece
        yield split_thinking(text)
    reasoning, answer = split_thinking(text)
    if not answer:
        yield reasoning, "The model ran out of space before it answered. Try a shorter question."


def plain(content):
    """Gradio may pass message content as a string or as a list of parts."""
    if isinstance(content, str):
        return content
    return "".join(p if isinstance(p, str) else p.get("text", "") for p in content or [])


@spaces.GPU(duration=60)
def chat(message, history):
    # Earlier reasoning is left out, so the context holds only questions and answers
    past = [{"role": m["role"], "content": plain(m["content"])} for m in history if not (m.get("metadata") or {}).get("title")]
    for reasoning, answer in generate(past[-12:] + [{"role": "user", "content": message}]):
        done = bool(answer)
        reply = [gr.ChatMessage(role="assistant", content=reasoning or "Thinking", metadata={"title": "Reasoning", "status": "done" if done else "pending"})]
        yield reply + ([gr.ChatMessage(role="assistant", content=answer)] if done else [])


def retrieve(question, k=2):
    found = library.query(query_embeddings=embedder.encode([question]).tolist(), n_results=k)
    return list(zip(found["ids"][0], found["documents"][0], found["distances"][0]))


@spaces.GPU(duration=60)
def ask_protocols(question):
    if not question.strip():
        raise gr.Error("Type a question first.")
    found = retrieve(question)
    sources = "\n\n".join(f"**{name}** (similarity {1 - distance:.2f})\n\n{text}" for name, text, distance in found)
    context = "\n".join(f"[{name}] {text}" for name, text, _ in found)
    prompt = (
        "Answer the question using only the context. Name the source you used. "
        "If the context does not contain the answer, reply exactly: Not in the protocol library.\n\n"
        f"Context:\n{context}\n\nQuestion: {question}"
    )
    for reasoning, answer in generate([{"role": "user", "content": prompt}]):
        yield answer or "Reading the sources", sources, reasoning


@spaces.GPU(duration=60)
def ask_by_voice(audio):
    if audio is None:
        raise gr.Error("Record or upload a question first.")
    rate, samples = audio
    samples = np.asarray(samples)
    if np.issubdtype(samples.dtype, np.integer):
        samples = samples / np.iinfo(samples.dtype).max
    if samples.ndim > 1:
        samples = samples.mean(axis=1)
    samples = resample_poly(samples, 16000, rate).astype(np.float32)[: 30 * 16000]  # Whisper reads 30 seconds
    question = listener({"raw": samples, "sampling_rate": 16000})["text"].strip()
    if not question:
        raise gr.Error("No speech was heard in that recording.")
    for reasoning, answer in generate([{"role": "user", "content": question}]):
        yield question, answer or "Thinking", reasoning


with gr.Blocks(title="DeepSeek AI Assistant") as demo:
    gr.Markdown(
        "# DeepSeek AI Assistant\n"
        f"DeepSeek-R1 with document retrieval and speech input. [Source code on GitHub]({REPO})\n\n"
        "Educational demo by Mudassir Khushik. The protocols are invented, and nothing here is medical advice."
    )
    with gr.Tab("Chat"):
        gr.ChatInterface(chat, examples=["Explain recursion with a small example", "What is 4-bit quantization?", "Why does a model need retrieval?"], cache_examples=False)
    with gr.Tab("Ask the documents"):
        question = gr.Textbox(label="Question", value="What is the first-line treatment under Protocol 402?")
        ask = gr.Button("Search and answer", variant="primary")
        answer = gr.Markdown(label="Answer", container=True, show_label=True)
        sources = gr.Markdown(label="Retrieved from the library", container=True, show_label=True)
        with gr.Accordion("Reasoning", open=False):
            why = gr.Markdown()
        gr.Examples(["When does high blood pressure count as a crisis?", "What is the recommended dose of ibuprofen?"], question)
        gr.on([ask.click, question.submit], ask_protocols, question, [answer, sources, why])
    with gr.Tab("Speak"):
        audio = gr.Audio(sources=["microphone", "upload"], type="numpy", label="Your question, up to 30 seconds")
        talk = gr.Button("Transcribe and answer", variant="primary")
        heard = gr.Textbox(label="What Whisper heard", interactive=False)
        spoken = gr.Markdown(label="Answer", container=True, show_label=True)
        with gr.Accordion("Reasoning", open=False):
            spoken_why = gr.Markdown()
        talk.click(ask_by_voice, audio, [heard, spoken, spoken_why])

if __name__ == "__main__":
    demo.launch(theme=gr.themes.Soft(primary_hue="orange", neutral_hue="stone"))
