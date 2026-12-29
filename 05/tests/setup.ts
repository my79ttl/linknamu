import { vi } from "vitest";
import { cookieJar } from "./integration/cookieJar";

// cookies()는 실제 Next 요청 안에서만 동작한다. 핸들러를 직접 부르는 테스트에서는 메모리 쿠키로 바꾼다.
vi.mock("next/headers", () => ({ cookies: async () => cookieJar }));
