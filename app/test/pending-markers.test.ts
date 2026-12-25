import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  MIN_NOTE_CHARS,
  REPORT_FILE,
  VAGUE_PHRASES,
  checkReportSection,
  listScannedFiles,
  scan,
} from '../../scripts/scan-pending.mjs';
import { checkFlowDoc, orphanFlowDocs } from '../../scripts/gen-flow-diagram.mjs';

const CACH_SUA: Record<string, string> = {
  BAD_SYNTAX:
    'Cú pháp đúng, chọn một trong ba dạng:\n' +
    '    // @pending <MÃ-TASK> | <đã sẵn những gì>\n' +
    '    // @blocked <MÃ-TASK> | <thiếu gì>\n' +
    '    // @flow <tên-luồng>:<số nguyên> | <việc của bước này>\n' +
    '  Hay quên nhất: thiếu dấu | , hoặc mô tả rỗng, hoặc số bước ghi thập phân.\n' +
    '  Marker phải đứng ngay sau dấu mở chú thích (`// @pending ...`), không lọt giữa câu văn.',
  UNKNOWN_TASK:
    'Mã task phải nằm trong `.kiro/task-status.json` (hợp done + inProgress + planned).\n' +
    '  Mở tệp đó ra: hoặc bạn gõ sai mã, hoặc task này chưa được khai. Đừng sửa test.',
  STALE_TASK:
    'Task đã `done` mà marker vẫn chờ nó. Đúng hai cách sửa, chọn một:\n' +
    '    (a) DỌN MARKER — điểm cắm đã được dùng, marker hết việc (steering mục 7, vế b);\n' +
    '    (b) bỏ mã khỏi "done" trong `.kiro/task-status.json` — task chưa thật sự xong.\n' +
    '  Không có cách thứ ba. Nới phép kiểm cho xanh là bỏ luôn lý do test này tồn tại.',
  VAGUE_NOTE:
    'Mô tả sau dấu | vô dụng với người đọc. Người nhận task đọc đúng câu đó để biết\n' +
    `  mình KHÔNG phải viết lại cái gì (@pending) hoặc còn thiếu đúng cái gì (@blocked).\n` +
    `  Ngưỡng: tối thiểu ${MIN_NOTE_CHARS} ký tự, và không được gần như chỉ gồm một cụm\n` +
    `  vô nghĩa (${VAGUE_PHRASES.join(', ')}).\n` +
    '  Ví dụ đủ: "đã sẵn: validate Zod + kiểm quyền + ghi sổ kiểm toán, chỉ cần gọi".',
  BAD_FLOW_STEP:
    'Số bước trong cùng một luồng phải là một CHUỖI SỐ NGUYÊN LIÊN TIẾP TỪ 1:\n' +
    '  không trùng, không nhảy cách, không bắt đầu từ số khác 1.\n' +
    '  Ba kiểu sai và ý nghĩa của từng kiểu:\n' +
    '    trùng số      — hai hàm cùng nhận là bước thứ n, nên thứ tự giữa chúng không xác định;\n' +
    '    nhảy cách     — thiếu bước giữa, dấu hiệu ai đó xóa hàm mà quên sửa marker;\n' +
    '    không từ 1    — thiếu bước đầu, cùng một dấu hiệu như trên.\n' +
    '  Cần chèn một bước vào giữa thì ĐÁNH SỐ LẠI CẢ LUỒNG. Số thập phân (purchase:3.5) là\n' +
    '  sai cú pháp và cũng bỏ mất chính phép kiểm này (steering mục 4).',
};

const CA_CO_TEN = new Set(Object.keys(CACH_SUA));

const report = scan();

function viTri(loi: { file: string; line: number; message: string }): string {
  const where = loi.line > 0 ? `${loi.file}:${loi.line}` : loi.file;
  return `${where}\n      ${loi.message}`;
}

function loiTheoMa(code: string): string[] {
  return report.errors.filter((e) => e.code === code).map(viTri);
}

function thongBao(code: string): string {
  return `\n\n  [${code}] — ${CACH_SUA[code]}\n`;
}

