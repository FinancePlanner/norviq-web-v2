/**
 * Whether this site can be reached now. To be asked before a page is loaded again that
 * can also stay as it is: without a connection that load ends at the browser's offline
 * page. The service worker answers GET requests only, so a HEAD goes to the network.
 */
export async function siteAnswers(): Promise<boolean> {
	try {
		const signal = AbortSignal.timeout(5000);
		return (await fetch('/robots.txt', { method: 'HEAD', cache: 'no-store', signal })).ok;
	} catch {
		return false;
	}
}
