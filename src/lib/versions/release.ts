import { npmScheme } from './npm.ts';
import type { VersionScheme } from './scheme.ts';

/**
 * GitHub 릴리스로 배포하는 제품의 버전. 시맨틱 버전과 같지만, 취약점만 고친 릴리스를
 * `11.0.6+security-01`로 낸다. 시맨틱 버전은 + 뒤를 무시하므로 11.0.6보다 뒤로 따로 센다.
 */
const SECURITY = /\+security-(\d+)$/;

const securityOf = (version: string) => Number(SECURITY.exec(version)?.[1] ?? 0);

export const releaseScheme: VersionScheme = {
	...npmScheme,
	normalize(version) {
		const base = npmScheme.normalize(version.trim().replace(/\+.*$/, ''));
		const security = securityOf(version.trim());
		return base && security ? `${base}+security-${String(security).padStart(2, '0')}` : base;
	},
	compare: (a, b) => npmScheme.compare(a, b) || securityOf(a) - securityOf(b)
};
