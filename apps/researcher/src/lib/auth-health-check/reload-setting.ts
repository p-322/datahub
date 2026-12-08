// Whether the page reloads itself when the sign-in service has not loaded
// after ten seconds (see frontend.tsx). On, unless the environment the site
// runs in says SIGN_IN_RELOAD=off.
//
// Off is for a site whose sign-in service cannot load where it runs, such as
// a staging address the service does not accept: there the reload never
// helps, and the page would reload every ten seconds for as long as it is
// open.
export function reloadsWhenSignInStalls(setting: string | undefined) {
  return setting !== 'off';
}
