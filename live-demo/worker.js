import {
    AutoModelForCausalLM, AutoTokenizer, InterruptableStoppingCriteria, TextStreamer,
} from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';

const MODEL_ID = 'onnx-community/DeepSeek-R1-Distill-Qwen-1.5B-ONNX';
const stopper = new InterruptableStoppingCriteria();
let tokenizer, model;

async function load(dtype) {
    const files = {};
    const progress_callback = (p) => {
        if (p.status !== 'progress' || !p.total) return;
        files[p.file] = [p.loaded, p.total];
        const [done, total] = Object.values(files).reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
        // Ignore the small config files that arrive before the weights
        if (total > 5e7) postMessage({ type: 'progress', percent: Math.floor((done / total) * 100) });
    };
    tokenizer = await AutoTokenizer.from_pretrained(MODEL_ID, { progress_callback });
    model = await AutoModelForCausalLM.from_pretrained(MODEL_ID, { dtype, device: 'webgpu', progress_callback });
    postMessage({ type: 'ready' });
}

async function generate(messages) {
    stopper.reset();
    const prompt = tokenizer.apply_chat_template(messages, { add_generation_prompt: true, tokenize: false });
    // Some versions of the template already open the reasoning block, so the model never writes the tag itself
    if (prompt.trimEnd().endsWith('<think>')) postMessage({ type: 'text', text: '<think>' });
    const inputs = tokenizer(prompt, { add_special_tokens: false });
    const streamer = new TextStreamer(tokenizer, {
        skip_prompt: true, skip_special_tokens: true,
        callback_function: (text) => postMessage({ type: 'text', text }),
    });
    await model.generate({ ...inputs, max_new_tokens: 2048, do_sample: false, streamer, stopping_criteria: stopper });
    postMessage({ type: 'done' });
}

onmessage = async ({ data }) => {
    try {
        if (data.type === 'load') await load(data.dtype);
        if (data.type === 'generate') await generate(data.messages);
        if (data.type === 'stop') stopper.interrupt();
    } catch (error) {
        postMessage({ type: 'error', message: error?.message ?? String(error) });
    }
};
