const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// DeepSeek-R1 writes its reasoning inside <think> tags before the answer.
export function splitThinking(text) {
    const start = text.indexOf('<think>');
    if (start === -1) return { thinking: '', answer: text };
    const end = text.indexOf('</think>', start);
    if (end === -1) return { thinking: text.slice(start + 7).trim(), answer: '' };
    return { thinking: text.slice(start + 7, end).trim(), answer: (text.slice(0, start) + text.slice(end + 8)).trim() };
}

// A small Markdown subset. Everything is escaped first, so model output can never inject HTML.
export function toHtml(text) {
    return text.split(/(```[\s\S]*?(?:```|$))/).map((part) => {
        if (part.startsWith('```')) return `<pre><code>${esc(part.replace(/^```[^\n]*\n?/, '').replace(/```$/, '').trimEnd())}</code></pre>`;
        const inline = esc(part).replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
        let html = '', para = [], list = [];
        const flush = () => {
            if (para.length) html += `<p>${para.join('<br>')}</p>`;
            if (list.length) html += `<ul>${list.map((l) => `<li>${l}</li>`).join('')}</ul>`;
            para = []; list = [];
        };
        for (const line of inline.split('\n')) {
            const item = line.match(/^\s*[-*]\s+(.*)/);
            if (item) { if (para.length) flush(); list.push(item[1]); }
            else if (!line.trim()) flush();
            else { if (list.length) flush(); para.push(line); }
        }
        flush();
        return html;
    }).join('');
}
