import { describe, expect, it } from 'vitest';
import { contentImageFilename } from './image-filename.js';

describe('content image filename', () => {
  it('renames a generic image using the model suggestion and original extension', () => {
    expect(contentImageFilename('image.jpg', 'Poster Edukatif Bagian Tubuh')).toBe(
      'poster-edukatif-bagian-tubuh.jpg',
    );
    expect(contentImageFilename('photo_2.PNG', 'Kucing di Sofa')).toBe(
      'kucing-di-sofa.png',
    );
  });

  it('keeps user-provided names and ignores empty suggestions', () => {
    expect(contentImageFilename('liburan-keluarga.jpg', 'Pantai sore')).toBe(
      'liburan-keluarga.jpg',
    );
    expect(contentImageFilename('image.jpg', null)).toBe('image.jpg');
  });
});
