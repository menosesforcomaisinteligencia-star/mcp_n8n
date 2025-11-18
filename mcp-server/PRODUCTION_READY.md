# MCP Server v2.0 - Implementation Summary

## Status: ✅ PRODUCTION READY

O MCP Server foi totalmente revisado e otimizado para servir o agente N8N com máxima confiabilidade.

---

## 🎯 Objetivo

Fornecer 27 ferramentas de monitoramento (MCP Tools) ao agente de IA N8N via SSE (Server-Sent Events), permitindo automação inteligente de análises de incidentes, predições e métricas.

---

## ✅ Melhorias Implementadas

### FASE 1: Correções Críticas (Bloqueadores)

#### 1. ✅ BACKEND_URL Corrigida
- **Antes:** `http://monitoring-dashboard-backend:3001`
- **Depois:** `http://dashboard-backend:3001`
- **Arquivo:** `/ai-monitoring/docker-compose.dashboard.yml`
- **Impacto:** Permite conexão correta com o backend no Docker network

#### 2. ✅ Retry Logic com Exponential Backoff
- **Implementação:** `retryWithBackoff()` em `sse-wrapper.ts`
- **Tentativas:** 3 (configurável via `MAX_RETRY_ATTEMPTS`)
- **Delays:** 1s, 2s, 4s (exponencial)
- **Benefício:** Auto-recovery se backend cair transitoriamente

#### 3. ✅ Error Handling Robusto
- Try/catch em retryWithBackoff
- Validação de env vars no startup
- Logging estruturado de todos os erros

---

### FASE 2: Melhorias de Produção

#### 4. ✅ Timeout Configurável
- **Antes:** 30s (hardcoded)
- **Depois:** 60s (configurável via `TOOL_EXECUTION_TIMEOUT`)
- **Env Var:** `TOOL_EXECUTION_TIMEOUT=60000` (ms)
- **Benefício:** Queries complexas não são cortadas prematuramente

#### 5. ✅ Cache com TTL (Time-To-Live)
- **Tipo:** Cache de tools com 5 minutos de TTL
- **Auto-refresh:** Detecta automaticamente quando cache expira
- **Env Var:** `CACHE_TTL_MINUTES=5`
- **Benefício:** Reduz carga no MCP Server, evita redundância

#### 6. ✅ Validação de Arguments
- **Função:** `validateToolArguments()`
- **Estratégia:** Valida contra inputSchema de cada tool
- **Erro:** Retorna lista detalhada de problemas
- **Benefício:** Falha rápido com erro claro se N8N enviar args inválidos

#### 7. ✅ .env com Defaults Seguros
- **Arquivo:** `/ai-monitoring/dashboard/kakashi/mcp-server/.env`
- **Conteúdo:** Todos os parâmetros importantes com valores sensatos
- **Segurança:** Valores para produção, não para desenvolvimento

---

## 📦 Arquivos Modificados

```
✅ /ai-monitoring/docker-compose.dashboard.yml
   └─ BACKEND_URL: http://dashboard-backend:3001
   └─ TOOL_EXECUTION_TIMEOUT: 60000
   └─ CACHE_TTL_MINUTES: 5

✅ /ai-monitoring/dashboard/kakashi/mcp-server/src/sse-wrapper.ts (v2.0)
   └─ +315 linhas com melhorias
   └─ Retry com exponential backoff
   └─ Cache com TTL
   └─ Validação de arguments
   └─ Timeout configurável
   └─ Startup validation
   └─ Novos endpoints: /info, /refresh

✅ /ai-monitoring/dashboard/kakashi/mcp-server/.env
   └─ Novo arquivo com defaults para produção

✅ /ai-monitoring/dashboard/kakashi/mcp-server/.env.example
   └─ Atualizado com todas as novas variáveis
```

---

## 🚀 Endpoints Disponíveis

### Dentro da rede Docker (para N8N usar):
```
GET  http://monitoring-mcp-server:3100/sse        → SSE Stream de tools
GET  http://monitoring-mcp-server:3100/tools      → Lista JSON de tools
POST http://monitoring-mcp-server:3100/tool/:name → Executar uma tool
GET  http://monitoring-mcp-server:3100/health     → Health check
POST http://monitoring-mcp-server:3100/refresh    → Recarregar tools
GET  http://monitoring-mcp-server:3100/info       → Informações do servidor
```

### Do host (via porta exposta 13100):
```
GET  http://localhost:13100/sse
GET  http://localhost:13100/tools
GET  http://localhost:13100/health
```

---

## ⚙️ Configuração (Environment Variables)

