import { postShare, refuseMethod, type Database } from '#lib/stack/share-api.ts';

type Context = { request: Request; env: { SHARES: Database } };

export const onRequestPost = ({ request, env }: Context) => postShare(request, env.SHARES);

export const onRequest = () => refuseMethod('POST');
