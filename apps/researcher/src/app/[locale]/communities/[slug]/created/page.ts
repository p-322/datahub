import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {createPersistentIri} from '@p-322/iris';
import {settings} from '@p-322/content';
import {getCommunityBySlug, addIriToCommunity} from '@/lib/community/actions';

interface Props {
  params: {
    slug: string;
  };
}

export default async function CommunityCreated({params}: Props) {
  // Revalidate the communities page to show the new community.
  revalidatePath('/[locale]/communities', 'page');

  const community = await getCommunityBySlug(params.slug);

  const iri = createPersistentIri(settings.idPrefix);

  await addIriToCommunity({
    id: community.id,
    iri,
  });

  redirect(`/communities/${params.slug}`);
}
