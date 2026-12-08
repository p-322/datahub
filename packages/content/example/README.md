# A content folder

Everything that belongs to one customer of the datahub lives in a folder like
this one, outside the datahub's own repository. The datahub is built against
one such folder:

    npm run content -- <folder>

That command checks the folder and stops, naming every problem, when
something is wrong. This folder is the example the datahub's own tests and
builds use.

| File                             | What it holds                                                                                                                                                                       |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `settings.json`                  | The site's name and address, how its nanopublications are signed, the pages in the menu, the logo and the icon for the browser tab, partner logos, the funding statement, the font. |
| `theme/theme.json`               | Colours, font names, shadows.                                                                                                                                                       |
| `texts/en.json`, `texts/nl.json` | Only the interface texts this customer words differently. The datahub has its own wording for every text; `{}` keeps all of it.                                                     |
| `pages/en/`, `pages/nl/`         | Pages of text: `about.mdx`, `faq.mdx`, `contact.mdx`. A page named in the menu must exist in both languages.                                                                        |
| `branding/`, `theme/fonts/`      | Images and font files that `settings.json` names.                                                                                                                                   |
| `styles.css`                     | Optional. The customer's own stylesheet. It is loaded after the datahub's, so its rules win.                                                                                        |
| `parts/`                         | Optional. The customer's own version of a part of a page the datahub lets a customer replace; see below.                                                                            |
| `build-rules.cjs`                | Optional. The customer's own rules for the build; see below.                                                                                                                        |

Four files are required: `settings.json`, `theme/theme.json`, `texts/en.json`
and `texts/nl.json`. What each setting means is written down in
`packages/content/src/settings-schema.ts`.

## The block on the home page

A page named `home` (`pages/en/home.mdx`, `pages/nl/home.mdx`) is shown as a
block at the foot of the datahub's home page, heading and all. A text can link
to it as `#home-block`. Without such a page the home page shows no block.

## Replacing a part of a page

The datahub has one design. A customer that needs a part of a page arranged
differently puts its own version in `parts/`, under the name of the part:

| File                       | Replaces                                            |
| -------------------------- | --------------------------------------------------- |
| `parts/home-page.tsx`      | The whole home page.                                |
| `parts/community-card.tsx` | The box that shows one community in a list of them. |

A file directly in `parts/` under any other name is refused. Files that such a
version needs for itself go in a folder under `parts/`.

A customer's own version is code that uses the datahub's code. When the
datahub changes underneath it, the customer's build says so at the moment the
customer moves to that version of the datahub. A replaced part does not get
the datahub's later changes to that part.

## Using a kind of file the build does not know

The application is built from the datahub's files and the customer's
together, and the build takes in only the kinds of file it has a rule for. A
customer whose own parts use another kind of file brings the rule itself, in
`build-rules.cjs`. The datahub applies it and does not look at what it is:

    module.exports = {
      webpack(config) {
        config.module.rules.push({test: /\.yaml$/, type: 'asset/source'});
        return config;
      },
    };

A wrong rule breaks that customer's own build, and no other.
