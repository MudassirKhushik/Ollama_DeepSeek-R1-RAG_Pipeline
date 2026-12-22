// Starts the app with scripted replies, so the interface can be seen without Ollama.
process.env.DEMO_MODE = 'true';
await import('../server.js');