describe('Marker điểm cắm trong repo thật', () => {
  it('phạm vi quét đọc được mã nguồn thật, không rỗng', () => {
    const files = listScannedFiles();
    expect(files.length, 'không quét được tệp nào — kiểm SCAN_ROOTS trong scripts/scan-pending.mjs').toBeGreaterThan(0);
    expect(
      files.filter((f: string) => f.startsWith('app/src/lib/ledger/')).length,
      'không thấy tệp nào trong app/src/lib/ledger — phạm vi quét đã lệch khỏi mã nguồn',
    ).toBeGreaterThan(0);
  });

  it('ca 1 — mọi marker đúng cú pháp', () => {
    expect(loiTheoMa('BAD_SYNTAX'), thongBao('BAD_SYNTAX')).toEqual([]);
  });

  it('ca 2 — mã task trong marker đều tồn tại', () => {
    expect(loiTheoMa('UNKNOWN_TASK'), thongBao('UNKNOWN_TASK')).toEqual([]);
  });

  it('ca 3 — không marker nào chờ task đã hoàn thành', () => {
    expect(loiTheoMa('STALE_TASK'), thongBao('STALE_TASK')).toEqual([]);
  });

  it('ca 4 — mô tả marker không rỗng và không chung chung', () => {
    expect(loiTheoMa('VAGUE_NOTE'), thongBao('VAGUE_NOTE')).toEqual([]);
  });

  it('ca 5 — số bước của mỗi luồng là chuỗi liên tiếp từ 1', () => {
    expect(loiTheoMa('BAD_FLOW_STEP'), thongBao('BAD_FLOW_STEP')).toEqual([]);
  });

  it('chốt chặn — không còn loại lỗi marker nào khác', () => {
    const khac = report.errors.filter((e) => !CA_CO_TEN.has(e.code));
    expect(
      khac.map((e) => `[${e.code}] ${viTri(e)}`),
      '\n\n  Có loại lỗi marker ngoài bốn ca có tên. Chạy `node scripts/scan-pending.mjs --check`\n' +
        '  để xem chi tiết và cách sửa. Phép kiểm này cố ý bắt TẤT CẢ mã lỗi còn lại, để mã\n' +
        '  lỗi mới thêm vào script không lặng lẽ nằm ngoài tầm test.\n',
    ).toEqual([]);
  });
});

const daTao: string[] = [];

afterAll(() => {
  for (const root of daTao) rmSync(root, { recursive: true, force: true });
});

const TRANG_THAI_GIA = JSON.stringify({
  done: ['BE-02'],
  inProgress: ['MC-01'],
  planned: ['FE-05'],
});

function repoGia(noiDung: string, trangThai: string = TRANG_THAI_GIA): string {
  const root = mkdtempSync(path.join(tmpdir(), 'mc01-marker-'));
  daTao.push(root);
  for (const [rel, text] of Object.entries({
    '.kiro/task-status.json': trangThai,
    'app/src/probe.ts': noiDung,
  })) {
    const abs = path.join(root, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, text, 'utf8');
  }
  return root;
}

const MO_TA_DU = 'đã sẵn: validate Zod + kiểm quyền, chỉ cần gọi';

interface DotBien {
  ten: string;
  ca: string;
  code: string;
  than: string;
  soLoi?: number;
}

