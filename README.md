<p align="center">
  <img src="public/logo.svg" alt="Pica" width="96" height="96">
</p>
<h1 align="center">Pica</h1>

<p align="center">
  <a href="https://github.com/weiligao/pica/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/weiligao/pica/release.yml?branch=main&label=CI" alt="CI and release status of main"></a>
  <a href="https://github.com/weiligao/pica/releases/latest"><img src="https://img.shields.io/github/v/release/weiligao/pica?label=Release" alt="Latest release"></a>
</p>

**Your family's finances at a glance.** Pica (Latin for magpie, the bird said to collect shiny things) is a web app for one family. You put bank statements in a OneDrive folder; Claude, with your own subscription, reads and files them on a schedule; Pica checks every figure and asks only about what stands out.

**Status:** being built. What comes next is in the [roadmap](docs/ROADMAP.md).

## What it does

- **Import:** statements of bank accounts, cards, depots, pillar 3a accounts, pension funds, life insurance, Riester contracts, mortgages and loans. Other documents, such as invoices and contracts, are only filed. A dry run tries it without importing anything.
- **Assets:** everything in one currency, per person, and spread by investment and currency; balances over time; how a mortgage is paid back.
- **Retirement:** which pensions to expect, and a forecast of what each person could spend a month, before taxes.
- **Properties:** who owns which share, value, mortgages, tenants, rents and deposits, what is left of the rent, and what an index rent would be today.
- **Payments:** search, filters, categories and a chart per month; regular income and fixed costs; work expenses and their repayment; what family members transferred to each other.
- **To check:** open questions, missing statements, payments that stand out, such as one made twice, and balances below or above an amount you choose.

## What matters to Pica

- **Every figure is checked:** Pica compares what Claude read with the document itself, and never accepts sums that don't add up.
- **The originals stay yours:** they are only renamed and moved in your OneDrive, never deleted. Pica keeps no copy.
- **No AI key:** Claude connects to Pica over MCP, and that connection can't show any figures.
- **Plain language:** for people who don't deal with finances. The interface is in English, Simplified Chinese and German.

## Made for one family

Pica is built for its author's family, not for any: one owner imports and invites, everyone sees everything, answers questions and edits accounts and properties. You are welcome to copy and adapt it. Don't invite outsiders to your installation: whoever runs it can technically see all data in it, and would be responsible for it. Pica gives no financial, tax or legal advice.

It runs on Vercel with a Neon database. How to host it and connect Claude, with the prompt for the import, is in [docs/SETUP.md](docs/SETUP.md).

## Development

Requires Node.js 26 (see `.nvmrc`).

```bash
npm install
npm run dev:sample   # http://localhost:3000, with a made-up family; it prints how to sign in
```

Everything else (npm scripts, tests, code style, the PR process) is in [CONTRIBUTING.md](CONTRIBUTING.md).

[release-please](https://github.com/googleapis/release-please) makes releases and the changelog from the PR titles; production deploys when the owner approves a release's deployment.

## Documentation

Every document with its topics. A change that touches a topic updates that document in the same pull request; the others needn't be read for it.

- [docs/SETUP.md](docs/SETUP.md): hosting Pica and connecting Claude, with the exact permissions it needs
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): stack, layers, design, decisions, environment variables, settings of the services
- [docs/GLOSSARY.md](docs/GLOSSARY.md): one name per thing, in each language and in the code
- [docs/EMERGENCY.md](docs/EMERGENCY.md): what to do if somebody else got in, or a key leaked
- [docs/ROADMAP.md](docs/ROADMAP.md): what comes next
- [CONTRIBUTING.md](CONTRIBUTING.md): setup, scripts, pull requests
- [SECURITY.md](SECURITY.md): reporting a vulnerability, and running Pica safely
- [AGENTS.md](AGENTS.md): rules for coding agents; [CLAUDE.md](CLAUDE.md) adds what is special in Claude Code, `.claude/skills/` the steps for recurring tasks
- **In the app:** the privacy page (data collected, stored, shown or sent) and the legal page

## License

Code: [MIT](LICENSE). The font Atkinson Hyperlegible Next: [SIL Open Font License 1.1](src/app/fonts/OFL.txt).

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md). Never post real figures or documents in an issue or pull request.
