/** 강조 표시(`, *, _)와 공백 차이를 뗀 글. */
const plain = (text: string) => text.replace(/[`*_]/g, '').replace(/\s+/g, ' ').trim();

/**
 * 제목이 요약의 첫머리를 되풀이하는지. 제목이 따로 없는 출처는 설명의 첫 문장이 제목이 된다.
 * 그런 제목은 요약과 겹치므로 상세에서는 요약만 보여준다.
 * 출처가 같은 문장을 한쪽에만 강조 표시를 넣어 적기도 해서(`*printf`, `python-multipart`) 표시를 떼고 견준다.
 */
export function repeatsSummary(title: string, summary: string | undefined): boolean {
	return summary !== undefined && plain(summary).startsWith(plain(title));
}
