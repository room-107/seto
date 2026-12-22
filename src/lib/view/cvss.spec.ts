import { describe, expect, it } from 'vitest';
import { readCvss } from './cvss.ts';

describe('readCvss', () => {
	it('3.1 벡터의 공격 조건과 영향을 읽는다', () => {
		expect(readCvss('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N')).toEqual({
			attackVector: 'network',
			complexity: 'low',
			requirements: undefined,
			privileges: 'none',
			interaction: 'none',
			impact: { confidentiality: 'high', integrity: 'high', availability: 'none' }
		});
	});

	it('4.0 벡터는 공격 요건과 취약 시스템 영향을 읽는다', () => {
		expect(
			readCvss('CVSS:4.0/AV:N/AC:H/AT:P/PR:L/UI:A/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N/E:U')
		).toEqual({
			attackVector: 'network',
			complexity: 'high',
			requirements: 'present',
			privileges: 'low',
			interaction: 'active',
			impact: { confidentiality: 'low', integrity: 'none', availability: 'none' }
		});
	});

	it('3.x에서 사용자 조작이 필요하면 required다', () => {
		expect(readCvss('CVSS:3.0/AV:L/AC:L/PR:H/UI:R/S:C/C:N/I:L/A:H')?.interaction).toBe('required');
	});

	it('2.0이나 알 수 없는 문자열은 읽지 않는다', () => {
		expect(readCvss('AV:N/AC:L/Au:N/C:P/I:P/A:P')).toBeUndefined();
		expect(readCvss('')).toBeUndefined();
	});
});
