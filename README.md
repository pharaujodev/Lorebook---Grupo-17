# LoreBook

LoreBook é um aplicativo para escrever e organizar histórias. O autor reúne o manuscrito, as fichas de personagens, a Bíblia da obra e as anotações no mesmo lugar, escreve offline e sincroniza com a conta online. A assistente Lore consulta a obra e sugere textos que o autor revisa antes de aplicar.

**Equipe** · Pedro Henrique de Araujo Pereira e Henrique Borges da Silva
**Projeto** · Análise e Desenvolvimento de Sistemas, PUC Goiás, Projeto Integrador 2026/2

O projeto tem duas partes: o **app** (Expo + React Native, nesta pasta) e a **API** (Spring Boot, em `backend/`). O **Supabase** fornece o login e o banco PostgreSQL da API.

| Modo | O que precisa | O que dá para testar |
| --- | --- | --- |
| Só o app, sem configuração | Node.js | Conta local, biblioteca, editor, fichas, Bíblia e anotações, tudo salvo no aparelho |
| Completo | App, API e Supabase | Conta online, sincronização, painel administrativo, créditos e loja |
| Completo com IA | Completo + um provedor de IA | Chat da obra e ações de IA no editor |

Para só conhecer o app, faça os passos 1 e 2 da Parte 1 e rode `npm run web:preview`. Sem a configuração online, o app abre no modo local.

---

## Parte 1 · Configuração inicial (uma vez só)

### 1. Instalar as ferramentas

| Ferramenta | Versão |
| --- | --- |
| Git | Atual |
| Node.js | 22 LTS (22.13 ou mais novo) |
| JDK | 21 |
| Maven | 3.9 ou mais novo |
| Navegador | Chrome ou Edge atual |

Confira no PowerShell com `node --version`, `java -version` e `mvn -version`.

### 2. Baixar o código e instalar as dependências do app

```powershell
git clone https://github.com/pharaujodev/Prototipo-LoreBook.git
cd Prototipo-LoreBook
npm ci
```

As dependências da API são baixadas pelo Maven na primeira execução.

### 3. Configurar o Supabase

