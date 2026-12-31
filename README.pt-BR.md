<h1 align="center"><img src="docs/assets/brand/banner.png" alt="Gitloom" width="100%"></h1>

**Português** · [English](README.md) · [简体中文](README.zh-CN.md)

Gitloom é um cliente Git de desktop local-first com Windows como plataforma principal (também publica builds para Linux), construído com Tauri 2 (Rust) e React/TypeScript sobre o Git CLI instalado no sistema. É uma bifurcação independente do [OpenGitDesktop](https://github.com/CariSoftwareBR/OpenGitDesktop) e é distribuído sob a licença [GPL-2.0](LICENSE).

- Interface em chinês simplificado (padrão na primeira execução), português, inglês e espanhol; escolha outro idioma em Configurações.
- Repositórios hospedados no GitHub, GitLab ou em outros servidores Git, configurados por projeto.
- Assistente de IA supervisionado: toda ação que altera o repositório requer a sua aprovação antes de rodar; use os seus provedores de IA ou nenhum.
- Dados, configurações e login são guardados separadamente do OpenGitDesktop.
- Atualização automática assinada pelo GitHub Releases: verifica e baixa em segundo plano e só instala depois que você confirma a reinicialização em Sobre.

## Baixar e instalar

Baixe o instalador da [última versão](https://github.com/nobugd/Gitloom/releases/latest):

| Sistema | Arquivo |
|---|---|
| Windows 10 / 11 (x64) | `Gitloom_<versão>_x64-setup.exe` |
| Debian / Ubuntu / Mint (x64) | `Gitloom_<versão>_amd64.deb` |
| Outros Linux (x64) | `Gitloom_<versão>_amd64.AppImage` |

Ou instale com um comando:

```powershell
# Windows (PowerShell)
irm https://raw.githubusercontent.com/nobugd/Gitloom/main/install.ps1 | iex
```

```bash
# Linux
curl -fsSL https://raw.githubusercontent.com/nobugd/Gitloom/main/install.sh | bash
```

Você precisa ter **Git** instalado no sistema. O guia completo está em [INSTALL.md](INSTALL.md).

## Documentação

- [README.md](README.md) · [README.zh-CN.md](README.zh-CN.md)
- [Guia de instalação](INSTALL.md)
- [Compilar do código-fonte](GitWeb/README.md)
- [Como contribuir](CONTRIBUTING.md) · [Segurança](SECURITY.md)
- [Licença GPL-2.0](LICENSE)

## Atribuição

Gitloom é um projeto independente baseado no [OpenGitDesktop](https://github.com/CariSoftwareBR/OpenGitDesktop) de [CariSoftwareBR](https://github.com/CariSoftwareBR), distribuído sob a GPL-2.0. Nomes e logos de terceiros pertencem aos seus respectivos donos; o Gitloom não é afiliado, patrocinado nem endossado por eles.
