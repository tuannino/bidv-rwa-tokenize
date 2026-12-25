#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const TASK_STATUS_FILE = '.kiro/task-status.json';

/**
 * @typedef {{kind:'pending'|'blocked', task:string, file:string, line:number, note:string, symbol:string|null}} Marker
 * @typedef {{flow:string, step:number, file:string, line:number, note:string, symbol:string|null}} FlowStep
 * @typedef {{code:string, file:string, line:number, message:string}} MarkerError
 * @typedef {{pending:number, blocked:number, flows:number, errors:number}} ScanSummary
 * @typedef {{markers:Marker[], flows:FlowStep[], byTask:Record<string,number>, errors:MarkerError[], summary:ScanSummary}} ScanReport
 */

const SCAN_ROOTS = [
  'app/src',
  'app/test',
  'app/e2e',
  'packages/*/src',
  'packages/*/contracts',
  'scripts',
];

const EXCLUDE_DIRS = new Set([
  'node_modules',
  '.next',
  '.open-next',
  '.git',
  'dist',
  'build',
  'out',
  'target',
  'coverage',
  'test-results',
  'playwright-report',
  'blob-report',
]);

const CODE_EXTENSIONS = new Set([
  '.ts', '.tsx', '.mts', '.cts',
  '.js', '.jsx', '.mjs', '.cjs',
  '.sol', '.rs', '.sh',
]);

const SELF_EXCLUDED = new Set([
  'scripts/scan-pending.mjs',
  'scripts/gen-flow-diagram.mjs',
  'app/test/pending-markers.test.ts',
]);

export const TASK_CODE_SOURCE = '[A-Z]{2,3}-\\d{2}';

const COMMENT_OPEN = String.raw`(?:^|[ \t])(?:\/\/+|\/\*+|\*+|#+|--+)[ \t]*`;

export const MARKER_RE = new RegExp(
  `${COMMENT_OPEN}@(pending|blocked)[ \\t]+(${TASK_CODE_SOURCE})[ \\t]*\\|(.*)$`,
);

export const FLOW_RE = new RegExp(
  `${COMMENT_OPEN}@flow[ \\t]+([a-z][a-z0-9-]*):(\\d{1,3})[ \\t]*\\|(.*)$`,
);

export const LOOSE_RE = new RegExp(`${COMMENT_OPEN}@(pending|blocked|flow)`, 'i');

export const FORBIDDEN_MARKER_RE = new RegExp(
  `${COMMENT_OPEN}(@waiting|@blocked-by|@pending-on|@todo)`,
  'gi',
);

export const FORBIDDEN_WORD_RE = /\b(TODO|FIXME|HACK|XXX)\b/g;

export const FLOW_NAMES = Object.freeze([
  'purchase',
  'issue',
  'distribute',
  'settle',
  'onboard',
]);

export const MIN_NOTE_CHARS = 15;

export const MIN_INFORMATIVE_CHARS = 8;

export const VAGUE_PHRASES = Object.freeze([
  'chờ làm', 'sẽ làm', 'chưa làm', 'cần làm', 'làm sau', 'xem sau',
  'chờ task', 'chờ fe', 'chờ be', 'sau này', 'tbd', 'wip', 'n/a',
]);

const FILLER_WORDS = Object.freeze([
  'cần', 'còn', 'vẫn', 'chỉ', 'nữa', 'thêm', 'nhé', 'đi', 'nốt', 'phần',
  'này', 'cho', 'xong', 'rồi', 'thì', 'là', 'và', 'các', 'một', 'nó',
]);

/**
 * @param {string} note
 * @param {{checkLength?: boolean}} [options]
 * @returns {string|null}
 */
export function vagueNoteReason(note, options = {}) {
  const { checkLength = true } = options;
  const trimmed = note.trim();

  if (checkLength && trimmed.length < MIN_NOTE_CHARS) {
    return `mô tả chỉ ${trimmed.length} ký tự, dưới mức tối thiểu ${MIN_NOTE_CHARS}`;
  }

  const normalized = trimmed.toLowerCase().replace(/\s+/g, ' ');
  const found = VAGUE_PHRASES.filter((phrase) => normalized.includes(phrase));
  if (found.length === 0) return null;

  let rest = normalized;
  for (const phrase of found) rest = rest.split(phrase).join(' ');
  rest = rest.replace(new RegExp(TASK_CODE_SOURCE, 'gi'), ' ');
  rest = rest
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '' && !FILLER_WORDS.includes(word))
    .join('');

  if (rest.length < MIN_INFORMATIVE_CHARS) {
    return `mô tả gần như chỉ gồm cụm vô nghĩa "${found.join('", "')}"`;
  }
  return null;
}

