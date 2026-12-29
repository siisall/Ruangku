// BERTAHAP — sekolah demo di browser hadir bersama mode demo menjelang akhir tutorial.

export interface DemoResponse {
  status: number;
  data: unknown;
  meta?: Record<string, unknown>;
}

export function resetDemoDb(): void {}

export async function demoRequest(
  _method: string,
  _path: string,
  _query: Record<string, string | number | boolean | undefined> | undefined,
  _rawBody: unknown,
): Promise<DemoResponse> {
  throw new Error("Data contoh akan hadir di bagian selanjutnya.");
}
