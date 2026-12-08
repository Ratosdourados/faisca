# Conectar Instagram, Facebook e TikTok ao Faísca Studio

O Faísca publica os vídeos direto do seu computador (o arquivo mp4 renderizado é enviado para a rede social). Para isso, cada rede exige que **você** crie um "app de desenvolvedor" gratuito na sua própria conta. Não há servidor do Faísca no meio: as chaves ficam só no seu computador.

Resumo do que você vai precisar:

| Rede | Onde criar o app | O que colar no Faísca (Configurações) | Funciona antes da revisão? |
|---|---|---|---|
| Facebook (Páginas) | developers.facebook.com | `metaAppId`, `metaAppSecret` | Sim, para as suas Páginas (você é administrador do app) |
| Instagram (conta profissional ligada a uma Página) | o mesmo app da Meta | os mesmos campos da Meta | Sim, para as suas contas |
| Instagram (login direto, sem Página) — opcional | o mesmo app da Meta, produto Instagram | `instagramAppId`, `instagramAppSecret` | Sim, para contas adicionadas como testadoras |
| TikTok | developers.tiktok.com | `tiktokClientKey`, `tiktokClientSecret` | Sim, mas os vídeos saem **privados ("Só eu")** até a auditoria |

> O Faísca precisa estar rodando em `http://127.0.0.1:4777` (porta 4777) para os endereços de retorno abaixo funcionarem.

---

## 1. Meta (Facebook e Instagram)

### 1.1 Pré-requisitos

- Uma **Página do Facebook** da qual você é administrador.
- Para o Instagram: a conta precisa ser **profissional** (Empresa ou Criador de conteúdo). No app do Instagram: Configurações → Tipo de conta e ferramentas → Mudar para conta profissional.
- Para publicar no Instagram pelo login do Facebook (recomendado), a conta do Instagram precisa estar **vinculada à Página** (no Facebook: Página → Configurações → Contas vinculadas → Instagram).

### 1.2 Criar o app

1. Acesse <https://developers.facebook.com/apps> e entre com seu Facebook. Se for o primeiro acesso, conclua o cadastro de desenvolvedor.
2. Clique em **Criar app**.
3. Em "Casos de uso", escolha **Gerenciar tudo na sua Página** (Manage everything on your Page). Se aparecer a opção, adicione também **Gerenciar mensagens e conteúdo no Instagram** (Instagram). Em versões do painel que pedem o tipo de app, escolha **Outro → Empresa (Business)**.
4. Dê um nome (ex.: "Faísca de Fulano") e o seu e-mail. Ligar a um portfólio empresarial é opcional.
5. Depois de criado, vá em **Configurações do app → Básico** e copie:
   - **ID do app** → campo `metaAppId` no Faísca
   - **Chave secreta do app** (clique em Mostrar) → campo `metaAppSecret`

### 1.3 Permissões

No **Painel → Casos de uso → Personalizar**, garanta que estas permissões estejam adicionadas (botão **Adicionar**):

- Facebook (Páginas): `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `business_management`
- Instagram via Facebook: `instagram_basic`, `instagram_content_publish` (além de `pages_show_list`, `pages_read_engagement`, `business_management`)

Com o app em **modo Desenvolvimento**, essas permissões já funcionam para quem tem função no app (você, como administrador) — **não precisa de Análise do app (App Review)** para publicar nas suas próprias Páginas e contas.

### 1.4 Endereço de retorno (redirect URI)

No menu do app, abra **Facebook Login** (ou **Facebook Login for Business**) → **Configurações** e:

- Em **URIs de redirecionamento do OAuth válidos**, adicione exatamente:

  ```
  http://localhost:4777/api/social/callback/meta
  ```

- Deixe **Login no OAuth do cliente** e **Login no OAuth da Web** ativados.
- Clique em **Salvar alterações**.

Importante:

- Use `localhost`, **não** `127.0.0.1`. A Meta só aceita endereços `http://` quando o host é `localhost`, e **somente com o app em modo Desenvolvimento**. Se o painel recusar o endereço com a mensagem de que "localhost é permitido automaticamente em modo de desenvolvimento", tudo bem: deixe a lista sem ele e salve — o login vai funcionar mesmo assim.
- Se o seu app usar **Facebook Login for Business** e o login reclamar de escopos inválidos, crie uma **Configuração** (Facebook Login for Business → Configurações → Criar configuração, tipo de token "Token de acesso do usuário", com as permissões acima) e cole o **ID da configuração** no campo `metaConfigId` do Faísca.

### 1.5 Conectar no Faísca

1. Em **Configurações**, cole `metaAppId` e `metaAppSecret` e salve.
2. Em **Perfis**, clique em **Conectar Facebook** ou **Conectar Instagram**.
3. Na janela da Meta, clique em **Continuar** e, quando perguntar, **marque todas as Páginas e contas do Instagram** que o Faísca pode usar e todas as permissões.
4. Cada Página (e cada Instagram profissional vinculado) aparece como um perfil.

