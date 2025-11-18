#!/usr/bin/env node
/**
 * MCP Server SSE Wrapper - v2.0
 * Expõe o MCP Server via HTTP/SSE para integração com n8n
 *
 * Melhorias:
 * - Retry logic com exponential backoff
 * - Cache TTL (Time-To-Live)
 * - Timeout configurável
 * - Validação de arguments
 * - Startup validation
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
// ===== CONFIGURATION =====
const PORT = parseInt(process.env.MCP_SSE_PORT || '3100');
const HOST = process.env.MCP_SSE_HOST || '0.0.0.0';
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3001';
const LOG_LEVEL = process.env.LOG_LEVEL || 'info';
const TOOL_EXECUTION_TIMEOUT = parseInt(process.env.TOOL_EXECUTION_TIMEOUT || '60000');
const CACHE_TTL_MINUTES = parseInt(process.env.CACHE_TTL_MINUTES || '5');
const MAX_RETRY_ATTEMPTS = parseInt(process.env.MAX_RETRY_ATTEMPTS || '3');
const INITIAL_RETRY_DELAY = parseInt(process.env.INITIAL_RETRY_DELAY || '1000');
const app = express();
// Middleware
app.use(cors());
app.use(express.json());
// ===== STATE =====
let cachedTools = [];
let cacheTimestamp = 0;
let mcpProcess = null;
let isInitializing = false;
// ===== UTILITIES =====
/**
 * Exponential backoff retry helper
 */
async function retryWithBackoff(fn, maxAttempts = MAX_RETRY_ATTEMPTS, initialDelay = INITIAL_RETRY_DELAY) {
    let lastError = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await fn();
        }
        catch (error) {
            lastError = error;
            if (attempt < maxAttempts) {
                const delay = initialDelay * Math.pow(2, attempt - 1);
                console.warn(`⚠️ Retry attempt ${attempt}/${maxAttempts} failed: ${error.message}. ` +
                    `Retrying in ${delay}ms...`);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
    }
    throw lastError || new Error('Max retry attempts exceeded');
}
/**
 * Check cache validity
 */
function isCacheValid() {
    if (cachedTools.length === 0)
        return false;
    const ageMinutes = (Date.now() - cacheTimestamp) / (1000 * 60);
    return ageMinutes < CACHE_TTL_MINUTES;
}
/**
 * Validate tool arguments against inputSchema
 */
function validateToolArguments(toolName, args) {
    const errors = [];
    const tool = cachedTools.find((t) => t.name === toolName);
    if (!tool) {
        return { valid: false, errors: [`Tool not found: ${toolName}`] };
    }
    if (!tool.inputSchema || tool.inputSchema.type !== 'object') {
        return { valid: true, errors: [] };
    }
    const schema = tool.inputSchema;
    const requiredFields = schema.required || [];
    const properties = schema.properties || {};
    // Check required fields
    for (const field of requiredFields) {
        if (!(field in args)) {
            errors.push(`Missing required field: ${field}`);
        }
    }
    // Validate property types
    for (const [key, value] of Object.entries(args)) {
        if (key in properties) {
            const propSchema = properties[key];
            if (propSchema.type && typeof value !== propSchema.type) {
                if (!(propSchema.type === 'number' && typeof value === 'string')) {
                    errors.push(`Invalid type for field '${key}': expected ${propSchema.type}, ` +
                        `got ${typeof value}`);
                }
            }
        }
    }
    return { valid: errors.length === 0, errors };
}
// ===== MCP SERVER MANAGEMENT =====
/**
 * Inicializa o MCP Server e obtém lista de tools com retry logic
 */