Crie um projeto em [supabase.com](https://supabase.com) (o plano gratuito basta) e faça os ajustes abaixo no painel:

| Onde | O que fazer |
| --- | --- |
| **Authentication → Providers** | Deixe o login por **e-mail** habilitado, com cadastro permitido |
| **Authentication → JWT Signing Keys** | Confirme que há uma chave ativa **ECC P-256 (ES256)** ou **RSA (RS256)**. Se não houver, crie uma |
| **Authentication → URL Configuration** | Em **Site URL**, use `http://localhost:8081` |
| **Database → Settings → SSL Configuration** | Baixe o certificado e salve em `C:\certs\supabase.crt` |

Depois, anote estas informações. Elas vão para os arquivos dos passos 4 e 5:

| Informação | Onde encontrar |
| --- | --- |
| Project URL (`https://….supabase.co`) | Botão **Connect** ou **Project Settings → API** |
| Chave **Publishable** (`sb_publishable_…`) | **Project Settings → API Keys** |
| Host, porta e usuário do **Session pooler** | Botão **Connect → Session pooler**. O usuário tem o formato `postgres.REFERENCIA` |
| Senha do banco | A senha definida ao criar o projeto. Para trocar, use **Database → Settings** |

### 4. Configurar a API: `backend/backend.env`

Crie o arquivo a partir do exemplo e abra para editar:

```powershell
Copy-Item backend\backend.env.example backend\backend.env
notepad backend\backend.env
```

Preencha as quatro linhas, uma propriedade por linha e sem aspas:

```properties
LOREBOOK_SUPABASE_URL=https://SEU-PROJETO.supabase.co
LOREBOOK_DB_URL=jdbc:postgresql://HOST_DO_SESSION_POOLER:5432/postgres?sslmode=verify-full&sslrootcert=C%3A%5Ccerts%5Csupabase.crt
LOREBOOK_DB_USER=postgres.REFERENCIA_DO_PROJETO
LOREBOOK_DB_PASSWORD=SENHA_DO_BANCO
```

- Troque `HOST_DO_SESSION_POOLER`, a porta e o usuário pelos valores do painel.
- O final da URL aponta para o certificado em `C:\certs\supabase.crt`, escrito de forma codificada. Se salvou o certificado em outro lugar, gere o valor com `[Uri]::EscapeDataString('C:\caminho\do\supabase.crt')` e substitua o que vem depois de `sslrootcert=`.

O arquivo `backend.env` está no `.gitignore` e nunca vai para o repositório. O Maven o carrega sozinho ao iniciar a API.

> Já usava a configuração antiga em `%LOCALAPPDATA%\LoreBook\backend.env`? Copie o arquivo uma vez: `Copy-Item "$env:LOCALAPPDATA\LoreBook\backend.env" backend\backend.env`.

### 5. Configurar o app: `.env.local`

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_SUA_CHAVE
EXPO_PUBLIC_LOREBOOK_API_URL=http://localhost:8080
```

Use o mesmo projeto do passo 4. Essas variáveis vão dentro do app e por isso só podem conter dados públicos: a senha do banco e as chaves de IA ficam apenas no `backend.env`.

### 6. Primeira execução e conta de administrador

1. Inicie a API e o app como na **Parte 2**. Na primeira vez, a API cria as tabelas no Supabase sozinha.
2. No app, toque em **Criar conta**, confirme o e-mail se o Supabase pedir e entre. A conta começa com o perfil `USER` e 20 créditos de boas-vindas.
3. Para torná-la administradora, copie o UID dela em **Supabase → Authentication → Users** e rode no **SQL Editor**:

   ```sql
   UPDATE lorebook.accounts
   SET role = 'ADMIN'
   WHERE user_id = 'UID_DA_CONTA'::uuid
   RETURNING email, role;
   ```

4. Saia e entre de novo no app. O **Painel administrativo** aparece em **Conta**.

### 7. Ativar a IA (opcional)

O app funciona sem IA: escrita, sincronização e loja não dependem dela. Para ativar, escolha **uma** das opções:

- **Gemini pela configuração do servidor** · Acrescente ao `backend\backend.env` a linha `GEMINI_API_KEY=SUA_CHAVE` e reinicie a API.
- **Outro provedor pelo painel** (compatível com a API da OpenAI) · Gere uma vez a chave que protege as credenciais no banco e reinicie a API:

  ```powershell
  $bytes = New-Object byte[] 32
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  Add-Content backend\backend.env ("`r`nLOREBOOK_AI_CONFIG_KEY=" + [Convert]::ToBase64String($bytes))
  ```

  Depois, em **Conta → Painel administrativo → Configuração da Lore → Conexão personalizada**, informe a URL base, a chave e o modelo. Mantenha sempre a mesma `LOREBOOK_AI_CONFIG_KEY`: sem ela, as credenciais já salvas deixam de ser lidas.

Nas duas opções, termine em **Configuração da Lore**: confira o modelo e a cota de uso e ative o chat.

---

## Parte 2 · Uso diário

Abra dois terminais na pasta do projeto.

**Terminal 1 · API**

```powershell
cd backend
mvn spring-boot:run
```

Aguarde a linha `Started LoreBookApplication` e deixe o terminal aberto. A API responde em `http://localhost:8080`.

**Terminal 2 · App**

```powershell
npm run web:preview
```

Abra [http://localhost:8081](http://localhost:8081). Depois de alterar o código ou o `.env.local`, encerre com `Ctrl+C` e rode o comando de novo.

### No celular, pelo Expo

Rode `npm start` no lugar de `npm run web:preview` e abra o projeto num cliente Expo compatível com o SDK 57. O celular não enxerga o `localhost` do computador, então ajuste a `EXPO_PUBLIC_LOREBOOK_API_URL` no `.env.local`:

| Onde o app roda | URL da API |
| --- | --- |
| Navegador no computador da API | `http://localhost:8080` |
| Celular na mesma rede Wi-Fi | `http://IP_DO_COMPUTADOR:8080` (veja o IPv4 com `ipconfig`) |
| Emulador do Android Studio | `http://10.0.2.2:8080` |

Para o celular alcançar a API, libere a porta no firewall do Windows (veja a Parte 3, "Antes de usar o APK").

---

## Parte 3 · Gerar o APK para Android

O APK é gerado pelo EAS Build, o serviço de build da Expo, com o perfil `preview` do `eas.json`. Na demonstração, a API roda no notebook e o celular a acessa pela rede Wi-Fi.

### Preparar (uma vez)

1. Crie uma conta gratuita em [expo.dev](https://expo.dev) e vincule o projeto:

   ```powershell
   npm install -g eas-cli
   eas login
   eas init
   ```

   O `eas init` grava o identificador do projeto no `app.json`. Faça commit dessa alteração.

2. Cadastre as variáveis do app no EAS. O build roda na nuvem e não recebe o `.env.local`. Use o IPv4 do notebook na URL da API:

   ```powershell
   eas env:create --environment preview --visibility plaintext --name EXPO_PUBLIC_SUPABASE_URL --value https://SEU-PROJETO.supabase.co
   eas env:create --environment preview --visibility plaintext --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value sb_publishable_SUA_CHAVE
   eas env:create --environment preview --visibility plaintext --name EXPO_PUBLIC_LOREBOOK_API_URL --value http://IP_DO_NOTEBOOK:8080
   ```

   Também é possível cadastrar no site, em **Project → Environment variables**.

### Gerar e instalar

```powershell
eas build --platform android --profile preview
```

O EAS mostra um link e um QR code para baixar o APK. Abra no celular, permita a instalação de apps de fontes desconhecidas e instale. Para uma versão nova, rode o mesmo comando: o APK instala por cima do anterior, desde que gerado pela mesma conta Expo.

O endereço da API fica gravado no APK. Se o IP do notebook mudar, atualize a variável e gere outro APK. Reservar o IP do notebook no roteador evita isso.

### Antes de usar o APK

1. Inicie a API no notebook (Parte 2) e conecte celular e notebook ao mesmo Wi-Fi, marcado como rede **Privada** no Windows.
2. Libere a porta 8080, num PowerShell aberto **como administrador**:

   ```powershell
   New-NetFirewallRule -DisplayName "LoreBook API 8080" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow -Profile Private
   ```

3. No navegador do celular, abra `http://IP_DO_NOTEBOOK:8080`. Qualquer resposta, mesmo uma página de erro, confirma que a rede está liberada.

O `app.json` permite conexões HTTP sem TLS (`usesCleartextTraffic`) para o APK alcançar a API local. Com a API hospedada em HTTPS, essa opção pode ser removida do plugin `expo-build-properties`.

---

## Roteiro de teste manual

1. **Conta** · Crie uma conta e confira, em **Conta → Carteira de créditos**, o lançamento **Boas-vindas** de 20 créditos. Saia, entre de novo e confira que ele aparece uma vez só.
2. **Obra e planejamento** · Crie uma obra e um capítulo. No editor, use **B**, **I**, **¶** e **Prévia** e toque em **Salvar capítulo**. Crie uma ficha de personagem, uma anotação e um item da Bíblia.
3. **Offline e sincronização** · Com o app aberto, desligue a internet, edite e salve o capítulo. Religue e aguarde a sincronização. Entre com a mesma conta em outro aparelho ou navegador e confira o conteúdo.
4. **IA no editor** · Numa obra sincronizada, selecione um trecho, toque em **✦ IA → Reescrever trecho**, revise a prévia e aplique. Teste também **Continuar daqui** com o cursor no fim do texto.
5. **Chat da obra** · Com **Buscar na obra** ligado, pergunte algo que está escrito num capítulo. A resposta indica o capítulo consultado.
6. **Loja** · Na tela inicial, toque em **Comprar créditos**, escolha um pacote e pague com **Simular pagamento recusado** ligado: o saldo não muda. Tente de novo com a opção desligada e confira o novo saldo e o lançamento no extrato.
7. **Saldo insuficiente** · Com saldo menor que o custo, tente uma ação de IA. O aviso mostra o custo, o saldo e o pacote sugerido. Compre, toque em **Voltar a escrever** e confira que a mensagem do chat ou a seleção do editor foram mantidas.
8. **Administrador** · Com a conta ADMIN, abra o **Painel administrativo**: consulte contas, conceda créditos e desative e reative um pacote da loja.

Custos: mensagem no chat, **Reescrever**, **Melhorar diálogo** e **Intensificar emoção** custam 1 crédito; **Continuar daqui** custa 2. Se a IA falhar, o crédito volta. Pacotes simulados: 50 créditos por R$ 4,90, 150 por R$ 12,90 e 400 por R$ 29,90.

---

## Problemas comuns

| Sintoma | O que conferir |
| --- | --- |
| `Could not resolve placeholder 'LOREBOOK_DB_URL'` ao iniciar a API | O arquivo `backend\backend.env` não foi encontrado. Confira o nome e rode `mvn spring-boot:run` de dentro da pasta `backend` |
| `Could not open SSL root certificate file` | O caminho do certificado em `sslrootcert`, incluindo nome e extensão |
| `password authentication failed` | O usuário completo do Session pooler (`postgres.REFERENCIA`) e a senha do banco |
| O app abre no modo local quando você esperava o login online | As três variáveis do `.env.local`. Reinicie o app depois de alterar |
| Login funciona, mas a API responde 401 | App e API apontam para o mesmo projeto Supabase? A chave de assinatura dos tokens é ES256 ou RS256? Entre de novo depois de trocar a chave |
| O app informa que a API está indisponível | A API está rodando? No celular, a URL usa o IP do computador e a porta está liberada no firewall? |
| Erro de `SharedArrayBuffer` ou a biblioteca não abre no navegador | Abra o app por `npm run web:preview`, em `http://localhost:8081` |
| Erro de CORS no navegador | Se o app web roda em outro endereço, acrescente `LOREBOOK_WEB_ORIGIN=endereço` ao `backend.env` e reinicie a API |
| A sincronização fica pendente | Salve o capítulo e deixe o app aberto com internet. **Conta → Sincronizar agora** antecipa a tentativa |
| Chat ou ações de IA indisponíveis | A IA está ativa no painel? A obra já foi sincronizada? |

No navegador, os dados locais ficam ligados ao endereço: trocar de porta ou limpar os dados do site muda o acervo local.

---

## Para desenvolvedores

### Testes

```powershell
npm run typecheck
npm test
cd backend
mvn test
```

O `mvn test` roda os testes unitários. Os testes de API exigem um PostgreSQL **exclusivo para testes** (UTF-8) e são pulados se ele não estiver configurado:

```powershell
$env:LOREBOOK_TEST_DB_URL = 'jdbc:postgresql://localhost:5432/lorebook_test'
$env:LOREBOOK_TEST_DB_USER = 'USUARIO_DE_TESTE'
$env:LOREBOOK_TEST_DB_PASSWORD = 'SENHA_DE_TESTE'
mvn test
```

### Arquitetura

| Parte | Responsabilidade |
| --- | --- |
| `src/presentation/` | Telas, componentes e navegação |
| `src/application/` | Hooks, sessões, fila de sincronização e casos de uso |
| `src/domain/` | Tipos, validações, permissões e regras puras |
| `src/data/` e `src/infrastructure/` | SQLite, SecureStore e clientes HTTP |
| `backend/` | API Spring Boot, organizada por feature em `domain`, `application`, `infrastructure` e `web` |
| `backend/src/main/resources/db/migration/` | Migrações do banco (Flyway), aplicadas ao iniciar a API |
| `docs/` | Documentação acadêmica, modelagem e apresentação |

O **SQLite** guarda os dados no aparelho. O **Supabase Auth** autentica e emite o token. A **API** valida o token, aplica as regras de acesso e sincroniza com o PostgreSQL do Supabase. Cada autor acessa apenas as próprias obras; o administrador vê dados de conta e metadados, mas não o texto dos manuscritos. O conteúdo vai à IA apenas quando o autor aciona o chat ou uma ação, e só o trecho necessário.

### Rotas da API

Todas exigem `Authorization: Bearer <token do Supabase>`. Sem token, a resposta é 401; recurso de outro autor, 404.

| Rota | Operação |
| --- | --- |
| `GET /api/me` | Perfil da conta |
| `/api/projects`, `/api/projects/{id}` | Obras |
| `/api/projects/{id}/chapters`, `/api/projects/{id}/chapters/{chapterId}` | Capítulos |
| `GET/PUT /api/sync/v2/projects/{id}` | Sincronização de obra, capítulos e planejamento |
| `GET/POST/DELETE /api/projects/{id}/ai/chat`, `POST …/ai/chat/stream` | Chat da obra |
| `POST /api/projects/{id}/ai/actions` | Ações de IA no editor |
| `GET /api/credits`, `GET /api/credits/packages` | Saldo, extrato e pacotes |
| `POST /api/credits/orders`, `GET /api/credits/orders/{id}` | Pedidos de compra |
| `/api/admin/users`, `/api/admin/diagnostics` | Contas e diagnóstico |
| `GET/PUT /api/admin/ai`, `POST /api/admin/ai/models` | Configuração da IA |
| `GET/POST /api/admin/users/{id}/credits` | Extrato e concessão de créditos |
| `GET /api/admin/credits/packages`, `PUT /api/admin/credits/packages/{code}` | Pacotes da loja |

### Opções avançadas do `backend.env`

| Variável | Uso |
| --- | --- |
| `LOREBOOK_GEMINI_MODEL` | Modelo inicial do Gemini |
| `LOREBOOK_AI_REQUEST_LIMIT` | Cota global de chamadas de IA em 24 horas (padrão: 100) |
| `LOREBOOK_AI_ALLOWED_HOSTS` | Domínios extras aceitos para a conexão personalizada, separados por vírgula |
| `LOREBOOK_AI_ALLOW_LOCAL_OLLAMA=true` | Permite usar um Ollama na própria máquina da API (`http://127.0.0.1:11434/v1`) |
| `LOREBOOK_WEB_ORIGIN` | Endereço do app web aceito pela API (padrão: `http://localhost:8081`) |
| `LOREBOOK_PAYMENTS_MODE` | `simulated` (padrão). O simulador confirma o pedido em cerca de 3 segundos; pedidos pendentes expiram em 15 minutos; limite de 5 compras pagas por dia |

Em macOS ou Linux, os comandos são os mesmos, trocando `Copy-Item` por `cp` e `notepad` por um editor. No `sslrootcert`, use o caminho absoluto do certificado codificado para URL.

Também dá para iniciar a API com outro arquivo de configuração, definindo antes a variável `SPRING_CONFIG_IMPORT` (por exemplo, `file:C:/caminho/backend.env[.properties]`). Quando ela existe, o Maven a usa no lugar de `backend/backend.env`.
