import childProcess from 'node:child_process';

function runCurl(url, writeOut) {
  const key = url.searchParams.get('api_key');
  const env = { ...process.env };
  delete env.EIA_API_KEY;

  const args = ['--disable', '--silent', '--max-time', '30', '--get', `${url.origin}${url.pathname}`];
  if (key) args.push('--data-urlencode', 'api_key@-');
  args.push(
    '--data-urlencode', 'length=120',
    '--data-urlencode', 'sort[0][column]=period',
    '--data-urlencode', 'sort[0][direction]=desc',
    '--write-out', writeOut
  );

  // Match the working curl request while keeping the key off the command line.
  const result = childProcess.spawnSync('curl', args, { input: key ?? '', env, encoding: 'utf8', timeout: 35_000 });
  if (result.status !== 0) throw new Error('EIA curl request failed');
  return result.stdout;
}

export function requestEiaWithCurl(url) {
  const output = runCurl(url, '\n%{http_code}');
  if (!/\n[2-5]\d\d$/.test(output)) throw new Error('EIA curl response missing status');
  const status = Number(output.slice(-3));
  if (status >= 300 && status < 400) throw new Error('Unexpected EIA redirect');
  return new Response(output.slice(0, -4) || null, { status });
}

// Local diagnostic only: the effective URL contains the key. Never log it.
export function inspectEiaCurl(url) {
  const output = runCurl(url, '\n%{http_code} %{url_effective}');
  const footer = output.slice(output.lastIndexOf('\n') + 1);
  const match = /^(\d{3}) (https:\/\/\S+)$/.exec(footer);
  if (!match) throw new Error('Missing curl diagnostics');
  return { status: Number(match[1]), effectiveUrl: match[2] };
}
