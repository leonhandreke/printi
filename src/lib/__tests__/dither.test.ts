import { createCanvas } from "canvas";
import { BWImage } from "../bwimage";
import { ditherBytesToBwimage } from "../dither";

/** An image in `background`, with its left half painted in `left`. */
function draw(width: number, height: number, background: string, left?: string) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  if (left) {
    ctx.fillStyle = left;
    ctx.fillRect(0, 0, width / 2, height);
  }
  return canvas;
}

/** The fraction of black dots between two rows. */
function blackness({ size: [width], bit_data }: BWImage, from = 0, to?: number) {
  const bytes = bit_data.subarray((from * width) / 8, to && (to * width) / 8);
  const black = bytes.reduce(
    (sum, byte) => sum + byte.toString(2).replaceAll("0", "").length,
    0
  );
  return black / (bytes.length * 8);
}

describe("ditherBytesToBwimage", () => {
  it("keeps the size of images that fit", async () => {
    const image = await ditherBytesToBwimage(
      draw(40, 20, "white", "black").toBuffer(),
      384
    );
    expect(image.size).toEqual([40, 20]);
    expect([...image.bit_data.subarray(0, 5)]).toEqual([255, 255, 0xf0, 0, 0]);
  });

  it("scales large landscape images and rotates them clockwise", async () => {
    const image = await ditherBytesToBwimage(
      draw(1600, 768, "white", "black").toBuffer(),
      384
    );
    expect(image.size).toEqual([384, 800]);
    // The left half ends up at the top. Leave some room for blurry edges.
    expect(blackness(image, 2, 398)).toBe(1);
    expect(blackness(image, 402, 798)).toBe(0);
  });

  it("applies the EXIF orientation", async () => {
    const jpeg = draw(80, 40, "white", "black").toBuffer("image/jpeg");
    const exif = Buffer.from(
      "ffe10022" + // APP1, 34 bytes
        "457869660000" + // "Exif"
        "4d4d002a00000008" + // big endian TIFF header
        "0001" + "011200030000000100060000" + "00000000", // orientation = 6
      "hex"
    );
    const image = await ditherBytesToBwimage(
      Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]),
      384
    );
    expect(image.size).toEqual([40, 80]);
    expect(blackness(image, 0, 38)).toBeGreaterThan(0.95);
    expect(blackness(image, 42)).toBeLessThan(0.05);
  });

  it("brightens and dithers gray", async () => {
    // sqrt(64 / 255) is about half
    const image = await ditherBytesToBwimage(
      draw(80, 80, "rgb(64, 64, 64)").toBuffer(),
      384
    );
    expect(blackness(image)).toBeGreaterThan(0.4);
    expect(blackness(image)).toBeLessThan(0.6);
  });

  it("rejects data that is not an image", async () => {
    await expect(
      ditherBytesToBwimage(Buffer.from("not an image"), 384)
    ).rejects.toThrow();
  });

  // Bug: alpha is ignored, and transparent pixels are black underneath
  it.failing("prints transparent areas as white paper", async () => {
    const image = await ditherBytesToBwimage(
      createCanvas(80, 80).toBuffer(),
      384
    );
    expect(blackness(image)).toBe(0);
  });
});
