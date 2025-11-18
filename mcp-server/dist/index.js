#!/usr/bin/env node
/**
 * Nereidas Sentinela MCP Server
 *
 * Provides 27 tools for monitoring dashboards and ML predictions:
 * - 8 Executive Dashboard tools
 * - 6 Operational Dashboard tools
 * - 6 Predictive Dashboard tools
 * - 7 Metrics Rollup tools
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema, } from "@modelcontextprotocol/sdk/types.js";
import axios from "axios";
import dotenv from "dotenv";
// Load environment variables
dotenv.config();
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:3001";
const API_TIMEOUT = parseInt(process.env.API_TIMEOUT || "10000");
/**
 * API Client configurado para o backend Express
 */
class DashboardAPIClient {
    client;
    constructor(baseURL) {
        this.client = axios.create({
            baseURL,
            timeout: API_TIMEOUT,
            headers: {
                "Content-Type": "application/json",
            },
        });
        // Interceptor para logging (opcional)
        this.client.interceptors.response.use((response) => response, (error) => {
            console.error(`API Error: ${error.message}`);
            throw error;
        });
    }
    async get(endpoint, params) {
        const response = await this.client.get(endpoint, { params });
        return response.data;
    }
    async post(endpoint, data) {
        const response = await this.client.post(endpoint, data);
        return response.data;
    }
}
/**
 * Definição de todas as 27 ferramentas
 */
