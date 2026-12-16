import { describe, expect, it } from "vitest";
import { storeFor } from "../../src/lib/storeRedirect";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPAD_OLD = "Mozilla/5.0 (iPad; CPU OS 12_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const IPADOS_DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

describe("storeFor", () => {
  it("sends iPhones and iPads to the App Store", () => {
    expect(storeFor(IPHONE, 5)).toBe("apple");
    expect(storeFor(IPAD_OLD, 5)).toBe("apple");
  });

  it("treats a touch Mac (iPadOS desktop mode) as an iPad", () => {
    expect(storeFor(IPADOS_DESKTOP, 5)).toBe("apple");
  });

  it("sends Android devices to Google Play", () => {
    expect(storeFor(ANDROID, 5)).toBe("google");
  });

  it("leaves desktops on the page", () => {
    expect(storeFor(IPADOS_DESKTOP, 0)).toBeNull();
    expect(storeFor(WINDOWS, 0)).toBeNull();
    expect(storeFor("", 0)).toBeNull();
  });
});
