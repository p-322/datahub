'use server';

import {objectList} from '@p-322/database';
import {revalidatePath} from 'next/cache';
import {creator} from '@/lib/enricher-instances';
import {encodeRouteSegment} from '@/lib/clerk-route-segment-transformer';
import {enrichmentLicence} from '@/lib/enrichment-licence';
import type {HeritageObjectEnrichmentType} from '@p-322/enricher';
import {getIriOfUser} from '@/lib/user/actions';

export async function getCommunityLists(communityId: string, objectId: string) {
  return objectList.getByCommunityId(communityId, {objectIri: objectId});
}

// Adding and removing objects: the checked actions in lib/lists/actions.ts
// (request 6, decided by the owner on 2026-12-14).

interface AddUserEnrichmentProps {
  description: string;
  citation: string;
  inLanguage?: string;
  objectId: string;
  additionalType: HeritageObjectEnrichmentType;
  user: {
    id: string;
    name: string;
  };
  community: {
    id: string;
    name: string;
  };
}

export async function addUserEnrichment({
  additionalType,
  description,
  citation,
  inLanguage,
  objectId,
  user,
  community,
}: AddUserEnrichmentProps) {
  const iri = await getIriOfUser(user.id);
  const enrichment = await creator.addText({
    type: additionalType,
    description,
    citation,
    inLanguage,
    about: objectId,
    pubInfo: {
      creator: {
        id: iri,
        name: user.name,
        isPartOf: community.id ? community : undefined,
      },
      license: enrichmentLicence,
    },
  });

  revalidatePath(`/[locale]/objects/${encodeRouteSegment(objectId)}`, 'page');

  return enrichment;
}
