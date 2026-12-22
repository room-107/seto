// 국기 그림. flag-icons(MIT)의 4:3 SVG를 빌드 때 파일로 내보낸다.
import jp from 'flag-icons/flags/4x3/jp.svg?url';
import kr from 'flag-icons/flags/4x3/kr.svg?url';
import us from 'flag-icons/flags/4x3/us.svg?url';

export const FLAGS = { kr, us, jp } as const;

export type FlagCode = keyof typeof FLAGS;