const DOT_BIEN: DotBien[] = [
  {
    ten: 'thiếu dấu | sau mã task',
    ca: 'ca 1',
    code: 'BAD_SYNTAX',
    than: `// @pending FE-05 ${MO_TA_DU}\nexport function probe() { return 1; }\n`,
  },
  {
    ten: 'mã task không có trong nguồn trạng thái',
    ca: 'ca 2',
    code: 'UNKNOWN_TASK',
    than: `// @pending XX-99 | ${MO_TA_DU}\nexport function probe() { return 1; }\n`,
  },
  {
    ten: 'marker chờ task đã done',
    ca: 'ca 3',
    code: 'STALE_TASK',
    than: `// @pending BE-02 | ${MO_TA_DU}\nexport function probe() { return 1; }\n`,
  },
  {
    ten: 'mô tả chung chung',
    ca: 'ca 4',
    code: 'VAGUE_NOTE',
    than: '// @pending FE-05 | chờ làm\nexport function probe() { return 1; }\n',
  },
  {
    ten: 'hai bước cùng số trong một luồng',
    ca: 'ca 5',
    code: 'BAD_FLOW_STEP',
    soLoi: 2,
    than:
      '// @flow purchase:2 | validate rồi lưu lệnh PLACED\nexport function mot() { return 1; }\n\n' +
      '// @flow purchase:2 | chốt số VNDB phải trả\nexport function hai() { return 2; }\n\n' +
      '// @flow purchase:1 | nhận yêu cầu đặt lệnh\nexport function ba() { return 3; }\n',
  },
  {
    ten: 'chuỗi bước nhảy cách',
    ca: 'ca 5',
    code: 'BAD_FLOW_STEP',
    than:
      '// @flow purchase:3 | chốt số VNDB phải trả\nexport function mot() { return 1; }\n\n' +
      '// @flow purchase:1 | nhận yêu cầu đặt lệnh\nexport function hai() { return 2; }\n',
  },
  {
    ten: 'chuỗi bước không bắt đầu từ 1',
    ca: 'ca 5',
    code: 'BAD_FLOW_STEP',
    than:
      '// @flow purchase:2 | validate rồi lưu lệnh PLACED\nexport function mot() { return 1; }\n\n' +
      '// @flow purchase:3 | chốt số VNDB phải trả\nexport function hai() { return 2; }\n',
  },
];

describe('Phép kiểm có răng — đột biến trên repo giả', () => {
  it('đối chứng: marker đúng thì không sinh lỗi và vào được bảng', () => {
    const root = repoGia(`// @pending FE-05 | ${MO_TA_DU}\nexport function probe() { return 1; }\n`);
    const bao = scan(root);
    expect(bao.errors, 'marker ĐÚNG mà vẫn báo lỗi thì phép kiểm bắt oan').toEqual([]);
    expect(bao.markers.map((m) => ({ kind: m.kind, task: m.task, symbol: m.symbol }))).toEqual([
      { kind: 'pending', task: 'FE-05', symbol: 'probe' },
    ]);
  });

  it('nhiều điểm cắm cũng không phải lỗi', () => {
    const root = repoGia(
      `// @pending FE-05 | ${MO_TA_DU}\nexport function mot() { return 1; }\n\n` +
        `// @blocked SC-02 | thiếu hợp đồng phát hành một lần, chưa contract nào giữ cờ\n` +
        `export function hai() { return 2; }\n\n` +
        `// @pending FE-05 | đã sẵn quy đổi VNDB sang WPT theo giá phát hành\n` +
        `export function ba() { return 3; }\n`,
      JSON.stringify({ done: ['BE-02'], inProgress: ['MC-01'], planned: ['FE-05', 'SC-02'] }),
    );
    const bao = scan(root);
    expect(bao.errors, 'nhiều marker hợp lệ mà vẫn đỏ thì người sau sẽ xóa marker cho xanh').toEqual([]);
    expect(bao.byTask).toEqual({ 'FE-05': 2, 'SC-02': 1 });
    expect(bao.summary).toEqual({ pending: 2, blocked: 1, flows: 0, errors: 0 });
  });

  it.each(DOT_BIEN)('$ca — $ten phải sinh $code', ({ code, than, soLoi = 1 }) => {
    const root = repoGia(than);
    const bao = scan(root);
    expect(
      bao.errors.map((e) => e.code),
      `đột biến không bị bắt, hoặc bị bắt sai mã. Lỗi thật nhận được:\n` +
        `${bao.errors.map(viTri).join('\n') || '  (không có lỗi nào)'}\n`,
    ).toEqual(Array.from({ length: soLoi }, () => code));
    expect(bao.errors[0].file, 'lỗi phải chỉ đúng tệp').toBe('app/src/probe.ts');
    expect(bao.errors[0].line, 'lỗi phải chỉ đúng dòng').toBe(1);
    expect(bao.errors[0].message.length, 'thông báo lỗi phải có tính chẩn đoán').toBeGreaterThan(30);
  });

  it('nguồn trạng thái task hỏng thì báo đỏ, không im lặng bỏ qua', () => {
    const root = repoGia(
      `// @pending FE-05 | ${MO_TA_DU}\nexport function probe() { return 1; }\n`,
      JSON.stringify({ done: ['FE-05'], inProgress: ['MC-01'], planned: ['FE-05'] }),
    );
    const bao = scan(root);
    expect(bao.errors.map((e) => e.code)).toContain('BAD_TASK_STATUS');
  });
});

