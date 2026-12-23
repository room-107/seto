export const THEMES = ['system', 'light', 'dark'] as const;

/** system은 기기 설정(prefers-color-scheme)을 따른다. */
export type Theme = (typeof THEMES)[number];

const STORAGE_KEY = 'seto-theme';

/**
 * 문서에 테마를 적용한다. 색은 tokens.css가 data-theme을 보고 정하고, 여기서는 브라우저 창의 색(theme-color)까지 맞춘다.
 * 아래 THEME_SCRIPT가 이 함수를 글자로 바꿔 HTML에 넣으므로 바깥의 이름을 쓰지 않는다.
 */
export function applyTheme(theme: string | null): void {
	const chosen = theme === 'light' || theme === 'dark' ? theme : undefined;
	if (chosen) document.documentElement.dataset.theme = chosen;
	else delete document.documentElement.dataset.theme;

	for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
		const scheme = meta.dataset.scheme;
		if (!chosen) meta.media = `(prefers-color-scheme: ${scheme})`;
		else meta.media = scheme === chosen ? 'all' : 'not all';
	}
}

/** 첫 페인트 전에 저장한 테마를 적용한다. 서버 훅이 app.html의 머리에 넣는다. */
export const THEME_SCRIPT = `<script>try{(${applyTheme})(localStorage.getItem('${STORAGE_KEY}'))}catch{}</script>`;

/** 지금 적용된 테마. 저장소를 못 쓰는 브라우저에서도 맞도록 문서에서 읽는다. */
export function currentTheme(): Theme {
	const applied = document.documentElement.dataset.theme;
	return THEMES.find((theme) => theme === applied) ?? 'system';
}

export function chooseTheme(theme: Theme): void {
	applyTheme(theme);
	try {
		localStorage.setItem(STORAGE_KEY, theme);
	} catch {
		// 저장하지 못해도 이번 방문에는 고른 테마로 보인다.
	}
}
