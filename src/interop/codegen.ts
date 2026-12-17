import { interpolateString } from '../engine/variables.js';
import type { RequestSpec } from '../types/index.js';
import { toCurl } from './curl.js';

export type CodeSnippetLanguage = 'curl' | 'fetch' | 'axios' | 'python' | 'go' | 'php';

interface PreparedSnippet {
  method: string;
  url: string;
  headers: Record<string, string>;
  body:
    | { kind: 'none' }
    | { kind: 'text'; text: string; isJson: boolean }
    | { kind: 'urlencoded'; items: Array<[string, string]> }
    | { kind: 'formdata'; items: Array<{ key: string; value: string; isFile: boolean }> };
}

function prepareSnippetRequest(request: RequestSpec, vars: Record<string, string>): PreparedSnippet {
  const resolve = (v: string) => (Object.keys(vars).length > 0 ? interpolateString(v, vars) : v);

  let url = resolve(request.url);
  const queryParts: string[] = [];
  for (const p of request.params ?? []) {
    if (!p.enabled || !p.key) continue;
    queryParts.push(`${encodeURIComponent(resolve(p.key))}=${encodeURIComponent(resolve(p.value ?? ''))}`);
  }
  if (request.auth?.type === 'apikey' && request.auth.in === 'query' && request.auth.key) {
    queryParts.push(
      `${encodeURIComponent(resolve(request.auth.key))}=${encodeURIComponent(resolve(request.auth.value))}`,
    );
  }
  if (queryParts.length > 0) {
    url += (url.includes('?') ? '&' : '?') + queryParts.join('&');
  }

  const headers: Record<string, string> = {};
  for (const h of request.headers ?? []) {
    if (!h.enabled || !h.key) continue;
    headers[resolve(h.key)] = resolve(h.value ?? '');
  }

  if (request.auth?.type === 'bearer') {
    headers['Authorization'] = `Bearer ${resolve(request.auth.token)}`;
  } else if (request.auth?.type === 'basic') {
    const encoded = Buffer.from(
      `${resolve(request.auth.username)}:${resolve(request.auth.password)}`,
    ).toString('base64');
    headers['Authorization'] = `Basic ${encoded}`;
  } else if (request.auth?.type === 'apikey' && request.auth.in === 'header') {
    headers[resolve(request.auth.key)] = resolve(request.auth.value);
  }

  const hasHeader = (name: string) =>
    Object.keys(headers).some((k) => k.toLowerCase() === name.toLowerCase());

  const method = request.protocol === 'graphql' ? 'POST' : request.method;
  let body: PreparedSnippet['body'] = { kind: 'none' };

  if (request.protocol === 'graphql') {
    if (!hasHeader('content-type')) headers['Content-Type'] = 'application/json';
    const payload: Record<string, unknown> = { query: resolve(request.graphql?.query ?? '') };
    if (request.graphql?.variables?.trim()) {
      const resolvedVars = resolve(request.graphql.variables);
      try {
        payload.variables = JSON.parse(resolvedVars);
      } catch {
        payload.variables = resolvedVars;
      }
    }
    if (request.graphql?.operationName) {
      payload.operationName = resolve(request.graphql.operationName);
    }
    body = { kind: 'text', text: JSON.stringify(payload, null, 2), isJson: true };
  } else if (method !== 'GET' && method !== 'HEAD' && request.body && request.body.type !== 'none') {
    if (request.body.type === 'json') {
      if (!hasHeader('content-type')) headers['Content-Type'] = 'application/json';
      body = { kind: 'text', text: resolve(request.body.raw), isJson: true };
    } else if (request.body.type === 'raw') {
      if (!hasHeader('content-type')) {
        headers['Content-Type'] = request.body.contentType || 'text/plain';
      }
      body = { kind: 'text', text: resolve(request.body.raw), isJson: false };
    } else if (request.body.type === 'urlencoded') {
      if (!hasHeader('content-type')) headers['Content-Type'] = 'application/x-www-form-urlencoded';
      const items: Array<[string, string]> = [];
      for (const item of request.body.items) {
        if (!item.enabled || !item.key) continue;
        items.push([resolve(item.key), resolve(item.value ?? '')]);
      }
      body = { kind: 'urlencoded', items };
    } else if (request.body.type === 'formdata') {
      const items = request.body.items
        .filter((item) => item.enabled && item.key)
        .map((item) => ({
          key: resolve(item.key),
          value: resolve(item.type === 'file' ? item.filePath ?? '' : item.value ?? ''),
          isFile: item.type === 'file',
        }));
      body = { kind: 'formdata', items };
    }
  }

  return { method, url, headers, body };
}

