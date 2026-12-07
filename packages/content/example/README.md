# A content folder

Everything that belongs to one customer of the datahub lives in a folder like
this one, outside the datahub's own repository. The datahub is built against
one such folder:

    npm run content -- <folder>

That command checks the folder and stops, naming every problem, when
something is wrong. This folder is the example the datahub's own tests and
builds use.

| File                             | What it holds                                                                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `settings.json`                  | The site's name and address, how its nanopublications are signed, the pages in the menu, partner logos, the funding statement, the font. |
| `theme/theme.json`               | Colours, font names, shadows.                                                                                                            |
| `texts/en.json`, `texts/nl.json` | Only the interface texts this customer words differently. The datahub has its own wording for every text; `{}` keeps all of it.          |
| `pages/en/`, `pages/nl/`         | Pages of text: `about.mdx`, `faq.mdx`, `contact.mdx`. A page named in the menu must exist in both languages.                             |
| `branding/`, `theme/fonts/`      | Images and font files that `settings.json` names.                                                                                        |

Four files are required: `settings.json`, `theme/theme.json`, `texts/en.json`
and `texts/nl.json`. What each setting means is written down in
`packages/content/src/settings-schema.ts`.
