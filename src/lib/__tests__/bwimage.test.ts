import { ImageData } from "canvas";
import { imagedataToBwimage } from "../bwimage";

/** "#" is a black pixel, "." a white one. */
function imageData(rows: string[]) {
  const pixels = [...rows.join("")].flatMap((c) =>
    c === "#" ? [0, 0, 0, 255] : [255, 255, 255, 255]
  );
  return new ImageData(new Uint8ClampedArray(pixels), rows[0].length);
}

describe("imagedataToBwimage", () => {
  it("packs pixels most significant bit first, black as 1", () => {
    expect(imagedataToBwimage(imageData(["#......." + ".......#"]))).toEqual({
      size: [16, 1],
      bit_data: new Uint8Array([0b10000000, 0b00000001]),
    });
  });

  it("pads every row to whole bytes with white", () => {
    expect(imagedataToBwimage(imageData(["#########.", ".........#"]))).toEqual({
      size: [16, 2],
      bit_data: new Uint8Array([0xff, 0b10000000, 0, 0b01000000]),
    });
  });
});