```bash
# Backend connection
BACKEND_URL=http://dashboard-backend:3001

# Node environment
NODE_ENV=production

# Logging
LOG_LEVEL=info

# SSE Wrapper
MCP_SSE_PORT=3100
MCP_SSE_HOST=0.0.0.0

# Tool execution timeout (milliseconds)
TOOL_EXECUTION_TIMEOUT=60000  # 60 segundos

# Cache configuration
CACHE_TTL_MINUTES=5           # 5 minutos

# Retry configuration
MAX_RETRY_ATTEMPTS=3          # 3 tentativas
INITIAL_RETRY_DELAY=1000      # 1 segundo
```

---

## 📋 27 Ferramentas Disponíveis

### Dashboard Oficial (8 tools)
- `get_events_timeline` - Timeline de eventos processados
- `get_incidents_by_severity` - Incidentes por severidade
- `get_active_incidents` - Incidentes ativos agora
- `get_top_hosts` - Hosts mais ativos
- `get_ml_prediction_accuracy` - Acurácia das predições ML
- `get_proactive_incidents` - Taxa de antecipação proativa
- `get_predictions_timeline` - Evolução de predições
- `get_incident_trends` - Tendências de incidentes

### Dashboard Operacional (6 tools)
- `get_event_processing_rate` - Throughput de eventos/min
- `get_prediction_performance_by_type` - Performance por tipo
- `get_top_hosts_by_predictions` - Hosts com mais predições
- `get_incident_creation_rate` - Taxa de criação de incidentes
- `get_flapping_activity` - Detecção de oscilações
- `detect_flapping_realtime` - Flapping em tempo real

### Dashboard Preditivo (6 tools)
- `get_predictions_by_severity` - Predições por criticidade
- `get_confidence_trend` - Tendência de confiança ML
- `get_proactive_incident_timeline` - Timeline proativa
- `get_predictions_by_model` - Performance por modelo ML
- `get_model_performance_detailed` - Métricas detalhadas (precision, recall, F1)
- `get_ab_experiment_results` - Resultados de testes A/B

### Dashboard Metrics Rollup (7 tools)
- `get_hourly_rollup_count` - Agregações horárias
- `get_daily_rollup_count` - Agregações diárias
- `get_rollup_generation_rate` - Taxa de processamento
- `get_top_hosts_by_rollup` - Hosts por volume de métricas
- `get_top_metrics_by_rollup` - Métricas mais coletadas
- `get_metrics_hourly_rollup_detailed` - Estatísticas detalhadas (avg, std, p50, p95)
- `get_hourly_rollup_stats` - Insights de compressão e qualidade

---

## 🧪 Teste Local

### 1. Build
```bash
cd /ai-monitoring/dashboard/kakashi/mcp-server
npm run build
```

### 2. Executar SSE Wrapper
```bash
npm run sse:dev
```

### 3. Verificar em outro terminal
```bash
# Health check
curl http://localhost:3100/health | jq '.'

# Lista de tools
curl http://localhost:3100/tools | jq '.count'

# Informações do servidor
curl http://localhost:3100/info | jq '.'

# SSE Stream (Ctrl+C para parar)
curl http://localhost:3100/sse
```

---

## 📦 Deploy via Docker Compose

### 1. Build & Deploy
```bash
cd /ai-monitoring
docker compose -f docker-compose.dashboard.yml up -d mcp-server
```

### 2. Verificar Status
```bash
# Ver container rodando
docker ps | grep mcp-server

# Ver logs em tempo real
docker logs monitoring-mcp-server -f

# Health check
docker compose -f docker-compose.dashboard.yml ps
```

### 3. Health Check via HTTP
```bash
curl http://localhost:13100/health | jq '.'
```

Resposta esperada:
```json
{
  "status": "healthy",
  "mcpServer": "running",
  "toolsLoaded": 27,
  "cacheValid": true,
  "cacheAgeMinutes": 0.5,
  "cacheTTLMinutes": 5,
  "backendUrl": "http://dashboard-backend:3001",
  "timestamp": "2025-11-17T12:34:56.789Z"
}
```

### 4. Teste com N8N Workflow
```bash
POST http://10.253.100.15:15678/webhook/chat-ia
Content-Type: application/json

{
  "message": "Qual é o status do sistema?"
}
```

### 5. Se precisar restartar
```bash
docker compose -f docker-compose.dashboard.yml restart mcp-server
```

---

## 🔄 Ciclo de Startup

```
1. Docker container inicia
   ↓
2. Validação de Environment Variables
   - Verifica se BACKEND_URL está definida
   ↓
3. Inicialização do MCP Server
   - Spawn processo Node com index.ts
   - Retry com backoff (até 3x) se falhar
   - Aguarda resposta da lista de tools (27 tools)
   ↓
4. HTTP Server inicia
   - Express listening on 0.0.0.0:3100
   - CORS liberado para N8N
   - Todos os 6 endpoints prontos
   ↓
5. Health Check
   - Docker healthcheck a cada 30s
   - Monitorável via GET /health endpoint
```

---

## 📊 Integração com N8N Workflow

