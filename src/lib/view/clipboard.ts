/**
 * 아직 만드는 중인 글을 복사한다. Safari는 누른 순간에 시작한 복사만 받으므로, 글을 기다리지 않고 먼저 맡긴다.
 * 그렇게 맡길 수 없는 브라우저에서는 기다렸다가 복사한다.
 */
export async function copyText(text: Promise<string>): Promise<void> {
	try {
		const blob = text.then((value) => new Blob([value], { type: 'text/plain' }));
		await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
	} catch {
		await navigator.clipboard.writeText(await text);
	}
}
