import {currentUser} from '@clerk/nextjs/server';
import {env} from 'node:process';
import FrontendHealthCheck from './frontend';
import {reloadsWhenSignInStalls} from './reload-setting';

export default async function AuthHealthCheck() {
  const user = await currentUser();

  return (
    <FrontendHealthCheck
      backendUserId={user?.id}
      // Read here, on the server, when the page is asked for: the setting
      // belongs to the place the site runs in, not to the build.
      reloadWhenStalled={reloadsWhenSignInStalls(env['SIGN_IN_RELOAD'])}
    />
  );
}
