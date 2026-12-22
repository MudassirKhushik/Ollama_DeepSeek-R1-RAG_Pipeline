import { splitThinking, toHtml } from './format.js';
import { note, privacy, stream, watchStatus } from './backend.js';

const $ = (id) => document.getElementById(id);
const panel = $('messages'), input = $('input'), send = $('send');
const EXAMPLES = ['How does the backend proxy talk to Ollama?', 'Explain recursion with a small example', 'What is 4-bit quantization?'];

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
    panel.innerHTML = '<div class="empty"><div><h2>Start a conversation</h2><p></p></div></div>';
    panel.querySelector('p').textContent = note;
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
        await stream(history, mine.signal, (text, reasoning) => {
            content += text;
            thinking += reasoning;
            if (controller === mine) renderReply(reply, content, thinking, false);
        });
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

$('privacy').textContent = privacy;
watchStatus(({ state, text, model }) => {
    if (model) $('model').textContent = model;
    $('status').textContent = text;
    $('status').dataset.state = state;
});
showEmpty();