const KIND_LABEL = { pending: 'điểm cắm', blocked: 'điểm chặn' };
const KIND_TAG = { pending: '[cắm] ', blocked: '[chặn]' };

const SYMBOL_PATTERNS = [
  /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/,
  /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)/,
  /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/,
  /^\s*(?:export\s+)?(?:interface|type|enum)\s+([A-Za-z_$][\w$]*)/,
  /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+([A-Za-z_][\w]*)/,
  /^\s*(?:public\s+|private\s+|protected\s+|static\s+|readonly\s+)*(?:async\s+)?(?:get\s+|set\s+)?\*?\s*([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*\(/,
];

function isSkippableLine(line) {
  const t = line.trim();
  if (t === '') return true;
  if (t.startsWith('//') || t.startsWith('/*') || t.startsWith('*') || t.startsWith('#')) return true;
  if (t.startsWith('@')) return true;
  return false;
}

export function inferSymbol(lines, markerIndex) {
  for (let i = markerIndex + 1; i < lines.length && i <= markerIndex + 5; i += 1) {
    const line = lines[i];
    if (isSkippableLine(line)) continue;
    for (const re of SYMBOL_PATTERNS) {
      const m = re.exec(line);
      if (m) return m[1];
    }
    return null;
  }
  return null;
}

export function readTaskStatus(repoRoot = REPO_ROOT) {
  const errors = [];
  const abs = path.join(repoRoot, TASK_STATUS_FILE);
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (err) {
    errors.push({
      code: 'BAD_TASK_STATUS',
      file: TASK_STATUS_FILE,
      line: 0,
      message: `không đọc được nguồn trạng thái task: ${err.message}`,
    });
    return { done: new Set(), inProgress: [], valid: new Set(), errors };
  }

  const lists = { done: raw.done ?? [], inProgress: raw.inProgress ?? [], planned: raw.planned ?? [] };
  const seen = new Map();
  for (const [listName, codes] of Object.entries(lists)) {
    for (const code of codes) {
      if (seen.has(code)) {
        errors.push({
          code: 'BAD_TASK_STATUS',
          file: TASK_STATUS_FILE,
          line: 0,
          message: `mã task ${code} xuất hiện ở cả "${seen.get(code)}" và "${listName}" — `
            + 'bất biến của steering mục 7 là một mã ở ĐÚNG MỘT danh sách',
        });
      } else {
        seen.set(code, listName);
      }
    }
  }

  return {
    done: new Set(lists.done),
    inProgress: [...lists.inProgress],
    valid: new Set(seen.keys()),
    errors,
  };
}

function expandRoot(repoRoot, pattern) {
  const segments = pattern.split('/');
  const starIndex = segments.indexOf('*');
  if (starIndex === -1) {
    return fs.existsSync(path.join(repoRoot, pattern)) ? [pattern] : [];
  }
  const parent = segments.slice(0, starIndex).join('/');
  const tail = segments.slice(starIndex + 1).join('/');
  const parentAbs = path.join(repoRoot, parent);
  if (!fs.existsSync(parentAbs)) return [];
  const out = [];
  for (const entry of fs.readdirSync(parentAbs, { withFileTypes: true })) {
    if (!entry.isDirectory() || EXCLUDE_DIRS.has(entry.name)) continue;
    const candidate = [parent, entry.name, tail].filter(Boolean).join('/');
    if (fs.existsSync(path.join(repoRoot, candidate))) out.push(candidate);
  }
  return out;
}

function walkFiles(repoRoot, relDir, acc) {
  const abs = path.join(repoRoot, relDir);
  let entries;
  try {
    entries = fs.readdirSync(abs, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const entry of entries) {
    const rel = `${relDir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (EXCLUDE_DIRS.has(entry.name)) continue;
      walkFiles(repoRoot, rel, acc);
    } else if (entry.isFile()) {
      if (!CODE_EXTENSIONS.has(path.extname(entry.name))) continue;
      if (SELF_EXCLUDED.has(rel)) continue;
      acc.push(rel);
    }
  }
  return acc;
}

export function listScannedFiles(repoRoot = REPO_ROOT) {
  const files = [];
  for (const pattern of SCAN_ROOTS) {
    for (const root of expandRoot(repoRoot, pattern)) {
      walkFiles(repoRoot, root, files);
    }
  }
  return [...new Set(files)].sort();
}

function cleanNote(raw) {
  return raw.replace(/\*\/\s*$/, '').replace(/-->\s*$/, '').trim();
}

function findForbidden(line) {
  const hits = new Set();
  let m;

  FORBIDDEN_MARKER_RE.lastIndex = 0;
  while ((m = FORBIDDEN_MARKER_RE.exec(line)) !== null) hits.add(m[1]);

  FORBIDDEN_WORD_RE.lastIndex = 0;
  while ((m = FORBIDDEN_WORD_RE.exec(line)) !== null) hits.add(m[1]);

  return [...hits];
}

/**
 * @param {Array<{flow:string, step:number, file:string, line:number}>} flows
 * @returns {Array<{code:string,file:string,line:number,message:string}>}
 */
export function validateFlowSteps(flows) {
  const errors = [];
  const byFlow = new Map();
  for (const f of flows) {
    if (!byFlow.has(f.flow)) byFlow.set(f.flow, []);
    byFlow.get(f.flow).push(f);
  }

  for (const [flowName, items] of [...byFlow.entries()].sort()) {
    const sorted = [...items].sort((a, b) => a.step - b.step);

    const bySt = new Map();
    for (const it of sorted) {
      if (!bySt.has(it.step)) bySt.set(it.step, []);
      bySt.get(it.step).push(it);
    }
    for (const [step, group] of [...bySt.entries()].sort((a, b) => a[0] - b[0])) {
      if (group.length > 1) {
        const where = group.map((g) => `${g.file}:${g.line}`).join(', ');
        for (const g of group) {
          errors.push({
            code: 'BAD_FLOW_STEP',
            file: g.file,
            line: g.line,
            message: `luồng "${flowName}" có ${group.length} marker cùng bước ${step} (${where})`,
          });
        }
      }
    }

    const steps = [...bySt.keys()].sort((a, b) => a - b);
    if (steps.length > 0 && steps[0] !== 1) {
      const first = bySt.get(steps[0])[0];
      errors.push({
        code: 'BAD_FLOW_STEP',
        file: first.file,
        line: first.line,
        message: `luồng "${flowName}" bắt đầu ở bước ${steps[0]}, phải bắt đầu từ 1 `
          + '(thiếu bước đầu = có ai xóa hàm mà quên sửa marker)',
      });
    }

    for (let i = 1; i < steps.length; i += 1) {
      const gap = steps[i] - steps[i - 1];
      if (gap > 1) {
        const item = bySt.get(steps[i])[0];
        const missing = [];
        for (let s = steps[i - 1] + 1; s < steps[i]; s += 1) missing.push(s);
        errors.push({
          code: 'BAD_FLOW_STEP',
          file: item.file,
          line: item.line,
          message: `luồng "${flowName}" nhảy cách: có bước ${steps[i - 1]} rồi tới `
            + `${steps[i]}, thiếu bước ${missing.join(', ')}`,
        });
      }
    }
  }

  return errors;
}

/**
 * @param {string} [repoRoot]
 * @returns {ScanReport}
 */
export function scan(repoRoot = REPO_ROOT) {
  const { done, valid, errors: statusErrors } = readTaskStatus(repoRoot);
  const markers = [];
  const flows = [];
  const errors = [...statusErrors];

  for (const file of listScannedFiles(repoRoot)) {
    let text;
    try {
      text = fs.readFileSync(path.join(repoRoot, file), 'utf8');
    } catch {
      continue;
    }
    const lines = text.split(/\r?\n/);

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const lineNo = i + 1;

      const forbidden = findForbidden(line);
      if (forbidden.length > 0) {
        errors.push({
          code: 'FORBIDDEN_KEYWORD',
          file,
          line: lineNo,
          message: `từ khóa bị cấm: ${forbidden.join(', ')} — steering mục 5 chỉ cho `
            + '@pending, @blocked, @flow; cần diễn đạt khác thì viết sau dấu |',
        });
        continue;
      }

      const mk = MARKER_RE.exec(line);
      if (mk) {
        const [, kind, task, rawNote] = mk;
        const note = cleanNote(rawNote);
        if (note === '') {
          errors.push({
            code: 'BAD_SYNTAX',
            file,
            line: lineNo,
            message: `@${kind} ${task} có mô tả rỗng — phải nói rõ `
              + (kind === 'pending' ? 'ĐÃ SẴN gì' : 'THIẾU gì'),
          });
          continue;
        }
        if (!valid.has(task)) {
          errors.push({
            code: 'UNKNOWN_TASK',
            file,
            line: lineNo,
            message: `mã task ${task} không có trong ${TASK_STATUS_FILE} `
              + '(hợp done + inProgress + planned)',
          });
          continue;
        }
        if (done.has(task)) {
          errors.push({
            code: 'STALE_TASK',
            file,
            line: lineNo,
            message: `marker lạc hậu: ${task} đã done. Task xong thì phải dọn marker `
              + '(steering mục 7, vế b)',
          });
          continue;
        }
        const vague = vagueNoteReason(note);
        if (vague !== null) {
          errors.push({
            code: 'VAGUE_NOTE',
            file,
            line: lineNo,
            message: `@${kind} ${task}: ${vague}. Mô tả phải nói rõ `
              + (kind === 'pending' ? 'ĐÃ SẴN gì' : 'THIẾU gì')
              + `, vì người nhận ${task} đọc đúng câu này để biết `
              + (kind === 'pending' ? 'mình không phải viết lại cái gì' : 'phải xong cái gì trước'),
          });
          continue;
        }
        markers.push({ kind, task, file, line: lineNo, note, symbol: inferSymbol(lines, i) });
        continue;
      }

      const fl = FLOW_RE.exec(line);
      if (fl) {
        const [, flowName, rawStep, rawNote] = fl;
        const note = cleanNote(rawNote);
        if (note === '') {
          errors.push({
            code: 'BAD_SYNTAX',
            file,
            line: lineNo,
            message: `@flow ${flowName}:${rawStep} có mô tả rỗng — phải nói việc của bước này`,
          });
          continue;
        }
        if (!FLOW_NAMES.includes(flowName)) {
          errors.push({
            code: 'BAD_FLOW_NAME',
            file,
            line: lineNo,
            message: `tên luồng "${flowName}" không thuộc năm tên đã chốt: ${FLOW_NAMES.join(', ')}`,
          });
          continue;
        }
        const vagueFlow = vagueNoteReason(note, { checkLength: false });
        if (vagueFlow !== null) {
          errors.push({
            code: 'VAGUE_NOTE',
            file,
            line: lineNo,
            message: `@flow ${flowName}:${rawStep}: ${vagueFlow}. Mô tả là nhãn của ô này `
              + 'trên sơ đồ luồng, phải nói việc bước này làm',
          });
          continue;
        }
        flows.push({
          flow: flowName,
          step: Number(rawStep),
          file,
          line: lineNo,
          note,
          symbol: inferSymbol(lines, i),
        });
        continue;
      }

      if (LOOSE_RE.test(line)) {
        errors.push({
          code: 'BAD_SYNTAX',
          file,
          line: lineNo,
          message: 'có từ khóa marker nhưng sai cú pháp. Đúng phải là '
            + '"@pending <MÃ-TASK> | <mô tả>", "@blocked <MÃ-TASK> | <mô tả>" hoặc '
            + '"@flow <tên-luồng>:<số nguyên> | <mô tả>"',
        });
      }
    }
  }

  errors.push(...validateFlowSteps(flows));

  markers.sort((a, b) => a.task.localeCompare(b.task) || a.file.localeCompare(b.file) || a.line - b.line);
  flows.sort((a, b) => a.flow.localeCompare(b.flow) || a.step - b.step);
  errors.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.code.localeCompare(b.code));

  const byTask = {};
  for (const m of markers) byTask[m.task] = (byTask[m.task] ?? 0) + 1;

  return {
    markers,
    flows,
    byTask,
    errors,
    summary: {
      pending: markers.filter((m) => m.kind === 'pending').length,
      blocked: markers.filter((m) => m.kind === 'blocked').length,
      flows: flows.length,
      errors: errors.length,
    },
  };
}

export function formatTable(report) {
  const out = [];
  out.push('ĐIỂM CẮM ĐANG CHỜ');
  out.push('');

  if (report.markers.length === 0) {
    out.push('  Chưa có điểm cắm nào: không có marker @pending / @blocked nào trong phạm vi quét.');
    out.push('  Đây là trạng thái bình thường, không phải lỗi — còn hay hết điểm cắm đều');
    out.push('  không làm `--check` đỏ. Quy ước: .kiro/steering/make-control.md');
    out.push('');
  } else {
    const tasks = [...new Set(report.markers.map((m) => m.task))].sort();
    for (const task of tasks) {
      const items = report.markers.filter((m) => m.task === task);
      const counts = [];
      for (const kind of ['pending', 'blocked']) {
        const n = items.filter((i) => i.kind === kind).length;
        if (n > 0) counts.push(`${n} ${KIND_LABEL[kind]}`);
      }
      out.push(`${task}  (${counts.join(', ')})`);
      const width = Math.min(
        Math.max(...items.map((i) => `${i.file}:${i.line}`.length)),
        58,
      );
      for (const i of items) {
        out.push(`  ${KIND_TAG[i.kind]}  ${`${i.file}:${i.line}`.padEnd(width)}  ${i.note}`);
      }
      out.push('');
    }
  }

  out.push('LUỒNG NGHIỆP VỤ (marker @flow)');
  out.push('');
  if (report.flows.length === 0) {
    out.push('  Chưa có marker @flow nào. Sơ đồ luồng sinh từ marker, chưa gắn thì chưa sinh được.');
  } else {
    const names = [...new Set(report.flows.map((f) => f.flow))].sort();
    for (const name of names) {
      const items = report.flows.filter((f) => f.flow === name);
      out.push(`${name}  (${items.length} bước)`);
      const width = Math.min(
        Math.max(...items.map((i) => `${i.file}:${i.line}`.length)),
        58,
      );
      for (const i of items) {
        const sym = i.symbol ? `::${i.symbol}` : '';
        out.push(`  ${String(i.step).padStart(2)}  ${`${i.file}:${i.line}`.padEnd(width)}  ${i.note}${sym ? `  ${sym}` : ''}`);
      }
      out.push('');
    }
  }

  out.push('');
  const s = report.summary;
  out.push(`Tổng: ${s.pending} điểm cắm · ${s.blocked} điểm chặn · ${s.flows} bước luồng`);
  if (s.errors > 0) {
    out.push(`Có ${s.errors} lỗi marker. Chạy \`node scripts/scan-pending.mjs --check\` để xem chi tiết.`);
  }
  return out.join('\n');
}

export const REPORT_FILE = 'docs/tech-report.md';
export const REPORT_BEGIN = '<!-- BEGIN:diem-cam (sinh tự động — ĐỪNG SỬA TAY) -->';
export const REPORT_END = '<!-- END:diem-cam -->';

const REPORT_KIND_LABEL = { pending: 'cắm', blocked: 'chặn' };

function cellText(text) {
  return String(text).replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
}

/**
 * @param {ScanReport} report
 * @returns {string}
 */
export function renderReportSection(report) {
  const s = report.summary;
  const out = [REPORT_BEGIN, ''];

  out.push(
    `> **Bảng dưới đây do \`scripts/scan-pending.mjs\` sinh ra từ marker \`@pending\` / \`@blocked\``,
    '> trong mã nguồn.** Sửa tay sẽ bị ghi đè ở lần sinh sau, và trong khoảng thời gian trước đó',
    '> thì bảng nói một đằng còn mã làm một nẻo. Muốn đổi nội dung thì sửa marker trong mã.',
    '>',
    '> - Sinh lại: `node scripts/scan-pending.mjs --write-report`',
    '> - Kiểm còn khớp marker: `node scripts/scan-pending.mjs --check-report`',
    '> - Quy ước marker: `.kiro/steering/make-control.md`',
    '',
    'Hai loại marker trả lời hai câu hỏi khác nhau, nên **đừng gộp khi đọc bảng**:',
    '',
    '| Loại | Trạng thái mã | Việc của task được nhắc |',
    '|---|---|---|',
    '| **cắm** (`@pending`) | đã chạy được, chưa ai gọi | **chỉ cần gọi** — làm được ngay |',
    '| **chặn** (`@blocked`) | đang ném lỗi | **phải xong trước**, rồi mới nối được |',
    '',
    `**${s.pending} điểm cắm · ${s.blocked} điểm chặn**, nhóm theo task đang chờ.`,
    '',
  );

  if (report.markers.length === 0) {
    out.push(
      'Hiện không có marker nào. Đây là trạng thái bình thường, không phải lỗi — còn hay hết',
      'điểm cắm đều không làm phép kiểm nào đỏ.',
    );
  } else {
    out.push('| Task | Loại | Vị trí | Đã sẵn gì (cắm) / thiếu gì (chặn) |', '|---|---|---|---|');
    for (const m of report.markers) {
      out.push(
        `| \`${m.task}\` | ${REPORT_KIND_LABEL[m.kind]} | \`${m.file}:${m.line}\` | ${cellText(m.note)} |`,
      );
    }
  }

  const flowNames = [...new Set(report.flows.map((f) => f.flow))].sort();
  out.push('', '**Luồng nghiệp vụ đã gắn `@flow`** (sơ đồ cũng sinh từ marker, xem `docs/flows/`):', '');
  if (flowNames.length === 0) {
    out.push('Chưa luồng nào gắn marker `@flow`, nên chưa có sơ đồ nào sinh được.');
  } else {
    for (const name of flowNames) {
      const steps = report.flows.filter((f) => f.flow === name).length;
      out.push(`- \`${name}\` — ${steps} bước → \`docs/flows/${name}.md\``);
    }
  }

  out.push('', REPORT_END);
  return out.join('\n');
}

function shorten(text, max = 110) {
  const t = String(text ?? '');
  return t.length <= max ? t : `${t.slice(0, max)}…`;
}

function firstDiffLine(onDisk, fresh) {
  const a = onDisk.split('\n');
  const b = fresh.split('\n');
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a[i] !== b[i]) {
      return {
        line: i + 1,
        onDisk: a[i] ?? '(khối trên đĩa hết ở đây)',
        fresh: b[i] ?? '(khối sinh ra hết ở đây)',
      };
    }
  }
  return null;
}

