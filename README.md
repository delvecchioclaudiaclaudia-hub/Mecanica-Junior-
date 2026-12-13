# Mecânica Junior — Recepção de Veículos (MVP)

Aplicação web mobile-first/PWA com fluxo de recepção, campos de cliente e veículo, três fotos obrigatórias, fotos de avarias, gravação de áudio, conferência e envio ao backend.

## O que está implementado
- Interface responsiva com as cores vermelho, preto e branco e o logotipo fornecido.
- Fluxo de atendimento em etapas; validação básica de telefone e placa; máscara de CPF/CEP.
- Captura de fotos pela câmera/galeria do celular, miniaturas e possibilidade de refazer.
- Seleção SIM/NÃO para avarias e exigência de ao menos uma foto quando SIM.
- Gravação e reprodução de áudio via MediaRecorder.
- Endpoint real de transcrição no backend usando a API de áudio da OpenAI, quando `OPENAI_API_KEY` estiver configurada.
- Endpoint de envio que guarda registro e arquivos no servidor e tenta enviar o resumo textual pela WhatsApp Cloud API oficial quando configurada.
- PWA instalável e cache básico da interface.

## Pendências importantes antes de uso real
1. Definir o PIN dos funcionários em `EMPLOYEE_PIN`.
2. Para transcrição garantida em português, configurar `OPENAI_API_KEY`. O botão de transcrição usa o backend; sem chave, o mecânico pode digitar o relato.
3. Configurar a WhatsApp Business Platform/Cloud API: token, Phone Number ID e telefone administrativo em formato internacional. Validar o número, a conta, permissões e regras de conversa/modelos da Meta.
4. Este MVP envia o **texto** pelo endpoint oficial. Fotos e áudio são recebidos e armazenados no servidor, mas o envio automático de mídia para o WhatsApp ainda precisa ser implementado e homologado; não é declarado como concluído.
5. Configurar HTTPS, domínio, backups, política de retenção/exclusão e autenticação individual. O PIN compartilhado é somente uma barreira inicial de MVP.
6. Fazer revisão de segurança, testes de carga e testes reais em Android/iPhone antes de produção.

## Executar localmente
Requer Node.js 20 ou superior.

```bash
cp .env.example .env
# Edite .env e defina EMPLOYEE_PIN
npm install
npm start
```
Abra `http://localhost:3000`. Para câmera e microfone em celular, use um endereço HTTPS; navegadores normalmente bloqueiam essas permissões fora de `localhost`.

## Configuração da transcrição
Preencha `OPENAI_API_KEY` e, se necessário, `OPENAI_TRANSCRIPTION_MODEL`. O áudio é enviado ao endpoint de transcrição do servidor; a chave nunca vai para o navegador. Custos dependem do modelo e da tabela vigente do provedor.

## Configuração WhatsApp
Preencha `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ADMIN_TO` e `WHATSAPP_GRAPH_VERSION`. A Meta precisa autorizar o número e as permissões necessárias. O servidor não usa automação de WhatsApp Web.

## Armazenamento e privacidade
Os arquivos são gravados em `private_uploads/` e os metadados em `data/`. Esta versão não implementa expurgo automático nem painel de administração; portanto, não deve receber dados reais de clientes até a política de retenção, controle de acesso, backup, criptografia em repouso e rotina de exclusão serem configurados. Não exponha essas pastas publicamente.


## Publicação de teste no Render

O arquivo `render.yaml` prepara uma publicação gratuita para demonstração. **Não use essa hospedagem gratuita com dados reais de clientes**: o serviço gratuito dorme após inatividade e o disco local é temporário; fotos, áudios e arquivos podem desaparecer em reinicializações, suspensão ou nova publicação. O envio de mídia ao WhatsApp também não está implementado nesta versão.

O destino WhatsApp informado foi configurado como `5516997427012`. Ainda são necessários token e Phone Number ID da WhatsApp Cloud API, além de configurar um PIN forte.
