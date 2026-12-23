import { describe, expect, it } from 'vitest';
import type { StackItem } from './items.ts';
import type { UnknownRow } from './report.ts';
import { addByHand, pickVersion, removeItems, restoreSession, rowToFill } from './session.ts';

const fromFile: StackItem = {
	id: 'f1',
	origin: 'file',
	name: 'postgres',
	slug: 'postgresql',
	written: '16',
	pin: { kind: 'tag', tag: '16' },
	files: ['compose.yaml']
};

const unknown: UnknownRow = {
	ids: ['f1'],
	name: 'postgres',
	written: '16',
	reason: 'series',
	detail: '16',
	product: {
		slug: 'postgresql',
		name: 'PostgreSQL',
		ecosystem: 'db',
		role: 'database',
		latest: '18.1'
	},
	candidates: ['16.4', '16.3'],
	files: ['compose.yaml']
};

const postgres = (version: string) => ({ slug: 'postgresql', name: 'PostgreSQL', version });

describe('스택 목록 고치기', () => {
	it('파일에서 읽은 것은 고른 버전만 얹고 적힌 버전은 그대로 둔다', () => {
		const [picked] = pickVersion([fromFile], ['f1'], '16.4');
		expect(picked).toMatchObject({ picked: '16.4', written: '16', pin: fromFile.pin });
		expect(pickVersion([picked], ['f1'], '')).toEqual([fromFile]);
	});

	it('손으로 넣은 것은 버전 자체를 바꾼다', () => {
		const { items, id } = addByHand([], postgres('16.4'));
		expect(pickVersion(items, [id], '16.5')[0]).toMatchObject({
			written: '16.5',
			pin: { kind: 'version', version: '16.5' }
		});
	});

	it('빼면 손으로 넣은 것은 없어지고 파일의 것은 버전을 모르던 처음으로 간다', () => {
		const { items, id } = addByHand(pickVersion([fromFile], ['f1'], '16.4'), postgres('17.0'));
		expect(removeItems(items, [id, 'f1'])).toEqual([fromFile]);
	});

	it('확인하지 못한 줄에 맞는 버전이면 그 줄을 채운다', () => {
		const fill = rowToFill([unknown], 'postgresql', '16.4');
		expect(fill).toBe(unknown);
		const { items, id } = addByHand([fromFile], postgres('16.4'), fill);
		expect(id).toBe('f1');
		expect(items).toEqual([{ ...fromFile, picked: '16.4', addedAt: 1 }]);
	});

	it('다른 계열이거나 다른 제품이면 그 줄을 채우지 않는다', () => {
		expect(rowToFill([unknown], 'postgresql', '15.1')).toBeUndefined();
		expect(rowToFill([unknown], 'redis', '16.4')).toBeUndefined();
	});

	it('지운 뒤에 넣어도 id가 겹치지 않는다', () => {
		const first = addByHand([], postgres('16.4'));
		const second = addByHand(first.items, postgres('16.3'));
		const third = addByHand(removeItems(second.items, [first.id]), postgres('16.2'));
		expect(new Set(third.items.map(({ id }) => id)).size).toBe(2);
	});

	it('저장소를 못 쓰는 곳에서는 되살릴 것이 없다', () => {
		expect(restoreSession()).toBeUndefined();
	});
});
