import { fittingSize } from "../resize";

describe("fittingSize", () => {
  it.each([
    ["fits", [300, 200], [300, 200], false],
    ["fits exactly", [384, 384], [384, 384], false],
    ["tall, narrow enough", [300, 5000], [300, 5000], false],
    ["wide, but fits when rotated", [1000, 200], [200, 1000], true],
    ["large portrait", [768, 1000], [384, 500], false],
    ["large landscape", [1000, 768], [384, 500], true],
    ["large square", [768, 768], [384, 384], false],
  ] as [string, [number, number], [number, number], boolean][])(
    "%s",
    (_name, input, size, rotated) => {
      expect(fittingSize(input, 384)).toEqual({ size, rotated });
    }
  );

  // Bug: 535 * (384 / 535) is 383.99..., which gets floored
  it.failing("keeps every square image square", () => {
    expect(fittingSize([535, 535], 384).size).toEqual([384, 384]);
  });
});
