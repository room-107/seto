import { describe, expect, it } from 'vitest';
import type { EcosystemId } from '#lib/data/types.ts';
import { explicitRange, parseRange, writtenFloor } from './ranges.ts';

const floorOf = (ecosystem: EcosystemId, written: string) => {
	const range = parseRange(written, ecosystem);
	return range && writtenFloor(range);
};

describe('버전 목록 없이 아는 가장 낮은 버전', () => {
	it.each([
		['npm', '^6.0.0', '6.0.0'],
		['npm', '^1.2', '1.2.0'],
		['npm', '1.x', '1.0.0'],
		['npm', '^3.0.0 || ^2.1.0', '2.1.0'],
		['npm', '^1.4.5-lts.1', '1.4.5-lts.1'],
		['crates', '1.0', '1.0.0'],
		['pypi', '>=2.31,<3', '2.31'],
		['pypi', '<3,>=2.31', '2.31'],
		['rubygems', '~> 7.1', '7.1'],
		['packagist', '^3.0', '3.0'],
		['maven', '[1.2,2.0)', '1.2'],
		['nuget', '[1.0,2.0)', '1.0.0']
	] as [EcosystemId, string, string][])('%s의 %s는 %s다', (ecosystem, written, floor) => {
		expect(floorOf(ecosystem, written)).toBe(floor);
	});

	it.each([
		['npm', '*'],
		['npm', '<5'],
		// 1.2.3은 범위에 들지 않고, 그다음 버전은 목록이 있어야 안다.
		['npm', '>1.2.3'],
		['npm', '>1.2.3 || ^5.0.0'],
		['npm', '>=3 <2'],
		['pypi', '>=1.0,!=1.0'],
		['maven', '(1.0,2.0)'],
		['maven', '(,2.0)']
	] as [EcosystemId, string][])('%s의 %s는 알 수 없다', (ecosystem, written) => {
		expect(floorOf(ecosystem, written)).toBeUndefined();
	});
});

describe('explicitRange', () => {
	it.each([
		['crates', '1.0.3', '^1.0.3'],
		['npm', '1.2', '1.2.x'],
		['packagist', '1.0', '=1.0']
	] as [EcosystemId, string, string][])(
		'%s의 %s는 %s로 적어도 뜻이 같다',
		(ecosystem, written, explicit) => {
			expect(explicitRange(written, ecosystem)).toBe(explicit);
			expect(parseRange(explicit, ecosystem)?.ways).toEqual(parseRange(written, ecosystem)?.ways);
		}
	);
});