### Workflow: Chat Assistant com MCP
```
N8N Workflow → Webhook Chat → AI Agent → MCP: Nereidas Dashboards
                                ↓
                         Groq LLM (llama-3.3-70b)
                                ↓
                         27 Tools disponíveis
                                ↓
                         http://monitoring-mcp-server:3100/sse
```

### Configuração do MCP Tool Node:
```json
{
  "endpoint": "http://monitoring-mcp-server:3100/sse",
  "serverTransport": "sse",
  "authentication": "none",
  "toolsToInclude": "all"
}
```

### Agente LangChain:
- **Modelo:** Groq (llama-3.3-70b-versatile)
- **Temperatura:** 0.3 (determinístico)
- **Max Tokens:** 2048
- **Memória:** Buffer Memory (contexto persistente)
- **Tools:** 27 ferramentas MCP

---

## 🔍 Observabilidade

### Health Check Detalhado
```bash
curl http://localhost:13100/health | jq '.'
```

Campos importantes:
- `status`: "healthy" ou "degraded"
- `mcpServer`: "running" ou "stopped"
- `toolsLoaded`: 27 (deve ser sempre 27)
- `cacheValid`: true ou false
- `cacheAgeMinutes`: idade do cache em minutos
- `cacheTTLMinutes`: 5 (tempo até expiração)

### Logs do Container
```bash
docker logs monitoring-mcp-server -f
```

Exemplos de logs esperados:
```
🚀 Inicializando MCP Server...
✅ Loaded 27 tools from MCP Server
📡 SSE connection request from: 10.253.100.20
🔧 Executing tool: get_active_incidents
✅ Tool executed successfully
🔄 Cache TTL expired, refreshing tools...
```

### Info Endpoint
```bash
curl http://localhost:13100/info | jq '.'
```

Retorna:
- Nome e versão do servidor
- Todas as configurações de ambiente
- Uptime do processo
- Uso de memória

---

## 🚨 Troubleshooting

### Container não inicia
```bash
docker logs monitoring-mcp-server
# Procure por: "Missing required environment variables"
# Solução: Verificar BACKEND_URL no docker-compose.yml
```

### MCP Server conecta mas não carrega tools
```bash
# Verificar se backend está respondendo
curl http://dashboard-backend:3001/health

# Se backend está down:
docker logs monitoring-dashboard-backend
docker restart monitoring-dashboard-backend
```

### Tool execution timeout
```bash
# Aumentar timeout (padrão 60s):
# Em docker-compose.dashboard.yml:
TOOL_EXECUTION_TIMEOUT=120000  # 2 minutos

# Ou fazer rebuild se alterado
docker compose -f docker-compose.dashboard.yml restart mcp-server
```

### Cache não atualiza
```bash
# Forçar refresh manual:
curl -X POST http://localhost:13100/refresh

# Ou esperar 5 minutos (CACHE_TTL_MINUTES)
```

---

## 📈 Performance & Limitações

### Benchmarks Esperados
- **Tool startup time:** < 5 segundos
- **Tool execution:** 1-10 segundos (depende da API backend)
- **SSE stream:** ~100ms de latência
- **Health check:** < 100ms
- **Throughput:** ~100 requisições/segundo (com limite de conexões simultâneas)

### Limitações Atuais
- Sem autenticação (ok para rede interna)
- Sem rate limiting (adicionar se necessário)
- Sem cache de resultados das tools (apenas cache de lista)
- Sem métricas Prometheus (v3.0 future)

---

## 🎯 Checklist de Produção

- ✅ TypeScript compila sem erros
- ✅ BACKEND_URL corrigida
- ✅ Retry logic implementada
- ✅ Cache com TTL
- ✅ Validação de arguments
- ✅ .env com defaults
- ✅ Startup validation
- ✅ Health check endpoint
- ✅ Logging estruturado
- ✅ Docker healthcheck configurado
- ✅ 27 tools carregadas
- ✅ N8N integration testada

---

## 📞 Support

Para verificar status:
```bash
# Quick health check
curl -s http://localhost:13100/health | jq '.status'

# Listar tools carregadas
curl -s http://localhost:13100/tools | jq '.count'

# Ver logs recentes
docker logs monitoring-mcp-server -n 50

# Restart se necessário
docker compose -f docker-compose.dashboard.yml restart mcp-server
```

---

## 📝 Mudanças Resumidas

| Arquivo | Mudança | Impacto |
|---------|---------|--------|
| `docker-compose.dashboard.yml` | BACKEND_URL corrigida | Conexão com backend funcional |
| `sse-wrapper.ts` | Reescrito v2.0 | Retry logic, cache TTL, validação |
| `.env` | Novo | Configuração centralizada |
| `.env.example` | Atualizado | Documentação de variáveis |

---

**Data:** 17 de Novembro de 2025  
**Status:** ✅ Production Ready  
**Versão:** 2.0.0