/** @returns {{ok:true, before:string, block:string, after:string}|{ok:false, reason:string}} */
function readReportBlock(repoRoot = REPO_ROOT) {
  const abs = path.join(repoRoot, REPORT_FILE);
  let text;
  try {
    text = fs.readFileSync(abs, 'utf8');
  } catch (err) {
    return { ok: false, reason: `không đọc được ${REPORT_FILE}: ${err.message}` };
  }

  const from = text.indexOf(REPORT_BEGIN);
  const to = text.indexOf(REPORT_END);
  if (from === -1 || to === -1) {
    return {
      ok: false,
      reason:
        `${REPORT_FILE} không có cặp mốc khoanh vùng mục điểm cắm. Phải có đủ hai dòng:\n`
        + `        ${REPORT_BEGIN}\n        ${REPORT_END}\n`
        + '      Script CỐ Ý không tự đoán chỗ chèn: đây là tệp viết tay, chèn sai chỗ là\n'
        + '      thiệt hại khó lần ra. Thêm cặp mốc vào đúng mục rồi chạy lại.',
    };
  }
  if (to < from) {
    return {
      ok: false,
      reason: `${REPORT_FILE} có mốc END đứng TRƯỚC mốc BEGIN — vùng sinh tự động không xác định`,
    };
  }

  return {
    ok: true,
    before: text.slice(0, from),
    block: text.slice(from, to + REPORT_END.length),
    after: text.slice(to + REPORT_END.length),
  };
}

