import { npmScheme } from '#lib/versions/npm.ts';

/**
 * 모듈 배포자가 거둬들인 버전(go.mod의 retract). 버전 하나나 `[v1.0.0, v1.0.25]` 범위로 적고,
 * 가장 높은 버전의 go.mod에 적은 것이 모든 버전에 적용된다. https://go.dev/ref/mod#go-mod-file-retract
 */
export function retractedBy(goMod: string): (version: string) => boolean {
	const text = goMod.replace(/\/\/.*$/gm, '');
	const specs = [...text.matchAll(/^\s*retract\s*(?:\(([^)]*)\)|(.+))$/gm)].flatMap(
		([, block, single]) => (block ?? single).split('\n')
	);
	const ranges = specs
		.map((spec) => spec.match(/v[^\s,[\]]+/g) ?? [])
		.filter((bounds) => bounds.length > 0)
		.map((bounds) => [bounds[0], bounds.at(-1) ?? bounds[0]].map(npmScheme.normalize));
	return (version) => {
		const normalized = npmScheme.normalize(version);
		return (
			normalized !== undefined &&
			ranges.some(
				([low, high]) =>
					low !== undefined &&
					high !== undefined &&
					npmScheme.compare(low, normalized) <= 0 &&
					npmScheme.compare(normalized, high) <= 0
			)
		);
	};
}
