import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const app = express();
const PORT = 8501; // Using Streamlit's standard port for compliance

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json());
// Serve the front-end web page files automatically
app.use(express.static(__dirname));

// API Endpoint to route chat prompts to Ollama
app.post('/api/chat', async (req, res) => {
    try {
        const { messages, model } = req.body;
        
        // Forward the payload directly to your local running Ollama instance
        const ollamaResponse = await fetch('http://localhost:11434/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: 'deepseek-r1:1.5b', // Change this to your pulled model name
                messages: messages,
                stream: false // Keeps the code simple and clean for Task 1
            })
        });

        const data = await ollamaResponse.json();
        res.json(data);
    } catch (error) {
        console.error("Ollama connection error:", error);
        res.status(500).json({ error: "Failed to connect to the local Ollama engine." });
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Node.js Workspace running at http://localhost:${PORT}`);
});
