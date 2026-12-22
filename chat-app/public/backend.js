// Talks to the Express proxy, which forwards to Ollama.
// live-demo/backend.js has the same exports, and runs the model inside the browser instead.
export const note = 'Follow-up questions keep the earlier context.';
export const privacy = 'Prompts and replies stay on this machine.';

const STATUS = {
    ready: 'Ready', demo: 'Demo mode, scripted replies',
    'model-missing': 'Model not pulled yet', offline: 'Ollama is not running',
};

export function watchStatus(show) {
    const check = async () => {
        try {
            const { status, model } = await (await fetch('/api/health')).json();
            show({ state: status, text: STATUS[status], model });
        } catch { show({ state: 'offline', text: 'Server not reachable' }); }
    };
    check();
    setInterval(check, 15000);
}

// Calls onDelta(content, thinking) for each piece of the reply.
export async function stream(messages, signal, onDelta) {
    const res = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }), signal,
    });
    if (!res.ok) throw new Error((await res.json()).error);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        buffer += value;
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines.filter(Boolean)) {
            const chunk = JSON.parse(line);
            if (chunk.error) throw new Error(chunk.error);
            onDelta(chunk.message?.content ?? '', chunk.message?.thinking ?? ''); // Newer Ollama versions send reasoning separately
        }
    }
}
