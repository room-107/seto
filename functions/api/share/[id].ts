import { getShare, refuseMethod, type Database } from '#lib/stack/share-api.ts';

type Context = { params: { id: string }; env: { SHARES: Database } };

export const onRequestGet = ({ params, env }: Context) => getShare(params.id, env.SHARES);

export const onRequest = () => refuseMethod('GET');
