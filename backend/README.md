# LoreBook API

API Spring Boot 4, Java 21, JdbcClient e PostgreSQL. A API recebe o JWT emitido pelo Supabase Auth, aplica as permissões da conta e coordena obras, sincronização, assistente Lore e carteira de créditos. O SQLite pertence ao aplicativo Expo.

## Configuração e execução

Use JDK 21, Maven 3.9+ e um projeto Supabase de desenvolvimento. Os comandos abaixo partem da raiz do repositório, onde estão `App.tsx` e `backend/`.

### 1. Obter os dados no Supabase

| Onde consultar | O que copiar |
| --- | --- |
| Painel do projeto | Project URL, no formato `https://REFERENCIA.supabase.co` |
| **Connect → Session pooler** | Host do pooler, porta exibida, nome do banco e usuário completo, normalmente `postgres.REFERENCIA` |
| **Database → Settings → SSL Configuration** | Arquivo do certificado CA do PostgreSQL |
| **Authentication → JWT Signing Keys** | Verifique se há uma chave de assinatura ativa **ECC P-256 (ES256)** ou **RSA RS256** |
| **Authentication → Providers** | Habilite o login por e-mail e o cadastro para usar **Criar conta** no app |

A senha vem da configuração do **banco PostgreSQL**. Para a aplicação, copie o host de **Session pooler** exatamente como aparece no painel. O endereço `https://...` identifica o Supabase Auth e entra em outra variável.

Para confirmação por e-mail, configure a **Site URL** em **Authentication → URL Configuration**. Use `http://localhost:8081` se estiver testando os links no próprio computador. Se o cadastro for testado com endereços externos à equipe do projeto, configure um SMTP próprio conforme as regras do Supabase.

