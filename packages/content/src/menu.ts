import type {Settings} from './settings-schema';

// The customer's own buttons in the header and the footer, ready to show.
// Nothing here reads the file system: this is safe in a component that runs
// in the browser.

export interface MenuLink {
  label: string;
  // An address inside the site ("/about") or a full address elsewhere.
  href: string;
  // Whether the link leaves the site.
  external: boolean;
}

export function menuLinks(menu: Settings['menu'], locale: string) {
  const links: {main: MenuLink[]; more: MenuLink[]} = {main: [], more: []};

  for (const entry of menu) {
    const label = entry.label[locale as keyof typeof entry.label];

    links[entry.position].push(
      entry.url !== undefined
        ? {label, href: entry.url, external: true}
        : {label, href: `/${entry.page}`, external: false}
    );
  }

  return links;
}
