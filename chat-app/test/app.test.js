import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp, validateMessages } from '../app.js';
import { splitThinking, toHtml } from '../public/format.js';

const listen = (handler) => new Promise((ok) => {
    const s = http.createServer(handler).listen(0, () => ok({ url: `http://localhost:${s.address().port}`, close: () => { s.closeAllConnections(); s.close(); } }));
});
const post = (url, body) => fetch(`${url}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const user = (content) => ({ role: 'user', content });

test('rejects bad histories', () => {
    assert.ok(validateMessages(undefined));
    assert.ok(validateMessages([]));
    assert.ok(validateMessages([{ role: 'hacker', content: 'x' }]));
    assert.equal(validateMessages([user('hi')]), null);
});

test('forwards the whole conversation to Ollama and streams the reply back', async () => {
    let seen;
    const ollama = await listen(async (req, res) => {
        let raw = ''; for await (const c of req) raw += c;
        seen = JSON.parse(raw);
        res.write('{"message":{"content":"Hel"}}\n'); res.end('{"message":{"content":"lo"},"done":true}\n');
    });
    const app = await listen(createApp({ ollamaUrl: ollama.url, model: 'deepseek-r1:1.5b', publicDir: 'public' }));
    const messages = [user('My name is Ali'), { role: 'assistant', content: 'Hi Ali' }, user('What is my name?')];
    const text = await (await post(app.url, { messages, model: 'other' })).text();
    app.close(); ollama.close();
    assert.deepEqual(seen, { model: 'deepseek-r1:1.5b', messages, stream: true });
    assert.equal(text.trim().split('\n').map((l) => JSON.parse(l).message.content).join(''), 'Hello');
});

test('explains when Ollama is offline or the model is missing', async () => {
    const off = await listen(createApp({ ollamaUrl: 'http://localhost:1', model: 'm', publicDir: 'public' }));
    assert.equal((await post(off.url, { messages: [user('hi')] })).status, 503);
    assert.equal((await (await fetch(`${off.url}/api/health`)).json()).status, 'offline');
    off.close();
    const ollama = await listen((_q, r) => { r.statusCode = 404; r.end('{}'); });
    const app = await listen(createApp({ ollamaUrl: ollama.url, model: 'm', publicDir: 'public' }));
    assert.match((await (await post(app.url, { messages: [user('hi')] })).json()).error, /ollama pull m/);
    app.close(); ollama.close();
});

test('does not serve server files', async () => {
    const app = await listen(createApp({ ollamaUrl: 'http://localhost:1', model: 'm', publicDir: 'public' }));
    assert.equal((await fetch(`${app.url}/package.json`)).status, 404);
    assert.equal((await fetch(`${app.url}/`)).status, 200);
    app.close();
});

test('separates reasoning from the answer and escapes HTML', () => {
    assert.deepEqual(splitThinking('<think>why</think>Yes'), { thinking: 'why', answer: 'Yes' });
    assert.deepEqual(splitThinking('<think>still going'), { thinking: 'still going', answer: '' });
    assert.ok(!toHtml('<img src=x onerror=alert(1)>').includes('<img'));
    assert.equal(toHtml('**a**\n- b'), '<p><strong>a</strong></p><ul><li>b</li></ul>');
});
