import type { StackClient } from './client.ts';
import type { StackItem } from './items.ts';
import { librariesToCheck, type LibraryChecks } from './libraries.ts';

/** 등록되지 않은 라이브러리를 OSV에서 확인하는 상태. 언제 물어볼지는 화면이 정한다. */
export class LibraryChecker {
	results = $state.raw<LibraryChecks>(new Map());
	/** 지금 확인하는 라이브러리 수. */
	pending = $state(0);

	#client: StackClient;
	#run = 0;

	constructor(client: StackClient) {
		this.#client = client;
	}

	/** 아직 모르거나 실패한 것만 묻는다. 물어볼 것이 없으면 아무것도 보내지 않는다. */
	async check(items: StackItem[]): Promise<void> {
		const run = ++this.#run;
		const libraries = librariesToCheck(items, this.results);
		this.pending = libraries.length;
		if (!libraries.length) return;
		const found = await this.#client.libraries(libraries);
		this.results = new Map([...this.results, ...found]);
		if (run === this.#run) this.pending = 0;
	}
}