function toJsFetch(req: PreparedSnippet): string {
  const lines: string[] = [];
  let bodyExpr: string | null = null;

  if (req.body.kind === 'text') {
    bodyExpr = req.body.isJson
      ? `JSON.stringify(${req.body.text.trim() || '{}'})`
      : JSON.stringify(req.body.text);
  } else if (req.body.kind === 'urlencoded') {
    lines.push(
      `const params = new URLSearchParams(${JSON.stringify(Object.fromEntries(req.body.items), null, 2)});`,
      '',
    );
    bodyExpr = 'params';
  } else if (req.body.kind === 'formdata') {
    lines.push('const form = new FormData();');
    for (const item of req.body.items) {
      if (item.isFile) {
        lines.push(`// form.append(${JSON.stringify(item.key)}, fileInput.files[0]); // ${item.value}`);
      } else {
        lines.push(`form.append(${JSON.stringify(item.key)}, ${JSON.stringify(item.value)});`);
      }
    }
    lines.push('');
    bodyExpr = 'form';
  }

  lines.push(`const response = await fetch(${JSON.stringify(req.url)}, {`);
  lines.push(`  method: ${JSON.stringify(req.method)},`);
  if (Object.keys(req.headers).length > 0) {
    lines.push(
      `  headers: ${JSON.stringify(req.headers, null, 2).replace(/\n/g, '\n  ')},`,
    );
  }
  if (bodyExpr) {
    lines.push(`  body: ${bodyExpr},`);
  }
  lines.push('});', '', 'const data = await response.json();', 'console.log(data);');
  return lines.join('\n');
}

function toAxios(req: PreparedSnippet): string {
  const lines: string[] = ["import axios from 'axios';", ''];
  let dataExpr: string | null = null;

  if (req.body.kind === 'text') {
    if (req.body.isJson) {
      dataExpr = req.body.text.trim() || '{}';
    } else {
      dataExpr = JSON.stringify(req.body.text);
    }
  } else if (req.body.kind === 'urlencoded') {
    lines.push(
      `const data = new URLSearchParams(${JSON.stringify(Object.fromEntries(req.body.items), null, 2)});`,
      '',
    );
    dataExpr = 'data';
  } else if (req.body.kind === 'formdata') {
    lines.push('const form = new FormData();');
    for (const item of req.body.items) {
      lines.push(
        item.isFile
          ? `// form.append(${JSON.stringify(item.key)}, fileBlob); // ${item.value}`
          : `form.append(${JSON.stringify(item.key)}, ${JSON.stringify(item.value)});`,
      );
    }
    lines.push('');
    dataExpr = 'form';
  }

  lines.push('const { data: result } = await axios.request({');
  lines.push(`  method: ${JSON.stringify(req.method)},`);
  lines.push(`  url: ${JSON.stringify(req.url)},`);
  if (Object.keys(req.headers).length > 0) {
    lines.push(`  headers: ${JSON.stringify(req.headers, null, 2).replace(/\n/g, '\n  ')},`);
  }
  if (dataExpr) {
    lines.push(`  data: ${dataExpr.replace(/\n/g, '\n  ')},`);
  }
  lines.push('});', '', 'console.log(result);');
  return lines.join('\n');
}

function toPythonRequests(req: PreparedSnippet): string {
  const lines: string[] = ['import requests', ''];
  lines.push(`url = ${JSON.stringify(req.url)}`);
  if (Object.keys(req.headers).length > 0) {
    lines.push(`headers = ${JSON.stringify(req.headers, null, 2)}`);
  }

  const kwargs: string[] = [];
  if (Object.keys(req.headers).length > 0) kwargs.push('headers=headers');

  if (req.body.kind === 'text') {
    if (req.body.isJson) {
      lines.push(`payload = ${req.body.text.trim() || '{}'}`);
      kwargs.push('json=payload');
    } else {
      lines.push(`payload = ${JSON.stringify(req.body.text)}`);
      kwargs.push('data=payload');
    }
  } else if (req.body.kind === 'urlencoded') {
    lines.push(`payload = ${JSON.stringify(Object.fromEntries(req.body.items), null, 2)}`);
    kwargs.push('data=payload');
  } else if (req.body.kind === 'formdata') {
    const textEntries = req.body.items.filter((i) => !i.isFile);
    if (textEntries.length > 0) {
      lines.push(
        `payload = ${JSON.stringify(Object.fromEntries(textEntries.map((i) => [i.key, i.value])), null, 2)}`,
      );
      kwargs.push('data=payload');
    }
    const fileEntries = req.body.items.filter((i) => i.isFile);
    if (fileEntries.length > 0) {
      const filesDict = fileEntries
        .map((f) => `  ${JSON.stringify(f.key)}: open(${JSON.stringify(f.value)}, "rb")`)
        .join(',\n');
      lines.push(`files = {\n${filesDict}\n}`);
      kwargs.push('files=files');
    }
  }

  const args = [JSON.stringify(req.method), 'url', ...kwargs].join(', ');
  lines.push('', `response = requests.request(${args})`, 'print(response.status_code, response.text)');
  return lines.join('\n');
}

