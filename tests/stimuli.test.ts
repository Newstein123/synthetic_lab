import { describe, expect, it } from "vitest";
import { detectImageType } from "@/lib/repo/stimuli";

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));

describe("detectImageType", () => {
  it("recognises PNG, JPEG and WebP from their signatures", () => {
    expect(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(detectImageType(new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP")]))).toBe("image/webp");
  });

  it("rejects other content regardless of file name or claimed type", () => {
    expect(detectImageType(ascii("GIF89a......"))).toBeNull();
    expect(detectImageType(ascii("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
    expect(detectImageType(ascii("%PDF-1.7"))).toBeNull();
    expect(detectImageType(bytes())).toBeNull();
  });
});
