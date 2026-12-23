import { isSupporting, kindOfFile, supportedBy, type FileKind } from './kinds.ts';
import { LIMITS } from './limits.ts';
import { ancestorsOf, splitPath } from './parse.ts';
import { readProject } from './project.ts';
import type { Declared, InputFile } from './types.ts';

/**
 * 이어서 더한 파일을 앞서 넣은 파일과 함께 읽는다. 어느 잠금 파일이 어느 package.json의 것인지
 * 섞이지 않게, 같은 폴더에서 온 것으로 볼 수 있는 파일끼리만 한 프로젝트로 묶는다.
 */

/** label은 화면의 "찾은 파일"에 적는 이름이다. 경로가 같은 다른 파일과 겹치지 않는다. */
type SourceFile = InputFile & { label: string };

type Project = {
	files: SourceFile[];
	/** 앞뒤 사정을 알려고 함께 읽은 파일의 경로. 여기에 적힌 스택은 세지 않는다. */
	context: string[];
	/** 폴더 없이 하나씩 고른 파일. 이름이 겹치지 않으면 같은 폴더의 것으로 본다. */
	loose: boolean;
};

export type Sources = {
	projects: Project[];
	/** 새로 고침으로 내용이 없어진 파일에서 앞서 읽어 둔 스택과 그 파일의 이름. */
	kept: Declared[];
	keptFiles: string[];
};

export const noSources: Sources = { projects: [], kept: [], keptFiles: [] };

export type Batch = {
	files: InputFile[];
	context?: string[];
	/** 폴더나 저장소에서 온 파일이면 그 이름. 하나씩 고른 파일에는 없다. */
	folder?: string;
};

export type Placed = {
	sources: Sources;
	/** 새로 넣은 파일의 이름. 이미 있던 파일은 없다. */
	added: string[];
	/** 새로 넣은 것이 모두 잠금 파일이다. */
	lockOnly: boolean;
	/** 어느 쪽의 것인지 알 수 없어 넣지 않은 잠금 파일이 있다. */
	ambiguous: boolean;
	/** 한도를 넘어 넣지 않은 파일 수. */
	skipped: number;
};

const baseOf = (path: string) => splitPath(path).base;
const dirOf = (path: string) => splitPath(path).dir;

const isSupport = (file: InputFile) => {
	const kind = kindOfFile(file);
	return kind !== undefined && isSupporting(kind);
};

const filesOf = ({ projects }: Sources) => projects.flatMap(({ files }) => files);

/** 버전을 정해 줄 파일이 아직 없는 폴더. 위아래로 겹치면 위의 것이 작업 공간의 맨 위다. */
function homesOf(projects: Project[], manifest: FileKind): { project: Project; dir: string }[] {
	return projects.flatMap((project) => {
		const known = project.files.map((file) => ({ dir: dirOf(file.path), kind: kindOfFile(file) }));
		const settled = new Set(
			known.filter(({ kind }) => kind && supportedBy(kind) === manifest).map(({ dir }) => dir)
		);
		const open = new Set(
			known
				.filter(
					({ kind, dir }) => kind === manifest && !ancestorsOf(dir).some((at) => settled.has(at))
				)
				.map(({ dir }) => dir)
		);
		return [...open]
			.filter((dir) => !ancestorsOf(dir).some((above) => above !== dir && open.has(above)))
			.map((dir) => ({ project, dir }));
	});
}

/** 이미 넣은 파일을 뺀다. 잠금 파일은 함께 온 새 파일이 쓸 수 있으면 남긴다. */
function withoutSame(files: InputFile[], present: InputFile[]): InputFile[] {
	const isPresent = (file: InputFile) =>
		present.some(({ path, text }) => text === file.text && baseOf(path) === baseOf(file.path));
	const fresh = files.filter((file) => !isSupport(file) && !isPresent(file));
	const kinds = new Set(fresh.map(kindOfFile));
	return files.filter((file) => {
		if (!isSupport(file)) return fresh.includes(file);
		const kind = kindOfFile(file);
		return !isPresent(file) || (kind !== undefined && kinds.has(supportedBy(kind)));
	});
}

