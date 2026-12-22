import { splitThinking, toHtml } from './format.js';

const $ = (id) => document.getElementById(id);
const panel = $('messages'), input = $('input'), send = $('send');
const EXAMPLES = ['How does the backend proxy talk to Ollama?', 'Explain recursion with a small example', 'What is 4-bit quantization?'];
const STATUS = {
    ready: 'Ready', demo: 'Demo mode, scripted replies',
    'model-missing': 'Model not pulled yet', offline: 'Ollama is not running',
};

let history = [];      // The full conversation, sent on every turn so the model keeps context
let controller = null; // Set while a reply is streaming

function updateContext() {
    const n = history.filter((m) => m.role === 'user').length;
    $('context').textContent = n ? `${n} ${n === 1 ? 'turn' : 'turns'} remembered` : 'Empty';
}

function bubble(className) {
    const div = document.createElement('div');
    div.className = `msg ${className}`;
    panel.append(div);
    return div;
}

function showEmpty() {
    panel.innerHTML = '<div class="empty"><div><h2>Start a conversation</h2><p>Follow-up questions keep the earlier context.</p></div></div>';
    for (const text of EXAMPLES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        b.onclick = () => ask(text);
        panel.querySelector('.empty > div').append(b);
    }
}

function renderReply(div, text, thinkingField, done) {
    const inline = splitThinking(text);
    const thinking = thinkingField || inline.thinking;
    const open = div.querySelector('details')?.open ?? false;
    div.innerHTML = (thinking ? '<details><summary></summary><div></div></details>' : '') + toHtml(inline.answer);
    if (thinking) {
        div.querySelector('details').open = open;
        div.querySelector('summary').textContent = inline.answer || done ? 'Show reasoning' : 'Reasoning in progress';
        div.querySelector('details div').textContent = thinking;
    } else if (!inline.answer && !done) div.textContent = 'Waiting for the model';
    panel.scrollTop = panel.scrollHeight;
}

async function ask(text) {
    if (controller || !text.trim()) return;
    if (!history.length) panel.innerHTML = '';
    history.push({ role: 'user', content: text });
    bubble('user').textContent = text;
    const reply = bubble('assistant');
    let content = '', thinking = '';
    const mine = controller = new AbortController();
    send.textContent = 'Stop';
    renderReply(reply, '', '', false);

    try {
        const res = await fetch('/api/chat', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ messages: history }), signal: mine.signal,
        });
        if (!res.ok) throw new Error((await res.json()).error);
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += value;
            const lines = buffer.split('\n');
            buffer = lines.pop();
            for (const line of lines.filter(Boolean)) {
                const chunk = JSON.parse(line);
                if (chunk.error) throw new Error(chunk.error);
                content += chunk.message?.content ?? '';
                thinking += chunk.message?.thinking ?? ''; // Newer Ollama versions send reasoning separately
            }
            renderReply(reply, content, thinking, false);
        }
    } catch (error) {
        if (error.name !== 'AbortError') {
            reply.className = 'msg error';
            reply.textContent = error.message || 'The server did not answer. Check that it is running.';
            content = '';
        }
    }
    if (controller !== mine) return; // New chat was pressed meanwhile
    controller = null;
    send.textContent = 'Send';
    const { answer } = splitThinking(content);
    if (answer) {
        renderReply(reply, content, thinking, true);
        history.push({ role: 'assistant', content: answer }); // Reasoning is left out to save context
    } else {
        history.pop(); // A failed or stopped turn is not remembered
        if (!reply.classList.contains('error')) reply.textContent = 'Stopped before an answer.';
    }
    updateContext();
}

$('form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (controller) return controller.abort();
    const text = input.value.trim();
    input.value = ''; input.style.height = '';
    ask(text);
});
input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!controller) $('form').requestSubmit(); }
});
input.addEventListener('input', () => { input.style.height = ''; input.style.height = `${input.scrollHeight}px`; });
$('reset').addEventListener('click', () => {
    controller?.abort(); controller = null; history = [];
    send.textContent = 'Send'; updateContext(); showEmpty(); input.focus();
});

async function checkHealth() {
    try {
        const { status, model } = await (await fetch('/api/health')).json();
        $('model').textContent = model;
        $('status').textContent = STATUS[status];
        $('status').dataset.state = status;
    } catch { $('status').textContent = 'Server not reachable'; $('status').dataset.state = 'offline'; }
}
showEmpty(); checkHealth(); setInterval(checkHealth, 15000);
