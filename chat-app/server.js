import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const config = {
    ollamaUrl: process.env.OLLAMA_URL || 'http://localhost:11434',
    model: process.env.OLLAMA_MODEL || 'deepseek-r1:1.5b',
    demo: process.env.DEMO_MODE === 'true',
    publicDir: path.join(path.dirname(fileURLToPath(import.meta.url)), 'public'),
};
const port = Number(process.env.PORT) || 8501;

createApp(config).listen(port, () => {
    console.log(`Chat interface: http://localhost:${port}`);
    console.log(config.demo ? 'Demo mode: replies are scripted' : `Model: ${config.model} at ${config.ollamaUrl}`);
});
