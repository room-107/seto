import { describe, expect, it } from 'vitest';
import { dottedScheme } from '#lib/versions/dotted.ts';
import { inInterval } from './affected.ts';
import {
	addOmittedLines,
	cvesFixedAfter,
	intervalsOfLines,
	namesNoRuntimeVersion,
	parseDotnetProduct,
	readDotnetAffected,
	readRuntimeRows,
	type ProductEntry
} from './dotnet.ts';

const scheme = dottedScheme(([major, minor = 0]) =>
	major >= 5 ? String(major) : `${major}.${minor}`
);
const BASES = ['.NET', '.NET Core', 'ASP.NET Core'];

const entry = (product: string, version: string, lessThan: string): ProductEntry => ({
	product,
	versions: [{ version, lessThan, status: 'affected' }]
});

const read = (entries: ProductEntry[]) => readDotnetAffected(entries, BASES, scheme);

function affects(entries: ProductEntry[], version: string) {
	return read(entries).intervals.some((interval) => inInterval(version, interval, scheme));
}

describe('parseDotnetProduct', () => {
	it.each([
		['.NET Core 3.1', '3.1'],
		['.NET 5.0', '5.0'],
		['.NET 8.0 installed on Mac OS', '8.0'],
		['.NET 11.0 runtime', '11.0'],
		['ASP.NET Core 8.0', '8.0'],
		['.NET Core', undefined]
	])('%s의 계열을 읽는다', (product, series) => {
		expect(parseDotnetProduct(product, BASES)).toEqual({ series });
	});

	it.each([
		'ASP.NET Core 2.3',
		'.NET Core SDK',
		'Microsoft .NET Framework 4.8',
		'PowerShell 7.4',
		'System.Text.Json',
		'Microsoft.AspNetCore.Identity.UI version 8.0',
		'ASP.NET Core runtime and targeting-pack Linux tarballs (Microsoft-published)',
		'Microsoft Visual Studio 2022 version 17.12'
	])('%s는 런타임이 아니다', (product) => {
		expect(parseDotnetProduct(product, BASES)).toBeUndefined();
	});
});

describe('readDotnetAffected', () => {
	it('운영체제마다 나뉜 항목을 범위 하나로 합친다 (CVE-2026-118749)', () => {
		const entries = ['Linux', 'Mac OS', 'Windows'].map((os) =>
			entry(`.NET 11.0 installed on ${os}`, '11.0.0-preview.1', '11.0.0')
		);
		// 시험판에서만 해당한다. 정식 버전에는 남는 범위가 없다.
		expect(read(entries).intervals).toEqual([]);
	});

	it('한 운영체제에만 해당해도 해당이다 (CVE-2026-133288, Windows)', () => {
		const entries = [
			entry('.NET 10.0 installed on Windows', '10.0.0', '10.0.16'),
			entry('.NET 11.0 installed on Windows', '11.0.0-preview.1', '11.0.1')
		];
		expect(read(entries).intervals).toEqual([
			{ introduced: '10.0.0', fixed: '10.0.16' },
			{ introduced: '11.0.0', fixed: '11.0.1' }
		]);
	});

	it('SDK 버전 상한은 런타임 범위로 읽지 않는다 (CVE-2026-70197)', () => {
		const entries = [
			entry('.NET 10.0 installed on Linux', '10.0.0', '10.0.403'),
			entry('.NET 10.0 runtime', '10.0.0', '10.0.13')
		];
		expect(affects(entries, '10.0.12')).toBe(true);
		expect(affects(entries, '10.0.13')).toBe(false);
	});

	it('SDK 버전을 늘어놓은 상한도 뺀다 (CVE-2026-58649)', () => {
		const entries = [entry('.NET 10.0 runtime', '10.0.0', '10.0.111, 10.0.400')];
		expect(read(entries)).toEqual({ intervals: [], unstated: [], covered: [] });
	});

	it('시험판으로 적은 상한은 정식 버전 앞에서 끊는다 (CVE-2026-58280)', () => {
		const entries = [
			entry('.NET 11.0 runtime', '11.0.0', '11.0.0-rc.2'),
			entry('ASP.NET Core 11.0', '11.0', '11.0 RC1'),
			entry('.NET 10.0 runtime', '10.0.0', '10.0.13')
		];
		expect(read(entries).intervals).toEqual([{ introduced: '10.0.0', fixed: '10.0.13' }]);
	});

	it('계열보다 앞에서 시작한다고 적으면 그 계열의 처음부터다 (CVE-2024-35264)', () => {
		expect(read([entry('.NET 8.0', '1.0.0', '8.0.7')]).intervals).toEqual([
			{ introduced: '8.0.0', fixed: '8.0.7' }
		]);
	});

	it('계열을 건너 시작하는 ASP.NET Core 범위는 그대로 두고 겹치면 합친다 (CVE-2021-34532)', () => {
		const entries = [
			entry('ASP.NET Core 2.1', '2.0', '2.1.29'),
			entry('ASP.NET Core 3.1', '3.0', '3.1.18'),
			entry('.NET Core 3.1', '3.1', '3.1.18')
		];
		expect(read(entries).intervals).toEqual([
			{ introduced: '2.0.0', fixed: '2.1.29' },
			{ introduced: '3.0.0', fixed: '3.1.18' }
		]);
	});

	it('버전 대신 publication이나 계열만 적으면 적지 않은 계열로 남긴다 (CVE-2020-1045, CVE-2018-8409)', () => {
		expect(read([entry('ASP.NET Core 3.1', '3.0', 'publication')])).toEqual({
			intervals: [],
			unstated: ['3.1', '3.0'],
			covered: ['3.1', '3.0']
		});
		const bare = { product: '.NET Core', versions: [{ version: '2.1', status: 'affected' }] };
		expect(read([bare]).unstated).toEqual(['2.1']);
	});
});