Os tokens de Página obtidos assim **não expiram**; só será preciso reconectar se você trocar a senha do Facebook, remover o app ou tirar as permissões.

### 1.6 Modo Desenvolvimento x Publicado (Live)

- **Em Desenvolvimento**: tudo funciona para você, mas a Meta avisa que conteúdo criado por apps em desenvolvimento pode ficar visível **só para quem tem função no app**. Se os seus Reels do Facebook não aparecerem para o público, publique o app:
- **Publicar o app (Live)**: em **Configurações do app → Básico**, preencha **URL da Política de Privacidade** (pode ser uma página simples sua, como um Google Doc público) e **exclusão de dados**, escolha uma categoria, e use **Publicar**. Para usar só nas suas próprias Páginas/contas, as permissões de "Acesso padrão" bastam — **não é preciso App Review**. A Meta pode pedir verificação da empresa (Business Verification) para publicar alguns apps.
- **Atenção**: com o app em Live, a Meta deixa de aceitar o retorno `http://localhost`. Faça assim: conecte os perfis **antes** de publicar o app (os tokens continuam valendo depois). Se precisar reconectar mais tarde, volte o app para Desenvolvimento por alguns minutos, reconecte, e publique de novo.
- Alternativa avançada: cadastre um endereço `https://` qualquer que seja seu (ex.: `https://localhost/faisca-meta/`) na lista de redirecionamento e coloque o mesmo valor no campo `metaRedirectUri` do Faísca. Aí o Faísca usa o fluxo **"colar a URL"** (ver seção 3).

### 1.7 Limites da Meta

- Reels do Facebook: vertical 9:16 (1080×1920 recomendado), **3 a 90 segundos**.
- Reels do Instagram: 9:16, **3 segundos a 15 minutos**, mp4 H.264 + AAC; até **100 publicações por API a cada 24 h** por conta.
- A capa personalizada é enviada só para o Facebook. A API do Instagram só aceita capa por link público, então no Instagram vale o primeiro quadro do vídeo.

---

## 2. Instagram com login direto (opcional, sem Página do Facebook)

Use só se a sua conta profissional do Instagram **não** estiver vinculada a uma Página.

1. No mesmo app da Meta, adicione o produto **Instagram** → **Configuração da API com login do Instagram**.
2. Nessa tela, copie o **ID do app do Instagram** e a **Chave secreta do app do Instagram** (são diferentes do ID do app da Meta!) → campos `instagramAppId` e `instagramAppSecret` no Faísca.
3. Em **Funções do app → Funções → Testadores do Instagram** (ou na própria tela da API), adicione a sua conta do Instagram. Depois, no Instagram (site ou app): Configurações → **Apps e sites → Convites de testador** → aceitar.
4. Em **Configurar o login de empresa do Instagram → Configurações de login da empresa → URIs de redirecionamento do OAuth**, adicione exatamente:

   ```
   https://localhost/faisca-instagram/
   ```

   (A Meta exige `https`. Nada responde nesse endereço — é de propósito, veja abaixo.) Se o painel recusar `localhost`, use qualquer endereço `https://` que seja seu e coloque o mesmo valor no campo `instagramRedirectUri` do Faísca.
5. Permissões necessárias: `instagram_business_basic` e `instagram_business_content_publish` (Acesso padrão basta para contas suas adicionadas como testadoras).
6. No Faísca, **Perfis → Conectar Instagram (login direto)** e siga o fluxo "colar a URL" (seção 3).

O token desse login dura **60 dias** e o Faísca o renova sozinho quando você publica. Se ficar 60 dias sem publicar, reconecte.

---

## 3. Fluxo "colar a URL" (quando o retorno não volta sozinho ao Faísca)

Acontece no login direto do Instagram (e no Facebook se você configurou um `metaRedirectUri` https).

1. Clique em **Conectar** no Faísca. Abre a página de login da rede.
2. Autorize. O navegador vai para `https://localhost/faisca-instagram/?code=...` e mostra **"Não é possível acessar esse site"** — isso é esperado.
3. **Copie a URL inteira** da barra de endereços (Ctrl+L, Ctrl+C).
4. Volte ao Faísca e cole no campo **"Cole aqui a URL"**. Confirme.

O código vale por 1 hora e só pode ser usado uma vez. Se der erro, clique em Conectar de novo.

---

## 4. TikTok

### 4.1 Criar o app

1. Acesse <https://developers.tiktok.com>, entre com sua conta do TikTok e vá em **Manage apps → Connect an app** (Criar app). Escolha uso individual/pessoal se for perguntado.
2. Preencha nome, ícone, categoria, descrição, e os links de **Termos de Serviço** e **Política de Privacidade** (podem ser páginas simples suas).
3. Em **Platforms**, marque **Desktop** (é o tipo que aceita retorno para o seu próprio computador). Não use "Web": a Web exige `https` e não aceita `localhost`.
4. Em **Products**, adicione:
   - **Login Kit**
   - **Content Posting API** → ative **Direct Post**
