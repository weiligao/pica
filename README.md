<p align="center">
  <img src="public/logo.svg" alt="Pica" width="96" height="96">
</p>
<h1 align="center">Pica</h1>

<p align="center">
  <a href="https://github.com/weiligao/pica/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/weiligao/pica/release.yml?branch=main&label=CI" alt="CI and release status of main"></a>
  <a href="https://github.com/weiligao/pica/releases/latest"><img src="https://img.shields.io/github/v/release/weiligao/pica?label=Release" alt="Latest release"></a>
</p>

**Your family's finances at a glance.** Pica (Latin for magpie, the bird said to collect shiny things) is a web app you host yourself. You put bank statements and other documents in a folder; your AI assistant, such as Claude with your own subscription, reads and files them once a day; Pica checks every figure and asks only about what stands out.

**Status:** being built. So far there is only an almost empty app; [docs/ROADMAP.md](docs/ROADMAP.md) says what comes next.

## What sets Pica apart

- **Your choice of server:** in any cloud or on a server at home. *Today:* Vercel with a Neon database. *Planned:* Docker, with a Compose file that starts everything with one command.
- **Your choice of AI:** Pica has no AI built in and needs no AI key; an assistant connects to it over the open standard MCP. *Today:* tried with Claude only. *Planned:* instructions for other cloud assistants and for one you host yourself.
- **Every figure is checked:** Pica compares what the assistant read with the document itself, and never accepts sums that don't add up.

## Host it for your own family only

One installation is meant for one household. Don't invite outsiders: whoever runs an installation can technically see all data in it, and would be responsible for it. Pica gives no financial, tax or legal advice.

## Set it up

There is nothing useful to host yet. A step-by-step guide follows with the first usable version. The settings that exist are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#environment-variables).

## Development

Requires Node.js 26 (see `.nvmrc`).

```bash
npm install
npm run dev:sample   # http://localhost:3000, with a made-up family; it prints how to sign in
```

Everything else (npm scripts, tests, code style, the PR process) is in [CONTRIBUTING.md](CONTRIBUTING.md).

[release-please](https://github.com/googleapis/release-please) makes releases and the changelog from the PR titles; production deploys when the owner approves a release's deployment.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): stack, layers, decisions, environment variables, settings of the services
- [docs/ROADMAP.md](docs/ROADMAP.md): what comes next
- [CONTRIBUTING.md](CONTRIBUTING.md): setup, scripts, pull requests
- [AGENTS.md](AGENTS.md): guidance for coding agents

## License

Code: [MIT](LICENSE). The font Atkinson Hyperlegible Next: [SIL Open Font License 1.1](src/app/fonts/OFL.txt).

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md). Never post real figures or documents in an issue or pull request.
