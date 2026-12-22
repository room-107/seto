import { createContext } from 'svelte';

/** Root가 정하고 Header, Title이 읽는 값. */
export type DialogContext = {
	/** 제목 요소의 id. 모달의 이름표(aria-labelledby)로 쓴다. */
	titleId: string;
	close: () => void;
};

export const [getDialog, setDialog] = createContext<DialogContext>();