async function initializeMCPServer() {
    if (isInitializing) {
        console.log('⏳ MCP Server initialization already in progress...');
        return;
    }
    isInitializing = true;
    console.log('🚀 Inicializando MCP Server...');
    try {
        await retryWithBackoff(async () => {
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
                }, 10000);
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
                    const message = data.toString().trim();
                    if (message) {
                        console.error('MCP Server stderr:', message);
                    }
                });
                mcpProcess.on('error', (error) => {
                    clearTimeout(timeout);
                    reject(error);
                });
            });
            // Extract tools from response
            if (response && response.result && response.result.tools) {
                cachedTools = response.result.tools;
                cacheTimestamp = Date.now();
                console.log(`✅ Loaded ${cachedTools.length} tools from MCP Server`);
            }
            else {
                throw new Error('Invalid response from MCP Server');
            }
        });
    }
    catch (error) {
        isInitializing = false;
        console.error('❌ Failed to initialize MCP Server:', error.message);
        throw error;
    }
    isInitializing = false;
}
/**
 * Execute a tool via MCP Server with timeout
 */
async function executeTool(toolName, args) {
    // Validate arguments
    const validation = validateToolArguments(toolName, args);
    if (!validation.valid) {
        throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }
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
            reject(new Error(`Tool execution timeout after ${TOOL_EXECUTION_TIMEOUT}ms`));
        }, TOOL_EXECUTION_TIMEOUT);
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
/**
 * Refresh cache if TTL expired
 */
async function refreshCacheIfNeeded() {
    if (!isCacheValid()) {
        console.log('🔄 Cache TTL expired, refreshing tools...');
        await initializeMCPServer();
    }
}
// ===== HTTP ENDPOINTS =====
/**
 * SSE Endpoint - Envia lista de tools disponíveis via Server-Sent Events
 */
