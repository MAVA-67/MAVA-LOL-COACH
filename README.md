# MAVA LoL Coach

Aplicación de escritorio para Windows (estilo companion app / Itero / DPM.LOL) conectada en tiempo real al **Cliente de League of Legends (LCU)**, **LoLalytics (1Trick & Matchups)**, **OP.GG** y **Google Gemini** (opcional).

---

## Descarga rápida para usuarios (Windows 10 / 11)

1. Ve a la pestaña **[Releases](https://github.com/MAVA-67/MAVA-LOL-COACH/releases)** del repositorio.
2. Descarga una de estas dos opciones:
   - **`MAVA-LoL-Coach-Setup-*.exe`** → Instalador clásico de Windows (crea acceso directo en el Escritorio y Menú Inicio).
   - **`MAVA-LoL-Coach-Portable-*.exe`** → Versión portable de un solo clic sin instalación.
3. Abre **MAVA LoL Coach**:
   - Si tienes **League of Legends abierto**, detectará automáticamente tu **Riot ID** y **Región**.
   - Si LoL está cerrado, introduce tu **`Nombre#TAG`** y servidor en la pestaña **Perfil** o **Ajustes**.

> Toda la configuración personal (caché de partidas, Champion Pool y API Key opcional de Gemini) se guarda localmente en tu carpeta de usuario (`%APPDATA%\MAVA LoL Coach`) y nunca sale de tu equipo.

---

## Funciones principales

- **En Vivo (Champ Select & In-Game)**:
  - Sincronización automática con Champ Select vía LCU local (`pick`, `hover`, bans, roles enemigos y blind/counter pick).
  - **3 modos de builds reales de LoLalytics** (`1. Mayor Winrate`, `2. Más Común`, `3. Contra Matchup` con fallback D+) + opciones personalizadas en Yasuo / Yone / Akali.
  - **Importación en 1 clic al Cliente de LoL**: páginas de **Runas**, **Hechizos (con Destello siempre en la `F`)** y **Conjuntos de Objetos** (incluyendo *Poción Reutilizable*, *Centinelas de Control*, *El Sello / Mejai* en AP y *Cull* en AD).
  - Champion Pool editable con tus **Mains** y recomendaciones fuera de pool según lo que necesite tu equipo.
- **Perfil multi-cola & KPIs**: historial unificado (SoloQ, Flex, Normales, ARAM, ARAM Mayhem, Arena), *Carry Score 0–100* y auditoría de fugas.
- **Matchups & Clasificación**: VODs High-Elo (Twitch + YouTube) y rankings SoloQ / OTPs por región.
- **Overlays In-Game**: CS/min objetivo, diferencias de oro en `TAB`, alertas de cooldowns enemigos / ultimates aliados y soporte OCR para aumentos de **ARAM Mayhem**.
- **Reproductor YouTube & YT Music integrado**: reproducción de música, mixes, recopilatorios y playlists dentro de la app sin podcasts ni contenido no musical.
- **Coach IA (Opcional)**: funciona en modo local sin claves, o conectando tu propia API Key gratuita/de pago de **Google AI Studio (Gemini)** desde **Ajustes**.

---

## Ejecutar o compilar desde código fuente

Requisitos: **Node.js 20+** y **Windows 10/11**.

```bash
git clone https://github.com/MAVA-67/MAVA-LOL-COACH.git
cd MAVA-LOL-COACH
npm install
npm run desktop
```

### Generar ejecutables `.exe` localmente

```bash
npm run build:win
```

Los instaladores generados aparecerán en la carpeta `dist/`:
- `dist/MAVA-LoL-Coach-Setup-1.2.0.exe`
- `dist/MAVA-LoL-Coach-Portable-1.2.0.exe`

### Publicar nueva versión en GitHub Releases automáticamente

Cada push de un tag `v*` (por ejemplo `git tag v1.2.0 && git push origin v1.2.0`) ejecuta el workflow [release.yml](.github/workflows/release.yml) en GitHub Actions y adjunta automáticamente el instalador y el ejecutable portable a la nueva Release.

---

## Aviso legal

MAVA LoL Coach no está afiliado, respaldado ni patrocinado por Riot Games. League of Legends y Riot Games son marcas registradas de Riot Games, Inc. Todas las interacciones con el cliente utilizan la API local estándar de LCU de solo lectura / configuración de cliente (runas, hechizos y sets de objetos) sin alterar memoria ni automatizar entradas dentro de partida.
