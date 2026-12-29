import { createCanvas, loadImage } from "canvas";
import { BWImage, imagedataToBwimage } from "../bwimage";
import { toH58, toPng } from "../h58";

/** An image in which neighbouring bytes and rows all differ. */
function testImage(width: number, height: number): BWImage {
  return {
    size: [width, height],
    bit_data: Uint8Array.from(
      { length: (width / 8) * height },
      (_, i) => (i * 37 + 1) % 251
    ),
  };
}

describe("toH58", () => {
  it.each([
    [1, [1]],
    [24, [24]],
    [25, [24, 1]],
    [50, [24, 24, 2]],
  ])("splits %i lines into slices of %j", (height, slices) => {
    const image = testImage(16, height);
    let line = 0;
    const expected = slices.flatMap((n) => [
      ...[0x1d, 0x76, 0x30, 0, 2, 0, n, 0],
      ...image.bit_data.subarray(line * 2, (line += n) * 2),
      ...[0x1b, 0x4a, 0x15],
    ]);
    expect([...toH58(image)]).toEqual([0x1b, 0x40, ...expected, 0x1b, 0x40]);
  });

  it("encodes the line width as a little endian 16 bit number", () => {
    const output = toH58(testImage(8 * 0x102, 1));
    expect([...output.subarray(6, 8)]).toEqual([0x02, 0x01]);
  });

  it("rejects widths that are not whole bytes", () => {
    expect(() =>
      toH58({ size: [10, 1], bit_data: new Uint8Array(2) })
    ).toThrow("multiple of 8");
  });
});

describe("toPng", () => {
  it("round trips", async () => {
    const image = testImage(24, 30);
    const png = await loadImage(toPng(image));
    const ctx = createCanvas(png.width, png.height).getContext("2d");
    ctx.drawImage(png, 0, 0);
    expect(
      imagedataToBwimage(ctx.getImageData(0, 0, png.width, png.height))
    ).toEqual(image);
  });
});
