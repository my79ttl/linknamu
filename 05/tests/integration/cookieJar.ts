type CookieOptions = { httpOnly?: boolean; secure?: boolean; sameSite?: string; path?: string; expires?: Date; maxAge?: number };

/** next/headers의 cookies() 대신 쓰는 브라우저 쿠키 저장소 */
class CookieJar {
  private readonly values = new Map<string, { value: string; options: CookieOptions }>();

  get(name: string) {
    const c = this.values.get(name);
    return c && { name, value: c.value };
  }
  options(name: string) {
    return this.values.get(name)?.options;
  }
  set(name: string, value: string, options: CookieOptions = {}) {
    this.values.set(name, { value, options });
  }
  delete(target: string | { name: string }) {
    this.values.delete(typeof target === "string" ? target : target.name);
  }
  clear() {
    this.values.clear();
  }
}

export const cookieJar = new CookieJar();
