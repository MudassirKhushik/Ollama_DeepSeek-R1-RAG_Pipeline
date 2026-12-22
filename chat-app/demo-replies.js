// Scripted replies for DEMO_MODE. These are NOT model output; the interface says so on screen.
const REPLIES = [
    `<think>The person wants to know how the proxy works. I should name the two sides and say why the browser does not call Ollama directly.</think>The browser never talks to Ollama directly. It sends the conversation to the Express server, which checks it and forwards it to Ollama on port 11434.

**Why use a proxy**
- The model name and address stay on the server.
- Bad requests are rejected before they reach the model.
- Tokens stream back as they are generated.

\`\`\`js
const upstream = await fetch(\`\${ollamaUrl}/api/chat\`, {
  method: 'POST',
  body: JSON.stringify({ model, messages, stream: true }),
});
\`\`\``,
    `<think>"It" refers to the conversation from the previous turn, so I need the earlier context to answer.</think>The model itself remembers nothing between requests. The browser keeps the full message list and sends all of it each time, so a follow-up like yours is read together with the earlier turns.

Choosing **New chat** clears that list and starts fresh.`,
];

export async function demoReply(messages, res) {
    const turn = messages.filter((m) => m.role === 'user').length - 1;
    const words = REPLIES[turn % REPLIES.length].match(/\S+\s*/g);
    res.setHeader('Content-Type', 'application/x-ndjson');
    for (const content of words) {
        if (res.destroyed) return;
        res.write(JSON.stringify({ message: { role: 'assistant', content }, done: false }) + '\n');
        await new Promise((r) => setTimeout(r, 25));
    }
    res.end(JSON.stringify({ message: { role: 'assistant', content: '' }, done: true }) + '\n');
}
