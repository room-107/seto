import type { OpenReason, Pin } from '../types.ts';

export const version = (value: string): Pin => ({ kind: 'version', version: value });
export const tag = (value: string): Pin => ({ kind: 'tag', tag: value });
export const open = (reason: OpenReason, detail?: string): Pin =>
	detail === undefined ? { kind: 'open', reason } : { kind: 'open', reason, detail };
