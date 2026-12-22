// Runs DeepSeek-R1 1.5B in the visitor's own browser with WebGPU. No server is involved.
export const note = 'The model runs in this browser tab. Your first message downloads it once, about 1.3 GB, so use Wi-Fi and a laptop or desktop.';
export const privacy = 'Prompts and replies never leave this browser.';

const MODEL = 'DeepSeek-R1-Distill-Qwen-1.5B';
let show = () => {}, worker = null, loaded = null, halfPrecision = false;

export async function watchStatus(callback) {
    show = (state, text) => callback({ state, text, model: MODEL });
    const adapter = await navigator.gpu?.requestAdapter().catch(() => null);
    halfPrecision = Boolean(adapter?.features.has('shader-f16'));
    if (adapter) show('checking', 'Model loads on your first message');
    else show('offline', 'This browser has no WebGPU');
}

function load() {
    return loaded ??= new Promise((resolve, reject) => {
        const fail = (message) => { loaded = null; worker?.terminate(); show('offline', 'Model did not load'); reject(new Error(message)); };
        if (!navigator.gpu) return fail('This browser cannot run the model. Open this page in Chrome or Edge on a laptop or desktop.');
        worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
        worker.onerror = () => fail('The model could not start. Check your connection and try again.');
        worker.onmessage = ({ data }) => {
            if (data.type === 'progress') show('checking', data.percent < 100 ? `Downloading model, ${data.percent}%` : 'Starting the model');
            if (data.type === 'error') fail(`The model could not load: ${data.message}`);
            if (data.type === 'ready') { show('ready', 'Ready'); resolve(); }
        };
        show('checking', 'Downloading model');
        worker.postMessage({ type: 'load', dtype: halfPrecision ? 'q4f16' : 'q4' });
    });
}

export async function stream(messages, signal, onDelta) {
    await load();
    signal.throwIfAborted();
    show('ready', 'Writing a reply');
    await new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => worker.postMessage({ type: 'stop' }), { once: true });
        worker.onmessage = ({ data }) => {
            if (data.type === 'text') onDelta(data.text, '');
            if (data.type === 'done') resolve();
            if (data.type === 'error') reject(new Error(data.message));
        };
        worker.postMessage({ type: 'generate', messages });
    }).finally(() => show('ready', 'Ready'));
}
