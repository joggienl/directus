import { REDACTED_TEXT } from '@directus/utils';
import type { RequestHandler } from 'express';
import type { HttpLogger } from 'pino-http';
import { afterEach, expect, test, vi } from 'vitest';
import { useBus } from '../bus/index.js';
import { resetEnv, setEnv } from '../test-utils/env.js';
import { _cache, createExpressLogger } from './index.js';

vi.mock('@directus/env', async () => {
	const { mockUseEnv } = await import('../test-utils/env.js');

	return mockUseEnv({
		LOG_STYLE: 'raw',
		LOG_LEVEL: 'silent',
		WEBSOCKETS_LOGS_ENABLED: true,
		WEBSOCKETS_LOGS_STYLE: 'raw',
	});
});

vi.mock('../bus/index.js', () => ({
	useBus: vi.fn().mockReturnValue({ publish: vi.fn() }),
}));

afterEach(() => {
	_cache.httpLogsStream?.destroy();
	_cache.httpLogsStream = undefined;
	resetEnv();
	vi.clearAllMocks();
});

test.each(['shared', 'frozen'])('Redacts HTTP logs without modifying %s headers or query data', (kind) => {
	const middleware = createExpressLogger() as RequestHandler & Pick<HttpLogger, 'logger'>;
	const authorization = 'Bearer test-authorization';
	const cookie = 'request-cookie=test-request-cookie';
	const setCookie = ['first=test-first-cookie', 'second=test-second-cookie'];
	const accessToken = 'test-query-token';
	const url = `/test?access_token=${accessToken}&limit=1`;
	const reqHeaders = { authorization, cookie };
	const resHeaders = { 'set-cookie': setCookie, 'x-test': 'visible' };
	const query = { access_token: accessToken, limit: '1' };

	if (kind === 'frozen') {
		Object.freeze(reqHeaders);
		Object.freeze(resHeaders);
		Object.freeze(query);
	}

	middleware.logger.info({
		req: { method: 'GET', url, headers: reqHeaders, query },
		res: { statusCode: 200, headersSent: true, getHeaders: () => resHeaders },
	});

	const publish = vi.mocked(useBus().publish);

	expect(publish).toHaveBeenCalledExactlyOnceWith('logs', expect.any(String));

	const payload = publish.mock.calls[0]![1] as string;

	expect(JSON.parse(payload)).toMatchObject({
		log: {
			req: {
				headers: { authorization: REDACTED_TEXT, cookie: REDACTED_TEXT },
				query: { access_token: REDACTED_TEXT, limit: '1' },
				url: `/test?access_token=${REDACTED_TEXT}&limit=1`,
			},
			res: { statusCode: 200, headers: { 'set-cookie': REDACTED_TEXT, 'x-test': 'visible' } },
		},
	});

	expect(reqHeaders).toEqual({ authorization, cookie });

	expect(resHeaders).toEqual({
		'set-cookie': ['first=test-first-cookie', 'second=test-second-cookie'],
		'x-test': 'visible',
	});

	expect(query).toEqual({ access_token: accessToken, limit: '1' });
});

test('Redacts query data when pretty logging an HTTP request without a response', () => {
	setEnv({ LOG_STYLE: 'pretty', LOG_LEVEL: 'info', WEBSOCKETS_LOGS_ENABLED: false });

	const middleware = createExpressLogger() as RequestHandler & Pick<HttpLogger, 'logger'>;
	const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
	const accessToken = 'test-pretty-query-token';
	let output: string;

	try {
		middleware.logger.info(
			{ req: { method: 'GET', url: `/test?access_token=${accessToken}`, query: { access_token: accessToken } } },
			'Handling request',
		);

		output = write.mock.calls.map(([chunk]) => String(chunk)).join('');
	} finally {
		write.mockRestore();
	}

	expect(output).toContain('Handling request');
	expect(output).toContain(REDACTED_TEXT);
	expect(output).not.toContain(accessToken);
});