/**
 * @param {ScanReport} report
 * @param {string} [repoRoot]
 * @returns {{ok:true}|{ok:false, reason:string}}
 */
export function checkReportSection(report, repoRoot = REPO_ROOT) {
  const cut = readReportBlock(repoRoot);
  if (!cut.ok) return cut;

  const fresh = renderReportSection(report);
  if (cut.block === fresh) return { ok: true };

  const diff = firstDiffLine(cut.block, fresh);
  return {
    ok: false,
    reason:
      `mục điểm cắm trong ${REPORT_FILE} đã lạc hậu so với marker trong mã.\n`
      + `      Khác nhau từ dòng ${diff.line} của khối:\n`
      + `        trên đĩa : ${shorten(diff.onDisk)}\n`
      + `        sinh lại : ${shorten(diff.fresh)}\n`
      + '      Sửa bằng: node scripts/scan-pending.mjs --write-report',
  };
}

function writeReportSection(report, repoRoot = REPO_ROOT) {
  const cut = readReportBlock(repoRoot);
  if (!cut.ok) {
    process.stderr.write(`Không ghi được mục điểm cắm:\n\n  ${cut.reason}\n`);
    return 1;
  }

  const fresh = renderReportSection(report);
  if (cut.block === fresh) {
    process.stdout.write(`Không đổi: ${REPORT_FILE} (mục điểm cắm đã khớp marker)\n`);
    return 0;
  }

  fs.writeFileSync(path.join(repoRoot, REPORT_FILE), cut.before + fresh + cut.after, 'utf8');
  process.stdout.write(
    `Đã cập nhật: ${REPORT_FILE} (${report.summary.pending} điểm cắm, `
    + `${report.summary.blocked} điểm chặn, ${report.summary.flows} bước luồng)\n`,
  );
  return 0;
}

