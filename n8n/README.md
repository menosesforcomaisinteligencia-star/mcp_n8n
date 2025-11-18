# 🔄 n8n - Workflow Automation

> n8n instance integrada ao Dashboard Kakashi para Chat Assistant e automações

## 📊 Informações

- **Versão:** n8n 1.119.1
- **Porta:** 15678 (http://localhost:15678)
- **Dados:** `./data/` (SQLite database + workflows)
- **Workflows:** 4 workflows pré-configurados disponíveis em `../workflows/`

## 🚀 Quick Start

### Iniciar n8n

```bash
cd /ai-monitoring/dashboard/n8n
docker-compose up -d
```

### Acessar Interface

```bash
# Web UI
open http://localhost:15678

# Credenciais padrão (altere em produção!)
Usuario: admin
Senha: change-this-password
```

### Verificar Status

```bash
# Ver logs
docker-compose logs -f

# Status do container
docker-compose ps

# Health check
curl http://localhost:15678/healthz
```

## 📦 Workflows Disponíveis

Os workflows estão em `../workflows/` prontos para importar:

1. **n8n-workflow-chat-assistant.json** - Chat Assistant principal
2. **n8n-workflow-final.json** - Workflow completo
3. **n8n-workflow-monitoring.json** - Monitoramento
4. **n8n-workflow-simple.json** - Workflow simplificado

### Importar Workflows

1. Acesse http://localhost:15678
2. Clique em **Workflows** → **Import from File**
3. Selecione os arquivos `.json` da pasta `../workflows/`
4. Ative cada workflow após importar

## ⚙️ Configuração

### Variáveis de Ambiente

Copie o arquivo de exemplo e edite:

```bash
cp .env.example .env
nano .env
```

Principais variáveis:

```bash
N8N_BASIC_AUTH_USER=admin
N8N_BASIC_AUTH_PASSWORD=your-secure-password
WEBHOOK_URL=http://10.253.100.15:15678/
```

### Webhook URL para Chat Assistant

O Chat Assistant usa este webhook:

```
http://10.253.100.15:15678/webhook/chat-assistant
```

Configure em `dashboard/kakashi/.env.local`:

```bash
NEXT_PUBLIC_WEBHOOK_URL=http://10.253.100.15:15678/webhook/chat-assistant
```

## 🔧 Comandos Úteis

```bash
# Parar n8n
docker-compose down

# Reiniciar
docker-compose restart

# Rebuild
docker-compose up -d --build

# Backup dos dados
tar -czf n8n-backup-$(date +%Y%m%d).tar.gz data/

# Restore backup
tar -xzf n8n-backup-YYYYMMDD.tar.gz
```

## 📁 Estrutura de Dados

```
n8n/
├── docker-compose.yml          # Configuração do container
├── .env.example                # Template de variáveis
├── .env                        # Variáveis (não commitado)
├── README.md                   # Este arquivo
└── data/                       # Dados persistidos (não commitado)
    ├── database.sqlite         # Banco de dados SQLite
    ├── config                  # Configurações
    ├── nodes/                  # Nodes customizados
    ├── binaryData/             # Arquivos binários
    └── n8nEventLog.log         # Logs de eventos
```

## 🔒 Segurança

### Produção

Para produção, configure:

1. **Basic Auth forte:**
```bash
N8N_BASIC_AUTH_PASSWORD=generate-strong-password
```

2. **HTTPS com Nginx:**
```nginx
server {
    listen 443 ssl;
    server_name n8n.example.com;
    
    location / {
        proxy_pass http://localhost:15678;
        proxy_set_header Host $host;
    }
}
```

3. **Database externo (PostgreSQL):**
```bash
DB_TYPE=postgresdb
DB_POSTGRESDB_HOST=postgres
DB_POSTGRESDB_DATABASE=n8n
```

## 🔗 Integração com Dashboard

### Chat Assistant

O Chat Assistant do dashboard se conecta via webhook:

```typescript
// Em ChatAssistant.tsx
const response = await fetch(process.env.NEXT_PUBLIC_WEBHOOK_URL, {
  method: 'POST',
  body: JSON.stringify({ message, dashboardData })
});
```

### MCP Server

O MCP Server pode interagir com n8n via HTTP:

```bash
curl -X POST http://localhost:15678/webhook/mcp-action \
  -H "Content-Type: application/json" \
  -d '{"action": "trigger-workflow", "data": {}}'
```

## 📚 Documentação

- [n8n Documentation](https://docs.n8n.io/)
- [n8n Docker](https://docs.n8n.io/hosting/installation/docker/)
- [Workflow Tutorial](https://docs.n8n.io/workflows/)

## 🆘 Troubleshooting

### Container não inicia

```bash
# Verificar logs
docker-compose logs

# Verificar permissões
sudo chown -R 1000:1000 data/
```

### Webhook não responde

```bash
# Testar webhook
curl -X POST http://localhost:15678/webhook/test \
  -H "Content-Type: application/json" \
  -d '{"test": true}'

# Verificar workflow ativo
# Acessar UI e verificar status do workflow
```

### Database corrompido

```bash
# Backup e reset
cp data/database.sqlite data/database.sqlite.backup
rm data/database.sqlite
docker-compose restart
```

---

**Status:** ✅ Migrado de `/data/n8n-test` para `/ai-monitoring/dashboard/n8n/`  
**Última Atualização:** Novembro 2025
