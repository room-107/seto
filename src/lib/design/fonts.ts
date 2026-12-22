/**
 * 화면 언어마다 쓰는 글꼴 스타일시트. 그 언어의 페이지만 자기 것을 불러온다.
 * 각 파일은 글자 범위별로 잘게 나뉜 글꼴 조각을 가리키고, 브라우저는 화면에 나온 글자의 조각만 받는다.
 */
import ja from 'pretendard-jp/dist/web/variable/pretendardvariable-jp-dynamic-subset.css?url';
import en from 'pretendard-std/dist/web/variable/pretendardvariable-std-dynamic-subset.css?url';
import ko from 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css?url';

export const FONT_STYLESHEETS = { ko, en, ja } as const;