Referências oficiais de [conexão PostgreSQL](https://supabase.com/docs/guides/database/connecting-to-postgres), [certificado CA](https://supabase.com/docs/guides/platform/ssl-enforcement), [chaves de assinatura](https://supabase.com/docs/guides/auth/signing-keys), [URLs de autenticação](https://supabase.com/docs/guides/auth/redirect-urls) e [SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

### 2. Criar o arquivo privado do backend

No Windows, mantenha `backend.env` em `%LOCALAPPDATA%\LoreBook\backend.env`. Esse arquivo continua disponível quando o PowerShell é fechado.

```powershell
$pastaLoreBook = Join-Path $env:LOCALAPPDATA 'LoreBook'
$arquivoLoreBook = Join-Path $pastaLoreBook 'backend.env'
New-Item -ItemType Directory -Path $pastaLoreBook -Force | Out-Null
if (!(Test-Path -LiteralPath $arquivoLoreBook)) {
    Copy-Item .\backend\backend.env.example $arquivoLoreBook
}
notepad $arquivoLoreBook
```

Preencha o arquivo com os dados do passo anterior. Use texto simples, uma propriedade por linha e valores sem aspas.

```properties
LOREBOOK_SUPABASE_URL=https://SEU-PROJETO.supabase.co
LOREBOOK_DB_URL=jdbc:postgresql://HOST_DO_SESSION_POOLER:5432/postgres?sslmode=verify-full&sslrootcert=C%3A%5Ccerts%5Csupabase.crt
LOREBOOK_DB_USER=postgres.REFERENCIA_DO_PROJETO
LOREBOOK_DB_PASSWORD=SENHA_DO_POSTGRESQL
```

- Substitua a porta e o banco se o painel mostrar outros valores. O app usa o mesmo projeto Supabase.
- Aponte `sslrootcert` para o **arquivo** CA completo. Para gerar o valor codificado caso o arquivo esteja em outro caminho, rode `[Uri]::EscapeDataString((Resolve-Path -LiteralPath 'C:\certs\supabase.crt').Path)` com o seu caminho real e cole o resultado na URL JDBC.
- A senha fica na propriedade separada, sem codificação de URL. Se contiver barra invertida literal, escreva `\` para cada `\` na sintaxe de arquivo `.properties`.
- Os valores de exemplo ficam em `backend.env.example`. Guarde as credenciais reais no arquivo privado e confirme no editor que o nome termina em `.env`.

Em macOS/Linux, coloque o mesmo conteúdo em `~/.config/lorebook/backend.env`. Use o caminho absoluto do certificado dessa máquina no parâmetro `sslrootcert` e codifique caracteres especiais na URL JDBC.

### 3. Executar o Spring Boot

Em um PowerShell aberto na raiz do projeto:

```powershell
cd backend
mvn -version

$arquivoLoreBook = Join-Path $env:LOCALAPPDATA 'LoreBook\backend.env'
if (!(Test-Path -LiteralPath $arquivoLoreBook -PathType Leaf)) {
    throw "Crie o arquivo privado em $arquivoLoreBook antes de iniciar a API."
}
$env:SPRING_CONFIG_IMPORT = "file:$($arquivoLoreBook.Replace('\', '/'))[.properties]"
mvn spring-boot:run
```

Em macOS/Linux:

```bash
cd backend
SPRING_CONFIG_IMPORT="file:$HOME/.config/lorebook/backend.env[.properties]" mvn spring-boot:run
```

O Spring lê o arquivo usando o formato `.properties`, conforme a [configuração externa do Spring Boot](https://docs.spring.io/spring-boot/reference/features/external-config.html). O Flyway cria o schema `lorebook` e aplica as migrações no início. O usuário do banco precisa ter permissão para criar ou migrar esse schema.

### 4. Conferir a inicialização

1. Aguarde a linha de aplicação iniciada no log do Spring e mantenha o terminal aberto.
2. No Windows, rode `curl.exe -i http://localhost:8080/api/me` em outro terminal. No Bash, use `curl -i http://localhost:8080/api/me`. A resposta esperada sem token é **401**, o que indica que a API respondeu. Em seguida, valide o login pelo app.
3. No Supabase, selecione o schema **lorebook** na lista de tabelas para ver `accounts`, `projects`, `chapters`, `credit_packages` e `credit_orders`. No SQL Editor, confira a versão aplicada:

```sql
SELECT version, description, success
FROM lorebook.flyway_schema_history
WHERE version = '11';
```

| Problema | Verificação |
| --- | --- |
| `Config data resource … does not exist` | Confira o local e nome reais de `backend.env`. Execute o bloco atual de inicialização para substituir um `SPRING_CONFIG_IMPORT` antigo. |
| `Could not open SSL root certificate file` | Confira se `sslrootcert` aponta para um arquivo acessível, incluindo o nome e a extensão. |
| `password authentication failed` | Confira o usuário completo do Session pooler e a senha PostgreSQL. |
| Login do Supabase funciona, mas a API responde 401 | Confira se o Expo e o Spring apontam para o mesmo projeto e se o JWT foi emitido com a chave ativa assimétrica. Entre novamente depois de mudar a chave. |
| Navegador bloqueia a chamada por CORS | Defina `LOREBOOK_WEB_ORIGIN` com a origem exata do LoreBook Web. O padrão é `http://localhost:8081`. Reinicie a API. |

## Configurar a Lore

A conta administrativa é atribuída conforme o [guia da primeira conta admin](../README.md#configurar-o-primeiro-administrador-online). As configurações abaixo são opcionais para login, sincronização e compra simulada.

### Conexão externa compatível com OpenAI

Para salvar a chave do provedor no painel, gere uma chave de proteção persistente. O servidor usa essa chave para cifrar a credencial no PostgreSQL. Em PowerShell, depois de criar o arquivo do backend:

```powershell
$arquivoLoreBook = Join-Path $env:LOCALAPPDATA 'LoreBook\backend.env'
if (!(Select-String -LiteralPath $arquivoLoreBook -Pattern '^\s*LOREBOOK_AI_CONFIG_KEY\s*=\s*\S' -Quiet)) {
    $bytesLoreBook = New-Object byte[] 32
    $geradorLoreBook = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $geradorLoreBook.GetBytes($bytesLoreBook) } finally { $geradorLoreBook.Dispose() }
    Add-Content -LiteralPath $arquivoLoreBook -Value ("`r`nLOREBOOK_AI_CONFIG_KEY=" + [Convert]::ToBase64String($bytesLoreBook))
}
```

Reinicie o Spring e entre no app como admin. Abra **Conta → Painel administrativo → Configuração da Lore → Conexão personalizada**. Informe a URL base, a chave do provedor e o ID do modelo. Use **Buscar modelos** quando o serviço oferecer a listagem. Salve a conexão e ative o chat.

A integração espera `POST /chat/completions`, autenticação Bearer e, para a descoberta opcional, `GET /models`. A URL base externa usa HTTPS. `LOREBOOK_AI_ALLOWED_HOSTS` pode acrescentar domínios confiáveis, separados por vírgula. Mantenha a mesma `LOREBOOK_AI_CONFIG_KEY` entre reinícios para ler as credenciais já cadastradas.

### Ollama e configuração do servidor

- **Ollama local** · Rode o Ollama na máquina do Spring e confira os modelos com `ollama list`. Adicione `LOREBOOK_AI_ALLOW_LOCAL_OLLAMA=true` ao arquivo privado, reinicie a API e escolha **Usar endereço do Ollama local**. O endereço usado pelo servidor é `http://127.0.0.1:11434/v1`, com a chave vazia.
- **Configuração do servidor** · Para a integração padrão do servidor, defina `GEMINI_API_KEY` no arquivo privado. `LOREBOOK_GEMINI_MODEL` seleciona o modelo inicial e `LOREBOOK_AI_REQUEST_LIMIT` define a cota global inicial, de 100 chamadas em uma janela de 24 horas por padrão. O painel pode substituir essas escolhas.

Na compra de créditos do protótipo, mantenha `LOREBOOK_PAYMENTS_MODE=simulated` ou deixe a variável com seu valor padrão. O simulador confirma ou recusa o pedido cerca de três segundos após a criação e o Spring aplica os créditos apenas após confirmação. Pedidos pendentes expiram em 15 minutos. O limite é de cinco compras pagas por usuário no dia de São Paulo.

## API e arquitetura

As rotas abaixo usam o **access token de usuário** emitido pelo Supabase Auth no cabeçalho `Authorization: Bearer …`. Teste com uma conta do projeto de desenvolvimento. O primeiro acesso à API resolve a conta local do backend, cria o perfil `USER` quando necessário e concede o bônus de boas-vindas. O JWT define o proprietário dos recursos. Uma chamada sem token válido recebe 401, e um recurso de outro autor recebe 404.

| Rota | Operação |
| --- | --- |
| `GET /api/me` | Perfil da conta |
| `/api/projects`, `/api/projects/{id}` | CRUD de obras |
| `/api/projects/{id}/chapters`, `/api/projects/{id}/chapters/{chapterId}` | CRUD de capítulos |
| `GET/PUT /api/sync/v2/projects/{id}` | Revisão e sincronização de obra, capítulos e planejamento |
| `GET/POST/DELETE /api/projects/{id}/ai/chat` | Consultar, enviar ou apagar a conversa |
| `POST /api/projects/{id}/ai/chat/stream` | Receber a resposta por partes |
| `POST /api/projects/{id}/ai/actions` | Executar ação no editor |
| `GET /api/credits` | Saldo e extrato |
| `GET /api/credits/packages` | Catálogo de pacotes ativos |
| `POST /api/credits/orders`, `GET /api/credits/orders/{id}` | Iniciar ou consultar um pedido |
| `/api/admin/users`, `/api/admin/diagnostics` | Contas, status e diagnóstico administrativo |
| `GET/PUT /api/admin/ai`, `POST /api/admin/ai/models` | Configurar a Lore e consultar modelos |
| `GET/POST /api/admin/users/{id}/credits` | Consultar extrato e conceder créditos |
| `GET /api/admin/credits/packages`, `PUT /api/admin/credits/packages/{code}` | Listar pacotes e alterar o status |

Em cada feature, `domain` reúne regras e tipos, `application` coordena os casos de uso, `infrastructure` implementa persistência e integrações, e `web` traduz as chamadas HTTP. As migrações estão em `src/main/resources/db/migration/`. As sincronizações carregam uma revisão da obra e um UUID de operação, que permite repetir uma requisição sem aplicá-la duas vezes. Uma edição em conflito é preservada numa cópia.

## Testes e empacotamento

Na pasta `backend`, `mvn test` executa os testes unitários. Para incluir a suíte de API, configure as três variáveis para um **PostgreSQL exclusivo de teste** com codificação `UTF8` e locale que reconheça letras acentuadas, como `C.UTF-8`. O usuário precisa poder criar e alterar o schema `lorebook`.

```powershell
$env:LOREBOOK_TEST_DB_URL = 'jdbc:postgresql://localhost:5432/lorebook_test'
$env:LOREBOOK_TEST_DB_USER = 'USUARIO_DE_TESTE'
$env:LOREBOOK_TEST_DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Senha do banco de teste' -AsSecureString)).Password
mvn test
```

Sem `LOREBOOK_TEST_DB_URL`, os testes que precisam do PostgreSQL são pulados. A suíte usa tokens e JWKS de teste. Para gerar o JAR executável em `target/`, rode `mvn package`.