app.get('/sse', async (req, res) => {
    console.log('📡 SSE connection request from:', req.ip);
    try {
        await refreshCacheIfNeeded();
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('Access-Control-Allow-Origin', '*');
        // Send tools list
        const sseData = {
            type: 'tools',
            tools: cachedTools,
            count: cachedTools.length,
            timestamp: new Date().toISOString()
        };
        res.write(`data: ${JSON.stringify(sseData)}\n\n`);
        // Keep connection alive with heartbeat
        const heartbeat = setInterval(() => {
            res.write(`: heartbeat at ${new Date().toISOString()}\n\n`);
        }, 30000);
        req.on('close', () => {
            clearInterval(heartbeat);
            console.log('📡 SSE connection closed from:', req.ip);
        });
    }
    catch (error) {
        console.error('❌ SSE endpoint error:', error.message);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Tools List Endpoint (JSON)
 */
app.get('/tools', async (req, res) => {
    try {
        await refreshCacheIfNeeded();
        res.json({
            success: true,
            count: cachedTools.length,
            tools: cachedTools,
            cacheAgeMinutes: (Date.now() - cacheTimestamp) / (1000 * 60),
            cacheTTLMinutes: CACHE_TTL_MINUTES
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
/**
 * Execute Tool Endpoint
 */
app.post('/tool/:toolName', async (req, res) => {
    const { toolName } = req.params;
    const args = req.body || {};
    console.log(`🔧 Executing tool: ${toolName}`, JSON.stringify(args));
    try {
        await refreshCacheIfNeeded();
        const result = await executeTool(toolName, args);
        res.json({
            success: true,
            tool: toolName,
            result: result,
            executionTime: new Date().toISOString()
        });
    }
    catch (error) {
        console.error(`❌ Tool execution failed: ${toolName}`, error.message);
        res.status(500).json({
            success: false,
            error: error.message,
            tool: toolName,
            timestamp: new Date().toISOString()
        });
    }
});
/**
 * Health Check Endpoint
 */
app.get('/health', async (req, res) => {
    const cacheAgeMinutes = (Date.now() - cacheTimestamp) / (1000 * 60);
    const cacheValid = isCacheValid();
    res.json({
        status: mcpProcess ? 'healthy' : 'degraded',
        mcpServer: mcpProcess ? 'running' : 'stopped',
        toolsLoaded: cachedTools.length,
        cacheValid: cacheValid,
        cacheAgeMinutes: cacheAgeMinutes,
        cacheTTLMinutes: CACHE_TTL_MINUTES,
        backendUrl: BACKEND_URL,
        timestamp: new Date().toISOString()
    });
});
/**
 * Refresh Tools Endpoint
 */
app.post('/refresh', async (req, res) => {
    try {
        console.log('🔄 Manual refresh triggered');
        await initializeMCPServer();
        res.json({
            success: true,
            toolsLoaded: cachedTools.length,
            timestamp: new Date().toISOString()
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error.message,
            timestamp: new Date().toISOString()
        });
    }
});
/**
 * Info Endpoint
 */
app.get('/info', (req, res) => {
    res.json({
        name: 'MCP Server SSE Wrapper',
        version: '2.0.0',
        environment: {
            NODE_ENV: process.env.NODE_ENV,
            PORT,
            HOST,
            BACKEND_URL,
            LOG_LEVEL,
            TOOL_EXECUTION_TIMEOUT,
            CACHE_TTL_MINUTES,
            MAX_RETRY_ATTEMPTS
        },
        uptime: process.uptime(),
        memory: process.memoryUsage()
    });
});
// ===== VALIDATION & STARTUP =====
/**
 * Validate environment variables
 */
function validateEnvironment() {
    const required = ['BACKEND_URL'];
    const missing = required.filter(key => !process.env[key]);
    if (missing.length > 0) {
        throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
    }
    console.log('✅ Environment variables validated');
}
/**
 * Start the server
 */
async function startServer() {
    try {
        // Validate environment
        validateEnvironment();
        // Initialize MCP Server with retry
        await initializeMCPServer();
        // Start HTTP server
        app.listen(PORT, HOST, () => {
            console.log(`
╔════════════════════════════════════════════════════════════════╗
║          🌐 MCP Server SSE Wrapper v2.0 Started               ║
╠════════════════════════════════════════════════════════════════╣
║  Host:                   http://${HOST}:${PORT}                       ║
║  SSE Endpoint:           http://${HOST}:${PORT}/sse                   ║
║  Tools List:             http://${HOST}:${PORT}/tools                 ║
║  Tool Executor:          POST http://${HOST}:${PORT}/tool/:name      ║
║  Health Check:           http://${HOST}:${PORT}/health               ║
║  Info:                   http://${HOST}:${PORT}/info                 ║
╠════════════════════════════════════════════════════════════════╣
║  Tools Loaded:           ${cachedTools.length.toString().padEnd(48, ' ')}║
║  Cache TTL:              ${CACHE_TTL_MINUTES} minutes${' '.repeat(41)}║
║  Tool Timeout:           ${(TOOL_EXECUTION_TIMEOUT / 1000).toFixed(1)}s${' '.repeat(49)}║
║  Max Retries:            ${MAX_RETRY_ATTEMPTS}${' '.repeat(51)}║
║  Backend URL:            ${BACKEND_URL}${' '.repeat(50 - BACKEND_URL.length)}║
╠════════════════════════════════════════════════════════════════╣
║  🚀 Ready to serve N8N workflow!                               ║
╚════════════════════════════════════════════════════════════════╝
      `);
        });
    }
    catch (error) {
        console.error('❌ Failed to start MCP SSE Wrapper:', error.message);
        process.exit(1);
    }
}
// ===== GRACEFUL SHUTDOWN =====
process.on('SIGTERM', () => {
    console.log('⏹️  SIGTERM received, shutting down gracefully...');
    if (mcpProcess) {
        mcpProcess.kill();
    }
    process.exit(0);
});
process.on('SIGINT', () => {
    console.log('⏹️  SIGINT received, shutting down gracefully...');
    if (mcpProcess) {
        mcpProcess.kill();
    }
    process.exit(0);
});
// ===== START =====
startServer().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
});
//# sourceMappingURL=sse-wrapper.js.map