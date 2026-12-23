import type { EntryGenerator } from './$types';

/** 번호마다 만들 수 없어 하나만 만든다. 어느 번호로 와도 이 화면을 내보낸다(static/_redirects). */
export const entries: EntryGenerator = () => [{ id: '_' }];
