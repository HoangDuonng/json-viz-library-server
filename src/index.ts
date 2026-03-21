import { Octokit } from '@octokit/rest';

export interface Env {
	GITHUB_TOKEN: string;
}

const JSONDRAW_LIBRARY_TYPE = 'jsondrawlib';
const LEGACY_LIBRARY_TYPES = new Set([
	JSONDRAW_LIBRARY_TYPE,
	'jsondraw',
	'jsondrawLibrary',
	'excalidrawlib',
	'excalidrawLibrary',
]);

type LibraryPayload = {
	type?: string;
	version?: number;
	source?: string;
	libraryItems?: unknown[];
	library?: unknown[];
};

const normalizeLibraryPayload = (fileText: string) => {
	let payload: LibraryPayload;

	try {
		payload = JSON.parse(fileText) as LibraryPayload;
	} catch {
		throw new Error('Invalid library JSON');
	}

	if (!payload || typeof payload !== 'object' || !LEGACY_LIBRARY_TYPES.has(payload.type || '')) {
		throw new Error('Invalid library type');
	}

	const libraryItems = Array.isArray(payload.libraryItems)
		? payload.libraryItems
		: Array.isArray(payload.library)
			? payload.library
			: null;

	if (!libraryItems) {
		throw new Error('Invalid library schema: missing libraryItems');
	}

	return JSON.stringify(
		{
			type: JSONDRAW_LIBRARY_TYPE,
			version: payload.version === 1 ? 1 : 2,
			source: payload.source || 'https://jsonviz.online/draw',
			libraryItems,
		},
		null,
		2,
	);
};

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		// 1. Chỉ chấp nhận phương thức POST và endpoint /submit
		if (request.method === 'OPTIONS') {
			return new Response(null, {
				headers: {
					'Access-Control-Allow-Origin': '*',
					'Access-Control-Allow-Methods': 'POST, OPTIONS',
					'Access-Control-Allow-Headers': 'Content-Type',
				},
			});
		}

		if (request.method !== 'POST') {
			return new Response('Method not allowed', { status: 405 });
		}

		const url = new URL(request.url);
		if (url.pathname !== '/submit') {
			return new Response('Not found', { status: 404 });
		}

		try {
			// 2. Lấy dữ liệu FormData từ request
			const formData = await request.formData();
			const jsondrawLib = formData.get('jsondrawLib') as File;
			const title = formData.get('title') as string;
			const authorName = formData.get('authorName') as string;
			const githubHandle = formData.get('githubHandle') as string;

			if (!jsondrawLib || !title) {
				return new Response(JSON.stringify({ error: 'Missing required fields' }), {
					status: 400,
					headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
				});
			}

			// 3. Đọc nội dung file JSON Thư viện và chuẩn hóa về jsondrawlib
			const fileText = await jsondrawLib.text();
			const normalizedLibraryText = normalizeLibraryPayload(fileText);

			// 4. Khởi tạo Octokit để gọi API Github
			const octokit = new Octokit({
				auth: env.GITHUB_TOKEN,
			});

			// Cấu hình kho lưu trữ
			const owner = 'HoangDuonng';
			const repo = 'json-viz-libraries';

			// Tạo tên đường dẫn file duy nhất dựa trên thời gian và tên tác giả
			const timestamp = Date.now();
			const sanitizedTitle = title.replace(/[^a-z0-9]/gi, '-').toLowerCase();
			const fileName = `${sanitizedTitle}-${timestamp}.jsondrawlib`;
			const path = `libraries/${fileName}`;

			// Encode nội dung file thành Base64 để Github API hiểu
			// Cần dùng Uint8Array và btoa vì atob/btoa cũ không xử lý tốt unicode
			// Dùng hàm btoa cho Nodejs / Cloudflare Worker
			const fileBytes = new TextEncoder().encode(normalizedLibraryText);
			// Chunk để tránh "Maximum call stack size exceeded" khi file lớn
			const CHUNK_SIZE = 8192;
			let binaryStr = '';
			for (let i = 0; i < fileBytes.length; i += CHUNK_SIZE) {
				const chunk = fileBytes.subarray(i, i + CHUNK_SIZE);
				binaryStr += String.fromCharCode(...chunk);
			}
			const fileBase64 = btoa(binaryStr);

			// 5. Gửi lên Github API
			const response = await octokit.rest.repos.createOrUpdateFileContents({
				owner,
				repo,
				path,
				message: `Add new library: ${title} by ${authorName || githubHandle || 'Anonymous'}`,
				content: fileBase64,
				branch: 'dev', // Đẩy vào nhánh dev, cần review PR trước khi merge vào main
			});

			// 6. Xây dựng URLs trả về cho Frontend
			// URL raw từ GitHub để CDN tải file về
			const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/main/${path}`;
			// URL trang tải thư viện (để Json-viz cài trực tiếp trên draw)
			const libraryUrl = `https://jsonviz.online/draw?addLibrary=${encodeURIComponent(rawUrl)}`;

			return new Response(
				JSON.stringify({
					success: true,
					url: libraryUrl,
					rawUrl: rawUrl,
				}),
				{
					headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
				},
			);
		} catch (error: any) {
			console.error('Error uploading library:', error);
			return new Response(
				JSON.stringify({
					error: 'Failed to upload library',
					details: error.message,
				}),
				{
					status: 500,
					headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
				},
			);
		}
	},
};
