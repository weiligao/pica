# Changelog

## [0.6.0](https://github.com/weiligao/pica/compare/v0.5.0...v0.6.0) (2027-01-01)


### Features

* connect to the database as a user with few rights ([#49](https://github.com/weiligao/pica/issues/49)) ([24eee41](https://github.com/weiligao/pica/commit/24eee41bfb69b4860f2dfc9e11f1be8cb823943b))
* show and search the payments of all accounts ([#41](https://github.com/weiligao/pica/issues/41)) ([a0d8609](https://github.com/weiligao/pica/commit/a0d8609d059b9133095461a61ba20d0c2ece5c21))
* show totals in one currency ([#40](https://github.com/weiligao/pica/issues/40)) ([81bf233](https://github.com/weiligao/pica/commit/81bf23391236cf77726fbaa2e85cf58ab980f11b))
* sort payments into categories ([#45](https://github.com/weiligao/pica/issues/45)) ([f245a72](https://github.com/weiligao/pica/commit/f245a72569859b36facd3a35cd199355a3a7c6e7))

## [0.5.0](https://github.com/weiligao/pica/compare/v0.4.0...v0.5.0) (2027-01-01)


### Features

* let everybody in the family answer questions ([#34](https://github.com/weiligao/pica/issues/34)) ([08b61cc](https://github.com/weiligao/pica/commit/08b61cc257e2912fde0311e272e004fe171de2fc))
* let everybody in the family change accounts ([#36](https://github.com/weiligao/pica/issues/36)) ([4e00be1](https://github.com/weiligao/pica/commit/4e00be16baea22f9c286c428594d7ea3a03f2a50))
* list every document, and file those that aren't statements ([#35](https://github.com/weiligao/pica/issues/35)) ([300e116](https://github.com/weiligao/pica/commit/300e116f5c46a1dc514b163812971bf8abae2140))
* name statements of odd periods by their first day too ([#39](https://github.com/weiligao/pica/issues/39)) ([f203b4d](https://github.com/weiligao/pica/commit/f203b4d263195fb6d517bf4a4f73e9e98839660f))
* show balances, payments and what to check ([#31](https://github.com/weiligao/pica/issues/31)) ([bcc91c4](https://github.com/weiligao/pica/commit/bcc91c4255b6bde4682a2dfcc65797c56c3e7147))
* show which statements are due, and note those that don't exist ([#33](https://github.com/weiligao/pica/issues/33)) ([0b0bf52](https://github.com/weiligao/pica/commit/0b0bf520c18a6d042d5d876262adffb845a5213c))
* store imported statements, accounts and payments ([#29](https://github.com/weiligao/pica/issues/29)) ([1882424](https://github.com/weiligao/pica/commit/1882424a33576146cbf2040ba6f5b6ba58112f3c))


### Bug Fixes

* ask about balances that a document doesn't prove ([#42](https://github.com/weiligao/pica/issues/42)) ([17f359e](https://github.com/weiligao/pica/commit/17f359e6a872ccc4f3b87cb77f1a0d270a43362a))
* ask for a passkey again before inviting or removing a passkey ([#44](https://github.com/weiligao/pica/issues/44)) ([9aa76c1](https://github.com/weiligao/pica/commit/9aa76c109f1a1349a159208770e9a8531dcf0be4))
* don't take a migration's time for a card number ([#32](https://github.com/weiligao/pica/issues/32)) ([abb45c0](https://github.com/weiligao/pica/commit/abb45c0e3fa98a27e522f6349d86268d45099170))
* leave no way back in after losing a browser or passkey ([#38](https://github.com/weiligao/pica/issues/38)) ([063e1b3](https://github.com/weiligao/pica/commit/063e1b362a6dfdb5c5b3d77ed9ec04d3a47755d1))
* put right a number taken for the wrong account ([#37](https://github.com/weiligao/pica/issues/37)) ([6af33e9](https://github.com/weiligao/pica/commit/6af33e99ca5dbf482bb15fcd341d62f6c26ebadd))

## [0.4.0](https://github.com/weiligao/pica/compare/v0.3.0...v0.4.0) (2027-01-01)


### Features

* add tables for statements and payments ([#27](https://github.com/weiligao/pica/issues/27)) ([33aead3](https://github.com/weiligao/pica/commit/33aead398a3375c01579aa8fbdd5d504a80801a5))
* give access only to who manages an account ([#23](https://github.com/weiligao/pica/issues/23)) ([8b785ce](https://github.com/weiligao/pica/commit/8b785ce55a3c1b0c3d6b9b6ea538b5ba432b0703))
* let only the owner invite and remove people ([#28](https://github.com/weiligao/pica/issues/28)) ([36f5610](https://github.com/weiligao/pica/commit/36f5610a41a52d9b617bf99af101f42c0fee4eb5))
* show accounts and let people change them ([#21](https://github.com/weiligao/pica/issues/21)) ([a04e337](https://github.com/weiligao/pica/commit/a04e3375a7b3e2a5ab98927ab0c6abd0f24cf5e3))
* show every account to the whole family ([#26](https://github.com/weiligao/pica/issues/26)) ([de77565](https://github.com/weiligao/pica/commit/de775651f6ec1a5787db096166fb7aee0437bc87))


### Bug Fixes

* show what came of a click next to the button ([#25](https://github.com/weiligao/pica/issues/25)) ([bc4dc04](https://github.com/weiligao/pica/commit/bc4dc04ff520f5f589e9297207169d1ed9fc7e0c))

## [0.3.0](https://github.com/weiligao/pica/compare/v0.2.1...v0.3.0) (2026-12-31)


### Features

* let Postgres itself hide accounts a person may not see ([#14](https://github.com/weiligao/pica/issues/14)) ([eb1ccc9](https://github.com/weiligao/pica/commit/eb1ccc949caea750f12d7466202dcdf5b087bd53))
* store people and accounts, shared or private ([#11](https://github.com/weiligao/pica/issues/11)) ([b1b0253](https://github.com/weiligao/pica/commit/b1b0253391ed03f5b9c544934e2b4ed0550d9938))


### Bug Fixes

* sign out other devices when a passkey is removed ([#20](https://github.com/weiligao/pica/issues/20)) ([f0ff799](https://github.com/weiligao/pica/commit/f0ff79962e1c788023ed2a86bbfad2e3942295b1))

## [0.2.1](https://github.com/weiligao/pica/compare/v0.2.0...v0.2.1) (2026-12-31)


### Bug Fixes

* number files whose name is taken in the pending folder ([#9](https://github.com/weiligao/pica/issues/9)) ([2382236](https://github.com/weiligao/pica/commit/2382236ae480504dbe1a08ba24cc43be00442d63))

## [0.2.0](https://github.com/weiligao/pica/compare/v0.1.0...v0.2.0) (2026-12-31)


### Features

* sign in with passkeys and invite the family ([#6](https://github.com/weiligao/pica/issues/6)) ([48281c3](https://github.com/weiligao/pica/commit/48281c3496352fa979145527f4f8162c32c16e44))

## 0.1.0 (2026-12-31)


### Features

* add an import connection for made-up statements ([#4](https://github.com/weiligao/pica/issues/4)) ([afefc5a](https://github.com/weiligao/pica/commit/afefc5adcd36109e05dfbfd900cdcb9ee6225050))
* start Pica with an almost empty app ([5c604fc](https://github.com/weiligao/pica/commit/5c604fc39f36db1a653f394a94b76af26007b0fe))
