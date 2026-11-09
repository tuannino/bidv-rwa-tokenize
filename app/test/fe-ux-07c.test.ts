import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LandingPage } from '@/components/landing/landing-page';
import { LANDING_ROLES } from '@/components/landing/landing-data';
import { MOCK_PROJECTS } from '@/lib/mock-data';

// Form vào khu vực gọi server action `setChannel`; dựng HTML không cần action thật.
vi.mock('@/app/actions/session', () => ({ setChannel: vi.fn() }));

/**
 * FE-UX-07c: ảnh thật của ba dự án và bốn vai, bỏ câu ảnh tạm, dải footer BIDV (design mục 2).
 * Dựng `/gioi-thieu` ở server như `fe-ux-07a.test.ts`.
 */
const APP = path.resolve(__dirname, '..');
const html = renderToStaticMarkup(createElement(LandingPage));
const between = (from: string, to: string) => html.slice(html.indexOf(from), html.indexOf(to));
const text = (fragment: string) => fragment.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];

/** Bảng QĐ-1, QĐ-2 (kích thước theo requirements mục 3). */
const PROJECT_PHOTOS: Record<string, [string, number, number]> = {
  'WIND-AVN-01': ['/landing/photos/dien-gio-an-vien.webp', 800, 450],
  'WIND-PQY-02': ['/landing/photos/dien-gio-phu-quy.webp', 777, 539],
  'WIND-NTH-03': ['/landing/photos/dien-gio-ninh-thuan.webp', 554, 554],
};
const ROLE_PHOTOS: Record<string, [string, number, number]> = {
  investor: ['/landing/photos/nha-dau-tu.webp', 640, 400],
  seller: ['/landing/photos/chu-du-an.webp', 547, 365],
  teller: ['/landing/photos/giao-dich-vien.webp', 640, 532],
  controller: ['/landing/photos/kiem-soat-vien.webp', 640, 480],
};

/** Kích thước thật của tệp WebP, đọc phần đầu (khối `VP8 `, `VP8L` hoặc `VP8X`). */
function webpSize(file: string): [number, number] {
  const b = readFileSync(file);
  expect(b.toString('ascii', 0, 4), file).toBe('RIFF');
  expect(b.toString('ascii', 8, 12), file).toBe('WEBP');
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (chunk === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)];
  }
  if (chunk === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  throw new Error(`${file}: khối lạ ${chunk}`);
}

/** Một `<img>` ảnh mới: đúng tệp, kích thước khai báo bằng tệp thật, đủ thuộc tính QĐ-3. */
function expectPhoto(tag: string, [src, width, height]: [string, number, number], name: string) {
  expect(attr(tag, 'src'), name).toBe(src);
  expect(attr(tag, 'alt'), name).toBe('');
  expect(attr(tag, 'loading'), name).toBe('lazy');
  expect(attr(tag, 'decoding'), name).toBe('async');
  expect([Number(attr(tag, 'width')), Number(attr(tag, 'height'))], name).toEqual([width, height]);
  expect(webpSize(path.join(APP, 'public', src)), `${name} kích thước tệp`).toEqual([width, height]);
}

describe('FE-UX-07c nhóm 1: ảnh ba dự án', () => {
  it('ba article theo thứ tự MOCK_PROJECTS, mỗi cái đúng một ảnh theo id; không còn cảnh tua-bin vẽ', () => {
    const section = between('id="du-an"', 'id="vai-tro"');
    const articles = [...section.matchAll(/<article\b.*?<\/article>/gs)].map((m) => m[0]);
    expect(articles).toHaveLength(MOCK_PROJECTS.length);
    MOCK_PROJECTS.forEach((project, i) => {
      const images = articles[i].match(/<img\b[^>]*>/g) ?? [];
      expect(images, project.id).toHaveLength(1);
      expectPhoto(images[0]!, PROJECT_PHOTOS[project.id], project.id);
      expect(articles[i], project.id).toContain(project.name);
      // `TurbineScene` vẽ `<svg viewBox="0 0 800 300">`; thẻ dự án không còn cảnh này.
      expect(articles[i], project.id).not.toContain('viewBox="0 0 800 300"');
    });
  });
});

describe('FE-UX-07c nhóm 2: ảnh bốn vai', () => {
  it('bốn form theo thứ tự LANDING_ROLES, mỗi cái đúng một ảnh theo channel, còn chip mã vai; toàn trang 9 ảnh 3D', () => {
    const section = between('id="vai-tro"', 'id="minh-bach"');
    const forms = [...section.matchAll(/<form\b.*?<\/form>/gs)].map((m) => m[0]);
    expect(forms).toHaveLength(LANDING_ROLES.length);
    LANDING_ROLES.forEach((role, i) => {
      const images = forms[i].match(/<img\b[^>]*>/g) ?? [];
      expect(images, role.channel).toHaveLength(1);
      expectPhoto(images[0]!, ROLE_PHOTOS[role.channel], role.channel);
      expect(forms[i], role.channel).not.toContain('/landing/3d/');
      expect(text(forms[i]), role.channel).toContain(role.code);
    });
    const threeD = [...html.matchAll(/<img\b[^>]*>/g)].filter((m) => m[0].includes('/landing/3d/'));
    expect(threeD).toHaveLength(9);
  });
});

describe('FE-UX-07c nhóm 3: footer', () => {
  it('bỏ câu ảnh tạm, giữ câu PoC và chữ lớn; dải BIDV đúng chữ, logo dùng lại bông mai, nền --lp-deep', () => {
    expect(html).not.toContain('Hình minh hoạ và video là tạm');
    expect(html).toContain('bản thử nghiệm (PoC)');
    expect(html).toContain('BIDV RWA');
    const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
    expect(footer).toContain('© 2018 Ngân hàng TMCP Đầu tư và Phát triển Việt Nam');
    expect(footer).toContain('role="img" aria-label="BIDV"');
    expect(footer).toContain('<use href="#bidv-flower"');
    expect(footer).toContain('bg-(--lp-deep)');
    expect(footer).not.toContain('<symbol');
    expect(html.match(/<symbol id="bidv-flower"/g)).toHaveLength(1);
  });
});

describe('FE-UX-07c nhóm 4: mã nguồn', () => {
  it('landing-page.tsx không còn PROJECT_PICS, không mã màu, không ký tự cấm', () => {
    const source = readFileSync(path.join(APP, 'src/components/landing/landing-page.tsx'), 'utf8');
    expect(source).not.toContain('PROJECT_PICS');
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(source).not.toMatch(/[\u00b7\u2014\u2192]/);
  });
});
