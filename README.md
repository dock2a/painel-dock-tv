# Painel Dock Tv

App de verdade (PWA instalável no celular Android) para controlar os clientes
de IPTV da Dock Tv: clientes ativos, agendados para entrar, vencimentos,
ativar/desativar, mensagem automática no WhatsApp com a chave Pix e lembrete
no dia de vender o acesso para cliente agendado.

Funciona **sem servidor**: os clientes ficam salvos no aparelho
(localStorage), abre offline depois de instalado e começa vazio.
O Firebase é opcional, para sincronizar e para notificação com o app fechado.

## Arquivos

| Arquivo | O que é |
|---|---|
| `index.html` | Tela do painel (entrada com a logo, abas Clientes/Agendados/Vencendo/Novo) |
| `styles.css` | Visual preto + azul claro platinado, tarjas e quadros |
| `app.js` | Regras: cadastro, inativo automático no vencimento, WhatsApp, lembretes |
| `manifest.webmanifest` | Faz o Android reconhecer como app instalável |
| `sw.js` | Service worker: offline, instalação e notificação push |
| `icons/` | Ícone do app: símbolo PD (P de Painel + D de Dock) em 96–512 px |
| `logo-entrada.jpg` / `logo-pd.png` | Logo aprovada (tela de entrada e topo) |
| `firebase-config.js` | Onde colar a configuração do Firebase (opcional) |
| `firebase-messaging-sw.js` | Push do Firebase com o app fechado (opcional) |

## Publicar no GitHub Pages (repositório `dock2a/painel-dock-tv`)

1. Criar o repositório **público** `painel-dock-tv` na conta `dock2a`.
2. Subir **todos os arquivos desta pasta** na raiz do repositório
   (o `index.html` tem que ficar na raiz, não dentro de outra pasta).
3. No repositório: **Settings → Pages → Branch: `main` / (root) → Save**.
4. Esperar 1–2 minutos. O endereço fica:
   `https://dock2a.github.io/painel-dock-tv/`
5. Abrir esse endereço no Chrome do celular → menu (⋮) →
   **Instalar aplicativo** (ou "Adicionar à tela inicial").
   O ícone PD aparece na tela inicial e abre em tela cheia, como app.

> Não subir nenhuma senha no repositório. A configuração do Firebase
> (abaixo) é pública por natureza; a proteção são as regras do Firestore.

## Como funciona hoje, sem Firebase

- Cadastro de cliente ativo ou agendado (nome, WhatsApp, plano, valor,
  entrada, vencimento), busca e filtros.
- Números em destaque: ativos, agendados até 31/01 com valor previsto,
  vencendo em 7 dias com total a receber e receita mensal.
- **Ativar/desativar** manual em cada cliente.
- **Inativo automático**: passou do vencimento sem renovar, fica inativo
  sozinho. Tocou em "Pagou · renovar", volta para ativo com novo vencimento.
- **Mensagem automática**: abre o WhatsApp do cliente com aviso de
  vencimento, promoção ou venda de acesso já escritos, com nome, valor,
  data e a chave Pix cadastrada (padrão já salva; troca em Novo →
  Configurações → Minha chave Pix).
- **Lembrete do dia**: cliente agendado para hoje aparece em destaque na
  tela inicial — "mandar mensagem para vender acesso" — com botão de
  WhatsApp. Com a permissão de notificação liberada (Novo → Ativar
  notificações), o aviso também chega como notificação com o app aberto
  ou em segundo plano, 1 vez por dia por cliente.
- **Backup**: em Novo → Configurações dá para baixar/restaurar uma cópia
  dos clientes. Fazer isso de vez em quando e ao trocar de celular.

### Limite honesto

Com o app **totalmente fechado**, nenhum site/PWA consegue se acordar
sozinho para avisar: quem entrega o aviso é um servidor de push.
É para isso que serve o Firebase abaixo. Sem ele, o lembrete espera em
destaque ao abrir o painel (e o DOCK pode lembrar pelo chat no dia).

## Ligar o Firebase (push com app fechado + sincronizar clientes)

Escolhido o Firebase porque o Cloud Messaging (FCM) é o caminho mais
simples e grátis para push real em PWA/Android, e o Firestore guarda os
clientes fora do aparelho. Não precisa mandar senha para ninguém: os
passos são feitos na conta Google do dono do painel.

1. Entrar em <https://console.firebase.google.com> com a conta Google e
   **Adicionar projeto** (nome sugerido: `painel-dock-tv`). Pode recusar
   o Google Analytics.
2. Na tela do projeto, tocar no ícone **`</>`** (Web), registrar o app com
   o apelido `Painel Dock Tv` e copiar o objeto `firebaseConfig` que aparece.
3. Colar esses valores em **`firebase-config.js`** (trocar cada `COLE_AQUI`)
   e os mesmos valores em **`firebase-messaging-sw.js`**.
4. **Firestore**: menu lateral **Firestore Database → Criar banco de dados**
   → modo de produção → região `southamerica-east1` (São Paulo).
   Depois, em **Regras**, deixar só o dono ler/escrever. Exemplo simples
   para começar (trocar pelo e-mail do dono depois de ligar o login):
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /painel/{doc} {
         allow read, write: if request.auth != null;
       }
     }
   }
   ```
   E ligar **Authentication → Sign-in method → Google** (ou e-mail/senha),
   para só o dono entrar. Sem login ligado, não deixar o banco aberto
   para qualquer um.
5. **Cloud Messaging**: engrenagem ⚙️ → **Configurações do projeto** →
   aba **Cloud Messaging** → em **Certificados push da Web**, gerar o par
   de chaves e copiar a **chave pública** para `vapidKey` no
   `firebase-config.js`.
6. Republicar os arquivos alterados no GitHub Pages, abrir o painel no
   celular e tocar em **Novo → Ativar notificações**. O aparelho registra
   um token no Firestore (`painel/aparelhos`) e os clientes passam a
   sincronizar em `painel/clientes`.

### O que ainda falta para o aviso sair sozinho no dia certo

Com os passos acima o celular **recebe** push. Para o aviso **ser enviado**
sozinho no dia do cliente agendado (e perto do vencimento), falta um
disparador no servidor — uma destas opções, nesta ordem de simplicidade:

1. **Cloud Function agendada** (plano Blaze, com cota grátis generosa):
   função diária que lê `painel/clientes`, acha agendados do dia e
   vencimentos próximos e manda FCM para os tokens de `painel/aparelhos`.
2. **GitHub Actions agendado** (grátis): workflow diário no próprio
   repositório chamando a API do FCM com uma chave de serviço guardada
   nos *Secrets* do repositório (nunca no código).

Enquanto o disparador não existe, o lembrete local (app aberto/segundo
plano) e o destaque ao abrir já cobrem o dia a dia.

## Atualizar o app depois de publicado

Editar os arquivos, subir de novo no repositório e trocar a versão do
cache em `sw.js` (`painel-dock-tv-v1` → `v2`, `v3`...). Os clientes
salvos no aparelho **não são apagados** em atualização.
