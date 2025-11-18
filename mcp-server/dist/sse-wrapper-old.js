#!/usr/bin/env node
/**
 * MCP Server SSE Wrapper
 * Expõe o MCP Server via HTTP/SSE para integração com n8n
 */
import express from 'express';
import cors from 'cors';
import { spawn } from 'child_process';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
// Get __dirname equivalent for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config();
const app = express();
const PORT = parseInt(process.env.MCP_SSE_PORT || '3100');
const HOST = process.env.MCP_SSE_HOST || '0.0.0.0';
// Middleware
app.use(cors());
app.use(express.json());
// Cache das tools disponíveis
let cachedTools = [];
let mcpProcess = null;
/**
 * Inicializa o MCP Server e obtém lista de tools
 */
async function initializeMCPServer() {
    console.log('🚀 Inicializando MCP Server...');
    try {
        // Spawn MCP Server process
        mcpProcess = spawn('node', [join(__dirname, 'index.js')], {
            cwd: join(__dirname, '..'),
            stdio: ['pipe', 'pipe', 'pipe']
        });
        // Request tools list
        const listToolsRequest = {
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/list'
        };
        mcpProcess.stdin.write(JSON.stringify(listToolsRequest) + '\n');
        // Wait for response
        const response = await new Promise((resolve, reject) => {
            let buffer = '';
            const timeout = setTimeout(() => {
                reject(new Error('Timeout waiting for MCP Server response'));
            }, 5000);
            mcpProcess.stdout.on('data', (data) => {
                buffer += data.toString();
                try {
                    const lines = buffer.split('\n');
                    for (const line of lines) {
                        if (line.trim()) {
                            const parsed = JSON.parse(line);
                            if (parsed.id === 1) {
                                clearTimeout(timeout);
                                resolve(parsed);
                                buffer = '';
                                break;
                            }
                        }
                    }
                }
                catch (e) {
                    // Continue buffering
                }
            });
            mcpProcess.stderr.on('data', (data) => {
                console.error('MCP Server stderr:', data.toString());
            });
            mcpProcess.on('error', (error) => {
                clearTimeout(timeout);
                reject(error);
            });
        });
        // Extract tools from response
        if (response && response.result && response.result.tools) {
            cachedTools = response.result.tools;
            console.log(`✅ Loaded ${cachedTools.length} tools from MCP Server`);
        }
    }
    catch (error) {
        console.error('❌ Failed to initialize MCP Server:', error.message);
        throw error;
    }
}
/**
 * Execute a tool via MCP Server
 */
async function executeTool(toolName, args) {
    return new Promise((resolve, reject) => {
        const callToolRequest = {
            jsonrpc: '2.0',
            id: Date.now(),
            method: 'tools/call',
            params: {
                name: toolName,
                arguments: args
            }
        };
        if (!mcpProcess) {
            reject(new Error('MCP Server not initialized'));
            return;
        }
        let buffer = '';
        const requestId = callToolRequest.id;
        const timeout = setTimeout(() => {
            reject(new Error('Timeout executing tool'));
        }, 30000); // 30 seconds timeout
        const dataHandler = (data) => {
            buffer += data.toString();
            try {
                const lines = buffer.split('\n');
                for (const line of lines) {
                    if (line.trim()) {
                        const parsed = JSON.parse(line);
                        if (parsed.id === requestId) {
                            clearTimeout(timeout);
                            mcpProcess.stdout.off('data', dataHandler);
                            if (parsed.error) {
                                reject(new Error(parsed.error.message || 'Tool execution failed'));
                            }
                            else {
                                resolve(parsed.result);
                            }
                            buffer = '';
                            break;
                        }
                    }
                }
            }
            catch (e) {
                // Continue buffering
            }
        };
        mcpProcess.stdout.on('data', dataHandler);
        mcpProcess.stdin.write(JSON.stringify(callToolRequest) + '\n');
    });
}
// ===== ENDPOINTS =====
/**
 * SSE Endpoint - Envia lista de tools disponíveis
 */
app.get('/sse', (req, res) => {
    console.log('📡 SSE connection request from:', req.ip);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    // Send tools list
    const sseData = {
        type: 'tools',
        tools: cachedTools
    };
    res.write(`data: ${JSON.stringify(sseData)}\n\n`);
    // Keep connection alive with heartbeat
    const heartbeat = setInterval(() => {
        res.write(`: heartbeat\n\n`);
    }, 30000);
    req.on('close', () => {
        clearInterval(heartbeat);
        console.log('📡 SSE connection closed');
    });
});
/**
 * Tools List Endpoint (JSON)
 */
app.get('/tools', (req, res) => {
    res.json({
        success: true,
        count: cachedTools.length,
        tools: cachedTools
    });
});
/**
 * Execute Tool Endpoint
 */
app.post('/tool/:toolName', async (req, res) => {
    const { toolName } = req.params;
    const args = req.body || {};
    console.log(`🔧 Executing tool: ${toolName}`, args);
    try {
        const result = await executeTool(toolName, args);
        res.json({
            success: true,
            tool: toolName,
            result: result
        });
    }
    catch (error) {
        console.error(`❌ Tool execution failed: ${toolName}`, error.message);
        res.status(500).json({
            success: false,
            error: error.message,
            tool: toolName
        });
    }
});
/**
 * Health Check
 */
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        mcpServer: mcpProcess ? 'running' : 'stopped',
        toolsLoaded: cachedTools.length,
        timestamp: new Date().toISOString()
    });
});
/**
 * Refresh Tools (reload from MCP Server)
 */
app.post('/refresh', async (req, res) => {
    try {
        await initializeMCPServer();
        res.json({
            success: true,
            toolsLoaded: cachedTools.length
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
// ===== START SERVER =====
async function startServer() {
    try {
        // Initialize MCP Server
        await initializeMCPServer();
        // Start HTTP server
        app.listen(PORT, HOST, () => {
            console.log(`
╔════════════════════════════════════════════╗
║   🌐 MCP Server SSE Wrapper Started        ║
╠════════════════════════════════════════════╣
║   Host:        http://${HOST}:${PORT}          ║
║   SSE:         http://${HOST}:${PORT}/sse      ║
║   Tools:       http://${HOST}:${PORT}/tools    ║
║   Health:      http://${HOST}:${PORT}/health   ║
╠════════════════════════════════════════════╣
║   Tools Loaded: ${cachedTools.length}                          ║
║   MCP Server:   ${mcpProcess ? 'RUNNING' : 'STOPPED'}                 ║
╚════════════════════════════════════════════╝
      `);
        });
    }
    catch (error) {
        console.error('❌ Failed to start MCP SSE Wrapper:', error.message);
        process.exit(1);
    }
}
// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('⏹️  SIGTERM received, shutting down...');
    if (mcpProcess) {
        mcpProcess.kill();
    }
    process.exit(0);
});
process.on('SIGINT', () => {
    console.log('⏹️  SIGINT received, shutting down...');
    if (mcpProcess) {
        mcpProcess.kill();
    }
    process.exit(0);
});
// Start
startServer().catch(console.error);
//# sourceMappingURL=sse-wrapper-old.js.map