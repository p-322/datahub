import {z} from 'zod';

// What a customer's settings.json and theme/theme.json must hold. One
// description for both readers: the check that runs before a build
// (check-folder.ts) and the application itself (index.ts).

const address = z.string().url();
const text = z.string().min(1);
// A file inside the content folder, e.g. "branding/hero.jpg".
const file = z
  .string()
  .min(1)
  .refine(path => !path.startsWith('/') && !path.split('/').includes('..'), {
    message: 'must be a path inside the content folder',
  });

// One of the customer's own buttons in the header and the footer.
const menuLink = z
  .object({
    // What the button says, in each language of the site.
    label: z.object({en: text, nl: text}),
    // Where it goes: a page from the customer's pages/ folder, by the name of
    // its file ("roadmap"), or an address elsewhere. One of the two.
    page: text.optional(),
    url: address.optional(),
    // With the main buttons, or under "more" (the header's submenu and the
    // footer's second list).
    position: z.enum(['main', 'more']),
  })
  .refine(link => (link.page === undefined) !== (link.url === undefined), {
    message: 'a link goes to a page or to an address, one of the two',
  });

export const settingsSchema = z.object({
  // The name the site goes by, as shown in the header and the footer.
  siteName: text,
  // Where the site lives.
  siteUrl: address,
  // The start of the identifier given to a person or a community the first
  // time they need one. Every statement they make afterwards carries it, so
  // it stays the same for as long as the site exists.
  idPrefix: address,
  // How the site's nanopublications say who published them. A
  // nanopublication cannot be edited afterwards, so these do not change once
  // the site is live.
  nanopub: z.object({
    // The vocabulary the site publishes its nanopublications in.
    vocabularyUrl: address,
    // The agent every nanopublication of the site is signed by.
    agentUrl: address,
    agentName: text,
    // The application every nanopublication says it was made with.
    toolUrl: address,
    toolName: text,
  }),
  // The customer's own buttons in the header and the footer.
  menu: z.array(menuLink).default([]),
  // The customer's logo, shown in the header and the footer in place of the
  // site's name set as text.
  logo: file.optional(),
  // The small icon a browser shows in the tab of the site. Without it the
  // browser shows its own placeholder.
  favicon: file.optional(),
  // A small image shown beside the logo, in the header and the footer.
  logoIcon: file.optional(),
  // A drawing shown along the bottom of the footer.
  footerImage: file.optional(),
  // The pages the customer has, by the name of their file. Not for the
  // customer to write: `npm run content` fills it in from pages/.
  pages: z.array(text).default([]),
  // Whether the customer means to word every interface text itself. If so,
  // `npm run content` names the texts it has not worded.
  completeTexts: z.boolean().default(false),
  // Hosts that show nothing but the customer's archive page (archive/index.html):
  // every address on them goes there. Host names only, in lower case.
  archiveHosts: z
    .array(
      z
        .string()
        .regex(
          /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/
        )
    )
    .default([]),
  objectPage: z
    .object({
      // The "attribution incomplete" notice every object page ends its
      // notices with. Colonial Collections shows a disclaimer instead
      // (request 1, decided by the owner on 2026-12-14); Sawubona keeps it.
      defaultNotice: z.boolean().default(true),
    })
    .default({}),
  home: z
    .object({
      // The photograph behind the title of the home page.
      heroImage: file.optional(),
    })
    .default({}),
  // Logos shown on the home page.
  partners: z
    .array(z.object({name: text, url: address, logo: file}))
    .default([]),
  // The funding statement at the foot of every page.
  funding: z
    .object({
      emblems: z
        .array(z.object({image: file, alt: z.string(), width: z.number()}))
        .default([]),
      paragraphs: z.array(text).default([]),
    })
    .default({}),
  // The site's own typeface. Without it the site uses the fonts the theme
  // names.
  font: z
    .object({
      files: z.array(file).min(1),
      // E.g. "400", or "100 900" for a variable font.
      weight: text,
    })
    .optional(),
});

export type Settings = z.infer<typeof settingsSchema>;

const shades = z.record(z.string());
const colour = z.union([z.string(), shades]);

// The colour names the datahub's own pages use. A theme that lacks one would
// leave those parts of a page without colour.
export const requiredColours = [
  'ink',
  'accent',
  'surface',
  'body',
  'heading',
  'link',
  'line',
] as const;

export const themeSchema = z.object({
  colors: z
    .object({
      // Neutrals: page background, text, headings, dark bars.
      ink: shades,
      // The customer's own colour: buttons, links, selected filters.
      accent: shades,
      // Page and card backgrounds.
      surface: shades,
      body: z.string(),
      heading: z.string(),
      link: z.string(),
      line: z.string(),
    })
    .catchall(colour),
  fontFamily: z.record(z.array(z.string())).default({}),
  boxShadow: z.record(z.string()).default({}),
  backgroundImage: z.record(z.string()).default({}),
});

export type Theme = z.infer<typeof themeSchema>;

// Every file the settings point at, with the setting that names it.
export function filesNamedIn(settings: Settings) {
  const files: {file: string; setting: string}[] = [];

  if (settings.logo) {
    files.push({file: settings.logo, setting: 'logo'});
  }
  if (settings.logoIcon) {
    files.push({file: settings.logoIcon, setting: 'logoIcon'});
  }
  if (settings.favicon) {
    files.push({file: settings.favicon, setting: 'favicon'});
  }
  if (settings.footerImage) {
    files.push({file: settings.footerImage, setting: 'footerImage'});
  }
  if (settings.home.heroImage) {
    files.push({file: settings.home.heroImage, setting: 'home.heroImage'});
  }
  for (const partner of settings.partners) {
    files.push({file: partner.logo, setting: 'partners'});
  }
  for (const emblem of settings.funding.emblems) {
    files.push({file: emblem.image, setting: 'funding.emblems'});
  }
  for (const file of settings.font?.files ?? []) {
    files.push({file, setting: 'font.files'});
  }

  return files;
}
