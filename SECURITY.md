# Security policy

## Reporting a vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

Use [GitHub private vulnerability reporting](https://github.com/weiligao/pica/security/advisories/new) and include:

- A description of the vulnerability
- Steps to reproduce, with made-up data only
- Potential impact

## Scope

Pica is made for sensitive financial data, hosted by each family for itself. Everything but the sign-in, the legal pages and `/api/health` needs somebody signed in, or the import's key. How that works is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#sign-in).

## Supported versions

Only the latest release on `main` is maintained.
