# LoreBook

LoreBook é um protótipo acadêmico da PUC Goiás para escrever e organizar histórias. O autor reúne o manuscrito, as fichas de personagens, a Bíblia da obra e as anotações no mesmo espaço. O editor funciona em telas pequenas e no navegador. A assistente Lore ajuda a consultar a obra e sugerir alterações que o autor pode revisar antes de aplicar.

**Equipe** · Pedro Henrique de Araujo Pereira e Henrique Borges da Silva

**Projeto** · Análise e Desenvolvimento de Sistemas, Projeto Integrador 2026/2

## Escolha o modo de execução

| Modo | O que é necessário | O que você pode testar |
| --- | --- | --- |
| Demonstração local | Node.js e Expo | Conta local de demonstração, biblioteca, editor, fichas, Bíblia e anotações no SQLite |
| Conta LoreBook | Expo, API Spring Boot e um projeto Supabase | Cadastro e login, escrita offline com a mesma conta, sincronização, painel administrativo, carteira e loja de créditos |
| Conta LoreBook com IA | Ambiente online e um provedor configurado pelo administrador | Chat da obra, busca em capítulos sincronizados e ações de IA no editor |

A loja usa **Pix simulado** e funciona mesmo com a Lore desativada. A escrita, o planejamento e a sincronização também independem de um provedor de IA.

## Pré-requisitos

| Ferramenta | Versão ou equipamento |
| --- | --- |
| Git | Para clonar o código |
| Node.js e npm | Node.js 22 LTS atualizado, a partir de 22.13 |
| Navegador | Chrome ou Edge atual para testar Expo Web e SQLite com WebAssembly |
| Java e Maven | JDK 21 e Maven 3.9+ para executar a API. Confira o Java usado com `mvn -version` |
| Supabase | Projeto de desenvolvimento para autenticação e PostgreSQL no modo online |
| Dispositivo móvel | Android físico ou emulador com cliente compatível com Expo SDK 57. Para o simulador iOS, use macOS e Xcode |

## 1. Baixar o código e instalar as dependências

Execute no PowerShell a partir da pasta onde deseja criar a cópia do projeto. Se já extraiu o código, abra diretamente a pasta que contém `package.json` e `App.tsx`.

```powershell
git clone https://github.com/pharaujodev/Prototipo-LoreBook.git
cd Prototipo-LoreBook
node --version
npm ci
```

O mesmo comando de instalação vale no Bash.

### Testar só o modo local

Comece com o Expo sem uma configuração online preenchida. Rode na raiz do projeto:

```powershell
npm run web:preview
```

