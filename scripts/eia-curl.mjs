import childProcess from 'node:child_process';

export function requestEiaWithCurl(url) {
  const key = url.searchParams.get('api_key');
  const env = { ...process.env };
  delete env.EIA_API_KEY;

  const args = ['--disable', '--silent', '--max-time', '30', '--get', `${url.origin}${url.pathname}`];
  if (key) args.push('--data-urlencode', 'api_key@-');
  args.push(
    '--data-urlencode', 'length=120',
    '--data-urlencode', 'sort[0][column]=period',
    '--data-urlencode', 'sort[0][direction]=desc',
    '--write-out', '\n%{http_code}'
  );

  // Match the working curl request while keeping the key off the command line.
  const result = childProcess.spawnSync('curl', args, { input: key ?? '', env, encoding: 'utf8', timeout: 35_000 });
  if (result.status !== 0 || !/\n[2-5]\d\d$/.test(result.stdout)) throw new Error('EIA curl request failed');
  const status = Number(result.stdout.slice(-3));
  if (status >= 300 && status < 400) throw new Error('Unexpected EIA redirect');
  return new Response(result.stdout.slice(0, -4) || null, { status });
}
