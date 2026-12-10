import { validatePick } from './upload';

const MB = 1024 * 1024;
const asset = (name: string, size: number, mimeType?: string) => ({ uri: `file:///cache/${name}`, name, size, mimeType });

describe('validatePick', () => {
  it('accepts the allowed formats up to 10 MB', () => {
    const r = validatePick([
      asset('logo.png', MB, 'image/png'),
      asset('brief.pdf', 10 * MB, 'application/pdf'),
      asset('deck.pptx', 2 * MB, 'application/vnd.openxmlformats-officedocument.presentationml.presentation'),
    ]);
    expect(r.rejected).toEqual([]);
    expect(r.files.map((f) => f.type)).toEqual([
      'image/png',
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ]);
  });

  it('rejects oversize files and unsupported types with typed codes', () => {
    const r = validatePick([
      asset('big.jpg', 10 * MB + 1, 'image/jpeg'),
      asset('clip.mp4', MB, 'video/mp4'),
      asset('anim.gif', MB, 'image/gif'),
      asset('empty.png', 0, 'image/png'),
    ]);
    expect(r.files).toEqual([]);
    expect(r.rejected).toEqual([
      { name: 'big.jpg', code: 'size' },
      { name: 'clip.mp4', code: 'type' },
      { name: 'anim.gif', code: 'type' },
      { name: 'empty.png', code: 'size' },
    ]);
  });

  it('caps the TOTAL at 3, counting files already attached', () => {
    const four = ['a', 'b', 'c', 'd'].map((n) => asset(`${n}.png`, MB, 'image/png'));
    expect(validatePick(four)).toMatchObject({ rejected: [{ name: 'd.png', code: 'count' }] });
    const r = validatePick(four.slice(0, 2), 2);
    expect(r.files.map((f) => f.name)).toEqual(['a.png']);
    expect(r.rejected).toEqual([{ name: 'b.png', code: 'count' }]);
  });

  it('falls back to the extension only when the provider gives no usable type', () => {
    expect(validatePick([asset('Scan.PDF', MB)]).files[0]?.type).toBe('application/pdf');
    expect(validatePick([asset('cv.docx', MB, 'application/octet-stream')]).files[0]?.type).toContain('wordprocessingml');
    expect(validatePick([asset('run.exe', MB, 'application/octet-stream')]).rejected[0]?.code).toBe('type');
    expect(validatePick([asset('sneaky.pdf', MB, 'text/html')]).rejected[0]?.code).toBe('type'); // declared type wins
  });

  it('strips path separators and control characters from names', () => {
    expect(validatePick([asset('../../etc/passwd\n.png', MB, 'image/png')]).files[0]?.name).toBe('.._.._etc_passwd_.png');
  });
});