const USAGE = `Dùng: node scripts/scan-pending.mjs [--json | --check | --write-report | --check-report]

  (không cờ)      in bảng điểm cắm cho người đọc, mã thoát 0
  --json          in JSON ra stdout (chỉ JSON, không gì khác), mã thoát 0
  --check         mã thoát 1 nếu có lỗi marker, 0 nếu không; lỗi in ra stderr
  --write-report  sinh lại mục điểm cắm trong ${REPORT_FILE} (chỉ phần giữa hai mốc)
  --check-report  mã thoát 1 nếu mục đó lệch marker; không ghi gì
  --help          in hướng dẫn này

Quy ước marker: .kiro/steering/make-control.md`;

function main(argv) {
  const flags = argv.slice(2);
  const known = ['--json', '--check', '--write-report', '--check-report', '--help', '-h'];
  const unknown = flags.filter((f) => !known.includes(f));
  if (unknown.length > 0) {
    process.stderr.write(`Cờ không nhận ra: ${unknown.join(', ')}\n\n${USAGE}\n`);
    return 2;
  }
  if (flags.includes('--help') || flags.includes('-h')) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }

  const report = scan();

  if (flags.includes('--json')) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return 0;
  }

  if (flags.includes('--write-report') || flags.includes('--check-report')) {
    if (report.errors.length > 0) {
      process.stderr.write(
        `Marker đang có ${report.errors.length} lỗi, nên KHÔNG sinh và KHÔNG kiểm mục điểm cắm:\n`
        + 'bảng sinh ra từ dữ liệu lỗi sẽ thiếu hoặc sai dòng, và người đọc báo cáo không có\n'
        + 'cách nào biết. Sửa marker trước.\n\n'
        + 'Xem chi tiết: node scripts/scan-pending.mjs --check\n',
      );
      return 1;
    }
    if (flags.includes('--write-report')) return writeReportSection(report);

    const kq = checkReportSection(report);
    if (kq.ok) {
      process.stdout.write(`Khớp marker: mục điểm cắm trong ${REPORT_FILE}\n`);
      return 0;
    }
    process.stderr.write(`Mục điểm cắm không khớp marker:\n\n  ${kq.reason}\n`);
    return 1;
  }

  if (flags.includes('--check')) {
    if (report.errors.length === 0) {
      process.stdout.write(
        `Marker hợp lệ: ${report.summary.pending} điểm cắm, ${report.summary.blocked} điểm chặn, `
        + `${report.summary.flows} bước luồng. Không có lỗi.\n`,
      );
      return 0;
    }
    process.stderr.write(`Có ${report.errors.length} lỗi marker:\n\n`);
    for (const e of report.errors) {
      const where = e.line > 0 ? `${e.file}:${e.line}` : e.file;
      process.stderr.write(`  [${e.code}] ${where}\n      ${e.message}\n`);
    }
    process.stderr.write('\nQuy ước: .kiro/steering/make-control.md\n');
    return 1;
  }

  process.stdout.write(`${formatTable(report)}\n`);
  return 0;
}

const invokedDirectly = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  process.exit(main(process.argv));
}
