// BERTAHAP — data contoh hadir bersama mode demo menjelang akhir tutorial.
// Sampai saat itu sakelarnya sudah ada tetapi belum ada data yang ditampilkan,
// sehingga setiap daftar dikosongkan.

export interface SampleSchool {
  _id: string;
  name: string;
  type: string;
  contactEmail: string;
  expectedStudentCount: number;
  status: "pending_approval" | "active" | "suspended" | "rejected";
  createdAt: string;
}

export const SAMPLE_PLATFORM = undefined;
export const SAMPLE_SCHOOLS: SampleSchool[] = [];
export const SAMPLE_LISTS: Record<string, object[]> = {};
