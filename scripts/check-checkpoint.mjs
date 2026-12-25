#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTaskStatus } from './scan-pending.mjs';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

export const MAX_SUMMARY_LINES = 60;

export const MAX_FILE_LINES = 800;

export const STATUS_SYMBOLS = Object.freeze(['✅', '🔶', '❌']);

export const DETAIL_SUFFIX = '_DETAIL.md';

const DOD_HEADING_KEY = 'dieu kien hoan thanh';

export const VAGUE_EVIDENCE = Object.freeze([
  'da lam', 'lam roi', 'xong', 'da xong', 'hoan thanh', 'dat', 'da dat',
  'ok', 'oke', 'done', 'yes', 'co', 'khong', 'na', 'n/a', 'tbd', '?',
]);

export function boDau(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function docTieuDe(line) {
  const m = /^(#{1,6})[ \t]+(.*)$/.exec(line);
  return m ? { level: m[1].length, title: m[2].trim() } : null;
}

/** @returns {{start:number, end:number, lines:string[]}|null} */
export function timMuc0(lines) {
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const h = docTieuDe(lines[i]);
    if (h && h.level === 2 && /^0\b/.test(h.title)) {
      start = i;
      break;
    }
  }
  if (start === -1) return null;

  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    const h = docTieuDe(lines[i]);
    if (h && h.level <= 2) {
      end = i;
      break;
    }
  }

  let cat = end;
  while (cat > start + 1 && /^(\s*|-{3,}|\*{3,}|_{3,})$/.test(lines[cat - 1])) cat -= 1;

  return { start, end, lines: lines.slice(start, cat) };
}

function laDongPhanCach(line) {
  return /^\|[\s:|-]+\|?\s*$/.test(line) && line.includes('-');
}

export function tachO(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s
    .split(/(?<!\\)\|/)
    .map((o) => o.replace(/\\\|/g, '|').trim());
}

/**
 * @param {string[]} khoi
 * @param {number} offset
 * @returns {{header:string[]|null, rows:Array<{line:number, cells:string[], raw:string}>}}
 */
export function bangDauTien(khoi, offset = 0) {
  let i = khoi.findIndex((l) => l.trim().startsWith('|'));
  if (i === -1) return { header: null, rows: [] };

  const khoiBang = [];
  for (; i < khoi.length && khoi[i].trim().startsWith('|'); i += 1) {
    khoiBang.push({ line: offset + i + 1, raw: khoi[i] });
  }

  const khongPhanCach = khoiBang.filter((d) => !laDongPhanCach(d.raw));
  if (khongPhanCach.length === 0) return { header: null, rows: [] };

  const [dongTieuDe, ...conLai] = khongPhanCach;
  return {
    header: tachO(dongTieuDe.raw),
    rows: conLai.map((d) => ({ line: d.line, raw: d.raw, cells: tachO(d.raw) })),
  };
}

function coKyHieuTrangThai(cells) {
  return cells.some((o) => STATUS_SYMBOLS.some((k) => o.includes(k)));
}

function demTrangThai(rows) {
  const tally = { '✅': 0, '🔶': 0, '❌': 0 };
  for (const r of rows) {
    for (const k of STATUS_SYMBOLS) {
      if (r.cells.some((o) => o.includes(k))) tally[k] += 1;
    }
  }
  return tally;
}

/** @returns {{ok:true, count:number, heading:string, items:string[]}|{ok:false, reason:string}} */
export function demDieuKien(requirementsText) {
  const lines = requirementsText.split(/\r?\n/);
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const h = docTieuDe(lines[i]);
    if (h && boDau(h.title).includes(DOD_HEADING_KEY)) {
      start = i;
      level = h.level;
      break;
    }
  }
  if (start === -1) {
    return {
      ok: false,
      reason:
        'không tìm thấy mục "Điều kiện hoàn thành". Script đếm ô "- [ ]" trong ĐÚNG mục đó,\n'
        + '      không đếm mọi ô trong tệp — nên thiếu tiêu đề đó thì không có gì để đối chiếu.',
    };
  }

  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    const h = docTieuDe(lines[i]);
    if (h && h.level <= level) {
      end = i;
      break;
    }
  }

  const items = [];
  for (const line of lines.slice(start + 1, end)) {
    const m = /^\s*[-*+]\s+\[([ xX])\]\s*(.*)$/.exec(line);
    if (m) items.push(m[2].trim());
  }
  return { ok: true, count: items.length, heading: lines[start].trim(), items };
}

