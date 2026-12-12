# 🧩 Sudoku da Família

Aplicativo web (React + TypeScript + Vite + PWA) feito para jogar Sudoku em família, com **contas simples por Código da Família + PIN**, **Desafio Diário**, **Ranking**, **Chat em tempo real** e **temas personalizáveis**.

## Recursos
- **Partida Livre** (Fácil, Médio, Difícil, Especialista) e **Desafio Diário** (mesmo tabuleiro para toda a família no dia).
- **Contas da Família**: entre com o **Código da Família**, escolha seu **avatar**, **cor/tema** e um **PIN de 4 números** (sem precisar de e-mail).
- **Ranking**: classificação do Desafio Diário de hoje e Ranking Geral por pontos/vitórias.
- **Chat da Família**: mensagens, reações rápidas (👏 ❤️ 🔥 🏆) e compartilhamento de vitórias.
- **PWA Instalável**: funciona offline para partidas e pode ser instalado na tela inicial do celular.

---

## Como rodar localmente

```bash
npm install
npm run dev
```

Sem configuração extra, o app inicia no **Modo Local** (dados salvos no `localStorage` do navegador, ideal para testar no computador ou em um único aparelho).

---

## Como sincronizar entre celulares gratuitamente (Supabase + GitHub Pages)

### 1. Configurar o Supabase (plano gratuito)
1. Crie uma conta gratuita em [supabase.com](https://supabase.com) e crie um novo projeto.
2. No menu lateral, abra **SQL Editor**, cole o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e execute (**Run**).
3. Vá em **Project Settings → API** e copie:
   - `Project URL` (`VITE_SUPABASE_URL`)
   - `anon public` key (`VITE_SUPABASE_ANON_KEY`)
4. Para testar localmente conectado ao Supabase, crie um arquivo `.env` a partir de [`.env.example`](.env.example):
   ```env
   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-anon
   ```

### 2. Publicar de graça no GitHub Pages
1. Suba este repositório para o GitHub na branch `main`.
2. No repositório do GitHub, vá em **Settings → Secrets and variables → Actions** e adicione os dois *Repository secrets*:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Em **Settings → Pages**, em *Build and deployment → Source*, escolha **GitHub Actions**.
4. A cada push na `main`, o workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) publica o PWA automaticamente.

### 3. Instalar no celular
- **Android (Chrome)**: abra o link do GitHub Pages e toque em **Instalar** no banner (ou no menu `⋮ → Instalar aplicativo`).
- **iPhone / iPad (Safari)**: abra o link e toque em **Compartilhar → Adicionar à Tela de Início**.
