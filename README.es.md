# Gitloom

**Español** · [English](README.md) · [简体中文](README.zh-CN.md)

Gitloom es un cliente Git de escritorio multiplataforma (Windows, macOS y Linux), local-first, construido con Tauri 2 (Rust) y React/TypeScript sobre el Git CLI instalado en el sistema. Es una bifurcación independiente de [OpenGitDesktop](https://github.com/CariSoftwareBR/OpenGitDesktop) y se distribuye bajo la licencia [GPL-2.0](LICENSE).

- Interfaz en chino simplificado (predeterminado en el primer inicio), portugués, inglés y español; elige otro idioma en Configuración.
- Repositorios alojados en GitHub, GitLab u otros servidores Git, configurados por proyecto.
- Asistente de IA supervisado: toda acción que modifica el repositorio requiere tu aprobación antes de ejecutarse; usa tus proveedores de IA o ninguno.
- Datos, configuración e inicio de sesión se guardan por separado de OpenGitDesktop.
- La actualización automática está desactivada en esta versión; instala cada versión nueva desde Releases.

## Descargar e instalar

Descarga el instalador de la [última versión](https://github.com/nobugd/OpenGitDesktop/releases/latest):

| Sistema | Archivo |
|---|---|
| Windows 10 / 11 (x64) | `Gitloom_<versión>_x64-setup.exe` |
| Debian / Ubuntu / Mint (x64) | `Gitloom_<versión>_amd64.deb` |
| Otros Linux (x64) | `Gitloom_<versión>_amd64.AppImage` |
| macOS (Apple Silicon) | `Gitloom_<versión>_aarch64.dmg` |

O instálalo con un comando:

```powershell
# Windows (PowerShell)
irm https://raw.githubusercontent.com/nobugd/OpenGitDesktop/main/install.ps1 | iex
```

```bash
# Linux / macOS
curl -fsSL https://raw.githubusercontent.com/nobugd/OpenGitDesktop/main/install.sh | bash
```

Necesitas **Git** instalado en el sistema. La guía completa está en [INSTALL.md](INSTALL.md).

## Documentación

- [README.md](README.md) · [README.zh-CN.md](README.zh-CN.md)
- [Guía de instalación](INSTALL.md)
- [Compilar desde el código](GitWeb/README.es.md)
- [Cómo contribuir](CONTRIBUTING.md) · [Seguridad](SECURITY.md)
- [Licencia GPL-2.0](LICENSE)

## Atribución

Gitloom es un proyecto independiente basado en [OpenGitDesktop](https://github.com/CariSoftwareBR/OpenGitDesktop) de [CariSoftwareBR](https://github.com/CariSoftwareBR), distribuido bajo GPL-2.0. Los nombres y logos de terceros pertenecen a sus respectivos dueños; Gitloom no está afiliado, patrocinado ni respaldado por ellos.