const TOOLS = [
    // ===== DASHBOARD OFICIAL (8 tools) =====
    {
        name: "get_events_timeline",
        description: "Dashboard Oficial - Obtém timeline de eventos processados ao longo do tempo. Retorna distribuição por severidade e fonte.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    description: "Intervalo de tempo (ex: '24 HOUR', '7 DAY')",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_incidents_by_severity",
        description: "Dashboard Oficial - Obtém incidentes agrupados por severidade (critical/high/medium/low). Retorna total de incidentes ativos e resolvidos.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    description: "Intervalo de tempo",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_active_incidents",
        description: "Dashboard Oficial - Obtém lista de incidentes ativos no momento. Retorna incidentes não resolvidos ordenados por severidade.",
        inputSchema: {
            type: "object",
            properties: {},
        },
    },
    {
        name: "get_top_hosts",
        description: "Dashboard Oficial - Obtém top hosts por atividade. Retorna hosts com maior volume de eventos e eventos críticos.",
        inputSchema: {
            type: "object",
            properties: {
                limit: {
                    type: "number",
                    description: "Número de hosts a retornar",
                    default: 10,
                },
                timeRange: {
                    type: "string",
                    description: "Intervalo de tempo",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_ml_prediction_accuracy",
        description: "Dashboard Oficial - Obtém acurácia das predições ML. Retorna taxa de acurácia, total de predições e predições validadas.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    description: "Intervalo de tempo",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_proactive_incidents",
        description: "Dashboard Oficial - Obtém taxa de incidentes proativos. Retorna quantidade e porcentagem de incidentes antecipados por ML.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    description: "Intervalo de tempo",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_predictions_timeline",
        description: "Dashboard Oficial - Obtém timeline de predições ML geradas. Retorna evolução de predições ao longo do tempo.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    description: "Intervalo de tempo",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_incident_trends",
        description: "Dashboard Oficial - Obtém tendências de incidentes por tipo/categoria. Retorna evolução e padrões de incidentes.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    description: "Intervalo de tempo",
                    default: "7 DAY",
                },
            },
        },
    },
    // ===== DASHBOARD OPERACIONAL (6 tools) =====
    {
        name: "get_event_processing_rate",
        description: "Dashboard Operacional - Obtém taxa de processamento de eventos por minuto. Retorna throughput do sistema.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_prediction_performance_by_type",
        description: "Dashboard Operacional - Obtém performance de predições por tipo (CPU Spike, Memory Leak, etc). Retorna acurácia por tipo.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_top_hosts_by_predictions",
        description: "Dashboard Operacional - Obtém top hosts por volume de predições. Retorna hosts com mais predições geradas.",
        inputSchema: {
            type: "object",
            properties: {
                limit: {
                    type: "number",
                    default: 10,
                },
                timeRange: {
                    type: "string",
                    default: "1 HOUR",
                },
            },
        },
    },
    {
        name: "get_incident_creation_rate",
        description: "Dashboard Operacional - Obtém taxa de criação de incidentes por minuto. Retorna velocidade de criação de tickets.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    default: "1 HOUR",
                },
            },
        },
    },
    {
        name: "get_flapping_activity",
        description: "Dashboard Operacional - Obtém atividade de detecção de flapping. Retorna hosts/serviços com comportamento oscilante.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "detect_flapping_realtime",
        description: "Dashboard Operacional - NOVA FEATURE - Detecta flapping em tempo real usando análise ClickHouse. Retorna hosts oscilantes agora.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    description: "Janela de análise",
                    default: "1 HOUR",
                },
            },
        },
    },
    // ===== DASHBOARD PREDITIVO (6 tools) =====
    {
        name: "get_predictions_by_severity",
        description: "Dashboard Preditivo - Obtém predições por severidade (critical/high/medium/low). Retorna distribuição por criticidade.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_confidence_trend",
        description: "Dashboard Preditivo - Obtém tendência de confiança das predições. Retorna evolução da confiança média dos modelos ML.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_proactive_incident_timeline",
        description: "Dashboard Preditivo - Obtém timeline de incidentes proativos criados. Retorna evolução de incidentes antecipados.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_predictions_by_model",
        description: "Dashboard Preditivo - Obtém predições por modelo ML (LSTM, Random Forest, XGBoost). Retorna performance por modelo.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_model_performance_detailed",
        description: "Dashboard Preditivo - NOVA FEATURE - Obtém métricas ML detalhadas (precision, recall, F1, MAE, RMSE) por modelo e versão.",
        inputSchema: {
            type: "object",
            properties: {
                modelVersion: {
                    type: "string",
                    description: "Versão específica do modelo (opcional)",
                },
                timeRange: {
                    type: "string",
                    default: "7 DAY",
                },
            },
        },
    },
    {
        name: "get_ab_experiment_results",
        description: "Dashboard Preditivo - NOVA FEATURE - Obtém resultados de experimentos A/B. Retorna comparação de variantes e significância.",
        inputSchema: {
            type: "object",
            properties: {
                experimentId: {
                    type: "string",
                    description: "ID do experimento",
                    default: "exp_001",
                },
            },
        },
    },
    // ===== DASHBOARD METRICS ROLLUP (7 tools) =====
    {
        name: "get_hourly_rollup_count",
        description: "Dashboard Metrics Rollup - Obtém contagem de registros de rollup horário. Retorna total de agregações processadas.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_daily_rollup_count",
        description: "Dashboard Metrics Rollup - Obtém contagem de registros de rollup diário. Retorna total de agregações diárias.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    default: "7 DAY",
                },
            },
        },
    },
    {
        name: "get_rollup_generation_rate",
        description: "Dashboard Metrics Rollup - Obtém taxa de geração de rollups. Retorna velocidade de processamento de agregações.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    default: "24 HOUR",
                },
                type: {
                    type: "string",
                    description: "Tipo de rollup: 'hourly' ou 'daily'",
                    default: "hourly",
                },
            },
        },
    },
    {
        name: "get_top_hosts_by_rollup",
        description: "Dashboard Metrics Rollup - Obtém top hosts por volume de rollup. Retorna hosts com maior quantidade de métricas agregadas.",
        inputSchema: {
            type: "object",
            properties: {
                limit: {
                    type: "number",
                    default: 10,
                },
                timeRange: {
                    type: "string",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_top_metrics_by_rollup",
        description: "Dashboard Metrics Rollup - Obtém top métricas por volume. Retorna métricas mais coletadas e agregadas.",
        inputSchema: {
            type: "object",
            properties: {
                limit: {
                    type: "number",
                    default: 10,
                },
                timeRange: {
                    type: "string",
                    default: "24 HOUR",
                },
            },
        },
    },
    {
        name: "get_metrics_hourly_rollup_detailed",
        description: "Dashboard Metrics Rollup - NOVA FEATURE - Obtém estatísticas detalhadas (avg, std, p50, p95, min, max). Retorna análise completa.",
        inputSchema: {
            type: "object",
            properties: {
                hostId: {
                    type: "string",
                    description: "Filtrar por host (opcional)",
                },
                metric: {
                    type: "string",
                    description: "Filtrar por métrica (opcional)",
                },
                hours: {
                    type: "number",
                    description: "Horas para análise",
                    default: 24,
                },
            },
        },
    },
    {
        name: "get_hourly_rollup_stats",
        description: "Dashboard Metrics Rollup - NOVA FEATURE - Obtém estatísticas agregadas de rollups. Retorna insights de compressão e qualidade.",
        inputSchema: {
            type: "object",
            properties: {
                timeRange: {
                    type: "string",
                    default: "24 HOUR",
                },
            },
        },
    },
];
/**
 * Mapeamento de tool names para endpoints da API
 */
const ENDPOINT_MAP = {
    // Dashboard Oficial
    get_events_timeline: { method: "GET", path: "/api/dashboard/timeline" },
    get_incidents_by_severity: { method: "GET", path: "/api/dashboard/incidents" },
    get_active_incidents: { method: "GET", path: "/api/dashboard/incidents/active" },
    get_top_hosts: { method: "GET", path: "/api/dashboard/hosts/top" },
    get_ml_prediction_accuracy: { method: "GET", path: "/api/dashboard/predictions/accuracy" },
    get_proactive_incidents: { method: "GET", path: "/api/dashboard/incidents/proactive" },
    get_predictions_timeline: { method: "GET", path: "/api/dashboard/predictions/timeline" },
    get_incident_trends: { method: "GET", path: "/api/dashboard/incidents/trends" },
    // Dashboard Operacional
    get_event_processing_rate: { method: "GET", path: "/api/dashboard/events/processing-rate" },
    get_prediction_performance_by_type: { method: "GET", path: "/api/dashboard/predictions/performance-by-type" },
    get_top_hosts_by_predictions: { method: "GET", path: "/api/dashboard/hosts/top-by-predictions" },
    get_incident_creation_rate: { method: "GET", path: "/api/dashboard/incidents/creation-rate" },
    get_flapping_activity: { method: "GET", path: "/api/dashboard/flapping/activity" },
    detect_flapping_realtime: { method: "POST", path: "/api/dashboard/flapping/detect" },
    // Dashboard Preditivo
    get_predictions_by_severity: { method: "GET", path: "/api/dashboard/predictions/by-severity" },
    get_confidence_trend: { method: "GET", path: "/api/dashboard/predictions/confidence-trend" },
    get_proactive_incident_timeline: { method: "GET", path: "/api/dashboard/incidents/proactive-timeline" },
    get_predictions_by_model: { method: "GET", path: "/api/dashboard/predictions/by-model" },
    get_model_performance_detailed: { method: "GET", path: "/api/dashboard/models/performance" },
    get_ab_experiment_results: { method: "GET", path: "/api/dashboard/experiments/{{experimentId}}/results" },
    // Dashboard Metrics Rollup
    get_hourly_rollup_count: { method: "GET", path: "/api/dashboard/rollup/hourly-count" },
    get_daily_rollup_count: { method: "GET", path: "/api/dashboard/rollup/daily-count" },
    get_rollup_generation_rate: { method: "GET", path: "/api/dashboard/rollup/generation-rate" },
    get_top_hosts_by_rollup: { method: "GET", path: "/api/dashboard/rollup/top-hosts" },
    get_top_metrics_by_rollup: { method: "GET", path: "/api/dashboard/rollup/top-metrics" },
    get_metrics_hourly_rollup_detailed: { method: "GET", path: "/api/dashboard/rollup/hourly" },
    get_hourly_rollup_stats: { method: "GET", path: "/api/dashboard/rollup/stats" },
};
/**
 * Inicializar MCP Server
 */
async function main() {
    console.error("🚀 Starting Nereidas Sentinela MCP Server...");
    console.error(`📡 Backend URL: ${BACKEND_URL}`);
    const apiClient = new DashboardAPIClient(BACKEND_URL);
    const server = new Server({
        name: "nereidas-dashboards-mcp",
        version: "1.0.0",
    }, {
        capabilities: {
            tools: {},
        },
    });
    // Handler: Listar ferramentas
    server.setRequestHandler(ListToolsRequestSchema, async () => ({
        tools: TOOLS,
    }));
    // Handler: Executar ferramenta
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
        const { name, arguments: args } = request.params;
        console.error(`🔧 Tool called: ${name}`);
        console.error(`📝 Arguments:`, JSON.stringify(args, null, 2));
        const endpoint = ENDPOINT_MAP[name];
        if (!endpoint) {
            throw new Error(`Unknown tool: ${name}`);
        }
        try {
            let result;
            let path = endpoint.path;
            // Substituir placeholders no path (ex: {{experimentId}})
            if (args) {
                Object.entries(args).forEach(([key, value]) => {
                    path = path.replace(`{{${key}}}`, String(value));
                });
            }
            // Executar chamada
            if (endpoint.method === "POST") {
                result = await apiClient.post(path, args);
            }
            else {
                result = await apiClient.get(path, args);
            }
            console.error(`✅ Tool executed successfully`);
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify(result, null, 2),
                    },
                ],
            };
        }
        catch (error) {
            console.error(`❌ Tool execution failed:`, error.message);
            return {
                content: [
                    {
                        type: "text",
                        text: `Error executing ${name}: ${error.message}`,
                    },
                ],
                isError: true,
            };
        }
    });
    // Conectar ao transporte stdio
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("✅ MCP Server running and ready!");
}
main().catch((error) => {
    console.error("Fatal error in main():", error);
    process.exit(1);
});
//# sourceMappingURL=index.js.map