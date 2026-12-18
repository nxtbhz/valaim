<p align="center">
  <img src="../../app/build/icon.png" alt="valaim logo" width="128">
</p>

<h1 align="center">valaim</h1>

<p align="center">
  Fork pessoal focado em performance do <a href="https://github.com/unkwsr/open-aim"><b>openVaim</b></a>.<br>
  Aqueça nos mapas que você realmente joga — mantido separadamente para otimizações próprias e necessidades pessoais.
</p>

<p align="center">
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-44cc11" alt="MIT license"></a>
  <a href="https://github.com/unkwsr/open-aim"><img src="https://img.shields.io/badge/upstream-unkwsr%2Fopen--aim-24292f?logo=github" alt="Upstream openVaim"></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011%20%7C%20Linux%20(código)-0078d4" alt="Plataformas">
</p>

> [!NOTE]
> **Sobre este fork e Créditos**
>
> O **valaim** é um fork pessoal e independente do **[openVaim (`unkwsr/open-aim`)](https://github.com/unkwsr/open-aim)**, mantido separadamente por [@nxtbhz](https://github.com/nxtbhz) para aplicar otimizações de performance, menor latência de input/frame e ajustes sob medida para uso próprio.
>
> **Todos os créditos pelo projeto original pertencem a [unkwsr](https://github.com/unkwsr) e aos [contribuidores do openVaim](https://github.com/unkwsr/open-aim/graphs/contributors)**, além das inspirações originais ([AimPro](https://aimpro.world) e [ishoutu aim trainer](https://ishoutu.cn/aim)).
>
> Procurando as releases oficiais, o instalador ou a comunidade? Acesse e apoie o projeto original:
> **[openVaim no GitHub](https://github.com/unkwsr/open-aim)** • **[Releases Oficiais](https://github.com/unkwsr/open-aim/releases)** • **[Discord](https://discord.gg/W2RWG392Rm)** • **[Ko-fi](https://ko-fi.com/openvaim)**

<details>
<summary><b>Leia em outros idiomas</b></summary>
<p align="center">
  <a href="../../README.md">English</a> | <b>Português</b> | <a href="README.zh-CN.md">简体中文</a> | <a href="README.ja.md">日本語</a> | <a href="README.ko.md">한국어</a> | <a href="README.tr.md">Türkçe</a> | <a href="README.es.md">Español</a>
</p>
</details>

<p align="center">
  <img src="../../docs/images/v1.5/hero-pearl.webp" alt="Round na Pearl" width="100%">
</p>

## Conteúdo

- [O que mudou neste fork](#o-que-mudou-neste-fork)
- [Recursos (do openVaim)](#recursos-do-openvaim)
- [Rodar pelo código](#rodar-pelo-código)
- [Testes](#testes)
- [Créditos e Licença](#créditos-e-licença)

## O que mudou neste fork

Este fork reúne melhorias pessoais de engenharia sobre o `openVaim 1.5.1` (commit base `49918a9`):

- **Servidor HTTP local assíncrono com cache (`app/static-assets.cjs`, `app/main.js`, `app/studio-store.js`)**
  - Substituição de leituras bloqueantes por requisição por um servidor assíncrono com cache LRU em memória, validação via `ETag` / `304 Not Modified` e streaming para assets grandes (>4 MB).
  - Cache de drills e gravações do Studio com invalidação automática nos caminhos IPC de escrita, eliminando varreduras de disco a cada requisição HTTP.
- **Pipeline de input e feedback do worker com menor overhead (`app/site/local/worker-ability-feedback.mjs`, `threaded-game-bridge.mjs`, `worker-game-entry.mjs`)**
  - Agrupamento (batching) das amostras de mouse no worker preservando deltas com sinal, corte exato no clique mesmo com wraparound do ring buffer e compatibilidade com Smooth Aim.
  - Notificações de áudio de habilidades e armas orientadas a eventos/transições, evitando envios redundantes a cada tick de 128 Hz.
- **Menos mutações de DOM e histórico limitado de hitboxes (`app/angle-aids.js`, `app/site/local/presented-hitboxes.mjs`, `app/sniper-scopes.js`)**
  - Auxílios visuais de pre-aim migrados de múltiplas mutações de DOM para um único `<canvas>` leve.
  - Resolução adiada da pose de presented-hitboxes sob demanda com histórico limitado por quantidade de frames e idade.
- **Testes automatizados (`scripts/test-local-http.cjs`, `scripts/test-presented-hitboxes.mjs`, `scripts/test-worker-feedback.mjs`)**
  - Suítes de teste em Node validando cache/streaming HTTP, invalidação do Studio, presented hitboxes, batching de mouse e eventos de áudio do worker.

## Recursos (do openVaim)

Tudo do **openVaim 1.5** original é preservado:

- **Cenários:** 87+ cenários em 12 mapas (Abyss, Ascent, Bind, Corrode, Fracture, Haven, Icebox, Lotus, Pearl, Split, Summit, Sunset) com pre-aim, hold/retake, anti-flash, tracking, Aim Rush e Target Workshop, com bots de Ferro a Radiante.
- **Lobby e Playlists:** Escolha mapas, visualize spawns dos bots, ajuste regras de round e monte aquecimentos com códigos `PL-`.
- **Creator e Workshop:** Crie cenários próprios com rotas de bots, gravação Copycat, coberturas customizadas e suporte offline.
- **Agentes, Skins e Configurações:** Jogue de Jett, Neon, Chamber, Reyna, Iso e Raze; importe sens, ADS/luneta, mira e teclas do VALORANT; analise gráficos de erro por tiro e replays.

## Rodar pelo código

Precisa do [Node.js](https://nodejs.org) 20+. Os arquivos do jogo em `base/` e `app/site/` já estão incluídos neste repositório (veja [docs/game-files.md](../../docs/game-files.md)).

```bash
git clone https://github.com/nxtbhz/valaim.git
cd valaim/app
npm install
npm start
```

Para gerar o instalador/portátil para Windows:

```bash
cd app
npm run build
```

Porta `8000` ocupada? Inicie com `--port=8001`.
Para detalhes de arquitetura e formato dos cenários, veja [docs/architecture.md](../../docs/architecture.md) e [docs/scenario-format.md](../../docs/scenario-format.md).

## Testes

Na raiz do repositório:

```bash
node scripts/build-scenarios.mjs --check
node scripts/test-local-http.cjs
node scripts/test-presented-hitboxes.mjs
node scripts/test-worker-feedback.mjs
```

## Créditos e Licença

- **Projeto original:** [openVaim (`unkwsr/open-aim`)](https://github.com/unkwsr/open-aim) — Copyright (c) 2026 [unkwsr](https://github.com/unkwsr) e contribuidores.
- **Inspirações e créditos upstream:** [AimPro](https://aimpro.world) e [ishoutu aim trainer](https://ishoutu.cn/aim).
- **Apoie os criadores originais:** [openVaim no Ko-fi](https://ko-fi.com/openvaim) • [Discord do openVaim](https://discord.gg/W2RWG392Rm).
- **Licença:** [Licença MIT](../../LICENSE) (cobre o código e cenários deste repositório; não cobre os arquivos de jogo descritos em [docs/game-files.md](../../docs/game-files.md)).

---

<sub>
Sem ligação, endosso ou patrocínio da Riot Games. VALORANT e todos os nomes, mapas e artes relacionados pertencem à Riot Games. Feito com <a href="https://www.electronjs.org">Electron</a> e <a href="https://threejs.org">three.js</a>.
</sub>
