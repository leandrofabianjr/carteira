# Carteira

App de controle financeiro pessoal construído com Next.js, shadcn/ui, Neon PostgreSQL e Drizzle ORM.

## Configuração inicial

1. Copie `.env.example` para `.env.local` e preencha `DATABASE_URL` com a string de conexão da Neon.
2. Envie o schema para o banco:

```bash
npm run db:push
```

3. Inicie o servidor de desenvolvimento:

```bash
npm run dev
```

## Nubank MCP

O esqueleto do cliente MCP está em `src/lib/mcp/nubank.ts` e a rota de diagnóstico em `GET /api/mcp/nubank`.

Você também pode testar pela página `/conexoes`. Para listar as tools autenticadas, defina `NUBANK_MCP_ACCESS_TOKEN` no `.env.local`.

## Scripts

- `npm run dev` — inicia o servidor de desenvolvimento
- `npm run build` — gera o build de produção
- `npm run start` — inicia o servidor de produção
- `npm run lint` — executa o ESLint
- `npm run db:generate` — gera migrations do Drizzle
- `npm run db:migrate` — aplica migrations do Drizzle
- `npm run db:push` — sincroniza o schema direto na Neon
- `npm run db:studio` — abre o Drizzle Studio
