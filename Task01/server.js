import express from 'express';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROLES = new Set(['system', 'user', 'assistant']);
const MAX_MESSAGES = 60;
const MAX_CHARS = 16000;

// Returns an error message, or null when the history is safe to forward.
export function validateMessages(messages) {
    if (!Array.isArray(messages) || messages.length === 0) return 'messages must be a non-empty array';
    if (messages.length > MAX_MESSAGES) return `messages is limited to ${MAX_MESSAGES} turns`;
    for (const m of messages) {
        if (!m || !ROLES.has(m.role) || typeof m.content !== 'string') return 'each message needs a valid role and text content';
        if (m.content.length > MAX_CHARS) return `each message is limited to ${MAX_CHARS} characters`;
    }
    return null;
}

export function createApp({ ollamaUrl, model }) {
    const app = express();
    app.disable('x-powered-by');
    app.use(express.json({ limit: '1mb' }));
    // Only the page itself is served, so server code is never exposed.
    app.get('/', (_req, res) => res.sendFile(path.join(HERE, 'index.html')));

    // Is Ollama running, and has the model been pulled?
    app.get('/api/health', async (_req, res) => {
        try {
            const r = await fetch(`${ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(3000) });
            const { models = [] } = await r.json();
            res.json({ status: models.some((m) => m.name === model) ? 'ready' : 'model-missing', model });
        } catch {
            res.json({ status: 'offline', model });
        }
    });

    // Streams Ollama's reply (newline-delimited JSON) straight to the browser.
    app.post('/api/chat', async (req, res) => {
        const problem = validateMessages(req.body?.messages);
        if (problem) return res.status(400).json({ error: problem });

        // If the user presses Stop or closes the tab, stop generating too.
        const abort = new AbortController();
        res.on('close', () => abort.abort());

        try {
            const upstream = await fetch(`${ollamaUrl}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model,
                    messages: req.body.messages.map(({ role, content }) => ({ role, content })),
                    stream: true,
                }),
                signal: abort.signal,
            });
            if (!upstream.ok) {
                const missing = upstream.status === 404;
                return res.status(502).json({
                    error: missing ? `Model not found. Run: ollama pull ${model}` : `Ollama returned status ${upstream.status}`,
                });
            }
            res.setHeader('Content-Type', 'application/x-ndjson');
            Readable.fromWeb(upstream.body).on('error', () => res.end()).pipe(res);
        } catch (error) {
            if (abort.signal.aborted) return;
            console.error('Ollama connection error:', error.message);
            res.status(503).json({ error: 'Ollama is not reachable. Start it with: ollama serve' });
        }
    });

    // Malformed JSON bodies
    app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: 'Invalid request' }));
    return app;
}

// Start only when run directly, so the tests can import createApp
if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
    const model = process.env.OLLAMA_MODEL || 'deepseek-r1:1.5b';
    const port = Number(process.env.PORT) || 8501;
    createApp({ ollamaUrl, model }).listen(port, () => console.log(`http://localhost:${port} using ${model} at ${ollamaUrl}`));
}