function loiBangChung(text) {
  let s = String(text ?? '');
  for (const k of STATUS_SYMBOLS) s = s.split(k).join(' ');
  s = s.replace(/[`*_~]/g, ' ');
  const chuan = boDau(s);
  if (chuan === '') return 'ô bằng chứng rỗng';
  const con = chuan.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (con === '' || VAGUE_EVIDENCE.includes(con)) {
    return `cột bằng chứng ghi "${String(text).trim()}" — đó không phải bằng chứng`;
  }
  return null;
}

export class CheckpointInputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CheckpointInputError';
  }
}

/**
 * @typedef {{code:string, file:string, line:number, message:string}} CheckpointError
 * @typedef {{summaryLines:number, dodRows:number, dodBoxes:number, totalLines:number, tally:Record<string,number>, detailExists:boolean}} CheckpointStats
 * @typedef {{errors:CheckpointError[], stats:CheckpointStats}} CheckpointReport
 */

/**
 * @param {{checkpointPath:string, checkpointText:string, requirementsPath:string, requirementsText:string, detailExists:boolean}} input
 * @returns {CheckpointReport}
 */
export function checkCheckpoint(input) {
  const { checkpointPath, checkpointText, requirementsPath, requirementsText, detailExists } = input;
  const file = checkpointPath;
  const lines = checkpointText.split(/\r?\n/);
  const totalLines = lines.length > 0 && lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;

  /** @type {CheckpointError[]} */
  const errors = [];
  const stats = {
    summaryLines: 0,
    dodRows: 0,
    dodBoxes: 0,
    totalLines,
    tally: { '✅': 0, '🔶': 0, '❌': 0 },
    detailExists,
  };

  if (totalLines > MAX_FILE_LINES && !detailExists) {
    const detail = path.basename(file).replace(/\.md$/, DETAIL_SUFFIX);
    errors.push({
      code: 'NOT_SPLIT',
      file,
      line: totalLines,
      message:
        `cả tệp ${totalLines} dòng, vượt ngưỡng ${MAX_FILE_LINES}, mà chưa có tệp chi tiết.\n`
        + `      Tách phần chi tiết ra "${detail}" (cùng thư mục), tệp chính giữ mục 0 và các\n`
        + '      mục ngắn, và mục 0 phải trỏ được sang đúng mục trong tệp chi tiết.',
    });
  }

  const muc0 = timMuc0(lines);
  if (muc0 === null) {
    errors.push({
      code: 'NO_SUMMARY',
      file,
      line: 1,
      message:
        'không có mục 0. Mọi checkpoint phải mở đầu bằng một tiêu đề cấp 2 bắt đầu bằng số 0,\n'
        + '      đặt ngay sau bảng thông tin task, ví dụ "## 0. Tóm tắt nghiệm thu".\n'
        + '      Khuôn kèm ví dụ điền sẵn: docs/CHECKPOINT_TEMPLATE.md',
    });
    return { errors, stats };
  }

  stats.summaryLines = muc0.lines.length;

  if (stats.summaryLines > MAX_SUMMARY_LINES) {
    errors.push({
      code: 'SUMMARY_TOO_LONG',
      file,
      line: muc0.start + 1,
      message:
        `mục 0 dài ${stats.summaryLines} dòng, vượt ngưỡng ${MAX_SUMMARY_LINES}.\n`
        + '      Mục 0 là bản để QUYẾT, phải đọc trọn trong một trang màn hình. Phần giải thích\n'
        + '      dài chuyển xuống mục chi tiết rồi trỏ tới bằng số mục ở cột bằng chứng.',
    });
  }

  const bang = bangDauTien(muc0.lines, muc0.start);
  const dongCoTrangThai = bang.rows.filter((r) => coKyHieuTrangThai(r.cells));
  const dongThieuTrangThai = bang.rows.filter((r) => !coKyHieuTrangThai(r.cells));
  stats.dodRows = dongCoTrangThai.length;
  stats.tally = demTrangThai(dongCoTrangThai);

  const dk = demDieuKien(requirementsText);
  if (!dk.ok) {
    throw new CheckpointInputError(`${requirementsPath}: ${dk.reason}`);
  }
  stats.dodBoxes = dk.count;

  if (stats.dodRows !== dk.count) {
    const phuLuc = dongThieuTrangThai.length > 0
      ? `\n      ${dongThieuTrangThai.length} dòng bảng KHÔNG có ký hiệu trạng thái nào nên không được`
        + ` tính:\n        ${dongThieuTrangThai.map((r) => `dòng ${r.line}`).join(', ')}`
        + `\n      Mỗi dòng phải mang đúng một trong ${STATUS_SYMBOLS.join(' / ')}.`
      : '';
    errors.push({
      code: 'DOD_COUNT_MISMATCH',
      file,
      line: bang.rows.length > 0 ? bang.rows[0].line : muc0.start + 1,
      message:
        `bảng đối chiếu có ${stats.dodRows} dòng, nhưng "${dk.heading}" ở ${requirementsPath}\n`
        + `      có ${dk.count} điều kiện. Bảng phải đối chiếu ĐỦ, không thêm không bớt:\n`
        + '      thiếu một dòng là một điều kiện không ai đối chiếu, thêm dòng lạ là đổi phạm vi\n'
        + `      nghiệm thu mà không ai chốt.${phuLuc}`,
    });
  }

  for (const r of dongCoTrangThai) {
    const loi = loiBangChung(r.cells[r.cells.length - 1]);
    if (loi !== null) {
      errors.push({
        code: 'MISSING_EVIDENCE',
        file,
        line: r.line,
        message:
          `${loi}. Cột cuối phải ghi SỐ MỤC của checkpoint này (ví dụ "mục 3.2" hoặc\n`
          + '      "mục 4, SL-1") để người review nhảy thẳng tới chỗ cần kiểm. Ghi "đã làm" là\n'
          + '      trả lời hộ đúng câu hỏi mà họ đang muốn tự kiểm.',
      });
    }
  }

  errors.sort((a, b) => a.line - b.line || a.code.localeCompare(b.code));
  return { errors, stats };
}

/**
 * @param {string} repoRoot
 * @param {string} checkpointRel
 * @param {string} requirementsRel
 * @returns {CheckpointReport}
 */
export function checkCheckpointFile(repoRoot, checkpointRel, requirementsRel) {
  const doc = (rel) => {
    try {
      return fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    } catch (err) {
      throw new CheckpointInputError(`không đọc được ${rel}: ${err.message}`);
    }
  };
  const detailRel = checkpointRel.replace(/\.md$/, DETAIL_SUFFIX);
  return checkCheckpoint({
    checkpointPath: checkpointRel,
    checkpointText: doc(checkpointRel),
    requirementsPath: requirementsRel,
    requirementsText: doc(requirementsRel),
    detailExists: fs.existsSync(path.join(repoRoot, detailRel)),
  });
}

const CHECKPOINT_DIR = 'docs';
const SPEC_DIRS = ['.kiro/specs', 'docs'];

function maKhongGach(task) {
  return task.replace(/-/g, '');
}

function thoatRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const DETAIL_RE = /_DETAIL\.md$/i;

function docThuMuc(abs) {
  try {
    return fs.readdirSync(abs, { withFileTypes: true });
  } catch {
    return [];
  }
}

/** @returns {{ok:true, checkpoint:string, requirements:string} |{ok:false, thieuCheckpoint:boolean, reason:string}} */
export function resolveTaskFiles(repoRoot, task) {
  const ma = maKhongGach(task);

  const chinh = `${CHECKPOINT_DIR}/CHECKPOINT_${ma}.md`;
  const maRe = thoatRegExp(ma);
  const tepTrongDocs = docThuMuc(path.join(repoRoot, CHECKPOINT_DIR))
    .filter((e) => e.isFile() && !DETAIL_RE.test(e.name))
    .map((e) => e.name);
  const nhieuTep = (khop) => ({
    ok: false,
    thieuCheckpoint: false,
    reason:
      `${task}: có ${khop.length} tệp checkpoint cùng khớp mã này: ${khop.join(', ')}.\n`
      + '      Script KHÔNG tự chọn: chọn sai tệp là kiểm sai checkpoint mà không ai biết.\n'
      + `      Gọi tường minh: node scripts/check-checkpoint.mjs <tệp> <requirements>`,
  });
  const loc = (re) => tepTrongDocs.filter((ten) => re.test(ten)).map((ten) => `${CHECKPOINT_DIR}/${ten}`).sort();

  const goc = loc(new RegExp(`^CHECKPOINT_${maRe}\\.md$`, 'i'));
  if (goc.length > 1) return nhieuTep(goc);
  let checkpoint = goc[0] ?? null;
  if (checkpoint === null) {
    const khop = loc(new RegExp(`^CHECKPOINT_${maRe}(_[A-Za-z0-9]+)+\\.md$`, 'i'));
    if (khop.length > 1) return nhieuTep(khop);
    checkpoint = khop[0] ?? null;
  }
  if (checkpoint === null) {
    return {
      ok: false,
      thieuCheckpoint: true,
      reason: `${task}: chưa có ${chinh}`,
    };
  }

  const tienTo = task.toLowerCase();
  for (const goc of SPEC_DIRS) {
    const ungVien = docThuMuc(path.join(repoRoot, goc))
      .filter((e) => e.isDirectory() && (e.name === tienTo || e.name.startsWith(`${tienTo}-`)))
      .map((e) => `${goc}/${e.name}/requirements.md`)
      .filter((rel) => fs.existsSync(path.join(repoRoot, rel)))
      .sort();
    if (ungVien.length > 0) return { ok: true, checkpoint, requirements: ungVien[0] };
  }

  return {
    ok: false,
    thieuCheckpoint: false,
    reason:
      `${task}: không tìm thấy requirements.md. Đã tìm thư mục bắt đầu bằng "${tienTo}" trong\n`
      + `      ${SPEC_DIRS.join(', ')}. Không có mục điều kiện hoàn thành thì không đối chiếu được.`,
  };
}

/** @returns {{ketQua:Array<{task:string, checkpoint?:string, requirements?:string, report?:CheckpointReport, boQua?:string}>, khongCoTask:boolean}} */
export function checkInProgress(repoRoot = REPO_ROOT) {
  const { inProgress, errors: loiNguon } = readTaskStatus(repoRoot);
  if (loiNguon.length > 0) {
    throw new CheckpointInputError(
      `${loiNguon.map((e) => e.message).join('\n      ')}\n`
      + '      Nguồn trạng thái task hỏng thì "task nào đang làm" không xác định.\n'
      + '      Xem chi tiết: node scripts/scan-pending.mjs --check',
    );
  }

  if (inProgress.length === 0) return { ketQua: [], khongCoTask: true };

  const ketQua = [];
  for (const task of inProgress) {
    const tep = resolveTaskFiles(repoRoot, task);
    if (!tep.ok) {
      if (tep.thieuCheckpoint) {
        ketQua.push({ task, boQua: tep.reason });
        continue;
      }
      throw new CheckpointInputError(tep.reason);
    }
    ketQua.push({
      task,
      checkpoint: tep.checkpoint,
      requirements: tep.requirements,
      report: checkCheckpointFile(repoRoot, tep.checkpoint, tep.requirements),
    });
  }
  return { ketQua, khongCoTask: false };
}

export function formatStats(stats) {
  const t = stats.tally;
  return (
    `  mục 0: ${stats.summaryLines}/${MAX_SUMMARY_LINES} dòng`
    + ` · bảng đối chiếu ${stats.dodRows} dòng / ${stats.dodBoxes} điều kiện`
    + ` · ${t['✅']} ✅ ${t['🔶']} 🔶 ${t['❌']} ❌`
    + ` · cả tệp ${stats.totalLines}/${MAX_FILE_LINES} dòng`
    + (stats.detailExists ? ' · có tệp _DETAIL.md' : '')
  );
}

function inLoi(errors) {
  const out = [];
  for (const e of errors) {
    out.push(`  [${e.code}] ${e.file}:${e.line}`);
    out.push(`      ${e.message}`);
  }
  return out.join('\n');
}

const USAGE = `Dùng: node scripts/check-checkpoint.mjs <checkpoint.md> <requirements.md>
      node scripts/check-checkpoint.mjs --in-progress

  <checkpoint> <requirements>  kiểm một checkpoint cụ thể
  --in-progress                kiểm checkpoint của task đang làm, đọc .kiro/task-status.json
                               (không có task nào đang làm thì bỏ qua, mã thoát 0)
  --help                       in hướng dẫn này

Mã thoát: 0 đạt · 1 checkpoint sai khuôn · 2 không chạy được (sai cách gọi / dữ liệu nền)

Quy ước: .kiro/steering/checkpoint.md`;

function main(argv) {
  const args = argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }

  const co = args.filter((a) => a.startsWith('-'));
  const laCo = co.length > 0;
  if (laCo && (co.length !== 1 || co[0] !== '--in-progress' || args.length !== 1)) {
    process.stderr.write(`Cách gọi không nhận ra: ${args.join(' ')}\n\n${USAGE}\n`);
    return 2;
  }

  try {
    if (laCo) {
      const { ketQua, khongCoTask } = checkInProgress();
      if (khongCoTask) {
        process.stdout.write(
          'Không có task nào ở "inProgress" trong .kiro/task-status.json — bỏ qua.\n'
          + 'Script CHỈ kiểm checkpoint của task đang làm; checkpoint của task đã done là vết\n'
          + 'lịch sử, không kiểm và không sửa lại.\n',
        );
        return 0;
      }

      let soLoi = 0;
      for (const r of ketQua) {
        if (r.boQua) {
          process.stdout.write(`BỎ QUA  ${r.boQua} — chưa viết thì chưa kiểm được khuôn.\n`);
          continue;
        }
        const n = r.report.errors.length;
        soLoi += n;
        if (n === 0) {
          process.stdout.write(`ĐẠT     ${r.task} · ${r.checkpoint}\n${formatStats(r.report.stats)}\n`);
        } else {
          process.stderr.write(
            `SAI KHUÔN  ${r.task} · ${r.checkpoint} — ${n} lỗi\n`
            + `${formatStats(r.report.stats)}\n${inLoi(r.report.errors)}\n`,
          );
        }
      }
      if (soLoi > 0) {
        process.stderr.write('\nQuy ước: .kiro/steering/checkpoint.md · Khuôn: docs/CHECKPOINT_TEMPLATE.md\n');
        return 1;
      }
      return 0;
    }

    if (args.length !== 2) {
      process.stderr.write(`Cần đúng hai tham số.\n\n${USAGE}\n`);
      return 2;
    }

    const [checkpointRel, requirementsRel] = args.map((p) => path.relative(REPO_ROOT, path.resolve(p)));
    const report = checkCheckpointFile(REPO_ROOT, checkpointRel, requirementsRel);
    if (report.errors.length === 0) {
      process.stdout.write(`ĐẠT     ${checkpointRel}\n${formatStats(report.stats)}\n`);
      return 0;
    }
    process.stderr.write(
      `SAI KHUÔN  ${checkpointRel} — ${report.errors.length} lỗi\n`
      + `${formatStats(report.stats)}\n${inLoi(report.errors)}\n`
      + '\nQuy ước: .kiro/steering/checkpoint.md · Khuôn: docs/CHECKPOINT_TEMPLATE.md\n',
    );
    return 1;
  } catch (err) {
    if (err instanceof CheckpointInputError) {
      process.stderr.write(`Không chạy được phép kiểm:\n\n      ${err.message}\n`);
      return 2;
    }
    throw err;
  }
}

const invokedDirectly = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  process.exit(main(process.argv));
}