O comando exporta o app e serve a prévia em [http://localhost:8081](http://localhost:8081) com os cabeçalhos do SQLite Web. Abra a página e crie uma conta de demonstração. A primeira conta local recebe o perfil de administrador e as obras de exemplo. Esse perfil pertence ao banco local deste navegador ou aparelho.

Para usar a conta online, prossiga para a configuração da API.

## 2. Preparar o Supabase e iniciar a API

1. Crie ou selecione um projeto Supabase de desenvolvimento. No painel, obtenha a **Project URL**, a chave **Publishable**, os dados de **Connect → Session pooler** e o certificado CA do banco.
2. Configure o login por e-mail e confira se a assinatura dos tokens usa uma chave assimétrica ativa, **ECC (P-256/ES256)** ou **RSA (RS256)**.
3. Abra um terminal separado. Siga [Configuração e execução da API](backend/README.md#configuração-e-execução) para criar o arquivo privado `backend.env`, configurar a conexão PostgreSQL e executar o Spring Boot. O arquivo fica fora do repositório e é carregado pelo Spring nas próximas sessões.
4. Aguarde a inicialização do Spring e do Flyway. A API usa `http://localhost:8080` por padrão. O Flyway cria o schema `lorebook` e aplica as migrações até a V11 automaticamente.

## 3. Configurar e iniciar o Expo

No terminal do app, aberto na raiz, crie a configuração do frontend a partir do exemplo:

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

Se `.env.local` já existir, abra o arquivo existente. No Bash, use `cp .env.example .env.local` para a primeira configuração.

Preencha as três variáveis com os dados do mesmo projeto Supabase usado no Spring:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_SUA_CHAVE
EXPO_PUBLIC_LOREBOOK_API_URL=http://localhost:8080
```

As variáveis `EXPO_PUBLIC_*` entram no código distribuído ao cliente. Guarde a senha do PostgreSQL, as chaves de provedor e as chaves administrativas apenas no servidor. Consulte a [documentação do Expo sobre variáveis de ambiente](https://docs.expo.dev/guides/environment-variables/).

Com a API ainda rodando, inicie a prévia Web:

```powershell
npm run web:preview
```

Abra [http://localhost:8081](http://localhost:8081). Use esse endereço como origem da Web. Depois de mudar a configuração do app ou editar seu código, encerre a prévia com `Ctrl+C` e rode o comando novamente para exportar as mudanças.

### Executar no celular ou no emulador

| Alvo | URL da API no `.env.local` |
| --- | --- |
| Web no computador que roda a API | `http://localhost:8080` |
| Celular na mesma rede do computador | `http://IP_DO_COMPUTADOR:8080` |
| Android Studio Emulator | `http://10.0.2.2:8080` |
| Simulador iOS no Mac que roda a API | `http://localhost:8080` |

No Windows, use `ipconfig` para achar o IPv4 do computador na rede local. Para um aparelho físico, mantenha celular e computador na mesma rede e deixe a porta da API acessível nessa rede. Após atualizar a URL, reinicie o Expo. Execute `npm start` para abrir o projeto com um cliente Expo compatível, ou `npm run android` para usar um emulador Android em execução. Em macOS, `npm run ios` abre o simulador iOS.

## 4. Primeiro acesso e testes manuais

1. **Conta online** · No app, escolha **Criar conta**. Confirme o e-mail quando o Supabase solicitar e entre pela primeira vez com internet. Ao primeiro acesso à API, o Spring registra o perfil `USER` e concede 20 créditos de boas-vindas.
2. **Obra e planejamento** · Crie uma obra e um capítulo. No editor, experimente **B**, **I**, **¶** e **Prévia**, depois toque em **Salvar capítulo**. Crie também uma ficha, uma anotação e um item da Bíblia.
3. **Sincronização** · Mantenha o app aberto, desconecte a rede, altere o capítulo e salve. Reconecte e aguarde a sincronização. Abra a mesma conta em outro aparelho ou perfil de navegador e confira o conteúdo. Uma edição concorrente pode gerar cópia de conflito para preservar os dois textos.
4. **Créditos** · Vá a **Conta → Carteira de créditos → Loja de créditos**. Escolha um pacote e teste uma recusa e uma aprovação no checkout. Confira o valor atualizado e o lançamento no extrato após aprovar. O QR é ilustrativo.
5. **Admin e Lore** · Atribua o primeiro perfil administrativo e configure o provedor seguindo as seções abaixo. Em uma obra sincronizada, abra **Chat da obra** ou **Ações de IA** no editor e confira o envio, a prévia e o extrato.

Cada aparelho precisa de internet no primeiro login. Depois, a sessão e o acervo local permitem continuar escrevendo offline. O editor exige salvar para colocar a mudança na fila. Na Web, mantenha a aba aberta durante o teste offline.

### Configurar o primeiro administrador online

1. Entre no LoreBook com a conta que vai administrar o projeto, para criar seu perfil no banco.
2. Em **Supabase → Authentication → Users**, copie o UID dessa conta. No SQL Editor do projeto de desenvolvimento, substitua o UID no comando:

```sql
UPDATE lorebook.accounts
SET role = 'ADMIN'
WHERE user_id = 'UID_DA_CONTA_ADMIN'::uuid
RETURNING email, role, status;
```

3. Confira o retorno, saia e entre de novo. Abra **Conta → Painel administrativo** para consultar contas, ativar ou desativar perfis `USER`, conceder créditos, gerenciar pacotes e configurar a Lore.

### Configurar a Lore

Siga [Configuração da Lore no backend](backend/README.md#configurar-a-lore) para preparar a proteção das credenciais. Em **Conta → Painel administrativo → Configuração da Lore**, escolha a conexão, o modelo e a cota de solicitações. Depois salve e ative o chat.

- **Chat da obra** · O autor pode anexar trechos, fichas e entradas da Bíblia. Com **Buscar na obra** ativo, a API seleciona até três passagens relevantes dos capítulos sincronizados. O chat pode indicar os capítulos consultados. Cada resposta válida custa 1 crédito.
- **Ações no editor** · **Continuar daqui** custa 2 créditos. **Reescrever trecho**, **Melhorar diálogo** e **Intensificar emoção** custam 1. O autor decide se aplica o texto da prévia. Falhas de geração devolvem os créditos reservados.
- **Loja** · Os pacotes simulados dão 50 créditos por R$ 4,90, 150 por R$ 12,90 ou 400 por R$ 29,90. Para testar o aviso de saldo e o retorno à mensagem ou seleção, siga o [guia de créditos](GUIA_CREDITOS.md#teste-manual).

### Importar obras da antiga conta local

Em **Conta → Importar obras antigas**, entre na conta local anterior e selecione as obras a copiar. O acervo original continua no aparelho. O LoreBook preserva como cópia de conflito uma edição local pendente quando já existe uma versão correspondente na conta online.

## Arquitetura e privacidade

| Parte | Responsabilidade |
| --- | --- |
| `src/presentation/` | Telas, componentes e navegação |
| `src/application/` | Hooks, sessões, fila de sincronização e casos de uso do app |
| `src/domain/` | Tipos, validações, permissões e regras puras |
| `src/data/repositories/` e `src/infrastructure/` | SQLite, SecureStore e clientes HTTP |
| `backend/` | API Spring Boot com features em `domain`, `application`, `infrastructure` e `web` |
| `docs/` | Documentação acadêmica, modelagem e apresentação |

O **SQLite** mantém os dados neste dispositivo. O **Supabase Auth** autentica o usuário e emite o JWT. O **Spring Boot** valida o token, aplica as regras de acesso e sincroniza pelo PostgreSQL do Supabase. Cada autor acessa suas próprias obras. O administrador consulta dados de conta e metadados das obras, sem acesso aos manuscritos ou aos capítulos individuais de terceiros.

O envio à Lore ocorre quando o autor aciona o chat ou uma ação de IA. A conexão escolhida pelo administrador recebe a mensagem e o contexto pertinente à operação, como anexos selecionados, passagens recuperadas ou texto próximo da seleção. O histórico do chat pertence à obra da conta autenticada.

## Verificações de desenvolvimento

Na raiz do app:

```powershell
npm run typecheck
npm test
```

Na pasta `backend`:

```powershell
mvn test
```

Os testes de integração do backend usam um [PostgreSQL separado para testes](backend/README.md#testes-e-empacotamento). Para gerar a versão Web, rode `npx expo export --platform web` na raiz. O comando `npm run web:preview` já aplica os cabeçalhos localmente. Em outra hospedagem, o servidor que hospedar `dist` deve enviar `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: credentialless` para o SQLite Web.

## Problemas comuns

| Sintoma | Confira |
| --- | --- |
| Abre no modo local quando você esperava login online | As três variáveis no `.env.local` da raiz. Reinicie o Expo após a alteração. |
| O app informa que a API está indisponível | O log de inicialização do Spring, o endereço do backend e, na Web, a origem configurada em `LOREBOOK_WEB_ORIGIN`. |
| A biblioteca Web não abre ou o navegador acusa erro de `SharedArrayBuffer` | Abra a aplicação por `npm run web:preview` em `http://localhost:8081` para receber os cabeçalhos do SQLite Web. |
| A sincronização continua pendente | Salve o capítulo, deixe o app aberto e aguarde a rede voltar. **Conta → Sincronizar agora** permite antecipar a tentativa. |
| A loja ou o chat aparece indisponível | Confirme o login online e a inicialização com a migração V11. Para usar a Lore, confira também o provedor ativo e se a obra está sincronizada. |
| O Spring informa `Could not open SSL root certificate file` | Em `sslrootcert`, aponte para o arquivo CA baixado, como `C:\certs\supabase.crt`. Veja o [passo do certificado](backend/README.md#1-obter-os-dados-no-supabase). |

O SQLite Web guarda os dados por origem. Trocar host/porta ou limpar os dados do navegador muda o acervo acessível naquele navegador. Use uma conta de teste e conteúdo fictício ao validar integrações com serviços externos.
