import { NextRequest } from "next/server";
import { MAX_UPLOAD_SIZE } from "@/lib/upload";
import { proxy } from "../proxy";

const ORIGIN = "http://localhost:3000";

const run = (method: string, path: string, headers?: Record<string, string>) =>
  proxy(new NextRequest(ORIGIN + path, { method, headers }));

describe("proxy", () => {
  it.each([
    ["POST", "/Apples", "/api/apples"],
    ["GET", "/nextinqueue/Apples", "/api/apples/nextinqueue"],
    ["POST", "/api/Apples", "/api/apples"],
  ])("rewrites %s %s to %s", (method, path, target) => {
    const rewrite = run(method, path).headers.get("x-middleware-rewrite");
    expect(rewrite).toBe(ORIGIN + target);
  });

  it("redirects GET requests to lowercase, keeping the query", () => {
    const response = run("GET", "/Apples?a=B");
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe(ORIGIN + "/apples?a=B");
  });

  it("rejects uploads over the size limit", () => {
    const upload = (size: number) =>
      run("POST", "/api/apples", { "content-length": String(size) });
    expect(upload(MAX_UPLOAD_SIZE).status).toBe(200);
    expect(upload(MAX_UPLOAD_SIZE + 1).status).toBe(413);
  });

  it("allows cross-origin requests", () => {
    const { headers } = run("OPTIONS", "/api/apples", {
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type",
    });
    expect(headers.get("x-middleware-next")).toBe("1");
    expect(headers.get("access-control-allow-origin")).toBe("*");
    expect(headers.get("access-control-allow-methods")).toContain("POST");
    expect(headers.get("access-control-allow-headers")).toBe("content-type");
  });

  // Bug: rewrites return before the CORS headers are set
  it.failing.each([
    ["POST", "/apples"],
    ["OPTIONS", "/api/Apples"],
  ])("allows cross-origin requests that are rewritten: %s %s", (method, path) => {
    const { headers } = run(method, path);
    expect(headers.get("access-control-allow-origin")).toBe("*");
  });

  // Bug: the lowercase redirect also hits files in public/, used on /help
  it.failing("serves static files with uppercase names", () => {
    expect(run("GET", "/help/resources/doggoSmall.jpg").status).toBe(200);
  });
});
