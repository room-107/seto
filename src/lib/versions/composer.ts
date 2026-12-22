import { mavenScheme } from './maven.ts';
import type { VersionScheme } from './scheme.ts';

/**
 * Composer(Packagist)의 버전. 앞에 v가 붙고(v13.48.0), 안정도 표기(alpha, beta, RC)의 순서는 Maven과 같다.
 * https://getcomposer.org/doc/articles/versions.md
 */
export const composerScheme: VersionScheme = {
	...mavenScheme,
	normalize: (version) => mavenScheme.normalize(version.trim().replace(/^v/i, ''))
};