describe('intervalsOfLines', () => {
	it('지정한 계열의 분석 범위만 고른다 (CVE-2020-1045의 NVD 범위)', () => {
		const analysed = [
			{ introduced: '2.1', lastAffected: '2.1.21' },
			{ introduced: '3.1', fixed: '3.1.8' }
		];
		expect(intervalsOfLines(analysed, ['3.1'], scheme)).toEqual([analysed[1]]);
	});
});

const PACKAGE_TABLE = `
### <a name=".NET 10.0"></a>.NET 10.0
Package name | Affected version | Patched version
------------ | ---------------- | -------------------------
[Microsoft.WindowsDesktop.App.Runtime.win-arm64](https://www.nuget.org/packages/Microsoft.WindowsDesktop.App.Runtime.win-arm64)  | >= 10.0.0, <= 10.0.9 | 10.0.10
[Microsoft.WindowsDesktop.App.Runtime.win-x64](https://www.nuget.org/packages/Microsoft.WindowsDesktop.App.Runtime.win-x64)  | >= 10.0.0, <= 10.0.9 | 10.0.10
[System.Text.Json](https://www.nuget.org/packages/System.Text.Json) | >= 7.0.0, <= 7.0.3 | 7.0.4
ASP.NET Core 8 regular and composite Linux runtime tarballs | >= 8.0.0, < 8.0.33 | 8.0.33
Source-built .NET 9 Linux distributions | >= 9.0.100, < 9.0.123 | 9.0.123
`;

describe('보안 공지', () => {
	it('런타임 패키지와 런타임 압축 파일의 줄만 읽는다 (CVE-2026-50646, CVE-2026-114148)', () => {
		expect(readRuntimeRows(PACKAGE_TABLE, scheme)).toEqual([
			{ introduced: '8.0.0', fixed: '8.0.33' },
			{ introduced: '10.0.0', fixed: '10.0.10' }
		]);
	});

	it('앞 계열에서 시작한다고 적은 줄은 고친 계열의 처음부터로 읽는다 (CVE-2022-38013)', () => {
		const row = '[Microsoft.AspNetCore.App.Runtime.linux-x64](url)|>= 5.0.0, < 6.0.9|6.0.9';
		expect(readRuntimeRows(row, scheme)).toEqual([{ introduced: '6.0.0', fixed: '6.0.9' }]);
	});

	it('기록이 빠뜨린 계열만 채운다 (CVE-2026-50646의 .NET 10)', () => {
		const record = read([
			entry('.NET 8.0 runtime', '8.0.0', '8.0.29'),
			entry('.NET 9.0 runtime', '9.0.0', '9.0.18')
		]);
		const advised = [
			{ introduced: '8.0.0', fixed: '8.0.99' },
			{ introduced: '10.0.0', fixed: '10.0.10' }
		];
		expect(addOmittedLines(record, advised, scheme)).toEqual([
			{ introduced: '8.0.0', fixed: '8.0.29' },
			{ introduced: '9.0.0', fixed: '9.0.18' },
			{ introduced: '10.0.0', fixed: '10.0.10' }
		]);
	});
});

describe('namesNoRuntimeVersion', () => {
	const none = (entries: ProductEntry[], line: string) =>
		namesNoRuntimeVersion(entries, line, scheme);

	it('SDK나 NuGet 패키지만 적었으면 참이다', () => {
		expect(none([entry('.NET 10.0 installed on Linux', '10.0.0', '10.0.403')], '10')).toBe(true);
		expect(none([entry('System.Security.Cryptography.Xml', '10.0.0', '10.0.5')], '10')).toBe(true);
	});

	it('그 계열의 항목이 SDK 버전뿐이면 참이다 (CVE-2026-114148의 .NET 10)', () => {
		const entries = [
			entry('.NET 10.0 installed on Linux', '10.0.0', '10.0.403'),
			entry('ASP.NET Core runtime and targeting-pack Linux tarballs', '8.0.0', '9.0.22')
		];
		expect(none(entries, '10')).toBe(true);
		expect(none(entries, '8')).toBe(false);
	});

	it('런타임 버전을 적은 기록이 계열을 빠뜨린 것은 덮지 않는다 (CVE-2026-50646)', () => {
		expect(none([entry('.NET 8.0 runtime', '8.0.0', '8.0.29')], '10')).toBe(false);
	});

	it('수집이 모르는 제품 이름의 런타임 버전은 덮지 않는다', () => {
		expect(none([entry('.NET 12.0 host', '12.0.0', '12.0.1')], '12')).toBe(false);
	});
});

describe('cvesFixedAfter', () => {
	const releases = [
		{ 'release-version': '10.0.2', 'cve-list': [{ 'cve-id': ' CVE-2026-2' }] },
		{ 'release-version': '10.0.1', 'cve-list': [{ 'cve-id': 'CVE-2026-1' }] },
		{ 'release-version': '10.0.0', 'cve-list': null }
	];

	it('뒤에 나온 릴리스가 고친 번호를 모은다', () => {
		expect(cvesFixedAfter(releases, '10.0.0')).toEqual(['CVE-2026-2', 'CVE-2026-1']);
		expect(cvesFixedAfter(releases, '10.0.1')).toEqual(['CVE-2026-2']);
		expect(cvesFixedAfter(releases, '10.0.2')).toEqual([]);
	});

	it('목록에 없는 버전은 답하지 않는다', () => {
		expect(cvesFixedAfter(releases, '10.0.3')).toBeUndefined();
	});
});
