import type { StackClient } from './client.ts';
import type { StackItem } from './items.ts';
import { librariesToCheck, type LibraryChecks } from './libraries.ts';

/** 등록되지 않은 라이브러리를 OSV에서 확인하는 상태. */
export class LibraryChecker {
	results = $state.raw<LibraryChecks>(new Map());
	/** 지금 확인하는 라이브러리 수. */
	pending = $state(0);

	#client: StackClient;
	#run = 0;

	constructor(client: StackClient) {
		this.#client = client;
	}

	/** 보내도 되는 것(StackItem의 send) 가운데 아직 모르거나 실패한 것만 묻는다. */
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