describe('Sơ đồ luồng sinh ra khớp marker trong mã', () => {
  const tenLuong = [...new Set(report.flows.map((f) => f.flow))].sort();

  it('có ít nhất một luồng đã gắn marker để sơ đồ có thứ mà mô tả', () => {
    expect(
      tenLuong,
      'chưa luồng nào có marker @flow — xem .kiro/steering/make-control.md mục 4',
    ).not.toEqual([]);
  });

  it.each(tenLuong)('docs/flows/%s.md khớp marker hiện tại', (ten) => {
    const kq = checkFlowDoc(report, ten);
    expect(
      kq.ok ? null : kq.reason,
      '\n\n  Sơ đồ trên đĩa đã lạc hậu so với marker @flow. Sinh lại bằng\n' +
        `  \`node scripts/gen-flow-diagram.mjs ${ten}\` rồi commit tệp sinh ra.\n` +
        '  ĐỪNG sửa tay tệp trong docs/flows/: lần sinh sau ghi đè, và trong khoảng thời gian\n' +
        '  trước đó thì sơ đồ nói một đằng còn mã làm một nẻo.\n',
    ).toBeNull();
  });

  it('không tệp nào trong docs/flows/ mất gốc marker', () => {
    expect(
      orphanFlowDocs(report),
      '\n\n  Tệp sơ đồ còn trên đĩa nhưng luồng tương ứng không còn marker @flow nào trong mã.\n' +
        '  Hoặc marker bị xóa mà quên xóa tệp, hoặc tên luồng đã đổi. Xóa tệp, hoặc gắn lại\n' +
        '  marker. Giữ nguyên là giữ một sơ đồ không còn gốc trong mã nguồn.\n',
    ).toEqual([]);
  });
});

describe('Mục điểm cắm trong báo cáo công nghệ khớp marker', () => {
  it(`${REPORT_FILE} có mục điểm cắm và mục đó khớp marker hiện tại`, () => {
    const kq = checkReportSection(report);
    expect(
      kq.ok ? null : kq.reason,
      '\n\n  Mục điểm cắm trong báo cáo công nghệ đã lạc hậu so với marker trong mã. Sinh lại\n' +
        '  bằng `node scripts/scan-pending.mjs --write-report` rồi commit tệp đã sinh.\n' +
        '  ĐỪNG sửa tay khối giữa hai mốc <!-- BEGIN:diem-cam --> / <!-- END:diem-cam -->:\n' +
        '  lần sinh sau ghi đè, và trong khoảng thời gian trước đó thì bảng nói một đằng còn\n' +
        '  mã làm một nẻo. Chữ NGOÀI hai mốc thì viết tay, script không chạm tới.\n',
    ).toBeNull();
  });

  it('phép kiểm có răng: báo cáo lệch marker thì phải báo đỏ', () => {
    expect(report.markers.length, 'cần ít nhất một marker để bớt đi').toBeGreaterThan(0);
    const thieuMotDong = {
      ...report,
      markers: report.markers.slice(1),
      summary: { ...report.summary, pending: report.summary.pending - 1 },
    };
    const kq = checkReportSection(thieuMotDong);
    expect(
      kq.ok,
      'bảng trong báo cáo vẫn được coi là khớp dù dữ liệu marker đã khác — phép kiểm rỗng ruột',
    ).toBe(false);
    expect(
      kq.ok ? '' : kq.reason,
      'thông báo lệch phải chỉ ra lệnh sinh lại, không chỉ nói "khác nhau"',
    ).toContain('--write-report');
  });
});
