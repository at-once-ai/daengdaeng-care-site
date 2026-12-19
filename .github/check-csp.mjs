// 자동 검사: CSP(script-src)에 sha256 지문을 적은 페이지는, 페이지 안 스크립트의 실제 지문이 그 목록에 있어야 한다.
// 스크립트를 한 글자(주석 포함)라도 고치고 지문을 안 바꾸면 브라우저가 스크립트를 막는다(2026-12-19 #10 → #11 로그인 복귀 멈춤).
// 사용: node .github/check-csp.mjs  (외부 패키지·네트워크 없음)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const htmlFiles = (dir) => readdirSync(dir).flatMap((name) => {
  if (name === '.git' || name === 'node_modules') return [];
  const p = join(dir, name);
  return statSync(p).isDirectory() ? htmlFiles(p) : p.endsWith('.html') ? [p] : [];
});

let failed = 0;
let checked = 0;
for (const file of htmlFiles('.')) {
  const html = readFileSync(file, 'utf8');
  const csp = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]*)"/i)?.[1];
  const scriptSrc = csp?.split(';').map((s) => s.trim()).find((s) => s.startsWith('script-src'));
  const allowed = new Set((scriptSrc ?? '').match(/'sha256-[A-Za-z0-9+/=]+'/g) ?? []);
  if (allowed.size === 0) continue; // 지문 CSP가 없는 페이지는 이 검사 대상이 아님
  checked += 1;
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  for (const body of inline) {
    const hash = `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`;
    if (!allowed.has(hash)) {
      failed += 1;
      console.log(`::error file=${file}::스크립트 지문 ${hash}가 CSP script-src에 없습니다. CSP 값을 이 지문으로 바꿔 주세요.`);
    }
  }
}
if (failed) process.exit(1);
console.log(`CSP 지문 일치(검사한 페이지 ${checked}개)`);