5. Em **Scopes**, garanta: `user.info.basic` e `video.publish`.
6. Em **Login Kit → Redirect URI (Desktop)**, adicione exatamente:

   ```
   http://127.0.0.1:4777/api/social/callback/tiktok
   ```

   (O TikTok, para Desktop, só aceita `localhost`/`127.0.0.1` com porta. O Faísca usa `127.0.0.1`.)
7. Copie **Client key** → `tiktokClientKey` e **Client secret** → `tiktokClientSecret` no Faísca.
8. Envie o app para revisão (**Submit for review**) do próprio app/escopos, como o painel pedir. Enquanto ele não estiver aprovado, use a aba **Sandbox** do painel (se disponível) e adicione sua conta como **Target user** para testar.

### 4.2 Antes da auditoria (o que funciona)

O TikTok tem duas etapas: a revisão do app (libera os escopos) e a **auditoria do Content Posting API** (libera vídeos públicos). Antes da auditoria:

- Todos os vídeos publicados pelo app saem como **"Só eu" (SELF_ONLY)** — o Faísca já envia assim e avisa.
- A sua **conta do TikTok precisa estar privada** no momento da publicação (Configurações e privacidade → Privacidade → Conta privada). Se estiver pública, o TikTok recusa com a mensagem "app não auditado só pode publicar em contas privadas".
- No máximo 5 contas diferentes podem publicar por dia pelo app (para você sozinho, sem problema).
- Para tornar um vídeo público depois: deixe a conta pública e, no app do TikTok, mude a privacidade do vídeo para "Todos".

### 4.3 Depois da auditoria

Peça a auditoria em **Content Posting API → Apply for audit** (o TikTok pede vídeo demonstrando o app e a tela de publicação). Quando aprovada, marque **"app já aprovado na auditoria"** (`tiktokAudited`) em Configurações do Faísca — aí o Faísca passa a respeitar a privacidade que você escolher (Todos, Seguidores, Amigos, Só eu), dentro das opções que a sua conta permite.

### 4.4 Conectar no Faísca

1. Em **Configurações**, cole `tiktokClientKey` e `tiktokClientSecret`.
2. Em **Perfis → Conectar TikTok**, autorize na janela do TikTok. O retorno volta sozinho ao Faísca.
3. O acesso dura 2 h e é renovado automaticamente; a renovação vale por 180 dias. Se o Faísca ficar mais de 180 dias sem usar a conta, reconecte.

### 4.5 Limites do TikTok

- Duração máxima: a que a sua conta permite (o Faísca consulta antes de enviar).
- Arquivo de até 4 GB; o envio é feito em partes de 10 MB.
- Cerca de 15 publicações por dia por conta (somando todos os apps).
- Capa: o TikTok usa um quadro do vídeo (a imagem de capa não é enviada).

---

## 5. Campos em Configurações do Faísca

| Campo | Obrigatório | De onde vem |
|---|---|---|
| `metaAppId` | para Facebook/Instagram | Meta → Configurações do app → Básico → ID do app |
| `metaAppSecret` | para Facebook/Instagram | Meta → Configurações do app → Básico → Chave secreta |
| `metaConfigId` | não | Facebook Login for Business → Configurações → ID da configuração |
| `metaRedirectUri` | não | só se você usar um retorno https próprio (fluxo colar) |
| `instagramAppId` | só no login direto do Instagram | Meta → Instagram → API com login do Instagram |
| `instagramAppSecret` | só no login direto do Instagram | idem |
| `instagramRedirectUri` | não | padrão `https://localhost/faisca-instagram/` |
| `tiktokClientKey` | para TikTok | TikTok for Developers → seu app → Client key |
| `tiktokClientSecret` | para TikTok | idem → Client secret |
| `tiktokAudited` | não | marque só depois da auditoria do Content Posting API |

## 6. Problemas comuns

- **"URL bloqueada" / "redirect_uri não corresponde"**: o endereço cadastrado precisa ser idêntico ao do Faísca, inclusive a barra final e `localhost` x `127.0.0.1`.
- **"App não configurado" / "App não está ativo" (Meta)**: entre com a mesma conta do Facebook que é administradora do app, ou adicione a sua conta em Funções do app.
- **"Permissão ausente"**: reconecte e marque todas as permissões e Páginas na janela da Meta; confira se as permissões estão adicionadas no caso de uso.
- **"A conta do Instagram precisa ser profissional"**: mude o tipo de conta no Instagram e (para o login pelo Facebook) vincule-a a uma Página.
- **"Vídeo longo demais"**: Reels do Facebook aceitam até 90 s; Instagram até 15 min; TikTok conforme a sua conta.
- **"O acesso expirou"**: clique em Reconectar no perfil.