/** 받은 파일을 프로젝트에 나눠 넣는다. 앞서 넣은 파일은 지우거나 바꾸지 않는다. */
export function place(sources: Sources, batch: Batch): Placed {
	const present = filesOf(sources);
	const wanted = withoutSame(batch.files, present);
	let bytes = present.reduce((sum, { text }) => sum + text.length, 0);
	const files = wanted.filter(({ text }, index) => {
		if (present.length + index >= LIMITS.allFiles) return false;
		if (bytes + text.length > LIMITS.totalBytes) return false;
		bytes += text.length;
		return true;
	});

	const projects = sources.projects.map((project) => ({ ...project, files: [...project.files] }));
	const used = new Set([...sources.keptFiles, ...present.map(({ label }) => label)]);
	const added: string[] = [];
	const labelFor = (path: string): string => {
		const inFolder = batch.folder ? `${batch.folder}/${path}` : path;
		let label = used.has(path) ? inFolder : path;
		for (let count = 2; used.has(label); count++) label = `${inFolder} (${count})`;
		return label;
	};
	const put = (project: Project, file: InputFile, path = file.path) => {
		const label = labelFor(path);
		used.add(label);
		added.push(label);
		project.files.push({ path, text: file.text, label });
	};

	// 잠금 파일만 나중에 왔으면 그것을 기다리던 폴더에 넣는다.
	const manifests = new Set(files.filter((file) => !isSupport(file)).map(kindOfFile));
	let ambiguous = false;
	const rest = files.filter((file) => {
		const kind = kindOfFile(file);
		const manifest = kind && supportedBy(kind);
		if (!manifest || manifests.has(manifest)) return true;
		const homes = homesOf(projects, manifest);
		if (!homes.length) return true;
		if (homes.length > 1) ambiguous = true;
		else {
			const [{ project, dir }] = homes;
			put(project, file, dir ? `${dir}/${baseOf(file.path)}` : baseOf(file.path));
		}
		return false;
	});

	if (batch.folder !== undefined) {
		if (rest.length) {
			const project: Project = { files: [], context: batch.context ?? [], loose: false };
			projects.push(project);
			for (const file of rest) put(project, file);
		}
	} else {
		// 이름이 같은 파일끼리는 다른 폴더의 것이라 하나씩 나눈다.
		const names = rest.map(({ path }) => path);
		const units = new Set(names).size === names.length ? [rest] : rest.map((file) => [file]);
		for (const unit of units.filter(({ length }) => length)) {
			const fits = ({ loose, files: held }: Project) =>
				loose && !held.some(({ path }) => unit.some((file) => file.path === path));
			let project = projects.find(fits);
			if (!project) {
				project = { files: [], context: [], loose: true };
				projects.push(project);
			}
			for (const file of unit) put(project, file);
		}
	}
	return {
		sources: { ...sources, projects },
		added,
		lockOnly: files.every(isSupport),
		ambiguous,
		skipped: wanted.length - files.length
	};
}

export type ReadResult = {
	declared: Declared[];
	/** 아래는 모두 화면에 적는 이름이다. */
	read: string[];
	broken: string[];
	unreadable: string[];
	/** 잠금 파일만 있어서 무엇을 직접 설치했는지 알 수 없다. */
	lockOnly: boolean;
};

const nameOf = ({ source, name }: Declared) => `${source}\n${name}`;

/** 내용이 없어진 파일의 범위를, 나중에 잠금 파일만 받아 알게 된 버전으로 바꾼다. */
function settle(kept: Declared[], locked: Declared[]): Declared[] {
	const exact = new Map(
		locked.filter(({ pin }) => pin.kind === 'version').map((item) => [nameOf(item), item])
	);
	const settled = new Set<string>();
	const next = kept.map((item): Declared => {
		const found = exact.get(nameOf(item));
		if (!found || item.pin.kind !== 'open' || item.pin.reason !== 'range') return item;
		settled.add(nameOf(item));
		return { ...item, written: found.written, pin: found.pin };
	});
	return [...next, ...locked.filter((item) => !settled.has(nameOf(item)))];
}

export function readSources({ projects, kept, keptFiles }: Sources): ReadResult {
	const results = projects.map((project) => {
		const labels = new Map(project.files.map(({ path, label }) => [path, label]));
		const label = (path: string) => labels.get(path) ?? path;
		const context = new Set(project.context);
		const { declared, read, broken, lockOnly } = readProject(project.files);
		const known = new Set(read);
		return {
			declared: declared
				.filter(({ file }) => !context.has(file))
				.map((item) => ({ ...item, file: label(item.file) })),
			read: read.map(label),
			broken: broken.map(label),
			unreadable: project.files.filter(({ path }) => !known.has(path)).map((file) => file.label),
			lockOnly,
			onlyLocks: project.files.every(isSupport)
		};
	});
	const locked = results.filter(({ onlyLocks }) => onlyLocks).flatMap(({ declared }) => declared);
	const others = results.filter(({ onlyLocks }) => !onlyLocks).flatMap(({ declared }) => declared);
	return {
		declared: [...settle(kept, locked), ...others],
		read: [...keptFiles, ...results.flatMap(({ read }) => read)],
		broken: results.flatMap(({ broken }) => broken),
		unreadable: results.flatMap(({ unreadable }) => unreadable),
		lockOnly: results.length > 0 && results.every(({ lockOnly }) => lockOnly)
	};
}
