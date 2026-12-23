import { describe, expect, it } from 'vitest';
import { kafkaRanges, parseKafkaAdvisories } from './kafka-advisories.ts';

const section = (id: string, affected: string, fixed: string) => `<h2 id=${id}><a>${id}</a> 제목</h2>
<table><tr><td><p>Versions affected</p></td><td><p>${affected}</p></td></tr>
<tr><td><p>Fixed versions</p></td><td><p>${fixed}</p></td></tr>
<tr><td><p>Issue announced</p></td><td><p>21 Sep 2021</p></td></tr></table>`;

describe('kafkaRanges', () => {
	it('이음말이 달라도 범위로 읽는다', () => {
		expect(kafkaRanges('0.11.0.0 through 4.1.2, 4.2.0 - 4.2.1, 1.0.0 to 1.0.1, 4.3.0.')).toEqual([
			{ introduced: '0.11.0.0', lastAffected: '4.1.2' },
			{ introduced: '4.2.0', lastAffected: '4.2.1' },
			{ introduced: '1.0.0', lastAffected: '1.0.1' },
			{ introduced: '4.3.0', lastAffected: '4.3.0' }
		]);
	});

	it('해당 없음과 읽지 못한 글을 구별한다', () => {
		expect(kafkaRanges('NA')).toEqual([]);
		expect(kafkaRanges('All AK versions')).toBeUndefined();
	});
});

describe('parseKafkaAdvisories', () => {
	it('번호마다 해당 버전과 고친 버전, 알린 날을 읽는다', () => {
		expect(
			parseKafkaAdvisories(section('CVE-2024-27309', '3.5.0 - 3.6.1', '3.6.2, 3.7.0 and later'))
		).toEqual([
			{
				id: 'CVE-2024-27309',
				aliases: [],
				url: 'https://kafka.apache.org/community/cve-list/#CVE-2024-27309',
				published: '2021-09-21',
				intervals: [{ introduced: '3.5.0', lastAffected: '3.6.1' }],
				fixed: ['3.6.2', '3.7.0']
			}
		]);
	});

	it('클라이언트의 버전만 적은 항목을 서버의 범위로 읽지 않는다', () => {
		const [clients, connect] = parseKafkaAdvisories(
			section('CVE-2026-35554', 'Apache Kafka Clients (<code>kafka-clients</code>) 2.8.0 through 3.9.1', '3.9.2') +
				section('CVE-2023-25194', 'Apache Kafka Connect API (<code>connect-api</code>): 2.3.0 - 3.3.2', '3.4.0')
		);
		expect(clients).toMatchObject({ intervals: [], unread: expect.stringContaining('Clients') });
		expect(connect.intervals).toEqual([{ introduced: '2.3.0', lastAffected: '3.3.2' }]);
	});
});