function toGoHttp(req: PreparedSnippet): string {
  const needsStrings = req.body.kind === 'text' || req.body.kind === 'urlencoded';
  const bodyString =
    req.body.kind === 'text'
      ? req.body.text
      : req.body.kind === 'urlencoded'
        ? new URLSearchParams(req.body.items).toString()
        : '';

  const lines: string[] = [
    'package main',
    '',
    'import (',
    '\t"fmt"',
    '\t"io"',
    '\t"net/http"',
    ...(needsStrings ? ['\t"strings"'] : []),
    ')',
    '',
    'func main() {',
  ];

  if (needsStrings) {
    lines.push(`\tpayload := strings.NewReader(${JSON.stringify(bodyString)})`);
    lines.push(`\treq, err := http.NewRequest(${JSON.stringify(req.method)}, ${JSON.stringify(req.url)}, payload)`);
  } else {
    lines.push(`\treq, err := http.NewRequest(${JSON.stringify(req.method)}, ${JSON.stringify(req.url)}, nil)`);
  }

  lines.push('\tif err != nil {', '\t\tpanic(err)', '\t}');
  for (const [k, v] of Object.entries(req.headers)) {
    lines.push(`\treq.Header.Set(${JSON.stringify(k)}, ${JSON.stringify(v)})`);
  }
  lines.push(
    '',
    '\tres, err := http.DefaultClient.Do(req)',
    '\tif err != nil {',
    '\t\tpanic(err)',
    '\t}',
    '\tdefer res.Body.Close()',
    '\tbody, _ := io.ReadAll(res.Body)',
    '\tfmt.Println(res.StatusCode, string(body))',
    '}',
  );
  return lines.join('\n');
}

function phpEscapeSingle(val: string): string {
  return `'${val.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function toPhpCurl(req: PreparedSnippet): string {
  const lines: string[] = [
    '<?php',
    '$ch = curl_init();',
    'curl_setopt_array($ch, [',
    `  CURLOPT_URL => ${phpEscapeSingle(req.url)},`,
    '  CURLOPT_RETURNTRANSFER => true,',
    `  CURLOPT_CUSTOMREQUEST => ${phpEscapeSingle(req.method)},`,
  ];

  if (req.body.kind === 'text') {
    lines.push(`  CURLOPT_POSTFIELDS => ${phpEscapeSingle(req.body.text)},`);
  } else if (req.body.kind === 'urlencoded') {
    lines.push(
      `  CURLOPT_POSTFIELDS => http_build_query([${req.body.items
        .map(([k, v]) => `${phpEscapeSingle(k)} => ${phpEscapeSingle(v)}`)
        .join(', ')}]),`,
    );
  } else if (req.body.kind === 'formdata') {
    lines.push(
      `  CURLOPT_POSTFIELDS => [${req.body.items
        .map((item) =>
          item.isFile
            ? `${phpEscapeSingle(item.key)} => new CURLFile(${phpEscapeSingle(item.value)})`
            : `${phpEscapeSingle(item.key)} => ${phpEscapeSingle(item.value)}`,
        )
        .join(', ')}],`,
    );
  }

  const headerLines = Object.entries(req.headers).map(([k, v]) => phpEscapeSingle(`${k}: ${v}`));
  if (headerLines.length > 0) {
    lines.push(`  CURLOPT_HTTPHEADER => [\n    ${headerLines.join(',\n    ')}\n  ],`);
  }

  lines.push(
    ']);',
    '$response = curl_exec($ch);',
    'curl_close($ch);',
    'echo $response;',
  );
  return lines.join('\n');
}

export function generateCodeSnippet(
  request: RequestSpec,
  language: CodeSnippetLanguage,
  vars: Record<string, string> = {},
): string {
  if (language === 'curl') {
    return toCurl(request, vars);
  }
  const prepared = prepareSnippetRequest(request, vars);
  switch (language) {
    case 'fetch':
      return toJsFetch(prepared);
    case 'axios':
      return toAxios(prepared);
    case 'python':
      return toPythonRequests(prepared);
    case 'go':
      return toGoHttp(prepared);
    case 'php':
      return toPhpCurl(prepared);
  }
}
