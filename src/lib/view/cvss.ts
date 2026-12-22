/**
 * CVSS 벡터를 사람이 읽을 조건으로 푼다. 3.x와 4.0의 기본 지표만 본다.
 * https://www.first.org/cvss/v3.1/specification-document
 * https://www.first.org/cvss/v4.0/specification-document
 */

export type AttackVector = 'network' | 'adjacent' | 'local' | 'physical';
export type Level = 'none' | 'low' | 'high';
export type Interaction = 'none' | 'required' | 'passive' | 'active';

export type CvssFacts = {
	attackVector?: AttackVector;
	complexity?: Exclude<Level, 'none'>;
	/** 4.0의 공격 요건(AT). 3.x에는 없다. */
	requirements?: 'none' | 'present';
	privileges?: Level;
	interaction?: Interaction;
	impact: { confidentiality?: Level; integrity?: Level; availability?: Level };
};

const VECTORS: Record<string, AttackVector> = { N: 'network', A: 'adjacent', L: 'local', P: 'physical' };
const LEVELS: Record<string, Level> = { N: 'none', L: 'low', H: 'high' };
const INTERACTION_V3: Record<string, Interaction> = { N: 'none', R: 'required' };
const INTERACTION_V4: Record<string, Interaction> = { N: 'none', P: 'passive', A: 'active' };

export function readCvss(vector: string): CvssFacts | undefined {
	const [prefix, ...parts] = vector.split('/');
	const version = /^CVSS:(\d)\.\d$/.exec(prefix)?.[1];
	if (version !== '3' && version !== '4') return undefined;
	const metrics = new Map(parts.map((part) => part.split(':') as [string, string]));
	const v4 = version === '4';
	const level = (key: string) => LEVELS[metrics.get(key) ?? ''];
	const complexity = level('AC');
	return {
		attackVector: VECTORS[metrics.get('AV') ?? ''],
		complexity: complexity === 'none' ? undefined : complexity,
		requirements: v4 ? (metrics.get('AT') === 'P' ? 'present' : metrics.get('AT') === 'N' ? 'none' : undefined) : undefined,
		privileges: level('PR'),
		interaction: (v4 ? INTERACTION_V4 : INTERACTION_V3)[metrics.get('UI') ?? ''],
		impact: {
			confidentiality: level(v4 ? 'VC' : 'C'),
			integrity: level(v4 ? 'VI' : 'I'),
			availability: level(v4 ? 'VA' : 'A')
		}
	};
}
